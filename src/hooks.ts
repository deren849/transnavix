import { useEffect, useRef, useState } from "react";

// Pintasan peta tidak boleh mengambil alih tombol saat fokus sedang di input atau editor.
export const isTyping = (t: EventTarget | null) => {
    const el = t as HTMLElement | null;
    return !!el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable)
};

export function useMediaQuery(query: string) {
    const [match, setMatch] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const mq = window.matchMedia(query);
        // Dengarkan perubahan ukuran layar dan lepas listener saat komponen tidak dipakai.
        const on = () => setMatch(mq.matches);
        on();
        mq.addEventListener("change", on);
        return () => mq.removeEventListener("change", on);
    }, [query])
    return match;
}

const SNAPS = [0.2, 0.5, 0.88];

// Sheet informasi bisa ditarik di ponsel, lalu dilepas ke salah satu tinggi yang nyaman.
export function useSheetDrag(enable: boolean, resetKey: unknown, onDismiss: () => void) {
    const [frac, setFrac] = useState(0.5);
    const [dragging, setDragging] = useState(false);
    const startRef = useRef({ y: 0, frac: 0.5 });

    useEffect(() => { setFrac(0.5); }, [resetKey]);

    const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
        if (!enable) return;
        // Pointer capture menjaga drag tetap terbaca walau jari keluar dari handle.
        e.currentTarget.setPointerCapture(e.pointerId);
        startRef.current = { y: e.clientY, frac };
        setDragging(true);
    };

    const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
        if (!dragging) return;
        const dy = startRef.current.y - e.clientY; // geser ke atas = positif
        const next = startRef.current.frac + dy / window.innerHeight;
        setFrac(Math.min(0.92, Math.max(0.08, next)));
    };

    const end = () => {
        if (!dragging) return;
        setDragging(false);
        // Tarikan pendek ke bawah menutup sheet; selain itu sheet kembali ke titik snap terdekat.
        if (frac < 0.13) { onDismiss(); return; } 
        setFrac(SNAPS.reduce((a, b) => (Math.abs(b - frac) < Math.abs(a - frac) ? b : a)));
    };

    return {
        frac, dragging,
        handleProps: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end },
    }

}