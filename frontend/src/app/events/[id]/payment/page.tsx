"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { clearDraft, createBooking, Draft, loadDraft } from "@/lib/bookings";
import { rupee, totals } from "@/lib/pricing";
import { showToast } from "@/lib/toast";
import { getEvent, myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

const BANKS = ["State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak Mahindra Bank"];
type Method = "upi" | "card" | "netbanking";

export default function Payment() {
  const id = String(useParams().id);
  const router = useRouter();
  const [event, setEvent] = useState<EventItem>();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [already, setAlready] = useState(false);
  const [method, setMethod] = useState<Method>("upi");
  const [f, setF] = useState({ upi: "", cardNo: "", cardName: "", expiry: "", cvv: "", bank: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!(localStorage.getItem("token") ?? sessionStorage.getItem("token"))) return void router.replace("/login?next=" + encodeURIComponent(`/events/${id}`));
    const d = loadDraft();
    if (!d || d.eventId !== id) return void router.replace(`/events/${id}`);
    setDraft(d);
    getEvent(id).then((e) => (e ? setEvent(e) : router.replace("/events"))).catch((e) => setMsg(e.message));
    myRegistrations().then((r) => setAlready(r.some((x) => x.event.id === id))).catch(() => {});
  }, [id, router]);

  if (!draft || !event) return <p>{msg || "Loading…"}</p>;
  const sum = totals(draft.price, draft.qty);
  const free = sum.total === 0;
  const set = (k: string, v: string) => setF({ ...f, [k]: v });

  function validate() {
    const e: Record<string, string> = {};
    if (free) return e;
    if (method === "upi" && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(f.upi.trim())) e.upi = "Enter a valid UPI ID, for example name@bank.";
    if (method === "card") {
      if (!/^\d{16}$/.test(f.cardNo.replace(/\s/g, ""))) e.cardNo = "Enter a 16-digit card number.";
      if (f.cardName.trim().length < 2) e.cardName = "Enter the name on the card.";
      const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(f.expiry);
      if (!m || new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59) < new Date()) e.expiry = "Enter a valid future expiry, MM/YY.";
      if (!/^\d{3,4}$/.test(f.cvv)) e.cvv = "Enter the 3 or 4 digit CVV.";
    }
    if (method === "netbanking" && !f.bank) e.bank = "Choose your bank.";
    return e;
  }

  async function pay() {
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length || already) return;
    setBusy(true); setMsg("");
    try {
      await new Promise((r) => setTimeout(r, 1500)); // simulated processing. INTEGRATION POINT: start the real payment here
      const b = await createBooking(draft!, event!.title, free ? "free" : method);
      clearDraft();
      showToast({ title: event!.title, bookingId: b.id, qty: b.qty });
      router.push("/registrations");
    } catch (e) { setMsg((e as Error).message || "Booking failed. Please try again."); setBusy(false); }
  }
  const err = (k: string) => errors[k] && <p className="text-sm text-coral">{errors[k]}</p>;

  return (
    <div className="space-y-4">
      <Link href={`/events/${id}`} className="text-brand">← Back to event</Link>
      <h1 className="text-3xl font-bold">Payment</h1>
      <p className="rounded-xl bg-marigold/30 p-3 font-semibold">TEST MODE: this is a simulated payment for demonstration. No money is charged, and no card details are sent or saved.</p>
      {already && <p className="rounded-xl bg-coral/10 p-3 text-coral">You already have a booking for this event. <Link href="/registrations" className="underline">View my ticket</Link></p>}
      <div className="grid gap-4 md:grid-cols-5">
        <section className="card space-y-3 md:col-span-3">
          <h2 className="section-title">Payment method</h2>
          {free ? <p>This booking is free. No payment is needed.</p> : (
            <>
              <div role="radiogroup" className="flex flex-wrap gap-2">
                {([["upi", "UPI"], ["card", "Credit / Debit card"], ["netbanking", "Net banking"]] as const).map(([k, l]) => (
                  <button key={k} role="radio" aria-checked={method === k} onClick={() => { setMethod(k); setErrors({}); }} className={`rounded-full border-2 px-4 py-1.5 font-semibold ${method === k ? "border-brand bg-brand text-white" : "border-brand/40"}`}>{l}</button>
                ))}
              </div>
              {method === "upi" && <label className="block text-sm">UPI ID<input className="field" placeholder="name@bank" autoComplete="off" value={f.upi} onChange={(e) => set("upi", e.target.value)} />{err("upi")}</label>}
              {method === "card" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm sm:col-span-2">Card number<input className="field" inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000 0000" maxLength={19} value={f.cardNo} onChange={(e) => set("cardNo", e.target.value.replace(/[^\d]/g, "").replace(/(.{4})/g, "$1 ").trim())} />{err("cardNo")}</label>
                  <label className="text-sm sm:col-span-2">Name on card<input className="field" autoComplete="off" value={f.cardName} onChange={(e) => set("cardName", e.target.value)} />{err("cardName")}</label>
                  <label className="text-sm">Expiry (MM/YY)<input className="field" placeholder="MM/YY" maxLength={5} autoComplete="off" value={f.expiry} onChange={(e) => set("expiry", e.target.value)} />{err("expiry")}</label>
                  <label className="text-sm">CVV<input className="field" type="password" inputMode="numeric" maxLength={4} autoComplete="off" value={f.cvv} onChange={(e) => set("cvv", e.target.value.replace(/\D/g, ""))} />{err("cvv")}</label>
                </div>
              )}
              {method === "netbanking" && <label className="block text-sm">Bank<select className="field" value={f.bank} onChange={(e) => set("bank", e.target.value)}><option value="">Choose your bank</option>{BANKS.map((b) => <option key={b}>{b}</option>)}</select>{err("bank")}</label>}
            </>
          )}
          <p role="alert" className="text-coral">{msg}</p>
          <button className="btn w-full" onClick={pay} disabled={busy || already}>{busy ? "Processing (simulated)…" : free ? "Confirm free registration" : `Pay ${rupee(sum.total)} (simulated)`}</button>
        </section>
        <aside className="card h-fit space-y-2 md:col-span-2">
          <h2 className="section-title">Order summary</h2>
          <p className="font-bold">{event.title}</p>
          <p className="text-sm opacity-70">{new Date(event.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}{event.venue ? ` · ${event.venue}` : ""}</p>
          <p className="flex justify-between"><span>{draft.ticketName} × {draft.qty}</span><span>{rupee(sum.subtotal)}</span></p>
          <p className="flex justify-between text-sm opacity-80"><span>GST (18%)</span><span>{rupee(sum.gst)}</span></p>
          <p className="flex justify-between text-sm opacity-80"><span>Convenience fee</span><span>{rupee(sum.fee)}</span></p>
          <p className="flex justify-between border-t border-ink/10 pt-2 text-xl font-bold"><span>Total payable</span><span>{rupee(sum.total)}</span></p>
          <p className="text-xs opacity-60">Booked for {draft.name} · {draft.email}</p>
        </aside>
      </div>
    </div>
  );
}
