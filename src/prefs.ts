export type Lang = 'id' | 'en'

export type Prefs = {
    showPlanes: boolean;
    showShips: boolean;
    dark: boolean;
    colorblind: boolean;
    largeText: boolean;
    lang: Lang;
}

export type Region = {
    id: string;
    label: Record<Lang, string>;
    lat: number;
    lon: number;
    zoom: number;
};

const STORAGE_KEY = "tracker_prefs_v1";

// Mulai dari nilai aman, lalu timpa hanya preferensi tersimpan yang tipenya masih sesuai.
export function loadPrefs(): Prefs {
    const autoLang: Lang = 
    typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("id")
        ? "id"
        : "en"
    const base: Prefs = {
        showPlanes: true,
        showShips: true,
        dark: false,
        colorblind: false,
        largeText: false,
        lang: autoLang,
    };
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return base;
        const p = JSON.parse(raw);
        return {
            showPlanes: typeof p.showPlanes === "boolean" ? p.showPlanes : base.showPlanes,
            showShips: typeof p.showShips === "boolean" ? p.showShips : base.showShips,
            dark: typeof p.dark === "boolean" ? p.dark : base.dark,
            colorblind: typeof p.colorblind === "boolean" ? p.colorblind : base.colorblind,
            largeText: typeof p.largeText === "boolean" ? p.largeText : base.largeText,
            lang: p.lang === "id" || p.lang === "en" ? p.lang : base.lang,
        };
    } catch {
        // Kalau data tersimpan rusak, pakai nilai awal saja.
        return base;
    }
}

// Preferensi terbaru disimpan supaya bisa dipulihkan saat aplikasi dibuka kembali.
export function savePrefs(prefs: Prefs) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
    }
}

// Pintasan wilayah untuk lokasi yang sering dicari; pencarian lainnya memakai geocoding.
export const REGIONS: Region[] = [
    { id: "world", label: { id: "Dunia (Global)", en: "World (Global)" }, lat: 10, lon: 105, zoom: 2 },
    { id: "jkt", label: { id: "Jakarta", en: "Jakarta" }, lat: -6.2, lon: 106.8, zoom: 8 },
    { id: "sunda", label: { id: "Selat Sunda", en: "Sunda Strait" }, lat: -5.95, lon: 105.85, zoom: 9 },
    { id: "bali", label: { id: "Bali & Lombok", en: "Bali & Lombok" }, lat: -8.65, lon: 115.22, zoom: 9 },
    { id: "sg", label: { id: "Singapura", en: "Singapore" }, lat: 1.3, lon: 103.85, zoom: 9 },
    { id: "tyo", label: { id: "Tokyo", en: "Tokyo" }, lat: 35.55, lon: 139.8, zoom: 9 },
    { id: "lon", label: { id: "London", en: "London" }, lat: 51.47, lon: -0.45, zoom: 9 },
    { id: "nyc", label: { id: "New York", en: "New York" }, lat: 40.68, lon: -74.0, zoom: 9 },
];

// Semua teks UI disimpan di satu tempat agar pilihan bahasa konsisten di setiap komponen.
export const TEXT = {
    id: {
        menu: "Menu",
        settings: "Tampilan",
        regionPlaceholder: "Cari daerah...",
        planes: "Pesawat",
        ships: "Kapal",
        stateOn: "ON",
        stateOff: "OFF",
        darkMode: "Mode gelap",
        colorblindMode: "buta warna dan bentuk akses",
        colorblindDescription: "Peta dibuat grayscale; pesawat dan kapal dibedakan dengan outline bentuk ganda dan pola garis jejak.",
        largeText: "Font besar",
        language: "Bahasa",
        guide: "Panduan",
        close: "Tutup",
        globalHint: "global · zoom in untuk kapal",
        planesHidden: "Pesawat disembunyikan",
        country: "Negara",
        regionSearchError: "Pencarian lokasi gagal. Periksa koneksi lalu coba lagi.",
        errorRateLimit: "Kuota API sedang habis, coba lagi nanti.",
        errorOpenWatersRateLimit: "Batas permintaan OpenWaters tercapai. Data kapal akan pulih setelah kuota tersedia lagi.",
        errorOpenSkyRateLimit: "Kredit OpenSky habis. Data pesawat akan pulih setelah kredit tersedia lagi.",
        errorNetwork: "Gagal terhubung ke server backend.",
        legendTitle: "Panduan & Legenda",
        legendSymbols: "Simbol",
        legendLines: "Pola Garis Rute",
        legendTips: "Tips & Aksesibilitas",
        legendCountNote: "Angka di pojok menampilkan kendaraan di area layar (maks. 400 pesawat & 400 kapal saat zoom dekat), bukan total seluruh dunia.",
        symPlane: "Pesawat",
        symShip: "Kapal",
        symSelected: "Kendaraan dipilih (lebih besar + cincin)",
        symPlaneAccessible: "Pesawat (outline lingkaran ganda)",
        symShipAccessible: "Kapal (outline persegi ganda)",
        symSelectedAccessible: "Kendaraan dipilih (outline bentuk ganda)",
        symGlobalDot: "Pesawat saat zoom jauh (kotak kecil)",
        symGlobalDotAccessible: "Pesawat saat zoom jauh (kotak kuning ber-outline gelap)",
        lineOrigin: "Titik-titik: bandara asal → awal jejak",
        lineTrack: "Jejak rute aktual (garis tebal)",
        lineTrackAccessible: "Tebal polos: pesawat · putus-titik: kapal",
        lineDest: "Putus panjang: posisi → bandara tujuan",
        tip1: "Zoom in untuk melihat kapal dan ikon detail.",
        tip2: "Tekan tombol Esc untuk menutup panel.",
        tip3: "Kapal di samudra lepas bisa kosong jika di luar jangkauan penerima.",
        noCallsign: "Tanpa callsign",
        planeWord: "Pesawat",
        shipWord: "Kapal",
        loadingPhoto: "Memuat foto pesawat...",
        photoBy: "Foto",
        noPhoto: "Foto pesawat belum tersedia",
        loadingRoute: "Mencari rute penerbangan...",
        noRoute: "Data rute asal/tujuan tidak tersedia",
        unknownAirport: "Tidak diketahui",
        origin: "Asal",
        destination: "Tujuan",
        rowCountry: "Negara asal",
        rowStatus: "Status",
        rowOnGround: "Di darat",
        rowFlying: "Terbang",
        rowAlt: "Ketinggian",
        rowSpeed: "Kecepatan",
        rowHeading: "Arah",
        rowVrate: "Naik/turun",
        rowPos: "Posisi",
        rowTrackSrc: "Sumber jalur",
        srcLive: "OpenSky (live)",
        srcLocal: "Histori lokal",
        rowType: "Jenis",
        rowHeadingShip: "Heading",
        rowDest: "Tujuan",
        rowSeen: "Terakhir terdengar",
        codeWord: "Kode",
        shipTanker: "Tanker",
        shipCargo: "Kargo",
        shipPassenger: "Penumpang",
        shipFishing: "Penangkap ikan",
        shipSailing: "Layar / rekreasi",
        nav0: "Berlayar (mesin)",
        nav1: "Berlabuh jangkar",
        nav5: "Tertambat",
        nav8: "Berlayar (layar)",
        speedUnitKmh: "km/jam",
        searching: "Mencari…",                       
        noRegion: "Daerah tidak ditemukan",           
        tipKeys: "Keyboard: W A S D geser peta · Q/E zoom · / cari daerah · M menu · P pesawat · K kapal · H panduan", // BARU

    },
    en: {
        menu: "Menu",
        settings: "Display",
        regionPlaceholder: "Search area...",
        planes: "Planes",
        ships: "Ships",
        stateOn: "ON",
        stateOff: "OFF",
        darkMode: "Dark mode",
        colorblindMode: "Colorblind & shape access",
        colorblindDescription: "The map becomes grayscale; planes and ships use double shape outlines and distinct route patterns.",
        largeText: "Large font",
        language: "Language",
        guide: "Guide",
        close: "Close",
        globalHint: "global · zoom in for ships",
        planesHidden: "Planes hidden",
        country: "Country",
        regionSearchError: "Location search failed. Check your connection and try again.",
        errorRateLimit: "API quota reached, please try again later.",
        errorOpenWatersRateLimit: "OpenWaters request limit reached. Vessel data will recover when its quota resets.",
        errorOpenSkyRateLimit: "OpenSky credits are exhausted. Aircraft data will recover when credits are available again.",
        errorNetwork: "Cannot reach backend server.",
        legendTitle: "Guide & Legend",
        legendSymbols: "Symbols",
        legendLines: "Route Line Patterns",
        legendTips: "Tips & Accessibility",
        legendCountNote: "The counter shows vehicles in the current view (up to 400 planes & 400 ships when zoomed in), not the global ship total.",
        symPlane: "Aircraft",
        symShip: "Vessel",
        symSelected: "Selected vehicle (larger + halo ring)",
        symPlaneAccessible: "Aircraft (double circular outline)",
        symShipAccessible: "Vessel (double square outline)",
        symSelectedAccessible: "Selected vehicle (double shape-coded outline)",
        symGlobalDot: "Aircraft when zoomed out (small square)",
        symGlobalDotAccessible: "Aircraft when zoomed out (yellow square with dark outline)",
        lineOrigin: "Dotted: origin airport → track start",
        lineTrack: "Thick line: recorded route",
        lineTrackAccessible: "Thick solid: aircraft · dash-dot: vessel",
        lineDest: "Long dash: current position → destination",
        tip1: "Zoom in to view ships and detailed icons.",
        tip2: "Press Esc to close open panels.",
        tip3: "Open ocean areas may show no ships outside receiver coverage.",
        noCallsign: "No callsign",
        planeWord: "Aircraft",
        shipWord: "Vessel",
        loadingPhoto: "Loading aircraft photo...",
        photoBy: "Photo",
        noPhoto: "Aircraft photo not available",
        loadingRoute: "Looking up flight route...",
        noRoute: "Origin/destination route not available",
        unknownAirport: "Unknown",
        origin: "Origin",
        destination: "Dest",
        rowCountry: "Origin country",
        rowStatus: "Status",
        rowOnGround: "On ground",
        rowFlying: "Airborne",
        rowAlt: "Altitude",
        rowSpeed: "Speed",
        rowHeading: "Heading",
        rowVrate: "Vertical rate",
        rowPos: "Position",
        rowTrackSrc: "Track source",
        srcLive: "OpenSky (live)",
        srcLocal: "Local history",
        rowType: "Type",
        rowHeadingShip: "Heading",
        rowDest: "Destination",
        rowSeen: "Last seen",
        codeWord: "Code",
        shipTanker: "Tanker",
        shipCargo: "Cargo",
        shipPassenger: "Passenger",
        shipFishing: "Fishing",
        shipSailing: "Sailing / pleasure",
        nav0: "Underway (engine)",
        nav1: "At anchor",
        nav5: "Moored",
        nav8: "Underway (sail)",
        speedUnitKmh: "km/h",
        searching: "Searching…",                      
noRegion: "No area found",                    
tipKeys: "Keyboard: W A S D pan · Q/E zoom · / search area · M menu · P planes · K ships · H guide", // BARU
    },
} as const;