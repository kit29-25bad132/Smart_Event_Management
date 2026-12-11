"use client";
import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import type { ToastData } from "@/lib/toast";

// Booking confirmation popup. It opens after a successful booking and stays until the user closes it.
export default function ToastHost() {
  const { t } = useT();
  const [toast, setToast] = useState<ToastData | null>(null);
  useEffect(() => {
    const on = (e: Event) => setToast((e as CustomEvent<ToastData>).detail);
    window.addEventListener("app-toast", on);
    return () => window.removeEventListener("app-toast", on);
  }, []);
  const close = useCallback(() => setToast(null), []);
  return (
    <Modal open={!!toast} onClose={close} title={t("Booking confirmed")}>
      {toast && (
        <div className="space-y-3 text-center sm:text-left">
          <p className="text-4xl sm:text-3xl">✓</p>
          <h2 className="text-xl font-bold">{t("You are successfully registered for {title}!", { title: toast.title })}</h2>
          <p className="text-sm opacity-80">{t("Booking ID:")} <b>{toast.bookingId}</b> · {t("Tickets:")} {toast.qty}</p>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <Link href="/registrations" onClick={close} className="btn text-center sm:flex-1">{t("View Ticket")}</Link>
            <button type="button" onClick={close} className="rounded-xl border border-ink/20 px-4 py-2 font-semibold sm:flex-1">{t("Close")}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
