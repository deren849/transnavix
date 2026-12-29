import asyncio
import os
import time
import re
import socket
import ais_stream
from collections import deque
from contextlib import asynccontextmanager, suppress
from datetime import datetime

from typing import Annotated
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Path
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware




# Ambil konfigurasi lokal dari file .env supaya credential tidak ditulis langsung di kode.
load_dotenv()

# Identitas ini dikirim ke layanan pihak ketiga sebagai User-Agent API.
UA = f"plane-ship-tracker/0.1 ({os.getenv('CONTACT', 'transnavix-app')})"
HEADERS = {"User-Agent": UA}
TOKEN_URL = "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token"
OW = "https://ais.openwaters.io/v1"

MAX_CACHE_ITEMS = 500
MAX_HISTORY_PLANES = 2000
HISTORY_TTL = 7200  # 2 jam
MAX_SHIP_PROVIDER_REQUESTS_PER_MINUTE = 15
SHIP_PROVIDER_REQUEST_WINDOW = 60.0
PLANE_TTL = 100
ENABLE_AIS_STREAM = os.getenv("ENABLE_AIS_STREAM", "1").lower() in ("1", "true", "yes")
ICAO_RE = re.compile(r"^[0-9a-f]{6}$")
CALLSIGN_RE = re.compile(r"^[A-Z0-9]{2,10}$")
MmsiParam = Annotated[int, Path(ge=0, le=999999999, description="Nomor MMSI 9 digit")]

# Cache dipakai untuk mengurangi permintaan berulang ke provider dan meringankan API.
_cache: dict[tuple, tuple[float, object]] = {}
_token = {"value": None, "exp": 0.0}
_token_lock = asyncio.Lock()
_ship_requests: dict[tuple, asyncio.Task] = {}
# Pembatas ini berlaku per proses backend; untuk demo gunakan satu instance.
_ship_provider_request_times: deque[float] = deque()
_ship_provider_request_lock = asyncio.Lock()
_snapshot = {"at": 0.0, "data": [], "blocked_until": 0.0, "last_error": None}
_snapshot_lock = asyncio.Lock()

history: dict[str, deque] = {}
history_seen: dict[str, float] = {}
_last_prune = 0.0


# Kelola HTTP client saat server hidup supaya koneksi bisa dipakai kembali.
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.client = httpx.AsyncClient(
        timeout=20, headers=HEADERS,
        limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
    )
    ais_task = asyncio.create_task(ais_stream.run(UA)) if ENABLE_AIS_STREAM else None
    yield
    if ais_task:
        ais_task.cancel()
        with suppress(asyncio.CancelledError):
            await ais_task
    await app.state.client.aclose()

app = FastAPI(
        title="tracker API", 
        lifespan=lifespan
)

cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.add_middleware(GZipMiddleware, minimum_size=1000)


def cache_get(key: tuple, ttl: int):
    # Cache yang kedaluwarsa langsung dibuang agar pembacaan berikutnya memanggil provider lagi.
    hit = _cache.get(key)
    if not hit:
        return None
    if time.time() - hit[0] < ttl:
        return hit[1]
    _cache.pop(key, None)
    return None


def cache_set(key: tuple, value: object):
    now = time.time()
    # Kalau cache sudah penuh, buang data lama dulu, lalu potong sisanya jika masih terlalu banyak.
    if len(_cache) >= MAX_CACHE_ITEMS:
        expired = [k for k, (ts, _) in _cache.items() if now - ts > 21600]
        for k in expired:
            _cache.pop(k, None)
        if len(_cache) >= MAX_CACHE_ITEMS:
            for k in list(_cache.keys())[:50]:
                _cache.pop(k, None)
    _cache[key] = (now, value)


async def reserve_ship_provider_request() -> None:
    now = time.monotonic()
    async with _ship_provider_request_lock:
        while (
            _ship_provider_request_times
            and now - _ship_provider_request_times[0] >= SHIP_PROVIDER_REQUEST_WINDOW
        ):
            _ship_provider_request_times.popleft()

        if len(_ship_provider_request_times) >= MAX_SHIP_PROVIDER_REQUESTS_PER_MINUTE:
            elapsed = now - _ship_provider_request_times[0]
            retry_after = max(1, int(SHIP_PROVIDER_REQUEST_WINDOW - elapsed) + 1)
            raise HTTPException(
                status_code=429,
                detail="Batas permintaan area kapal OpenWaters tercapai, coba lagi nanti",
                headers={"Retry-After": str(retry_after)},
            )

        _ship_provider_request_times.append(now)


def prune_history(now: float):
    global _last_prune
    # Pembersihan dijalankan maksimal setiap lima menit supaya tidak membebani setiap request.
    if now - _last_prune < 300:
        return
    _last_prune = now
    stale = [k for k, ts in history_seen.items() if now - ts > HISTORY_TTL]
    for k in stale:
        history.pop(k, None)
        history_seen.pop(k, None)
    if len(history) > MAX_HISTORY_PLANES:
        oldest = sorted(history_seen.items(), key=lambda item: item[1])
        for k, _ in oldest[: len(history) - MAX_HISTORY_PLANES]:
            history.pop(k, None)
            history_seen.pop(k, None)


def check_bbox(south: float, west: float, north: float, east: float, max_area: float = 100):
    # Endpoint wilayah menerima kotak biasa saja; area besar harus memakai endpoint global pesawat.
    if south >= north or west >= east:
        raise HTTPException(status_code=400, detail="koordinat bounding box tidak valid")
    if (north - south) * (east - west) > max_area:
        raise HTTPException(
            status_code=400,
            detail=f"Bounding box area terlalu besar ({max_area} derajat persegi)",
        )


def _seen_ts(val) -> float:
    # Samakan format waktu provider supaya kapal bisa diurutkan dari data terbaru.
    if isinstance(val, (int, float)):
        return val / 1000.0 if val > 1e11 else float(val)
    if isinstance(val, str):
        try:
            return datetime.fromisoformat(val.replace("Z", "+00:00")).timestamp()
        except ValueError:
            return 0.0
    return 0.0

def _pick_airport(a) -> dict | None:
    # Saring respons rute ke field yang dipakai UI dan abaikan bandara tanpa koordinat valid.
    if not isinstance(a, dict):
        return None
    lat, lon = a.get("latitude"), a.get("longitude")
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    return {
        "iata": a.get("iata_code") or None,
        "icao": a.get("icao_code") or None,
        "name": a.get("name") or None,
        "city": a.get("municipality") or None,
        "country": a.get("country_name") or None,
        "lat": lat,
        "lon": lon,
    }


def ow_headers() -> dict:
    token = os.getenv("OPENWATERS_TOKEN")
    return {"Authorization": f"Bearer {token}"} if token else {}


async def opensky_headers(client: httpx.AsyncClient) -> dict:
    cid = (os.getenv("OPENSKY_CLIENT_ID") or "").strip()
    secret = (os.getenv("OPENSKY_CLIENT_SECRET") or "").strip()
    if not cid or not secret:
        print("OpenSky: kredensial kosong, pakai mode anonim")
        _snapshot["last_error"] = "no_credentials_anon"
        return {}
    # Gunakan token lama selama masih aktif, dengan jeda satu menit sebelum masa berlakunya habis.
    if time.time() <= _token["exp"] - 60 and _token["value"]:
        return {"Authorization": f"Bearer {_token['value']}"}

    async with _token_lock:
        if time.time() <= _token["exp"] - 60 and _token["value"]:
            return {"Authorization": f"Bearer {_token['value']}"}
        try:
            r = await client.post(
                TOKEN_URL,
                data={
                    "grant_type": "client_credentials",
                    "client_id": cid,
                    "client_secret": secret,
                },
            )
        except httpx.HTTPError as e:
            msg = str(e) or repr(e.__cause__ or e)
            _snapshot["last_error"] = f"token_{type(e).__name__}: {msg}"
            print("OpenSky token connect error:", type(e).__name__, msg)
            raise
        if r.status_code != 200:
            _snapshot["last_error"] = f"token_http_{r.status_code}"
            print("OpenSky token error:", r.status_code)
            r.raise_for_status()
        d = r.json()
        _token["value"] = d["access_token"]
        _token["exp"] = time.time() + d.get("expires_in", 1800)
    return {"Authorization": f"Bearer {_token['value']}"}


def to_plane(s) -> dict:
    return {
        "id": s[0].lower(),
        "callsign": (s[1] or "").strip() or None,
        "country": s[2],
        "lat": s[6],
        "lon": s[5],
        "alt": s[7],
        "geo_alt": s[13],
        "on_ground": s[8],
        "speed": s[9],
        "heading": s[10],
        "vrate": s[11],
        "seen": s[4],
    }


async def plane_snapshot() -> list[dict]:
    async with _snapshot_lock:
        now = time.time()
        if now - _snapshot["at"] >= PLANE_TTL and now >= _snapshot["blocked_until"]:
            stage = "token"
            _snapshot["last_error"] = None
            try:
                client: httpx.AsyncClient = app.state.client
                auth_headers = await opensky_headers(client)
                stage = "states"
                r = await client.get(
                    "https://opensky-network.org/api/states/all",
                    headers=auth_headers,
                )
                if r.status_code == 429:
                    wait = int(r.headers.get("X-Rate-Limit-Retry-After-Seconds", 600))
                    _snapshot["blocked_until"] = now + wait
                    _snapshot["last_error"] = f"states_429_wait_{wait}s"
                    print(f"OpenSky 429, tunggu {wait}s")
                else:
                    if r.status_code != 200:
                        _snapshot["last_error"] = f"states_http_{r.status_code}"
                        print("OpenSky states error:", r.status_code)
                    r.raise_for_status()
                    _snapshot["data"] = [
                        to_plane(s)
                        for s in r.json().get("states") or []
                        if s[5] is not None and s[6] is not None
                    ]
                    _snapshot["at"] = now
                    _snapshot["last_error"] = None
                    print(f"OpenSky ok: {len(_snapshot['data'])} pesawat")
            except httpx.HTTPError as e:
                if not _snapshot["last_error"] or _snapshot["last_error"] == "no_credentials_anon":
                    msg = str(e) or repr(e.__cause__ or e)
                    _snapshot["last_error"] = f"{stage}_{type(e).__name__}: {msg}"
                print(f"OpenSky {stage} HTTP error:", type(e).__name__, str(e))
                _snapshot["blocked_until"] = now + 30

    if not _snapshot["data"]:
        err = _snapshot["last_error"] or "empty_states"
        raise HTTPException(503, f"Data pesawat belum tersedia ({err})")
    return _snapshot["data"]


@app.get("/api/planes")
async def get_planes(south: float, west: float, north: float, east: float):
    check_bbox(south, west, north, east)
    out = [
        p for p in await plane_snapshot()
        if south <= p["lat"] <= north and west <= p["lon"] <= east
    ]
    out = sorted(out, key=lambda p: p["seen"] or 0, reverse=True)[:400]
    now = time.time()
    for p in out:
        h = history.setdefault(p["id"], deque(maxlen=300))
        pt = (p["lat"], p["lon"])
        if not h or h[-1] != pt:
            h.append(pt)
        history_seen[p["id"]] = now
    prune_history(now)
    return out


@app.get("/api/planes/global")
async def get_planes_global():
    return await plane_snapshot()

@app.get("/api/planes/{icao24}/track")
async def plane_track(icao24: str):
    # ICAO24 dinormalisasi dulu supaya variasi huruf besar/kecil memakai cache yang sama.
    icao = icao24.strip().lower()
    if not ICAO_RE.match(icao):
        return {"points": [], "source": "invalid"}
    
    key = ("plane_track", icao)
    cached = cache_get(key, 300)
    if cached is not None:
        return cached

    # Histori lokal jadi cadangan kalau OpenSky belum punya jejak atau sedang gagal.
    local_pts = [list(p) for p in history.get(icao, [])]
    client: httpx.AsyncClient = app.state.client

    try:
        auth = await opensky_headers(client)
        r = await client.get(
        "https://opensky-network.org/api/tracks/all",
            params={"icao24": icao, "time": 0},
            headers=auth,
        )
        if r.status_code == 200:
            path = r.json().get("path") or []
            pts = [
                [wp[1], wp[2]]
                for wp in path
                if isinstance(wp, list) and len(wp) >= 3 and wp[1] is not None and wp[2] is not None
            ]
            if pts:
                data = {"points": pts, "source": "opensky"}
                cache_set(key, data)
                return data
    except httpx.HTTPError:
        pass

    data = {"points": local_pts, "source": "local"}
    cache_set(key, data)
    return data

@app.get("/api/planes/{icao24}/photo")
async def plane_photo(icao24: str):
    icao = icao24.strip().lower()
    if not ICAO_RE.match(icao):
        return { "photo": None }

    # Coba sumber foto utama dahulu, lalu sumber cadangan jika foto belum tersedia.
    key = ("plane_photo", icao)
    cached = cache_get(key, 21600)
    if isinstance(cached, dict):
        if cached.get("photo") is not None or cache_get(key, 1800) is not None:
            return cached

    client: httpx.AsyncClient =  app.state.client

    try:
        r = await client.get(f"https://api.planespotters.net/pub/photos/hex/{icao}")
        if r.status_code == 200:
            photos = r.json().get("photos") or []
            if photos:
                p = photos[0]
                src = (p.get("thumbnail_large") or p.get("thumbnail") or {}).get("src")
                if src:
                    data = {
                        "photo": {
                            "image": src,
                            "link": p.get("link") or None,
                            "photographer": p.get("photographer") or None,
                            "source": "Planespotters.net",
                        }
                    }
                    cache_set(key, data)
                    return data
    except httpx.HTTPError:
        pass

    try:
        r = await client.get(
            "https://airport-data.com/api/ac_thumb.json",
            params={"m": icao, "n": 1},
        )
        if r.status_code == 200:
            item = r.json().get("data") or []
            if item:
                it = item[0]
                src = it.get("image")
                if src:
                    data = {
                        "photo": {
                            "image": src,
                            "link": it.get("link") or None,
                            "photographer": it.get("photographer") or None,
                            "source": "Airport-Data.com",
                        }
                    }
                    cache_set(key, data)
                    return data
    except httpx.HTTPError:
        pass

    data = {"photo": None}
    cache_set(key, data)
    return data

@app.get("/api/routes/{callsign}")
async def flight_route(callsign: str):
    # Callsign diseragamkan dan divalidasi sebelum dipakai ke endpoint ADSBdb.
    cs = callsign.strip().upper()
    if not CALLSIGN_RE.match(cs):
        return { "route": None }

    # Hasil rute jarang berubah, jadi respons positif maupun negatif disimpan sementara.
    key = ("route", cs)
    cached = cache_get(key, 3600)
    if isinstance(cached, dict):
        if cached.get("route") is not None or cache_get(key, 900) is not None:
            return cached
        
    client: httpx.AsyncClient = app.state.client
    try:
        r = await client.get(f"https://api.adsbdb.com/v0/callsign/{cs}")
        if r.status_code == 200:
            resp = r.json().get("response")
            fr = resp.get("flightroute") if isinstance(resp, dict) else None
            if isinstance(fr, dict):
                al = fr.get("airline") if isinstance(fr.get("airline"), dict) else None
                data = {
                    "route": {
                        "callsign": fr.get("callsign") or cs,
                        "airline": {
                            "name": al.get("name") or None,
                            "iata": al.get("iata") or None,
                            "icao": al.get("icao") or None,
                        } if al else None,
                        "origin": _pick_airport(fr.get("origin")),
                        "destination": _pick_airport(fr.get("destination")),
                    }
                }
                cache_set(key, data)
                return data
    except httpx.HTTPError:
        pass

    data = {"route": None}
    cache_set(key, data)
    return data

@app.get("/api/ships")
async def get_ships(south: float, west: float, north: float, east: float):
    # Area kapal dicek dengan batas yang sama supaya beban backend tetap terkontrol.
    check_bbox(south, west, north, east)
    if ENABLE_AIS_STREAM and ais_stream.covered(south, west, north, east):
        return ais_stream.query(south, west, north, east)
    # Pembulatan bbox menyatukan cache untuk viewport yang nyaris sama.
    key = ("ships", round(south, 1), round(west, 1), round(north, 1), round(east, 1))
    cached = cache_get(key, 180)
    if cached is not None:
        return cached

    async def fetch_ships():
        await reserve_ship_provider_request()
        client: httpx.AsyncClient = app.state.client
        r = await client.get(
            f"{OW}/vessels",
            params={"bbox": f"{south},{west},{north},{east}", "kind": "vessel"},
            headers=ow_headers(),
        )
        
        if r.status_code == 429:
            raise HTTPException(
                status_code=429,
                detail="terlalu banyak permintaan ke OpenWaters, coba lagi nanti",
                headers={"Retry-After": r.headers.get("Retry-After", "60")},
            )
        r.raise_for_status()

        by_mmsi = {}
        # OpenWaters mengirim GeoJSON; satu MMSI hanya boleh menghasilkan satu marker.
        for feature in r.json().get("features", []):
            geometry = feature.get("geometry")
            if not geometry:
                continue
            longitude, latitude = geometry["coordinates"]
            properties = feature["properties"]
            mmsi = properties.get("mmsi")
            if mmsi is None:
                continue
            by_mmsi[str(mmsi)] = {
                "lat": latitude,
                "lon": longitude,
                **{field: properties.get(field) for field in ("mmsi", "name", "type", "sog", "cog", "heading", "nav_status", "seen")},
            }

        ships = sorted(by_mmsi.values(), key=lambda vessel: _seen_ts(vessel.get("seen")), reverse=True)[:380]
        cache_set(key, ships)
        return ships

    # Request serentak untuk area sama berbagi satu panggilan OpenWaters.
    request = _ship_requests.get(key)
    if request is None:
        request = asyncio.create_task(fetch_ships())
        _ship_requests[key] = request

        def clear_request(completed: asyncio.Task):
            if _ship_requests.get(key) is completed:
                _ship_requests.pop(key, None)

        request.add_done_callback(clear_request)

    return await asyncio.shield(request)


@app.get("/api/ships/{mmsi}")
async def ship_detail(mmsi: MmsiParam):
    # MMSI divalidasi FastAPI dan ditulis 9 digit saat dikirim ke OpenWaters.
    key = ("ship_detail", mmsi)
    cached = cache_get(key, 1800)
    if cached is not None:
        return cached

    client: httpx.AsyncClient = app.state.client
    r = await client.get(f"{OW}/vessels/{mmsi:09d}", headers=ow_headers())
    if r.status_code == 404:
        raise HTTPException(status_code=404, detail="kapal tidak ditemukan")
    r.raise_for_status()
    data = r.json().get("properties", {})
    cache_set(key, data)
    return data


@app.get("/api/ships/{mmsi}/track")
async def ship_track(mmsi: MmsiParam):
    # Cache jejak kapal terpisah dari detail supaya pilihan berulang tidak menambah request.
    key = ("ship_track", mmsi)
    cached = cache_get(key, 300)
    if cached is not None:
        return cached

    client: httpx.AsyncClient = app.state.client
    r = await client.get(f"{OW}/vessels/{mmsi:09d}/track", headers=ow_headers())
    if r.status_code == 404:
        return {"points": []}
    r.raise_for_status()

    g = r.json().get("geometry")
    if not g:
        return {"points": []}

    gtype = g.get("type")
    raw = g.get("coordinates") or []
    # Bentuk track GeoJSON bisa beragam; ambil koordinat terakhir yang paling relevan.
    if gtype == "LineString":
        coords = raw
    elif gtype == "MultiLineString":
        coords = raw[-1] if raw else []
    elif gtype == "Point":
        coords = [raw]
    else:
        coords = []

    data = {"points": [[c[1], c[0]] for c in coords if len(c) >= 2]}
    cache_set(key, data)
    return data


@app.get("/api/debug/opensky")
async def debug_opensky():
    results = {}
    for host in ("auth.opensky-network.org", "opensky-network.org"):
        try:
            infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
            results[f"dns_{host}"] = sorted({info[4][0] for info in infos})
        except OSError as e:
            results[f"dns_{host}"] = f"{type(e).__name__}: {e}"

    for host in ("auth.opensky-network.org", "opensky-network.org"):
        ips = results.get(f"dns_{host}")
        if isinstance(ips, list):
            tcp = {}
            for ip in ips[:3]:
                family = socket.AF_INET6 if ":" in ip else socket.AF_INET
                s = socket.socket(family, socket.SOCK_STREAM)
                s.settimeout(3)
                try:
                    s.connect((ip, 443))
                    tcp[ip] = "ok"
                except OSError as e:
                    tcp[ip] = f"errno={e.errno} {e}"
                finally:
                    s.close()
            results[f"tcp_{host}"] = tcp

    try:
        r = await app.state.client.get(
            "https://opensky-network.org/api/states/all",
            params={"lamin": -7, "lomin": 105, "lamax": -5, "lomax": 108},
        )
        results["anon_states_status"] = r.status_code
    except httpx.HTTPError as e:
        results["anon_states_error"] = f"{type(e).__name__}: {e}"

    return results