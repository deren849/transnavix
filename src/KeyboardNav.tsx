import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { isTyping } from "./hooks.ts";

const DIR: Record<string, [number, number]> = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };

export default function KeyboardNav() {
    const map = useMap();
    useEffect(() => {
        // Simpan tombol yang sedang ditekan supaya pan terasa berkelanjutan, bukan bertahap.
        const held = new Set<string>();
        let raf = 0;
        let fast = false;

        const step = () => {
            let dx = 0, dy = 0;
            held.forEach(k => { dx += DIR[k][0]; dy += DIR[k][1]; });
            if (dx || dy) {
                // Shift mempercepat gerak; requestAnimationFrame menyamakan pan dengan refresh layar.
                const px = fast ? 36 : 14; // Shift = ngebut
                map.panBy([dx * px, dy * px], { animate: false });
            }
            raf = held.size ? requestAnimationFrame(step) : 0;
        };

        const onDown = (e: KeyboardEvent) => {
            if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
            const k = e.key.toLowerCase();
            fast = e.shiftKey;
            if (k in DIR) {
                e.preventDefault();
                held.add(k);
                if (!raf) raf = requestAnimationFrame(step);
            } else if (!e.repeat && k === "q") map.zoomOut();
            else if (!e.repeat && k === "e") map.zoomIn()
        };
        // Hentikan tombol yang tersimpan saat fokus jendela hilang agar peta tidak terus bergerak.
        const onUp = (e: KeyboardEvent) => { held.delete(e.key.toLocaleLowerCase()); fast = e.shiftKey; }
        const clear = () => held.clear();

         window.addEventListener("keydown", onDown);
        window.addEventListener("keyup", onUp);
        window.addEventListener("blur", clear);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener("keydown", onDown);
            window.removeEventListener("keyup", onUp);
            window.removeEventListener("blur", clear);
        };
    }, [map]);
    return null
}