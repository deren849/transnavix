import { useEffect, useId, useMemo, useState, type RefObject } from 'react';
import { countries } from 'countries-list';
import { REGIONS, TEXT, type Lang } from './prefs.ts';

export type Target = { lat: number; lon: number; zoom: number };
type GeoResult = {
    id: number;
    name: string;
    admin1?: string;
    country?: string;
    country_code?: string;
    feature_code: string;
    population?: number;
    latitude: number;
    longitude: number;
};
type Option = {
    key: string;
    label: string;
    sub?: string;
} & (
    | { kind: "place"; target: Target }
    | { kind: "country"; countryCode: string; countryName: string }
);

async function searchGeocoding(name: string, lang: Lang | "en", signal: AbortSignal): Promise<GeoResult[]> {
    // Pencarian jarak jauh melengkapi daftar wilayah dan negara yang sudah tersedia lokal.
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=${lang}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Geocoding request failed: ${res.status}`);
    const data = await res.json() as { results?: GeoResult[] };
    return data.results ?? [];
}

const zoomFor = (r: GeoResult) => {
    // Negara dan provinsi perlu tampilan lebih luas daripada kota kecil.
    if (r.feature_code === "PCLI") return 6;
    if (r.feature_code === "ADM1") return 8;
    const pop = r.population ?? 0;
    return pop > 1_000_000 ? 9 : pop > 100_000 ? 10 : 11;
};

export function RegionSearch({ inputRef, tabIndex, lang, dark, colorblind, className, onPick }: {
    inputRef: RefObject<HTMLInputElement | null>;
    tabIndex: number;
    lang: Lang;
    dark: boolean;
    colorblind: boolean;
    className: string;
    onPick: (t: Target) => void;
}) {
    const t = TEXT[lang];
    const listId = useId();
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [remoteResults, setRemoteResults] = useState<{ query: string; options: Option[] }>({ query: "", options: [] });
    const [remoteLoadingQuery, setRemoteLoadingQuery] = useState<string | null>(null);
    const [countryLoading, setCountryLoading] = useState(false);
    const [searchErrorFor, setSearchErrorFor] = useState<string | null>(null);
    const remote = useMemo(
        () => remoteResults.query === q.trim() ? remoteResults.options : [],
        [remoteResults, q],
    );
    const loading = countryLoading || remoteLoadingQuery === q.trim();
    const searchError = searchErrorFor === q.trim();

    // REGIONS memberi hasil instan untuk beberapa lokasi yang sering dipakai.
    const local = useMemo<Option[]>(() => {
        const needle = q.trim().toLocaleLowerCase();
        return REGIONS
            .filter(r => !needle || Object.values(r.label).some(s => s.toLocaleLowerCase().includes(needle)))
            .map(r => ({
                key: `r-${r.id}`,
                label: r.label[lang],
                kind: "place",
                target: { lat: r.lat, lon: r.lon, zoom: r.zoom },
            }))
    }, [q, lang]);

    // Nama negara dicocokkan dalam bahasa UI, nama asli, dan alias lokal.
    const countryOptions = useMemo<Option[]>(() => {
        const needle = q.trim().toLocaleLowerCase(lang);
        if (!needle) return [];

        const displayNames = new Intl.DisplayNames([lang], { type: "region" });
        return Object.entries(countries)
            .flatMap(([code, country]) => {
                const localizedName = displayNames.of(code);
                const label = localizedName && localizedName !== code ? localizedName : country.name;
                const searchableNames = [label, country.name, country.native, ...(country.alias ?? [])];
                const matches = needle.length === 1
                    ? searchableNames.some(name => name.toLocaleLowerCase(lang).startsWith(needle))
                    : searchableNames.some(name => name.toLocaleLowerCase(lang).includes(needle));
                if (!matches) return [];
                return [{
                    key: `country-${code}`,
                    label,
                    sub: t.country,
                    kind: "country" as const,
                    countryCode: code,
                    countryName: country.name,
                }];
            })
            .sort((a, b) => a.label.localeCompare(b.label, lang));
    }, [q, lang, t.country]);

    useEffect(() => {
        const name = q.trim();
        if (name.length < 3) return;
        // Debounce input dan batalkan pencarian sebelumnya agar hasilnya tidak tertukar.
        const ctrl = new AbortController();
        const id = window.setTimeout(async () => {
            setRemoteLoadingQuery(name);
            try {
                const results = await searchGeocoding(name, lang, ctrl.signal);
                if (ctrl.signal.aborted) return;
                setRemoteResults({ query: name, options: results.map((r): Option => ({
                    key: `g-${r.id}`,
                    label: r.name,
                    sub: [r.admin1, r.country].filter(Boolean).join(", "),
                    kind: "place",
                    target: { lat: r.latitude, lon: r.longitude, zoom: zoomFor(r) },
                })) });
            } catch {
                if (!ctrl.signal.aborted) {
                    setRemoteResults({ query: name, options: [] });
                    setSearchErrorFor(name);
                }
            }
            finally {
                if (!ctrl.signal.aborted) {
                    setRemoteLoadingQuery(current => current === name ? null : current);
                }
            }
        }, 300);
        return () => { window.clearTimeout(id); ctrl.abort(); };
    }, [q, lang]);

    const options = useMemo(() => [...local, ...countryOptions, ...remote], [local, countryOptions, remote]);

    useEffect(() => {
        if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
    }, [active, open, listId]);

    const pick = async (o: Option) => {
        if (countryLoading) return;
        let target: Target;
        if (o.kind === "country") {
            // Opsi negara lokal belum punya koordinat; geocoding mencari titik tengahnya saat dipilih.
            setCountryLoading(true);
            setSearchErrorFor(null);
            try {
                const ctrl = new AbortController();
                const results = await searchGeocoding(o.countryName, "en", ctrl.signal);
                const country = results.find(r =>
                    r.country_code === o.countryCode && r.feature_code.startsWith("PCL"),
                ) ?? results.find(r => r.country_code === o.countryCode);
                if (!country) throw new Error(`No geocoding result for country ${o.countryCode}`);
                target = { lat: country.latitude, lon: country.longitude, zoom: 6 };
            } catch {
                setSearchErrorFor(q.trim());
                setCountryLoading(false);
                return;
            }
            setCountryLoading(false);
        } else {
            target = o.target;
        }
        onPick(target);
        setQ("");
        setActive(0);
        setOpen(false);
        inputRef.current?.blur();
    };

const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!options.length) return;
            e.preventDefault(); e.stopPropagation(); // jangan ikut menggerakkan menu pengaturan
            if (!open) { setOpen(true); return; }
            const d = e.key === "ArrowDown" ? 1 : -1;
            setActive(i => (i + d + options.length) % options.length);
        } else if (e.key === "Enter" && open && options[active]) {
            e.preventDefault();
            pick(options[active]);
        } else if (e.key === "Escape") {
            if (open || q) { e.stopPropagation(); setOpen(false); setQ(""); setActive(0); }
            else inputRef.current?.blur();
        }
    };

    const panel = colorblind
        ? "border-[#F0E442] bg-[#102A43] text-[#FFE66D]"
        : dark ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-200 bg-white text-slate-800";

    // Combobox mengikuti pola ARIA agar hasil bisa dipilih dengan keyboard maupun sentuhan.
    return (
        <div className='relative'>
            <input
                ref={inputRef}
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
                aria-label={t.regionPlaceholder}
                placeholder={t.regionPlaceholder}
                tabIndex={tabIndex}
                value={q}
                autoComplete="off"
                onChange={e => {
                    setQ(e.target.value);
                    setActive(0);
                    setSearchErrorFor(null);
                    setOpen(true);
                }}
                aria-busy={loading}
                onFocus={() => setOpen(true)}
                onBlur={() => window.setTimeout(() => setOpen(false), 120)} // beri waktu klik opsi
                onKeyDown={onKeyDown}
                className={`min-h-10 w-full rounded-xl border px-3 text-base shadow-sm backdrop-blur-md md:w-44 md:text-sm ${className}`}
            />
            {open && (
                <ul
                    id={listId}
                    role="listbox"
                    onMouseDown={e => e.preventDefault()}
                    className={`nice-scroll z-[1200] mt-1 max-h-64 overflow-y-auto rounded-xl border py-1 text-sm shadow-xl md:absolute md:left-0 md:top-full md:w-72 ${panel}`}
                >
                    {options.map((o, i) => (
                        <li
                            key={o.key}
                            id={`${listId}-${i}`}
                            role="option"
                            aria-selected={i === active}
                            onMouseEnter={() => setActive(i)}
                            onClick={() => pick(o)}
                            className={`cursor-pointer px-3 py-2 ${i === active ? (colorblind ? "bg-[#204765]" : dark ? "bg-slate-700" : "bg-sky-50") : ""}`}
                        >
                            <div className="font-medium">{o.label}</div>
                            {o.sub && <div className="text-xs opacity-70">{o.sub}</div>}
                        </li>
                    ))}
                    {loading && <li className="px-3 py-2 text-xs opacity-70">{t.searching}</li>}
                    {searchError && (
                        <li role="status" className="px-3 py-2 text-xs opacity-70">{t.regionSearchError}</li>
                    )}
                    {!loading && !searchError && q.trim().length >= 3 && options.length === 0 && (
                        <li className="px-3 py-2 text-xs opacity-70">{t.noRegion}</li>
                    )}
                </ul>
            )}
        </div>
    );


}