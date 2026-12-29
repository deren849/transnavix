import { useEffect, useRef, useState, type RefObject } from 'react';
import { TEXT, type Prefs, } from './prefs.ts';
import { RegionSearch, type Target } from './RegionSearch.tsx'; 
import { isTyping } from './hooks.ts';

type ControlsProps = {
    prefs: Prefs;
    onChangePrefs: (patch: Partial<Prefs>) => void;
    onTogglePlanes: () => void;
    onToggleShips: () => void;
    onPickRegion: (r: Target) => void;
};

function SettingSwitch({
    label, checked, dark, colorblind, tabIndex, onToggle, description,
}: {
    label: string;
    checked: boolean;
    dark: boolean;
    colorblind: boolean;
    tabIndex: number;
    onToggle: () => void;
    description?: string;
}) {
    // Tombol switch tetap memakai semantik aksesibel meski tampilannya dibuat khusus.
    const trackCls = checked
        ? (colorblind
            ? "bg-[#102A43] ring-1 ring-[#F0E442]"
            : "bg-linear-to-r from-amber-400 to-orange-500")
        : (colorblind ? "bg-slate-700" : dark ? "bg-slate-700" : "bg-slate-300");
    const rowStyle = colorblind
        ? "bg-[#102A43] text-[#FFE66D] hover:bg-[#183B56]"
        : dark ? "hover:bg-white/6" : "hover:bg-slate-900/5";
    const knobColor = colorblind ? "bg-[#FFE66D]" : "bg-white";

    return (
        <div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                aria-describedby={description ? "colorblind-mode-description" : undefined}
                tabIndex={tabIndex}
                onClick={onToggle}
                className={`ui-hover flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${rowStyle}`}
            >
                <span>{label}</span>
                <span
                    aria-hidden="true"
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 shadow-inner transition-colors duration-200 ${trackCls}`}
                >
                    <span
                        className={`switch-knob h-5 w-5 rounded-full ${knobColor} shadow-md transition-transform duration-300 ${checked ? "translate-x-5" : "translate-x-0"}`}
                    />
                </span>
            </button>
            {description && (
                <p id="colorblind-mode-description" className={`px-2.5 pb-2 text-xs leading-relaxed ${colorblind ? "text-[#FFE66D]" : dark ? "text-slate-100" : "text-slate-800"}`}>
                    {description}
                </p>
            )}
        </div>
    );
}

export default function Controls({
    prefs, onChangePrefs, onTogglePlanes, onToggleShips, onPickRegion,
}: ControlsProps) {
    const [open, setOpen] = useState(false);
    const cardRef = useRef<HTMLDivElement>(null);
    const deskSearchRef = useRef<HTMLInputElement>(null);
    const mobSearchRef = useRef<HTMLInputElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const handlePick = (r: Target) => {
        onPickRegion(r);
        // Di layar kecil menu menutup supaya peta yang baru dipilih langsung terlihat.
        if (window.innerWidth < 768) setOpen(false);
    };

    useEffect(() => {
    // Pintasan berlaku di peta, tapi jangan ganggu saat pengguna sedang mengetik.
    const onKey = (e: KeyboardEvent) => {
        if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.toLowerCase();
        if (k === "m") setOpen(v => !v);
        else if (k === "p") onTogglePlanes();
        else if (k === "k") onToggleShips();
        else if (k === "/") {
            e.preventDefault();
            const mobile = window.innerWidth < 768;
            if (mobile) setOpen(true);
            window.setTimeout(() => (mobile ? mobSearchRef : deskSearchRef).current?.focus(), 60);
        }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    }, [onTogglePlanes, onToggleShips]);

    useEffect(() => {
        if (!open) return;
        // Setelah menu terbuka, pindahkan fokus ke kontrol pertama agar bisa langsung dipakai dengan keyboard.
        const id = window.setTimeout(() => {
            menuRef.current?.querySelector<HTMLElement>('button[role="switch"]')?.focus();
        }, 80);
        return () => window.clearTimeout(id);
    }, [open]);

    const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button, input"))
        .filter(el => el.offsetParent !== null); 
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next].focus();
    };

    const t = TEXT[prefs.lang];

    useEffect(() => {
        if (!open) return;
        // Tutup menu lewat Escape atau klik di luar kartu.
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        const onPointerDown = (e: PointerEvent) => {
            if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        window.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onPointerDown);
        return () => {
            window.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerdown", onPointerDown);
        };
    }, [open]);

    const surface = prefs.colorblind
        ? "bg-[#102A43] text-[#FFE66D] border-[#F0E442]"
        : prefs.dark
        ? "bg-linear-to-br from-slate-900/95 via-slate-900/90 to-sky-950/90 text-slate-100 border-slate-700/80"
        : "bg-linear-to-br from-white/95 via-white/90 to-sky-50/90 text-slate-800 border-white/80 ring-1 ring-slate-200/80";

    const subtleBtn = prefs.colorblind
        ? "border-[#F0E442]/60 bg-[#183B56] text-[#FFE66D] hover:border-[#FFE66D] hover:bg-[#204765]"
        : prefs.dark
        ? "border-slate-700/80 bg-linear-to-br from-slate-800/95 to-slate-900/90 text-slate-100 hover:border-sky-500/60 hover:from-slate-800 hover:to-sky-950/80"
        : "border-slate-200/90 bg-linear-to-br from-white/95 to-slate-50/90 text-slate-700 hover:border-sky-300 hover:from-white hover:to-sky-50";

    const hoverLift = "ui-hover transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.98]";
    const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500";

    const planeOnCls = prefs.colorblind
        ? "border-[#F0E442] bg-[#102A43] text-[#FFE66D] hover:bg-[#183B56]"
        : "border-sky-300/50 bg-linear-to-r from-sky-500 via-blue-600 to-violet-600 text-white shadow-sky-500/25 hover:from-sky-400 hover:via-blue-500 hover:to-violet-500";

    const shipOnCls = prefs.colorblind
        ? "border-[#F0E442] bg-[#102A43] text-[#FFE66D] hover:bg-[#183B56]"
        : "border-emerald-300/50 bg-linear-to-r from-emerald-500 via-teal-500 to-cyan-600 text-white shadow-emerald-500/25 hover:from-emerald-400 hover:via-teal-400 hover:to-cyan-500";

    const langOnCls = prefs.colorblind
        ? "bg-[#102A43] text-[#FFE66D] shadow-sm ring-1 ring-[#F0E442]"
        : "bg-linear-to-r from-sky-600 to-indigo-600 text-white shadow-sm";

    const accentBarCls = prefs.colorblind
        ? "bg-[#F0E442]"
        : "bg-linear-to-r from-sky-500 via-indigo-500 to-emerald-400";

    
    // Satu pencarian dipakai ulang untuk toolbar desktop dan menu ponsel.
    const renderRegionSearch = (ref: RefObject<HTMLInputElement | null>, tabIdx = 0) => (
    <RegionSearch
        inputRef={ref}
        tabIndex={tabIdx}
        lang={prefs.lang}
        dark={prefs.dark}
        colorblind={prefs.colorblind}
        className={`${subtleBtn} ${focusRing}`}
        onPick={handlePick}
    />
    );
   
    // Status tekstual membuat ON/OFF tetap jelas tanpa hanya mengandalkan warna.
    const renderLayerState = (isOn: boolean) => (
        <span className={`rounded-full px-1.5 py-0.5 text-[0.62rem] font-bold leading-none tracking-wide ${
            prefs.colorblind
                ? isOn
                    ? "bg-[#FFE66D] text-[#102A43]"
                    : "bg-[#102A43] text-[#FFE66D] ring-1 ring-[#F0E442]/60"
                : isOn
                    ? "bg-white/20 text-white"
                    : "bg-slate-500/15 text-current"
        }`}>
            {isOn ? t.stateOn : t.stateOff}
        </span>
    );

    const renderPlaneToggle = (tabIdx = 0) => (
        <button
            type="button"
            aria-pressed={prefs.showPlanes}
            tabIndex={tabIdx}
            onClick={onTogglePlanes}
            className={`min-h-10 cursor-pointer rounded-xl border px-3.5 text-sm font-semibold shadow-sm backdrop-blur-md ${prefs.showPlanes ? planeOnCls : subtleBtn} ${prefs.showPlanes && !prefs.colorblind ? "control-gradient-flow" : ""} ${hoverLift} ${focusRing}`}
        >
            <span aria-hidden="true">✈ </span>{t.planes} {renderLayerState(prefs.showPlanes)}
        </button>
    );

    const renderShipToggle = (tabIdx = 0) => (
        <button
            type="button"
            aria-pressed={prefs.showShips}
            tabIndex={tabIdx}
            onClick={onToggleShips}
            className={`min-h-10 cursor-pointer rounded-xl border px-3.5 text-sm font-semibold shadow-sm backdrop-blur-md ${prefs.showShips ? shipOnCls : subtleBtn} ${prefs.showShips && !prefs.colorblind ? "control-gradient-flow" : ""} ${hoverLift} ${focusRing}`}
        >
            <span aria-hidden="true">🚢 </span>{t.ships} {renderLayerState(prefs.showShips)}
        </button>
    );

    // Kontrol menu yang tertutup dikeluarkan dari urutan tab keyboard.
    const bodyTab = open ? 0 : -1;

    return (
        <div className="pointer-events-none absolute left-[calc(0.75rem+env(safe-area-inset-left))] right-[calc(0.75rem+env(safe-area-inset-right))] top-[calc(0.75rem+env(safe-area-inset-top))] z-[1100] flex flex-wrap items-start gap-2">
            {/* Baris 1 (khusus iPad/PC): navigasi daerah & toggle pesawat/kapal */}
            <div className="pointer-events-auto hidden flex-wrap items-center gap-2 md:flex">
                {renderRegionSearch(deskSearchRef, 0)}
                {renderPlaneToggle(0)}
                {renderShipToggle(0)}
            </div>

            <div className="morph-slot pointer-events-auto relative">
                <div
                    ref={cardRef}
                    data-open={open ? "true" : "false"}
                    className={`morph-card relative overflow-hidden rounded-xl border shadow-lg backdrop-blur-md md:absolute md:left-0 md:top-0 ${surface}`}
                >
                    {/* Garis aksen gradien atas (absolute agar tinggi tombol tetap 40px sejajar dengan tombol lain) */}
                    <div className={`morph-accent pointer-events-none absolute inset-x-0 top-0 h-1 ${accentBarCls}`} aria-hidden="true" />

                    <button
                        type="button"
                        aria-expanded={open}
                        aria-controls="tracker-settings-menu"
                        onClick={() => setOpen(v => !v)}
                        className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between px-3 py-1.5 text-sm font-semibold ${open ? "gap-2" : ""} ${focusRing}`}
                    >

                    <span className="flex items-center gap-2 whitespace-nowrap">
                        {/* Ikon menu untuk HP */}
                        <svg
                            className="h-4 w-4 shrink-0 md:hidden"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            aria-hidden="true"
                        >
                            <path d="M4 7h16" />
                            <path d="M4 12h16" />
                            <path d="M4 17h16" />
                        </svg>
                        {/* Ikon gear berputar untuk iPad/PC */}
                        <svg
                            className="morph-gear hidden h-4 w-4 shrink-0 md:block"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="12" r="3" />
                            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                        </svg>
                        <span className="md:hidden">{t.menu}</span>
                        <span className="hidden md:inline">{t.settings}</span>
                    </span>

                </button>

                <div
                    id="tracker-settings-menu"
                    ref={menuRef}
                    onKeyDown={onMenuKeyDown}
                    aria-hidden={!open}
                    className="morph-body"
                >
                    <div className="morph-body-inner">
                        <div className={`nice-scroll max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain border-t px-2.5 pb-3 pt-2.5 ${prefs.dark ? "border-slate-700/70" : "border-slate-200/70"}`}>
                            {/* Khusus layar HP: region & toggle layer masuk ke kartu menu */}
                            <div className="mb-2.5 flex flex-col gap-2 pb-2.5 border-b border-current/10 md:hidden">
                                {renderRegionSearch(mobSearchRef, bodyTab)}
                                <div className="grid grid-cols-2 gap-2">
                                    {renderPlaneToggle(bodyTab)}
                                    {renderShipToggle(bodyTab)}
                                </div>
                            </div>

                            <div className="flex flex-col gap-0.5">
                                <SettingSwitch
                                    label={t.darkMode}
                                    checked={prefs.dark}
                                    dark={prefs.dark}
                                    colorblind={prefs.colorblind}
                                    tabIndex={bodyTab}
                                    onToggle={() => onChangePrefs({ dark: !prefs.dark })}
                                />
                                <SettingSwitch
                                    label={t.colorblindMode}
                                    checked={prefs.colorblind}
                                    dark={prefs.dark}
                                    colorblind={prefs.colorblind}
                                    tabIndex={bodyTab}
                                    onToggle={() => onChangePrefs({ colorblind: !prefs.colorblind })}
                                    description={t.colorblindDescription}
                                />
                                <SettingSwitch
                                    label={t.largeText}
                                    checked={prefs.largeText}
                                    dark={prefs.dark}
                                    colorblind={prefs.colorblind}
                                    tabIndex={bodyTab}
                                    onToggle={() => onChangePrefs({ largeText: !prefs.largeText })}
                                />
                            </div>

                            <div className={`mt-2 flex items-center justify-between gap-2 border-t px-2 pt-2.5 text-sm font-medium ${prefs.dark ? "border-slate-700/70" : "border-slate-200/70"}`}>
                                <span>{t.language}</span>
                                <div className={`flex rounded-lg p-0.5 ${prefs.colorblind ? "bg-[#183B56]" : prefs.dark ? "bg-slate-800" : "bg-slate-200/80"}`}>
                                    <button
                                        type="button"
                                        aria-pressed={prefs.lang === "id"}
                                        tabIndex={bodyTab}
                                        onClick={() => onChangePrefs({ lang: "id" })}
                                        className={`ui-hover min-h-8 cursor-pointer rounded-md px-3 text-xs font-bold transition-all ${prefs.lang === "id" ? langOnCls : "opacity-75 hover:opacity-100"} ${focusRing}`}
                                    >
                                        ID
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={prefs.lang === "en"}
                                        tabIndex={bodyTab}
                                        onClick={() => onChangePrefs({ lang: "en" })}
                                        className={`ui-hover min-h-8 cursor-pointer rounded-md px-3 text-xs font-bold transition-all ${prefs.lang === "en" ? langOnCls : "opacity-75 hover:opacity-100"} ${focusRing}`}
                                    >
                                        EN
                                    </button>
                                </div>
                            </div>
                        </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

