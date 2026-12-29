import type { ReactNode } from 'react';
import type { Airport, FlightRoute, Plane, PlanePhoto, Ship } from './types.ts';
import { TEXT, type Lang } from './prefs.ts';
import { useMediaQuery, useSheetDrag } from './hooks.ts';

// Data yang diterima panel bisa berasal dari pesawat atau kapal, lalu dipilih berdasarkan prop.
type props = {
    plane?: Plane;
    ship?: Ship;
    detail?: Record<string, any> | null;
    photo?: PlanePhoto | null;
    photoLoading?: boolean;
    route?: FlightRoute | null;
    routeLoading?: boolean;
    trackSource?: string | null;
    lang: Lang;
    dark: boolean;
    colorblind: boolean;
    onClose: () => void;
};

// Format nilai yang mungkin belum tersedia tanpa menampilkan NaN di panel.
const num = (v: number | null | undefined, d = 0) => (v == null ? "-" : v.toFixed(d));

// AIS memakai kode angka untuk jenis kapal, sehingga beberapa rentang dipetakan ke nama umum.
const shipKind = (t: number | string | null | undefined, lang: Lang) => {
    if (t == null) return "-";
    const tx =TEXT[lang];
    const code = typeof t === "string" ? Number(t) : t;
    if (!Number.isFinite(code)) return `${tx.codeWord} ${t}`;

    return code >= 80 && code < 90 ? tx.shipTanker
        : code >= 70 && code < 80 ? tx.shipCargo
        : code >= 60 && code < 70 ? tx.shipPassenger
        : code === 30 ? tx.shipFishing
        : code === 36 || code === 37 ? tx.shipSailing
        : `${tx.codeWord} ${code}`;
};

const navLabel = (code: number, lang: Lang) => {
    const tx = TEXT[lang];
    if (code === 0) return tx.nav0;
    if (code === 1) return tx.nav1;
    if (code === 5) return tx.nav5;
    if (code === 8) return tx.nav8;
    return `${tx.codeWord} ${code}`;
};

// Data waktu kapal bisa datang sebagai epoch detik, milidetik, atau teks tanggal.
const formatSeen = (seen: number | string | null | undefined, lang: Lang) => {
    if (seen == null) return "-";
    const ms = typeof seen === "number" ? (seen > 1e11 ? seen : seen * 1000) : new Date(seen).getTime();
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '-'
    const local = d.toLocaleTimeString(lang === "id" ? "id-ID" : 'en-US');
    const utc = d.toISOString().slice(11, 19);
    return `${local} (${utc} UTC)`;
};

const apCode = (a?: Airport | null) => a?.iata ?? a?.icao ?? "-";
const apLabel = (a: Airport | null | undefined, lang: Lang) => a?.city ?? a?.name ?? TEXT[lang].unknownAirport;


// Baris berulang ini menyatukan tata letak label dan nilainya di panel informasi.
function Row({ k, v, dark }: { k: string; v: ReactNode; dark: boolean }) {
    return (
        <div className={`ui-hover flex justify-between gap-4 rounded-md border-b px-1.5 py-1.5 text-sm transition-colors ${dark ? "border-slate-700/70 hover:bg-white/5" : "border-slate-100/90 hover:bg-sky-50/70"}`}>
            <span className={dark ? "text-slate-300" : "text-slate-600"}>{k}</span>
            <span className="text-right font-medium">{v ?? "-"}</span>
        </div>
    );
}   

export default function InfoPanel({
    plane, ship, detail, photo, photoLoading, route, routeLoading, trackSource,
    lang, dark, colorblind, onClose,
}: props) {

    const isSheet = useMediaQuery("(max-width: 1023px)");
    // Di ponsel panel bisa ditarik seperti sheet; di desktop ukurannya tetap sebagai kartu.
    const { frac, dragging, handleProps } = useSheetDrag(isSheet, plane?.id ?? ship?.mmsi, onClose);

    if (!plane && !ship) return null;
    const t = TEXT[lang];
    const panelDark = dark || colorblind;

    const surface = colorblind
        ? "bg-[#102A43] text-[#FFE66D] border border-[#F0E442]"
        : dark
        ? "bg-linear-to-br from-slate-900/95 via-slate-900/92 to-sky-950/90 text-slate-100 border border-slate-700/80"
        : "bg-linear-to-br from-white/95 via-white/95 to-sky-50/90 text-slate-900 border border-white/80 ring-1 ring-slate-200/80";
    const box = colorblind
        ? "bg-[#183B56] border border-[#F0E442]/60"
        : dark
        ? "bg-linear-to-r from-slate-800/90 to-sky-950/60 border border-slate-700/60"
        : "bg-linear-to-r from-sky-50/90 to-indigo-50/70 border border-sky-100";
    const accentBar = plane
        ? (colorblind ? "bg-[#0072B2]" : "bg-linear-to-r from-sky-500 via-indigo-500 to-cyan-400")
        : (colorblind ? "bg-[#E69F00]" : "bg-linear-to-r from-emerald-500 via-teal-500 to-cyan-400");
    const muted = colorblind ? "text-[#FFE66D]" : dark ? "text-slate-300" : "text-slate-600";
    const originCls = colorblind
        ? "text-[#FFE66D]"
        : (dark ? "text-sky-400" : "text-blue-700");
    const destCls = colorblind
        ? "text-[#FFE66D]"
        : (dark ? "text-rose-400" : "text-red-600");

    const title = plane ? (plane.callsign ?? t.noCallsign) : (ship ? ship.name || `MMSI ${ship.mmsi}` : "-");

    return (
            <aside
                role="dialog"
                aria-label={title}
                style={isSheet ? {
                    height: `${frac * 100}dvh`,
                    maxHeight: "none",
                    transition: dragging ? "none" : "height .25s cubic-bezier(.22,1,.36,1)",
                } : undefined}
                className={`sheet-enter lg:panel-enter fixed inset-x-0 bottom-0 z-[1000] flex flex-col overflow-hidden rounded-t-2xl shadow-2xl backdrop-blur-md lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-4 lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:w-80 lg:max-w-[calc(100vw-2rem)] lg:rounded-2xl ${surface}`}
            >
                <div className={`h-1 w-full shrink-0 ${accentBar}`} aria-hidden="true" />

                <div
                    {...handleProps}
                    className="flex shrink-0 cursor-grab touch-none justify-center py-3 active:cursor-grabbing lg:hidden"
                    aria-hidden="true"
                >
                    <span className={`h-1.5 w-12 rounded-full ${panelDark ? "bg-slate-600" : "bg-slate-300"}`} />
                </div>

            <div className="nice-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:pb-4">
                <div className="mb-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold tracking-tight">{title}</h2>
                        <p className={`text-xs ${muted}`}>
                            {plane ? (route?.airline?.name ?? t.planeWord) : t.shipWord}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t.close}
                        className={`ui-hover flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-sky-500 ${colorblind ? "text-[#FFE66D] hover:bg-[#183B56]" : dark ? "text-slate-300 hover:bg-slate-800 hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"}`}
                    >
                        X
                    </button>
                </div>

                {plane && (
                    <>
                        {/* Foto dan ringkasan rute hanya relevan untuk pesawat. */}
                        <div className={`mb-3 overflow-hidden rounded-xl border ${panelDark ? "border-slate-700/70 bg-slate-800" : "border-slate-200/80 bg-slate-100"}`}>
                            {photoLoading ? (
                                <div className={`flex h-40 items-center justify-center text-xs ${muted}`}>
                                    {t.loadingPhoto}
                                </div>
                            ) : photo ? (
                                <div>
                                    <a href={photo.link ?? photo.image} target="_blank" rel="noopener noreferrer" className="block overflow-hidden">
                                        <img
                                            src={photo.image}
                                            alt={`${t.planeWord} ${plane.callsign ?? plane.id}`}
                                            referrerPolicy="no-referrer"
                                            loading="lazy"
                                            className="ui-hover h-44 w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                                        />
                                    </a>
                                    <div className={`flex items-center justify-between px-2.5 py-1.5 text-[11px] ${muted}`}>
                                        <span className="truncate">{t.photoBy}: {photo.photographer ?? "-"}</span>
                                        <a
                                            href={photo.link ?? photo.image}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`ml-2 shrink-0 font-medium hover:underline ${colorblind ? "text-[#FFE66D]" : dark ? "text-sky-400" : "text-sky-700"}`}
                                        >
                                            {photo.source}
                                        </a>
                                    </div>
                                </div>
                            ) : (
                                <div className={`flex h-20 items-center justify-center text-xs ${muted}`}>
                                    {t.noPhoto}
                                </div>
                            )}
                        </div>

                        <div className={`mb-3 rounded-xl p-3 ${box}`}>
                            {routeLoading ? (
                                <div className={`text-center text-xs ${muted}`}>{t.loadingRoute}</div>
                            ) : route && (route.origin || route.destination) ? (
                                <div className="flex items-start justify-between gap-2 text-center">
                                    <div className="min-w-0 flex-1">
                                        <div className={`text-base font-bold ${originCls}`}>{apCode(route.origin)}</div>
                                        <div className={`text-[11px] leading-snug ${muted}`}>
                                            {apLabel(route.origin, lang)}
                                        </div>
                                    </div>
                                    <div className={`pt-0.5 ${muted}`} aria-hidden="true">→</div>
                                    <div className="min-w-0 flex-1">
                                        <div className={`text-base font-bold ${destCls}`}>{apCode(route.destination)}</div>
                                        <div className={`text-[11px] leading-snug ${muted}`}>
                                            {apLabel(route.destination, lang)}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className={`text-center text-xs ${muted}`}>{t.noRoute}</div>
                            )}
                        </div>

                        <Row dark={panelDark} k={t.rowCountry} v={plane.country} />
                        <Row dark={panelDark} k="ICAO24" v={plane.id} />
                        <Row dark={panelDark} k={t.rowStatus} v={plane.on_ground ? t.rowOnGround : t.rowFlying} />
                        <Row dark={panelDark} k={t.rowAlt} v={plane.alt == null ? "-" : `${num(plane.alt * 3.281)} ft (${num(plane.alt)} m)`} />
                        <Row dark={panelDark} k={t.rowSpeed} v={plane.speed == null ? "-" : `${num(plane.speed * 3.6)} ${t.speedUnitKmh}`} />
                        <Row dark={panelDark} k={t.rowHeading} v={plane.heading == null ? "-" : `${num(plane.heading)}°`} />
                        <Row dark={panelDark} k={t.rowVrate} v={plane.vrate == null ? "-" : `${num(plane.vrate, 1)} m/s`} />
                        <Row dark={panelDark} k={t.rowPos} v={`${plane.lat.toFixed(3)}, ${plane.lon.toFixed(3)}`} />
                        <Row
                            dark={panelDark}
                            k={t.rowTrackSrc}
                            v={trackSource === "opensky" ? t.srcLive : trackSource === "local" ? t.srcLocal : "-"}
                        />
                    </>
                )}

                {ship && (
                    <>
                        {/* Field AIS ditampilkan terpisah karena struktur informasinya berbeda dari pesawat. */}
                        <Row dark={panelDark} k="MMSI" v={ship.mmsi} />
                        <Row dark={panelDark} k={t.rowType} v={shipKind(ship.type, lang)} />
                        <Row dark={panelDark} k={t.rowSpeed} v={ship.sog == null ? "-" : `${num(ship.sog, 1)} knot (${num(ship.sog * 1.852, 1)} ${t.speedUnitKmh})`} />
                        <Row dark={panelDark} k="COG" v={ship.cog == null ? "-" : `${num(ship.cog)}°`} />
                        <Row dark={panelDark} k={t.rowHeadingShip} v={ship.heading == null ? "-" : `${num(ship.heading)}°`} />
                        <Row dark={panelDark} k={t.rowStatus} v={ship.nav_status == null ? "-" : navLabel(ship.nav_status, lang)} />
                        <Row dark={panelDark} k={t.rowDest} v={detail?.destination ?? detail?.particulars?.destination} />
                        <Row dark={panelDark} k={t.rowPos} v={`${ship.lat.toFixed(3)}, ${ship.lon.toFixed(3)}`} />
                        <Row dark={panelDark} k={t.rowSeen} v={formatSeen(ship.seen, lang)} />
                    </>
                )}
            </div>
        </aside>
    );
}