import { TEXT, type Prefs } from "./prefs.ts";

type LegendProps = {
    open: boolean
    prefs: Prefs
    onClose: () => void;
};

export default function LegendPanel({ open, prefs, onClose }: LegendProps) {
    if (!open) return null;
    const t = TEXT[prefs.lang];

    // Contoh warna dibuat sama dengan marker dan garis yang sedang dipakai pada peta.
    const planeColor = prefs.colorblind
        ? "#FFE66D"
        : (prefs.dark ? "#38bdf8" : "#0284c7");
    const shipColor = prefs.colorblind
        ? "#E69F00"
        : (prefs.dark ? "#34d399" : "#059669");
    const selColor = prefs.colorblind ? "#E69F00" : "#f59e0b";
    const originColor = prefs.colorblind
        ? (prefs.dark ? "#56B4E9" : "#0072B2")
        : (prefs.dark ? "#60a5fa" : "#2563eb");
    const trackColor = prefs.colorblind
        ? (prefs.dark ? "#F0E442" : "#E69F00")
        : (prefs.dark ? "#fbbf24" : "#d97706");
    const destColor = prefs.colorblind
        ? "#D55E00"
        : (prefs.dark ? "#f87171" : "#dc2626");

    const surface = prefs.colorblind
        ? "bg-[#102A43] text-[#FFE66D] border border-[#F0E442]"
        : prefs.dark
        ? "bg-linear-to-br from-slate-900/95 via-slate-900/92 to-sky-950/90 text-slate-100 border border-slate-700/80"
        : "bg-linear-to-br from-white/95 via-white/95 to-sky-50/90 text-slate-800 border border-white/80 ring-1 ring-slate-200/80";
    const accentBar = prefs.colorblind
        ? "bg-[#F0E442]"
        : "bg-linear-to-r from-sky-500 via-cyan-500 to-emerald-500";
    const panelDark = prefs.dark || prefs.colorblind;
    const muted = prefs.colorblind ? "text-[#FFE66D]" : prefs.dark ? "text-slate-300" : "text-slate-600";

    return (
        <aside 
        role="dialog"
        aria-label={t.legendTitle}
        className={`sheet-enter lg:panel-enter fixed bottom-0 inset-x-0 z-[1050] flex max-h-[65dvh] flex-col overflow-hidden rounded-t-2xl shadow-2xl backdrop-blur-md lg:fixed lg:inset-x-auto lg:bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:left-[calc(1rem+env(safe-area-inset-left))] lg:w-80 lg:max-w-[calc(100vw-2rem)] lg:rounded-2xl ${surface}`}
        >
            <div className={`h-1 w-full shrink-0 ${accentBar}`} aria-hidden="true" />
            <div className="flex justify-center pt-2 md:hidden" aria-hidden="true">
                <span className={`h-1 w-10 rounded-full ${panelDark ? "bg-slate-600" : "bg-slate-300"}`} />
            </div>
            <div className="nice-scroll overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">{t.legendTitle}</h2>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t.close}
                    className={`ui-hover flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl text-sm font-bold transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-500 ${prefs.colorblind ? "text-[#FFE66D] hover:bg-[#183B56]" : prefs.dark ? "text-slate-300 hover:bg-slate-800 hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"}`}
                >
                    X
                </button>
            </div>

            <div className="space-y-3 text-sm">
                <div>
                    {/* Bentuk dan outline tetap memberi pembeda saat warna sulit dibedakan. */}
                    <h3 className={`mb-1.5 text-xs font-semibold uppercase tracking-wide ${muted}`}>
                        {t.legendSymbols}
                    </h3>
                    <ul className="space-y-1.5">
                        <li className="flex items-center gap-2.5">
                            <span className={`inline-flex h-7 w-7 items-center justify-center text-base ${prefs.colorblind ? "rounded-full border-2 border-slate-950 bg-white ring-1 ring-white" : ""}`} aria-hidden="true">
                                <span style={{ color: planeColor }}>✈</span>
                            </span>
                            <span>{prefs.colorblind ? t.symPlaneAccessible : t.symPlane}</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <span className={`inline-flex h-7 w-7 items-center justify-center ${prefs.colorblind ? "rounded-sm border-2 border-slate-950 bg-white ring-1 ring-white" : ""}`} aria-hidden="true">
                                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={shipColor} strokeWidth="2" strokeLinejoin="round">
                                    <path d="M3 13h18l-3 5H6z" />
                                    <path d="M8 12V6h8v6M12 6V3M4 20h16" />
                                </svg>
                            </span>
                            <span>{prefs.colorblind ? t.symShipAccessible : t.symShip}</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <span className="inline-flex h-7 w-7 items-center justify-center" aria-hidden="true">
                                <span className={`inline-block h-4 w-4 border-2 border-slate-900 ${prefs.colorblind ? "rounded-full ring-1 ring-white" : "rounded-full"}`} style={{ backgroundColor: selColor }} />
                            </span>
                            <span>{prefs.colorblind ? t.symSelectedAccessible : t.symSelected}</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <span className="inline-flex h-5 w-5 items-center justify-center" aria-hidden="true">
                                <span className={`inline-block h-2 w-2 border ${prefs.colorblind ? "border-slate-950" : "border-white/80"}`} style={{ backgroundColor: planeColor }} />
                            </span>
                            <span>{prefs.colorblind ? t.symGlobalDotAccessible : t.symGlobalDot}</span>
                        </li>
                    </ul>
                </div>

                <div>
                    {/* Contoh pola ini mengikuti gaya garis asal, jejak, dan tujuan di peta. */}
                    <h3 className={`mb-1.5 text-xs font-semibold uppercase tracking-wide ${muted}`}>
                        {t.legendLines}
                    </h3>
                    <ul className="space-y-1.5">
                        <li className="flex items-center gap-2.5">
                            <svg width="28" height="8" aria-hidden="true">
                                <line x1="0" y1="4" x2="28" y2="4" stroke={originColor} strokeWidth="2.5" strokeDasharray="2 5" />
                            </svg>
                            <span>{t.lineOrigin}</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <svg width="28" height={prefs.colorblind ? "16" : "8"} aria-hidden="true">
                                <line x1="0" y1="4" x2="28" y2="4" stroke={trackColor} strokeWidth="3.5" />
                                {prefs.colorblind && (
                                    <line x1="0" y1="12" x2="28" y2="12" stroke={trackColor} strokeWidth="3.5" strokeDasharray="10 5 2 5" />
                                )}
                            </svg>
                            <span>{prefs.colorblind ? t.lineTrackAccessible : t.lineTrack}</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <svg width="28" height="8" aria-hidden="true">
                                <line x1="0" y1="4" x2="28" y2="4" stroke={destColor} strokeWidth="2.5" strokeDasharray="7 5" />
                            </svg>
                            <span>{t.lineDest}</span>
                        </li>
                    </ul>
                </div>

                <div>
                    <h3 className={`mb-1.5 text-xs font-semibold uppercase tracking-wide ${muted}`}>
                        {t.legendTips}
                    </h3>
                    <ul className={`list-disc space-y-1 pl-4 text-xs ${muted}`}>
                        <li>{t.legendCountNote}</li>
                        <li>{t.tip1}</li>
                        <li>{t.tip2}</li>
                        <li>{t.tip3}</li>
                        <li>{t.tipKeys}</li>
                    </ul>
                </div>
            </div>
        </div>
        </aside>
    )


}
