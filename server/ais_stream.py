import asyncio, json, os, time
import websockets
from dotenv import load_dotenv

load_dotenv()
URL = "wss://ais.openwaters.io/v1/stream"
TOKEN = os.getenv("OPENWATERS_TOKEN")

COVERAGE = [[-10, 100, 8, 120]] if TOKEN else [[-9, 103, 1, 113]]
POSITION_TYPES = {"PositionReport", "StandardClassBPositionReport",
                    "ExtendedClassBPositionReport", "LongRangeAisBroadcastMessage"}

MAX_AGE = 3600

vessels: dict[int, dict] = {}
static: dict[int, dict] = {}

def _merge(mmsi, name=None, type_=None):
    info = static.setdefault(mmsi, {})
    if name and name.strip():
        info["name"] = name.strip()
    if type_:
        info["type"] = type_

def _valid(v, limit):
    return v if v is not None and v < limit  else None

def handle(ev):
    mmsi, kind, msg = ev.get('mmsi'), ev.get("msg_type"), ev.get("message") or {}
    if not mmsi:
        return
    if kind == "ShipStaticData":
        _merge(mmsi, msg.get("Name"), msg.get("Type"))
    elif kind == "StaticDataReport":
        _merge(mmsi, (msg.get("ReportA") or {}).get("Name"), (msg.get("ReportB") or {}).get("ShipType"))
    elif kind in POSITION_TYPES and ev.get("lat") is not None:
        _merge(mmsi, msg.get("Name"), msg.get("Type"))
        vessels[mmsi] = {
            "mmsi": mmsi, "lat": ev["lat"], "lon": ev["lon"],
            "sog": _valid(msg.get("Sog"), 102.3), "cog": _valid(msg.get("Cog"), 360),
            "heading": _valid(msg.get("TrueHeading"), 360),
            "nav_status": msg.get("NavigationalStatus"),
            "seen": ev.get("time"), "_ts": time.time(),
        }

def covered(south, west, north, east) -> bool:
    lat, lon = (south + north) / 2, (west + east) / 2     
    return any(a <= lat <= c and b <= lon <= d for a, b, c, d in COVERAGE)

def query(south, west, north, east):
    limit = time.time() - MAX_AGE
    for mmsi in [m for m, v in vessels.items() if v["_ts"] < limit]:
        del vessels[mmsi]
    found = [v for v in vessels.values() if south <= v["lat"] <= north and west <= v["lon"] <= east]
    found.sort(key=lambda v: v["_ts"], reverse=True)
    return [{**{k: x for k, x in v.items() if k != "_ts"}, **static.get(v["mmsi"], {})} for v in found[:380]]

async def run(user_agent: str):
    delay = 5
    while True:
        try:
            url = f"{URL}?key={TOKEN}" if TOKEN else URL
            async with websockets.connect(url, user_agent_header=user_agent) as ws:
                await ws.send(json.dumps({"type": "subscribe", "bbox": COVERAGE, "snapshot": True}))
                async for frame in ws:
                    ev = json.loads(frame)
                    if ev.get("type") == "event":
                        handle(ev)
                        delay = 5
                    elif ev.get("type") == "error":
                        print("AIS error:", ev.get("error"))
        except asyncio.CancelledError:
            raise
        except Exception as e:
            print("AIS terputus:", type(e).__name__)   # jangan print URL (ada token)
        await asyncio.sleep(delay)
        delay = min(delay * 2, 300)