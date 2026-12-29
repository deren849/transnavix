import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, ZoomControl, useMap, useMapEvents, } from 'react-leaflet';
import type L from 'leaflet';
import type { Airport, Bounds, FlightRoute, LatLng, Plane, PlanePhoto, Ship } from './types.ts';
import InfoPanel from './InfoPanel.tsx';
import Controls from './Controls.tsx';
import LandingPage from './LandingPage.tsx';
import LegendPanel from './LegendPanel.tsx';
import KeyboardNav from './KeyboardNav.tsx';                          
import { isTyping } from './hooks.ts';                                
import { loadPrefs, savePrefs, TEXT, type Lang, type Prefs } from './prefs.ts';
import './tailwind.css';
import { useEffect, useCallback, useRef, useState } from 'react';


// Sel menyimpan identitas kendaraan aktif; HitItem menambah posisi layar untuk mendeteksi klik.
type Sel = { kind: "plane" | "ship"; id: string | number };
type HitItem = { kind: "plane" | "ship"; id: string | number; x: number; y: number }
// seq memastikan perintah menuju wilayah yang sama tetap dianggap sebagai perintah baru.
type FlyTarget = { lat: number; lon: number; zoom: number; seq: number };

class apiError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message)
        this.status = status;
    }
}

// Semua request JSON lewat sini supaya error API dan pembatalan request ditangani dengan cara yang sama.
async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
    const r = await fetch(url, { signal });
    if (!r.ok) {
        const detail  = ( await r.json().catch(() => ({}))).detail ?? r.statusText
        throw new apiError(r.status, detail)
    }
    return r.json();
}

const formatErr = (err: unknown, lang: Lang): string => {
    // Pesan batas kuota dibedakan menurut penyedia supaya pengguna tahu data mana yang terdampak.
    const t = TEXT[lang];
    if (err instanceof apiError && err.status === 429) {
        const detail = err.message.toLowerCase();
        if (detail.includes("openwaters")) return t.errorOpenWatersRateLimit;
        if (detail.includes("opensky")) return t.errorOpenSkyRateLimit;
        return t.errorRateLimit;
    }
    if (err instanceof TypeError) return t.errorNetwork;
    return err instanceof Error ? err.message : String(err);
};

function MapFlyer({ target }:  { target: FlyTarget | null }) {
    const map = useMap();
    useEffect(() => {
        if (!target) return;
        // Hormati pengaturan aksesibilitas perangkat yang meminta gerakan animasi dikurangi.
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) map.setView([target.lat, target.lon], target.zoom, { animate: false });
        else map.flyTo([target.lat, target.lon], target.zoom, { duration: 1.0 });
    }, [map, target])
    return null;
}


const PLANE_PATH_D =
    "M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z";
// Path terpisah membuat lambang kapal terlihat dari bentuk lambung dan kabinnya.
const SHIP_HULL_D =
    "M12 1C15 5 17 9 17 14V21Q17 22 16 22H8Q7 22 7 21V14C7 9 9 5 12 1Z";
const SHIP_CABIN_D =
    "M10.5 14h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z";
// Pakai kode bandara yang tersedia dan abaikan koordinat yang bukan angka.
const airportCode = (a: Airport) => a.iata ?? a.icao ?? "?";
const validCoord = (a: Airport | null | undefined): a is Airport =>
    Boolean(a && Number.isFinite(a.lat) && Number.isFinite(a.lon));
// Kadang sumber data mengirim MMSI yang sama lebih dari sekali; cukup simpan satu marker per kapal.
const uniqueShipsByMmsi = (items: Ship[]) =>
    [...new Map(items.map(ship => [String(ship.mmsi), ship])).values()];

// pertahankan kendaraan terpilih walau tidak ada di data terbaru
const keepSelected = <T,>(next: T[], prev: T[], isSel: (x: T) => boolean): T[] =>
    next.some(isSel) ? next : [...next, ...prev.filter(isSel)];

function BoundsWatcher({ onChange }: { onChange: (b: Bounds) => void }) {
    const map = useMap();
    const timer = useRef<number | undefined>(undefined);
    const update = useCallback(() => {
        const b = map.getBounds();
        onChange({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
    }, [map, onChange]);

    // Tunggu sebentar setelah zoom atau geser selesai, baru perbarui area data.
    useMapEvents({
        moveend: () => {
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(update, 200);
        },
    });
    useEffect(() => {
        update();
        return () => window.clearTimeout(timer.current);
    }, [update]);
    return null;
}

function CanvasVehiclesLayer({ planes, ships, sel, onSelect, onDeselect, globalMode, dark, colorblind }: {
    planes: Plane[];
    ships: Ship[];
    sel: Sel | null;
    onSelect: (s: Sel) => void;
    onDeselect: () => void;
    globalMode: boolean;
    dark: boolean;
    colorblind: boolean;
}) {
    const map = useMap();
    // Ref menjaga data terbaru tetap terbaca oleh callback peta tanpa perlu memasang ulang listener.
    const dataRef = useRef({ planes, ships, sel, onSelect, onDeselect, globalMode, dark, colorblind });
    dataRef.current = { planes, ships, sel, onSelect, onDeselect, globalMode, dark, colorblind };
    const drawRef = useRef<() => void>(() => {});

    useEffect(() => {
        const container = map.getContainer();
        // Kendaraan digambar di canvas supaya ratusan icon tidak menjadi elemen DOM terpisah.
        const canvas = document.createElement("canvas");
        canvas.style.position = "absolute";
        canvas.style.inset = "0";
        canvas.style.pointerEvents = "none";
        canvas.style.zIndex = "450";
        container.appendChild(canvas);

        const ctx = canvas.getContext("2d");
        // Bentuk icon dipakai ulang lewat Path2D agar proses menggambar lebih ringan.
        const planePath = new Path2D(PLANE_PATH_D);
        const shipHull = new Path2D(SHIP_HULL_D);
        const shipCabin = new Path2D(SHIP_CABIN_D);

        const drawColorblindHalo = (kind: "plane" | "ship", x: number, y: number, radius: number) => {
            if (!ctx) return;
            ctx.save();
            ctx.beginPath();
            // Bentuk lingkaran untuk pesawat dan kotak untuk kapal memberi petunjuk selain warna.
            if (kind === "plane") {
                ctx.arc(x, y, radius, 0, Math.PI * 2);
            } else {
                ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
            }
            ctx.strokeStyle = "#111827";
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
        };

        let hits: HitItem[] = [];
        let rafId: number | null = null;

        // Menggambar satu kendaraan, sekaligus mencatat posisi untuk deteksi klik.
        const drawOne = (
            kind: "plane" | "ship",
            id: string | number,
            lat: number,
            lon: number,
            deg: number,
            selected: boolean,
            sizeX: number,
            sizeY: number,
        ) => {
            if (!ctx) return;
            const pt = map.latLngToContainerPoint([lat, lon]);
            if (pt.x < -30 || pt.y < -30 || pt.x > sizeX + 30 || pt.y > sizeY + 30) return;

            const { globalMode: isGlob, dark: isDark, colorblind: isCb } = dataRef.current;
            const planeFill = isCb ? "#FFE66D" : (isDark ? "#38bdf8" : "#0284c7");
            const shipFill = isCb ? "#E69F00" : (isDark ? "#34d399" : "#059669");
            const selFill = isCb ? "#E69F00" : "#f59e0b";

            // Saat zoom jauh, kotak kecil lebih ringan digambar daripada ikon pesawat lengkap.
            if (isGlob && kind === "plane" && !selected) {
                const sz = isCb || isDark ? 5 : 4;
                ctx.fillStyle = planeFill;
                ctx.fillRect(pt.x - sz / 2, pt.y - sz / 2, sz, sz);
                if (isCb || isDark) {
                    ctx.strokeStyle = "#0f172a";
                    ctx.lineWidth = 0.8;
                    ctx.strokeRect(pt.x - sz / 2, pt.y - sz / 2, sz, sz);
            }
            hits.push({ kind, id, x: pt.x, y: pt.y });
            return;
        }

        const isPlane = kind === "plane";
        if (isCb && !(isGlob && isPlane)) {
            drawColorblindHalo(kind, pt.x, pt.y, selected ? 18 : isPlane ? 15 : 13);
        } else if (selected && !isCb) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 17, 0, Math.PI * 2);
                ctx.strokeStyle = isDark ? "#ffffff" : "#0f172a";
                ctx.lineWidth = 2.5;
                ctx.stroke();
                ctx.restore();
            }

            const scale = ((isPlane ? 24 : 22) * (selected ? 1.2 : 1)) / 24;
            ctx.save();
            ctx.translate(pt.x, pt.y);
            ctx.rotate((deg * Math.PI) / 180);
            ctx.scale(scale, scale);
            ctx.translate(-12, -12);

            ctx.fillStyle = selected ? selFill : isPlane ? planeFill : shipFill;
            ctx.strokeStyle = isCb || selected || isDark ? "#0f172a" : "#ffffff";
            ctx.lineWidth = selected ? 1.8 : (isCb ? 1.8 : 1.2);
            ctx.lineJoin = "round";

            if (isPlane) {
                ctx.fill(planePath);
                ctx.stroke(planePath);
            } else {
                ctx.fill(shipHull);
                ctx.stroke(shipHull);
                ctx.fillStyle = "rgba(255,255,255,0.9)";
                ctx.fill(shipCabin);
            }
            ctx.restore();
            hits.push({ kind, id, x: pt.x, y: pt.y });
    };

        const draw = () => {
            if (!ctx) return;
            const size = map.getSize();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            // Ukuran ditambah DPR agar icon tetap tajam pada layar retina/zoom perangkat.
            const targetW = Math.round(size.x * dpr);
            const targetH = Math.round(size.y * dpr);
            if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
                canvas.style.width = `${size.x}px`;
                canvas.style.height = `${size.y}px`;
            }

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, size.x, size.y);
            hits = [];

            const { planes: pl, ships: sh, sel: currentSel } = dataRef.current;
            let selectedShip: Ship | undefined;
            let selectedPlane: Plane | undefined;

            // Kendaraan nonaktif digambar dulu, lalu pilihan aktif digambar terakhir agar menonjol.
            for (const s of sh) {
                if (currentSel?.kind === "ship" && currentSel.id === s.mmsi) {
                    selectedShip = s;
                    continue;
                }
                drawOne("ship", s.mmsi, s.lat, s.lon, s.heading ?? s.cog ?? 0, false, size.x, size.y);
            }
            for (const p of pl) {
                if (currentSel?.kind === "plane" && currentSel.id === p.id) {
                    selectedPlane = p;
                    continue;
                }
                drawOne("plane", p.id, p.lat, p.lon, p.heading ?? 0, false, size.x, size.y);
            }
            if (selectedShip) {
                drawOne("ship", selectedShip.mmsi, selectedShip.lat, selectedShip.lon, selectedShip.heading ?? selectedShip.cog ?? 0, true, size.x, size.y);
            }
            if (selectedPlane) {
                drawOne("plane", selectedPlane.id, selectedPlane.lat, selectedPlane.lon, selectedPlane.heading ?? 0, true, size.x, size.y);
            }
        };

        const scheduleDraw = () => {
            if (rafId !== null) return;
            // Batasi render saat peta bergerak agar tidak menggambar setiap frame yang tidak perlu.
            rafId = requestAnimationFrame(() => {
                rafId = null;
                draw();
            });
        };

        const findHit = (x: number, y: number): HitItem | null => {
            const coarse = window.matchMedia("(pointer: coarse)").matches;
            // Area sentuh dibuat lebih besar di ponsel supaya marker kecil tetap mudah dipilih.
            const radius = dataRef.current.globalMode ? (coarse ? 16 : 8) : (coarse ? 24 : 14);
            const r2 = radius * radius;
            for (let i = hits.length - 1; i >= 0; i--) {
                const h = hits[i];
                const dx = h.x - x;
                const dy = h.y - y;
                if (dx * dx + dy * dy <= r2) return h;
            }
            return null;
        };

        const onZoomStart = () => {
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            // Posisi canvas belum cocok selama animasi zoom; gambar ulang setelah zoom selesai.
            canvas.style.opacity = "0";
        };
        const onZoomEnd = () => {
            canvas.style.opacity = "1";
            draw();
        };
        const onClick = (e: L.LeafletMouseEvent) => {
            const hit = findHit(e.containerPoint.x, e.containerPoint.y);
            if (hit) dataRef.current.onSelect({ kind: hit.kind, id: hit.id });
            // Tap atau klik peta yang kosong membatalkan pilihan yang sedang terbuka.
            else if (dataRef.current.sel) dataRef.current.onDeselect();
        };
        const onMouseMove = (e: L.LeafletMouseEvent) => {
            container.style.cursor = findHit(e.containerPoint.x, e.containerPoint.y) ? "pointer" : "";
        };

        drawRef.current = draw;
        draw();

        map.on("move", scheduleDraw);
        map.on("zoomstart", onZoomStart);
        map.on("zoomend viewreset resize", onZoomEnd);
        map.on("click", onClick);
        map.on("mousemove", onMouseMove);

        return () => {
            if (rafId !== null) cancelAnimationFrame(rafId);
            // Bersihkan listener dan canvas saat layer peta dilepas.
            map.off("move", scheduleDraw);
            map.off("zoomstart", onZoomStart);
            map.off("zoomend viewreset resize", onZoomEnd);
            map.off("click", onClick);
            map.off("mousemove", onMouseMove);
            container.style.cursor = "";
            canvas.remove();
        };
    }, [map]);

    useEffect(() => {
        // Data atau preferensi berubah, jadi gambar ulang marker tanpa memasang ulang listener peta.
        drawRef.current();
    }, [planes, ships, sel, globalMode, dark, colorblind]);

    return null;
}

export default function App() {
    // Area peta dan data kendaraan untuk menampilkan posisi terbaru yang terlihat pengguna.
    const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
    const [started, setStarted] = useState(false);
    const [legendOpen, setLegendOpen] = useState(false);
    const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
    const [bounds, setBounds] = useState<Bounds | null>(null);
    const [planes, setPlanes] = useState<Plane[]>([]);
    const [ships, setShips] = useState<Ship[]>([]);
    const [planeErr, setPlaneErr] = useState<unknown>(null);
    const [shipErr, setShipErr] = useState<unknown>(null);
    const [tick, setTick] = useState(0);

    // Preferensi disimpan agar pilihan tema dan aksesibilitas tetap ada saat web dibuka lagi.
    useEffect(() => {
        savePrefs(prefs);
    }, [prefs]);

    useEffect(() => {
        document.documentElement.lang = prefs.lang;
    }, [prefs.lang]);

    const t = TEXT[prefs.lang];
    const error = planeErr
        ? formatErr(planeErr, prefs.lang)
        : shipErr
            ? formatErr(shipErr, prefs.lang)
            : null;

    // Data berikut hanya diambil untuk kendaraan yang dipilih, bukan untuk semua marker di peta.
    const [sel, setSel] = useState<Sel | null>(null);
    const selRef = useRef<Sel | null>(null);
    selRef.current = sel;


    const [detail, setDetail] = useState<Record<string, any> | null>(null);
    const [track, setTrack] = useState<LatLng[]>([]);
    const [trackSource, setTrackSource] = useState<string | null>(null)

    const [photo, setPhoto] = useState<PlanePhoto | null>(null);
    const [photoLoading, setPhotoLoading] = useState(false);

    const [route, setRoute] = useState<FlightRoute | null>(null);
    const [routeLoading, setRouteLoading] = useState(false);

    const selectedPlane = sel?.kind === "plane"
        ? planes.find(p => p.id === sel.id) ?? undefined
        : undefined;
    const selectedShip = sel?.kind === "ship"
        ? ships.find(s => s.mmsi === sel.id) ?? undefined
        : undefined;
    const selectedCallsign = selectedPlane?.callsign ?? null;
    // Tick bertambah saat posisi pesawat diperbarui agar jejak pilihan ikut disegarkan.
    const trackRefreshKey = sel?.kind === "plane" ? tick : null;

    // Kalau area terlihat sangat luas, pesawat memakai endpoint global dan kapal tidak diminta.
    const isGlobal = bounds
        ? (bounds.north - bounds.south) * (bounds.east - bounds.west) > 100
        : false;
    const queryKey = !bounds
        ? null
        : isGlobal
            ? "global"
            : `south=${bounds.south}&west=${bounds.west}&north=${bounds.north}&east=${bounds.east}`;

    // Tiap perubahan area membatalkan request lama agar respons viewport sebelumnya tidak menimpa yang baru.
    // Data pesawat diperbarui lebih sering di area dekat daripada saat memakai tampilan global.
    useEffect(() => {
        if (!queryKey || !prefs.showPlanes) {
            if (!prefs.showPlanes) {
                setPlanes([])
                setPlaneErr(null)
            }
            return
        }
        let activeCtrl: AbortController | null = null;

        const load = async () => {
            activeCtrl?.abort();
            const ctrl = new AbortController();
            activeCtrl = ctrl;
            const url = queryKey === "global" ? "/api/planes/global" : `/api/planes?${queryKey}`;
            try {
                const data = await getJson<Plane[]>(url, ctrl.signal);
                if (ctrl.signal.aborted) return;
                const current = selRef.current;
                setPlanes(prev => current?.kind === "plane"
                    ? keepSelected(data, prev, p => p.id === current.id)
                    : data);
                setPlaneErr(null);
                setTick(tk => tk + 1);
            } catch (e) {
                if (!ctrl.signal.aborted) setPlaneErr(e);
            }
        };
        const intervalMs = queryKey === "global" ? 120000 : 30000;
        load();
        const intervalId = window.setInterval(load, intervalMs);
        return () => {
            if (intervalId !== undefined) window.clearInterval(intervalId);
            activeCtrl?.abort();
        };
    }, [queryKey, prefs.showPlanes]);

    // Daftar kapal hanya diminta untuk area lokal; di zoom global API kapal tidak dipanggil.
    useEffect(() => {
        if (!queryKey || !prefs.showShips) {
            if (!prefs.showShips) {
                setShips([]);
                setShipErr(null);
            }
            return;
        }
        if (queryKey === "global") {
            const current = selRef.current;
            // Kapal hanya dipertahankan jika memang sedang dipilih; daftar kapal global tidak diminta.
            setShips(prev =>
                current?.kind === "ship" ? prev.filter(s => s.mmsi === current.id) : []
            );
            setShipErr(null);
            return;
        }
        let activeCtrl: AbortController | null = null;

        const load = async () => {
            activeCtrl?.abort();
            const ctrl = new AbortController();
            activeCtrl = ctrl;
            try {
                const data = await getJson<Ship[]>(`/api/ships?${queryKey}`, ctrl.signal);
                if (ctrl.signal.aborted) return;
                const current = selRef.current;
                setShips(prev => current?.kind === "ship"
                    ? keepSelected(uniqueShipsByMmsi(data), prev, s => s.mmsi === current.id)
                    : uniqueShipsByMmsi(data));
                setShipErr(null);
            } catch (e) {
                if (!ctrl.signal.aborted) setShipErr(e);
            }
        };
        // Tunggu peta tenang sebentar dan polling lebih jarang agar tidak membanjiri API kapal.
        const initialLoadId = window.setTimeout(load, 500);
        const intervalId = window.setInterval(load, 120000);
        return () => {
            window.clearTimeout(initialLoadId);
            if (intervalId !== undefined) window.clearInterval(intervalId);
            activeCtrl?.abort();
        };
    }, [queryKey, prefs.showShips]);

    // Ambil jejak untuk satu kendaraan aktif dan batalkan kalau pengguna memilih kendaraan lain.
    useEffect(() => {
        if (!sel) return;
        const ctrl = new AbortController();
        const base = sel.kind === "plane" ? `/api/planes/${sel.id}` : `/api/ships/${sel.id}`;
        // Jejak diminta hanya untuk pilihan aktif, bukan untuk setiap marker yang sedang terlihat.
        getJson<{ points: LatLng[]; source?: string }>(`${base}/track`, ctrl.signal)
            .then((d) => {
                if (!ctrl.signal.aborted) {
                    setTrack(d.points);
                    setTrackSource(d.source ?? null)
                }
            })
            .catch(() => {
                if (!ctrl.signal.aborted) {
                    setTrack([])
                    setTrackSource(null);
                }
            })
        return () => ctrl.abort();
    }, [sel, trackRefreshKey]);

    // Rute bandara berasal dari callsign pesawat, jadi tidak perlu dicari untuk kapal.
    useEffect(() => {
        if (sel?.kind !== "plane" || !selectedCallsign) {
            setRoute(null);
            setRouteLoading(false);
            return;
        }
        const ctrl = new AbortController();
        setRouteLoading(true);
        getJson<{ route: FlightRoute | null }>(
            `/api/routes/${encodeURIComponent(selectedCallsign)}`,
            ctrl.signal,
        )
            .then((d) => {
                if (!ctrl.signal.aborted) setRoute(d.route);
            })
            .catch(() => {
                if (!ctrl.signal.aborted) setRoute(null);
            })
            .finally(() => {
                if (!ctrl.signal.aborted) setRouteLoading(false);
            });
        return () => ctrl.abort();
        }, [sel?.kind, sel?.id, selectedCallsign]);


    // Detail kapal dimuat setelah dipilih agar daftar marker tetap ringan.
    useEffect(() => {
        if (sel?.kind !== "ship") return;
        const ctrl = new AbortController();
        getJson<Record<string, any>>(`/api/ships/${sel.id}`, ctrl.signal)
            .then((d) => {
                if (!ctrl.signal.aborted) setDetail(d);
            })
            .catch(() => {});
        return () => ctrl.abort();
    }, [sel]);

    // Foto pesawat juga diminta hanya untuk pilihan aktif; request lama batal saat pilihan berubah.
    useEffect(() => {
        if (sel?.kind !== "plane") return;
        const ctrl = new AbortController();
        setPhotoLoading(true);
        getJson<{ photo: PlanePhoto | null }> (`/api/planes/${sel.id}/photo`, ctrl.signal) 
            .then((d) => {
                if (!ctrl.signal.aborted) setPhoto(d.photo);
            })
            .catch(() => {
                if (!ctrl.signal.aborted) setPhoto(null);
            })
            .finally(() => {
                if (!ctrl.signal.aborted) setPhotoLoading(false);    
            });
        return () => ctrl.abort();
    }, [sel]);

    const select = useCallback((s: Sel) => {
        if (selRef.current?.kind === s.kind && selRef.current?.id === s.id) return;
        // Pilihan baru mendapat panel dan data detail baru, jadi bersihkan hasil pilihan sebelumnya.
        setSel(s);
        setTrack([]);
        setTrackSource(null);
        setDetail(null);
        setPhoto(null);
        setRoute(null);
        setPhotoLoading(false);
        setRouteLoading(false);
        if (window.innerWidth < 1024) setLegendOpen(false);
        if (isGlobal && s.kind === "plane") setShips([]);
    }, [isGlobal]);

    const closePanel = useCallback(() => {
        // Tutup panel sekaligus bersihkan detail dan garis rute yang terkait dengan pilihan tadi.
        setSel(null);
        setTrack([]);
        setTrackSource(null);
        setDetail(null);
        setPhoto(null);
        setRoute(null);
        setPhotoLoading(false);
        setRouteLoading(false);
        if (isGlobal) setShips([]);
    }, [isGlobal]);

    useEffect(() => {
        if (!started) return;
        // Pintasan peta tidak mengambil alih tombol saat pengguna sedang mengetik.
        const onKey = (e: KeyboardEvent) => {
            if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === "Escape") {
                if (legendOpen) setLegendOpen(false);
                else if (selRef.current) closePanel();
            } else if (e.key.toLocaleLowerCase() === "h") {
                // H adalah pintasan untuk membuka atau menutup panduan peta.
                setLegendOpen(v => !v)
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [started, legendOpen, closePanel])

    const handleTogglePlanes = useCallback(() => {
        // Kalau layer yang dimatikan sedang dipilih, tutup panelnya juga.
        if (prefs.showPlanes && selRef.current?.kind === "plane") closePanel();
        setPrefs(p => ({ ...p, showPlanes: !p.showPlanes }));
    }, [prefs.showPlanes, closePanel]);

    const handleToggleShips = useCallback(() => {
        // Hindari panel kapal tertinggal setelah layer kapal disembunyikan.
        if (prefs.showShips && selRef.current?.kind === "ship") closePanel();
        setPrefs(p => ({ ...p, showShips: !p.showShips }));
    }, [prefs.showShips, closePanel]);

    const handlePickRegion = useCallback((r: { lat: number; lon: number; zoom: number }) => {
        // Nomor urut membuat pilihan wilayah yang sama bisa memicu animasi terbang lagi.
        setFlyTarget(prev => ({ lat: r.lat, lon: r.lon, zoom: r.zoom, seq: (prev?.seq ?? 0) + 1 }));
    }, []);


    // Titik dan garis bandara hanya dibuat kalau rute punya koordinat yang valid.
    const origin = selectedPlane && validCoord(route?.origin) ? route!.origin : null;
    const destination = selectedPlane && validCoord(route?.destination) ? route!.destination : null;
    const originAnchor: LatLng | null = track.length > 0
        ? track[0]
        : selectedPlane ? [selectedPlane.lat, selectedPlane.lon] : null;

    // Warna rute mengikuti tema dan jenis data, sekaligus sejalan dengan pola di panel legenda.
    const originLineColor = prefs.colorblind
        ? (prefs.dark ? "#56B4E9" : "#0072B2")
        : (prefs.dark ? "#60a5fa" : "#2563eb");
    const trackLineColor = sel?.kind === "plane"
        ? (prefs.colorblind ? (prefs.dark ? "#F0E442" : "#E69F00") : (prefs.dark ? "#fbbf24" : "#d97706"))
        : (prefs.colorblind ? "#CC79A7" : (prefs.dark ? "#34d399" : "#059669"));
    const destLineColor = prefs.colorblind
        ? "#D55E00"
        : (prefs.dark ? "#f87171" : "#dc2626");
    // Status ini dipakai untuk menata panel jumlah data agar tidak menutupi panel detail di ponsel.
    const panelOpen = Boolean(selectedPlane || selectedShip);

    // Sebelum masuk peta, pengguna masih bisa mengubah bahasa dan preferensi di landing page.
    if (!started) {
        return (
            <LandingPage
                prefs={prefs}
                onChangePrefs={patch => setPrefs(current => ({ ...current, ...patch }))}
                onStart={() => {
                    // Mulai peta dengan kedua layer aktif, meski sebelumnya pengguna mematikannya.
                    setPrefs(current => ({ ...current, showPlanes: true, showShips: true }));
                    setStarted(true);
                }}
            />
        );
    }

    return (
        <div
            className={`relative h-full w-full ${prefs.dark ? "app-dark map-dark" : ""} ${prefs.colorblind ? "map-cb" : ""} ${prefs.largeText ? "app-large" : ""}`}
        >
            {/* Peta utama; layer kendaraan digambar terpisah di canvas agar jumlah marker besar tetap ringan. */}
            <MapContainer
                center={[-6.2, 106.8]}
                zoom={8}
                minZoom={2}
                zoomControl={false}
                className="h-full w-full"
            >
                
                <TileLayer
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | <a href="https://openwaters.io/ais/">Open Waters AIS</a> | <a href="https://opensky-network.org">OpenSky Network</a>'
                    updateWhenIdle={true}
                    updateWhenZooming={false}
                    keepBuffer={4}
                />
                <ZoomControl position="bottomright" />
                <BoundsWatcher onChange={setBounds} />
                <MapFlyer target={flyTarget} />
                <KeyboardNav />

                {/* Garis dan penanda bandara hanya muncul untuk detail pesawat yang sedang dipilih. */}
                {origin && originAnchor && (
                    <Polyline
                        positions={[[origin.lat, origin.lon], originAnchor]}
                        pathOptions={{ color: originLineColor, weight: 2.5, dashArray: "2 6", opacity: 0.8 }}
                    />
                )}

                {/* Track kapal memakai pola putus-titik saat mode akses warna aktif. */}
                {panelOpen && track.length > 1 && (
                    <Polyline
                        positions={track}
                        pathOptions={{
                            color: trackLineColor,
                            weight: 3.5,
                            dashArray: prefs.colorblind && sel?.kind === "ship" ? "10 5 2 5" : undefined,
                        }}
                    />
                )}

                {selectedPlane && destination && (
                    <Polyline
                        positions={[[selectedPlane.lat, selectedPlane.lon], [destination.lat, destination.lon]]}
                        pathOptions={{ color: destLineColor, weight: 2.5, dashArray: "8 8", opacity: 0.95 }}
                    />
                )}

                {origin && (
                    <CircleMarker
                        center={[origin.lat, origin.lon]}
                        radius={6}
                        pathOptions={{ color: "#ffffff", weight: 2, fillColor: originLineColor, fillOpacity: 1 }}
                    >
                        <Tooltip direction="top" permanent offset={[0, -6]}>
                            <span className="text-xs font-semibold">{t.origin}: {airportCode(origin)}</span>
                        </Tooltip>
                    </CircleMarker>
                )}
                {destination && (
                    <CircleMarker
                        center={[destination.lat, destination.lon]}
                        radius={6}
                        pathOptions={{ color: "#ffffff", weight: 2, fillColor: destLineColor, fillOpacity: 1 }}
                    >
                        <Tooltip direction="top" permanent offset={[0, -6]}>
                            <span className="text-xs font-semibold">{t.destination}: {airportCode(destination)}</span>
                        </Tooltip>
                    </CircleMarker>
                )}

                <CanvasVehiclesLayer
                    planes={planes}
                    ships={ships}
                    sel={sel}
                    onSelect={select}
                    onDeselect={closePanel}
                    globalMode={isGlobal}
                    dark={prefs.dark}
                    colorblind={prefs.colorblind}
                />
            </MapContainer>

            {/* Kontrol peta berada di atas Leaflet supaya tetap mudah dipakai di desktop maupun ponsel. */}
            <Controls
                prefs={prefs}
                onChangePrefs={patch => setPrefs(p => ({ ...p, ...patch }))}
                onTogglePlanes={handleTogglePlanes}
                onToggleShips={handleToggleShips}
                onPickRegion={handlePickRegion}
            />

            {/* Error provider ditampilkan di atas peta tanpa menghilangkan marker yang sudah ada. */}
            {error && (
                <div
                    role="alert"
                    aria-live="assertive"
                    className={`absolute left-3 right-3 top-[calc(3.75rem+env(safe-area-inset-top))] z-[1050] rounded-xl border px-3.5 py-2 text-center text-sm font-medium shadow-lg backdrop-blur-md lg:bottom-[calc(1rem+env(safe-area-inset-bottom))] lg:left-1/2 lg:right-auto lg:top-auto lg:max-w-md lg:-translate-x-1/2 ${prefs.colorblind ? "border-[#F0E442] bg-[#102A43] text-[#FFE66D]" : "border-red-400/40 bg-linear-to-r from-red-600 to-rose-700 text-white"}`}
                >
                    <span aria-hidden="true">⚠ </span>{error}
                </div>
            )}

            <div
                aria-live="polite"
                className={`absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] left-[calc(1rem+env(safe-area-inset-left))] z-[1000] items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm shadow-lg backdrop-blur-md ${prefs.colorblind ? "border-[#F0E442] bg-[#102A43] text-[#FFE66D]" : prefs.dark ? "border-slate-700/80 bg-linear-to-r from-slate-900/95 to-sky-950/90 text-slate-100" : "border-white/80 bg-linear-to-r from-white/95 to-sky-50/90 text-slate-800 ring-1 ring-slate-200/80"} ${panelOpen ? "hidden lg:flex" : "flex"}`}
            >
                <span className="font-medium">
                    {/* Angka menampilkan jumlah data yang dimuat untuk area saat ini, bukan total dunia. */}
                    {!prefs.showPlanes && !prefs.showShips
                        ? `${t.planesHidden} · ${t.ships}: OFF`
                        : isGlobal
                            ? `✈ ${prefs.showPlanes ? planes.length : "OFF"} (${t.globalHint})`
                            : `✈ ${prefs.showPlanes ? planes.length : "OFF"} · 🚢 ${prefs.showShips ? ships.length : "OFF"}`}
                </span>
                <button
                    type="button"
                    aria-expanded={legendOpen}
                    onClick={() => setLegendOpen(v => !v)}
                    className={`ui-hover min-h-7 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-all hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-sky-500 ${prefs.colorblind ? "border-[#F0E442] bg-[#102A43] text-[#FFE66D] hover:bg-[#183B56]" : legendOpen ? "border-sky-500/50 bg-linear-to-r from-sky-600 to-indigo-600 text-white shadow-sm" : prefs.dark ? "border-slate-600 bg-slate-800/90 hover:bg-slate-700" : "border-slate-300/90 bg-white/90 hover:border-sky-300 hover:bg-sky-50"}`}
                >
                    ? {t.guide}
                </button>
            </div>

            <LegendPanel
                open={legendOpen}
                prefs={prefs}
                onClose={() => setLegendOpen(false)}
            />

            {/* Panel detail hanya dirender saat ada pesawat atau kapal yang dipilih. */}
            <InfoPanel
                plane={selectedPlane}
                ship={selectedShip}
                detail={detail}
                photo={photo}
                photoLoading={photoLoading}
                route={route}
                routeLoading={routeLoading}
                trackSource={trackSource}
                lang={prefs.lang}
                dark={prefs.dark}
                colorblind={prefs.colorblind}
                onClose={closePanel}
            />
        </div>
    );
}