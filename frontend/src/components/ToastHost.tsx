"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ToastData } from "@/lib/toast";

export default function ToastHost() {
  const [toast, setToast] = useState<ToastData | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const on = (e: Event) => { setToast((e as CustomEvent<ToastData>).detail); clearTimeout(timer); timer = setTimeout(() => setToast(null), 10000); };
    window.addEventListener("app-toast", on);
    return () => { window.removeEventListener("app-toast", on); clearTimeout(timer); };
  }, []);
  if (!toast) return null;
  return (
    <div role="status" aria-live="polite" className="toast-in fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md rounded-2xl bg-ink p-4 text-white shadow-2xl">
      <p className="font-bold">✓ You are successfully registered for {toast.title}!</p>
      <p className="mt-1 text-sm opacity-80">Booking ID: <b>{toast.bookingId}</b> · Tickets: {toast.qty}</p>
      <div className="mt-3 flex items-center gap-4">
        <Link href="/registrations" onClick={() => setToast(null)} className="btn !bg-marigold !py-1 !text-ink">View Ticket</Link>
        <button onClick={() => setToast(null)} className="text-sm opacity-80">Dismiss</button>
      </div>
    </div>
  );
}
