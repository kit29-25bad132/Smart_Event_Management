"use client";
import { useEffect, useRef } from "react";

// Shared popup: dark see-through overlay, close button, Escape key, and a layout that fits phones, tablets and desktops.
export default function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    box.current?.focus();
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", key); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="toast-in card relative max-h-[90vh] w-full overflow-y-auto rounded-b-none px-5 pb-6 pt-14 shadow-2xl outline-none sm:max-w-md sm:rounded-2xl sm:pb-5">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-ink/10 text-2xl leading-none hover:bg-ink/20">×</button>
        {children}
      </div>
    </div>
  );
}
