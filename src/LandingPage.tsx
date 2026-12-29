import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { Prefs } from "./prefs.ts";
import { TEXT, type Lang } from "./prefs.ts";

type LandingProps = {
    prefs: Prefs;
    onChangePrefs: (patch: Partial<Prefs>) => void;
    onStart: () => void;
};

type Chapter = {
    id: string;
    label: string;
    eyebrow: string;
    title: string;
    description: string;
    detail: string;
};

// Naskah landing page dipisah menurut bahasa agar cerita dan kredit data tetap konsisten.
const COPY: Record<Lang, {
    brand: string;
    viewSettings: string;
    chapters: Chapter[];
    start: string;
    scrollNext: string;
    scrollPrevious: string;
    scrollCredits: string;
    scrollNav: string;
    mapLabel: string;
    shipPopup: string;
    credits: string;
    mapCredit: string;
    airCredit: string;
    seaCredit: string;
    author: string;
}> = {
    id: {
        brand: "TRANSNAVIX — Atlas Udara & Laut",
        viewSettings: "Tampilan",
        chapters: [
            {
                id: "opening",
                label: "PETA YANG HIDUP",
                eyebrow: "SATU PETA UNTUK LANGIT DAN LAUT",
                title: "Satu dunia.\nDua jalur bergerak.",
                description: "TRANSNAVIX menyatukan perjalanan udara dan laut dalam satu tampilan peta global. Ikuti gerak pesawat, jelajahi marker kapal, lalu lanjutkan untuk memahami data dan jangkauan yang ditampilkan.",
                detail: "PETA LANGSUNG · JEJAK PERJALANAN · DETAIL KENDARAAN",
            },
            {
                id: "airspace",
                label: "RUANG UDARA",
                eyebrow: "PESAWAT · POSISI · JEJAK",
                title: "Ikuti jejak di atas garis awan.",
                description: "Di peta utama, periksa posisi, arah, dan jejak penerbangan yang tersedia. Buka detail pesawat untuk membaca informasi rute; cakupan bergantung pada penerimaan data OpenSky di tiap wilayah.",
                detail: "DATA PENERBANGAN DISEDIAKAN OLEH OPENSKY NETWORK",
            },
            {
                id: "open-water",
                label: "PERAIRAN",
                eyebrow: "KAPAL · AIS · LAUT LEPAS",
                title: "Laut luas, rute yang saling bertemu.",
                description: "Posisi kapal bergantung pada jangkauan penerimaan AIS, jadi tidak semua perairan menampilkan data yang sama. Marker pada landing page ini adalah contoh interaktif, bukan posisi AIS langsung.",
                detail: "DATA KAPAL DISEDIAKAN OLEH OPENWATERS",
            },
            {
                id: "launch",
                label: "SAATNYA MENJELAJAH",
                eyebrow: "SATU PETA · DUA DUNIA",
                title: "Siap melihat lebih jauh?",
                description: "Buka peta untuk menjelajahi wilayah, memilih marker, dan membaca detail perjalanan. Informasi yang tersedia dapat berbeda menurut sumber data dan jangkauan penerimaan di lokasi.",
                detail: "PESAWAT · KAPAL · PERGERAKAN GLOBAL",
            },
        ],
        start: "Buka peta langsung",
        scrollNext: "Gulir ke bawah untuk lanjut",
        scrollPrevious: "Gulir ke atas",
        scrollCredits: "Lihat kredit",
        scrollNav: "Navigasi cerita",
        mapLabel: "Peta dunia interaktif dengan marker pesawat dan kapal",
        shipPopup: "Marker demo interaktif — bukan posisi AIS langsung.",
        credits: "SUMBER DATA",
        mapCredit: "Peta",
        airCredit: "Pesawat",
        seaCredit: "Kapal",
        author: "Daren Axel Lie",
    },
    en: {
        brand: "TRANSNAVIX — Air & Sea Atlas",
        viewSettings: "Display",
        chapters: [
            {
                id: "opening",
                label: "A LIVING MAP",
                eyebrow: "ONE MAP FOR AIR AND SEA",
                title: "One world.\nTwo moving layers.",
                description: "TRANSNAVIX brings air and sea journeys together in one global map view. Follow the aircraft, explore vessel markers, and continue to learn what the map data covers.",
                detail: "LIVE MAP · MOVEMENT TRAILS · VEHICLE DETAILS",
            },
            {
                id: "airspace",
                label: "AIRSPACE",
                eyebrow: "AIRCRAFT · POSITION · TRAILS",
                title: "Follow the traces above the clouds.",
                description: "On the main map, inspect available aircraft positions, headings, and trails. Open an aircraft for route details; coverage depends on OpenSky data reception in each region.",
                detail: "FLIGHT DATA PROVIDED BY OPENSKY NETWORK",
            },
            {
                id: "open-water",
                label: "OPEN WATER",
                eyebrow: "VESSELS · AIS · OPEN OCEAN",
                title: "Wide horizons. Routes that meet.",
                description: "Vessel positions depend on AIS reception, so coverage varies across the oceans. The markers on this landing page are interactive examples, not live AIS positions.",
                detail: "VESSEL DATA PROVIDED BY OPENWATERS",
            },
            {
                id: "launch",
                label: "READY TO EXPLORE",
                eyebrow: "ONE MAP · TWO WORLDS",
                title: "Ready to look closer?",
                description: "Open the map to explore regions, select markers, and read journey details. Available information varies by data source and reception coverage.",
                detail: "AIRCRAFT · VESSELS · GLOBAL MOVEMENT",
            },
        ],
        start: "Enter the live map",
        scrollNext: "Scroll down to continue",
        scrollPrevious: "Scroll up",
        scrollCredits: "View credits",
        scrollNav: "Story navigation",
        mapLabel: "Interactive world map with aircraft and vessel markers",
        shipPopup: "Interactive demo marker—not a live AIS position.",
        credits: "DATA SOURCES",
        mapCredit: "Map",
        airCredit: "Aircraft",
        seaCredit: "Vessels",
        author: "Daren Axel Lie",
    },
};

// Marker kapal ini hanya contoh visual; posisi AIS langsung tersedia di peta utama.
const shipLocations = [
    { id: "atlantic", position: [32, -43] as L.LatLngExpression, label: { id: "Atlantik Utara", en: "North Atlantic" } },
    { id: "indian", position: [-20, 72] as L.LatLngExpression, label: { id: "Samudra Hindia", en: "Indian Ocean" } },
    { id: "pacific", position: [-23, -137] as L.LatLngExpression, label: { id: "Pasifik Selatan", en: "South Pacific" } },
];

// Ikon memakai ID SVG unik supaya beberapa pesawat bisa memakai gradien tanpa bentrok.
const planeIcon = (id: string, className = "landing-plane-marker", size = 52) => {
    const surfaceId = `plane-surface-${id}`;
    const shapeId = `plane-shape-${id}`;
    return L.divIcon({
        className,
        html: `<span class="landing-plane-glyph" style="--vehicle-surface:url(#${surfaceId})" aria-hidden="true"><svg viewBox="0 0 64 64"><defs><linearGradient id="${surfaceId}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b9f4ff"/><stop offset="1" stop-color="#159ed0"/></linearGradient><clipPath id="${shapeId}"><path d="M32 3 37 25 59 35 59 40 37 34 37 49 48 56 48 60 32 56 16 60 16 56 27 49 27 34 5 40 5 35 27 25Z"/></clipPath></defs><path class="vehicle-face" d="M32 3 37 25 59 35 59 40 37 34 37 49 48 56 48 60 32 56 16 60 16 56 27 49 27 34 5 40 5 35 27 25Z"/><g clip-path="url(#${shapeId})" class="vehicle-grid"><path d="M32 3v54M5 31h54M12 24h40M17 43h30M21 51h22M19 18l26 34M45 18 19 52"/></g><path class="vehicle-outline" d="M32 3 37 25 59 35 59 40 37 34 37 49 48 56 48 60 32 56 16 60 16 56 27 49 27 34 5 40 5 35 27 25Z"/></svg></span>`,
        iconSize: [size, size * 56 / 52],
        iconAnchor: [size / 2, size * 4.5 / 52],
    });
};

// Kapal dibuat sebagai SVG tersendiri agar lambungnya tetap terbaca di zoom global.
const shipIcon = (id: string) => {
    const bodyId = `ship-body-${id}`;
    return L.divIcon({
        className: "landing-ship-marker",
        html: `<span class="landing-ship-glyph" aria-hidden="true"><svg viewBox="0 0 120 72"><defs><clipPath id="${bodyId}"><path d="M8 47H105L116 40 105 57 99 62H17Z"/></clipPath></defs><path class="ship-body" d="M8 47H105L116 40 105 57 99 62H17Z"/><g clip-path="url(#${bodyId})" class="ship-grid"><path d="M14 51H108M19 56H102M27 48V62M47 48V62M67 48V62M87 48V62"/></g><path class="ship-detail" d="M10 46H27L34 44H42L53 30H60L66 20H82L91 29H96L104 43M15 50 103 47"/><path class="ship-cabin" d="M43 43 53 31H61L67 21H81L89 29H94L101 43Z"/><path class="ship-window" d="m48 41 5-7h8l-5 7zm15 0 5-7h8l-5 7zm15 0 5-7h8l-5 7z"/><path class="ship-mast" d="M65 21V8M56 14H75"/><path class="ship-outline" d="M8 47H105L116 40 105 57 99 62H17Z"/></svg></span>`,
        iconSize: [68, 42],
        iconAnchor: [34, 21],
    });
};

// Titik-titik kota ini dipakai untuk rute animasi dekoratif, bukan data penerbangan live.
const flightWaypoints: L.LatLngExpression[] = [
    [51.5074, -0.1278],
    [40.7128, -74.006],
    [25.2048, 55.2708],
    [1.3521, 103.8198],
    [35.6762, 139.6503],
    [-33.8688, 151.2093],
    [-23.5505, -46.6333],
    [48.8566, 2.3522],
    [30.0444, 31.2357],
    [-33.9249, 18.4241],
    [64.1466, -21.9426],
];

function randomWaypoint(excluding?: L.LatLng) {
    const candidates = flightWaypoints.filter(point =>
        !excluding || L.latLng(point).distanceTo(excluding) > 500000,
    );
    return L.latLng(candidates[Math.floor(Math.random() * candidates.length)]);
}

// Helper sudut menangani lintasan yang melewati garis tanggal tanpa memutar arah jauh.
const longitudeDelta = (from: number, to: number) => ((to - from + 540) % 360) - 180;
const bearingBetween = (from: L.LatLng, to: L.LatLng) =>
    Math.atan2(longitudeDelta(from.lng, to.lng), to.lat - from.lat) * 180 / Math.PI;
const normalizeAngle = (angle: number) => {
    const normalized = ((angle % 360) + 360) % 360;
    return normalized >= 180 ? normalized - 360 : normalized;
};
const angleDelta = (from: number, to: number) => normalizeAngle(to - from);
const smoothHeading = (from: number, to: number, elapsed: number, response: number) =>
    normalizeAngle(from + angleDelta(from, to) * (1 - Math.exp(-elapsed / response)));
const screenBearingBetween = (fromPoint: L.Point, toPoint: L.Point) =>
    Math.atan2(toPoint.x - fromPoint.x, fromPoint.y - toPoint.y) * 180 / Math.PI;
const followerCursorGap = 40;

function PlaneFollower() {
    const map = useMap();

    useEffect(() => {
        // Desktop mengikuti pointer; layar sentuh memakai rute acak karena tidak punya cursor.
        const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) return;

        let routeFrom = coarsePointer ? randomWaypoint() : L.latLng([42, -72]);
        let routeTo = coarsePointer ? randomWaypoint(routeFrom) : routeFrom;
        let routeDuration = 14000 + Math.random() * 18000;
        const marker = L.marker(routeFrom, {
            icon: planeIcon("primary"),
            interactive: false,
            keyboard: false,
            zIndexOffset: 1200,
        }).addTo(map);
        let glyph = marker.getElement()?.querySelector<HTMLElement>(".landing-plane-glyph") ?? null;
        let frameId = 0;
        let segmentStarted = performance.now();
        let lastFrameTime = segmentStarted;
        let pointerTarget: L.Point | null = null;
        let currentHeading = 0;
        let settled = !coarsePointer;

        const scheduleFrame = () => {
            // Hentikan animasi saat tab tidak terlihat supaya tidak membuang frame di latar belakang.
            if (!frameId && !document.hidden) {
                frameId = window.requestAnimationFrame(animateFollower);
            }
        };

        const onPointerMove = (event: PointerEvent) => {
            if (coarsePointer || reduceMotion || event.pointerType !== "mouse") return;
            const rect = map.getContainer().getBoundingClientRect();
            pointerTarget = L.point(
                event.clientX - rect.left,
                event.clientY - rect.top,
            );
            settled = false;
            scheduleFrame();
        };

        const animateFollower = (now: number) => {
            frameId = 0;
            if (document.hidden) return;

            const frameInterval = coarsePointer ? 1000 / 30 : 1000 / 60;
            if (now - lastFrameTime < frameInterval) {
                scheduleFrame();
                return;
            }

            if (coarsePointer) {
                // Pada ponsel, pesawat bergerak sendiri di antara waypoint yang berjauhan.
                const progress = Math.min(1, (now - segmentStarted) / routeDuration);
                const deltaLon = longitudeDelta(routeFrom.lng, routeTo.lng);
                const destination = L.latLng(
                    routeFrom.lat + (routeTo.lat - routeFrom.lat) * progress,
                    routeFrom.lng + deltaLon * progress,
                );
                if (progress === 1) {
                    routeFrom = routeTo;
                    routeTo = randomWaypoint(routeFrom);
                    routeDuration = 14000 + Math.random() * 18000;
                    segmentStarted = now;
                }
                const elapsed = Math.min(now - lastFrameTime, 64);
                marker.setLatLng(destination);
                currentHeading = smoothHeading(currentHeading, bearingBetween(routeFrom, routeTo), elapsed, 240);
                glyph ??= marker.getElement()?.querySelector<HTMLElement>(".landing-plane-glyph") ?? null;
                if (glyph) glyph.style.transform = `rotate(${currentHeading}deg)`;
            } else if (pointerTarget) {
                // Di desktop, pesawat mengejar cursor tetapi berhenti dengan jarak aman di depannya.
                const current = marker.getLatLng();
                const currentPoint = map.latLngToContainerPoint(current);
                const deltaX = pointerTarget.x - currentPoint.x;
                const deltaY = pointerTarget.y - currentPoint.y;
                const distance = Math.hypot(deltaX, deltaY);
                const elapsed = Math.min(now - lastFrameTime, 64);
                if (distance > 0.5) {
                    const targetHeading = screenBearingBetween(currentPoint, pointerTarget);
                    currentHeading = smoothHeading(currentHeading, targetHeading, elapsed, 180);
                    glyph ??= marker.getElement()?.querySelector<HTMLElement>(".landing-plane-glyph") ?? null;
                    if (glyph) glyph.style.transform = `rotate(${currentHeading}deg)`;
                }

                const distanceToGap = distance - followerCursorGap;
                if (distanceToGap > 1) {
                    const blend = 1 - Math.exp(-elapsed / 650);
                    // Leaflet membulatkan posisi marker ke piksel CSS, jadi pesawat berhenti sedikit sebelum jarak target.
                    const movement = Math.min(distanceToGap, Math.max(1, distanceToGap * blend));
                    const nextPoint = L.point(
                        currentPoint.x + deltaX / distance * movement,
                        currentPoint.y + deltaY / distance * movement,
                    );
                    marker.setLatLng(map.containerPointToLatLng(nextPoint));
                    settled = false;
                } else {
                    settled = true;
                }
            }

            lastFrameTime = now;
            if (coarsePointer || !settled) scheduleFrame();
        };

        const onVisibilityChange = () => {
            if (document.hidden && frameId) {
                window.cancelAnimationFrame(frameId);
                frameId = 0;
            } else if (coarsePointer || !settled) {
                scheduleFrame();
            }
        };

        window.addEventListener("pointermove", onPointerMove);
        document.addEventListener("visibilitychange", onVisibilityChange);
        if (coarsePointer) scheduleFrame();

        return () => {
            // Lepas listener dan marker agar tidak ada animasi tertinggal setelah komponen ditutup.
            window.removeEventListener("pointermove", onPointerMove);
            document.removeEventListener("visibilitychange", onVisibilityChange);
            if (frameId) window.cancelAnimationFrame(frameId);
            marker.remove();
        };
    }, [map]);

    return null;
}

function AmbientFlights() {
    const map = useMap();

    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        // Dua pesawat latar bergerak sendiri sebagai dekorasi, terpisah dari pesawat pengikut cursor.
        const now = performance.now();
        const flights = [0, 1].map(index => {
            const from = randomWaypoint();
            const marker = L.marker(from, {
                icon: planeIcon(`ambient-${index}`, "landing-plane-marker landing-plane-marker-fleet", 38),
                interactive: false,
                keyboard: false,
                zIndexOffset: 900 + index,
            }).addTo(map);
            return {
                from,
                to: randomWaypoint(from),
                duration: 14000 + Math.random() * 18000,
                started: now + index * 3500,
                heading: 0,
                marker,
                glyph: marker.getElement()?.querySelector<HTMLElement>(".landing-plane-glyph") ?? null,
            };
        });
        let frameId = 0;
        let previousFrame = 0;

        const animateFlights = (now: number) => {
            frameId = 0;
            if (document.hidden) return;
            if (previousFrame && now - previousFrame < 1000 / 30) {
                frameId = window.requestAnimationFrame(animateFlights);
                return;
            }
            const elapsed = previousFrame ? Math.min(now - previousFrame, 64) : 1000 / 30;
            previousFrame = now;
            flights.forEach(flight => {
                const progress = Math.max(0, Math.min(1, (now - flight.started) / flight.duration));
                const from = flight.from;
                const to = flight.to;
                const deltaLon = longitudeDelta(from.lng, to.lng);
                flight.marker.setLatLng([
                    from.lat + (to.lat - from.lat) * progress,
                    from.lng + deltaLon * progress,
                ]);
                const targetHeading = bearingBetween(from, to);
                flight.heading = smoothHeading(flight.heading, targetHeading, elapsed, 240);
                flight.glyph ??= flight.marker.getElement()?.querySelector<HTMLElement>(".landing-plane-glyph") ?? null;
                if (flight.glyph) flight.glyph.style.transform = `rotate(${flight.heading}deg)`;
                if (progress === 1) {
                    flight.from = flight.to;
                    flight.to = randomWaypoint(flight.from);
                    flight.duration = 14000 + Math.random() * 18000;
                    flight.started = now;
                }
            });
            frameId = window.requestAnimationFrame(animateFlights);
        };

        const onVisibilityChange = () => {
            if (document.hidden && frameId) {
                window.cancelAnimationFrame(frameId);
                frameId = 0;
            } else if (!document.hidden && !frameId) {
                previousFrame = 0;
                frameId = window.requestAnimationFrame(animateFlights);
            }
        };

        document.addEventListener("visibilitychange", onVisibilityChange);
        frameId = window.requestAnimationFrame(animateFlights);
        return () => {
            document.removeEventListener("visibilitychange", onVisibilityChange);
            window.cancelAnimationFrame(frameId);
            flights.forEach(flight => flight.marker.remove());
        };
    }, [map]);

    return null;
}

function OceanMarkers({ lang, popupText }: { lang: Lang; popupText: string }) {
    return (
        <>
            {/* Popup menegaskan bahwa marker laut di landing hanya demo interaktif. */}
            {shipLocations.map(ship => (
                <Marker
                    key={ship.id}
                    position={ship.position}
                    icon={shipIcon(ship.id)}
                    title={ship.label[lang]}
                    alt={ship.label[lang]}
                    bubblingMouseEvents={false}
                >
                    <Popup closeButton={false} autoPan={false}>
                        <strong>{ship.label[lang]}</strong>
                        <br />
                        {popupText}
                    </Popup>
                </Marker>
            ))}
        </>
    );
}

export default function LandingPage({ prefs, onChangePrefs, onStart }: LandingProps) {
    const [activeChapter, setActiveChapter] = useState(0);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [atScrollTop, setAtScrollTop] = useState(true);
    const [atScrollBottom, setAtScrollBottom] = useState(false);
    const storyPageRef = useRef<HTMLDivElement>(null);
    const settingsRef = useRef<HTMLDivElement>(null);
    const t = TEXT[prefs.lang];
    const copy = COPY[prefs.lang];

    useEffect(() => {
        // Tandai bab yang paling terlihat agar teks dan indikator navigasi mengikuti scroll.
        const root = storyPageRef.current;
        if (!root || !("IntersectionObserver" in window)) return;
        const sections = Array.from(root.querySelectorAll<HTMLElement>(".story-chapter"));
        const observer = new IntersectionObserver(entries => {
            const visible = entries
                .filter(entry => entry.isIntersecting)
                .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
            if (visible) setActiveChapter(Number((visible.target as HTMLElement).dataset.chapterIndex));
        }, { root, threshold: [0.35, 0.6, 0.8] });
        sections.forEach(section => observer.observe(section));
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        // Tombol panah disembunyikan saat pengguna sudah berada di ujung cerita.
        const root = storyPageRef.current;
        if (!root) return;
        const updateBounds = () => {
            const snapOffset = Number.parseFloat(window.getComputedStyle(root).scrollPaddingTop) || 0;
            setAtScrollTop(root.scrollTop <= snapOffset + 8);
            setAtScrollBottom(root.scrollTop + root.clientHeight >= root.scrollHeight - 8);
        };
        root.addEventListener("scroll", updateBounds, { passive: true });
        window.addEventListener("resize", updateBounds);
        updateBounds();
        return () => {
            root.removeEventListener("scroll", updateBounds);
            window.removeEventListener("resize", updateBounds);
        };
    }, []);

    useEffect(() => {
        if (!settingsOpen) return;
        // Pengaturan landing bisa ditutup dengan klik luar atau Escape.
        const closeOnOutsideClick = (event: PointerEvent) => {
            if (event.target instanceof Node && !settingsRef.current?.contains(event.target)) {
                setSettingsOpen(false);
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setSettingsOpen(false);
        };
        document.addEventListener("pointerdown", closeOnOutsideClick);
        window.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOnOutsideClick);
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [settingsOpen]);

    const scrollToChapter = (direction: -1 | 1) => {
        const root = storyPageRef.current;
        if (!root) return;
        // Panah maju di bab terakhir mengantar ke kredit, bukan mencari bab berikutnya.
        const lastChapterIndex = copy.chapters.length - 1;
        if (direction === 1 && activeChapter === lastChapterIndex) {
            root.scrollTo({ top: root.scrollHeight, behavior: "smooth" });
            return;
        }
        root.querySelector<HTMLElement>(`[data-chapter-index="${activeChapter + direction}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    return (
        <div ref={storyPageRef} className={`landing-story-page ${prefs.largeText ? "landing-large" : ""} ${prefs.colorblind ? "landing-colorblind" : ""}`}>
            {/* Peta latar sengaja tidak bisa digeser agar scroll tetap mengendalikan cerita. */}
            <div className={`landing-world-map chapter-${activeChapter}`} role="region" aria-label={copy.mapLabel}>
                <MapContainer
                    center={[18, 0]}
                    zoom={2}
                    minZoom={2}
                    maxZoom={2}
                    zoomControl={false}
                    scrollWheelZoom={false}
                    doubleClickZoom={false}
                    dragging={false}
                    touchZoom={false}
                    keyboard={false}
                    className="landing-leaflet map-dark"
                >
                    <TileLayer
                        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        updateWhenIdle={true}
                        updateWhenZooming={false}
                    />
                    <PlaneFollower />
                    <AmbientFlights />
                    <OceanMarkers lang={prefs.lang} popupText={copy.shipPopup} />
                </MapContainer>
                <div className="landing-map-grid" aria-hidden="true" />
                <div className="landing-map-vignette" aria-hidden="true" />
            </div>

            <header className="story-header">
                <a className="landing-brand" href="#opening" aria-label={copy.brand}>
                    <img className="story-brand-logo" src="/transnavi-x-logo.png" alt={copy.brand} />
                </a>
                <div ref={settingsRef} className="landing-settings-wrap">
                    <button
                        type="button"
                        className="landing-settings-button"
                        aria-expanded={settingsOpen}
                        aria-controls="landing-settings"
                        onClick={() => setSettingsOpen(value => !value)}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 7h16M4 17h16" />
                            <circle cx="9" cy="7" r="2" />
                            <circle cx="15" cy="17" r="2" />
                        </svg>
                        <span>{copy.viewSettings}</span>
                    </button>
                    {settingsOpen && (
                        <section id="landing-settings" className="landing-settings" aria-label={copy.viewSettings}>
                            <div className="landing-settings-heading"><span>{copy.viewSettings}</span></div>
                            <label className="landing-setting-row">
                                <span>{t.largeText}</span>
                                <input
                                    type="checkbox"
                                    className="landing-toggle"
                                    checked={prefs.largeText}
                                    onChange={event => onChangePrefs({ largeText: event.target.checked })}
                                />
                            </label>
                            <label className="landing-setting-row">
                                <span className="landing-setting-copy">
                                    <span>{t.colorblindMode}</span>
                                    <small id="landing-colorblind-description">{t.colorblindDescription}</small>
                                </span>
                                <input
                                    type="checkbox"
                                    className="landing-toggle"
                                    checked={prefs.colorblind}
                                    aria-describedby="landing-colorblind-description"
                                    onChange={event => onChangePrefs({ colorblind: event.target.checked })}
                                />
                            </label>
                            <div className="landing-language">
                                <span>{t.language}</span>
                                <div role="group" aria-label={t.language}>
                                    {(["id", "en"] as const).map(lang => (
                                        <button
                                            key={lang}
                                            type="button"
                                            aria-pressed={prefs.lang === lang}
                                            onClick={() => onChangePrefs({ lang })}
                                        >
                                            {lang.toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </section>
                    )}
                </div>
            </header>

            <main className="landing-story">
                {copy.chapters.map((chapter, index) => (
                    <article
                        key={chapter.id}
                        id={chapter.id}
                        data-chapter-index={index}
                        className={`story-chapter ${index % 2 ? "story-chapter-right" : ""} ${index === copy.chapters.length - 1 ? "story-chapter-launch" : ""} ${activeChapter === index ? "is-active" : ""}`}
                        aria-labelledby={`story-title-${chapter.id}`}
                    >
                        <div className="story-copy">
                            {index === 0 && (
                                <img className="story-opening-logo" src="/transnavi-x-logo.png" alt="TRANSNAVIX" />
                            )}
                            <p className="story-kicker">
                                <span className="story-kicker-dot" />
                                {chapter.label}
                            </p>
                            <p className="story-eyebrow">{chapter.eyebrow}</p>
                            {index === 0
                                ? <h1 id={`story-title-${chapter.id}`}>{chapter.title}</h1>
                                : <h2 id={`story-title-${chapter.id}`}>{chapter.title}</h2>}
                            <p className="story-description">{chapter.description}</p>
                            <p className="story-detail">{chapter.detail}</p>
                            {index === copy.chapters.length - 1 && (
                                <button type="button" className="landing-start-button" onClick={onStart}>
                                    <span>{copy.start}</span>
                                </button>
                            )}
                        </div>
                        {index === copy.chapters.length - 1 && (
                            <footer id="credits" className="story-footer" aria-label={copy.credits}>
                                <div className="story-creator">
                                    © {new Date().getFullYear()} {copy.author}
                                </div>
                                <div className="story-credits">
                                    <span>{copy.credits}</span>
                                    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                                        {copy.mapCredit} · © OpenStreetMap
                                    </a>
                                    <a href="https://opensky-network.org" target="_blank" rel="noreferrer">
                                        {copy.airCredit} · OpenSky Network
                                    </a>
                                    <a href="https://openwaters.io" target="_blank" rel="noreferrer">
                                        {copy.seaCredit} · OpenWaters
                                    </a>
                                </div>
                            </footer>
                        )}
                    </article>
                ))}
            </main>

            <nav className="story-scroll-cues" aria-label={copy.scrollNav}>
                {!atScrollTop && (
                    <button className="story-scroll-up" type="button" onClick={() => scrollToChapter(-1)} aria-label={copy.scrollPrevious}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>
                    </button>
                )}
                {!atScrollBottom && (
                    <button
                        className="story-scroll-down"
                        type="button"
                        onClick={() => scrollToChapter(1)}
                        aria-label={activeChapter === copy.chapters.length - 1 ? copy.scrollCredits : copy.scrollNext}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m6-6-6 6-6-6" /></svg>
                    </button>
                )}
            </nav>

        </div>
    );
}
