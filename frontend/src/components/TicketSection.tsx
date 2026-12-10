"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveDraft } from "@/lib/bookings";
import { getProfile } from "@/lib/local";
import { INSTRUCTIONS, organizerOf, rupee, ticketTypes, totals } from "@/lib/pricing";
import { getMe } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function TicketSection({ event, signedIn, registered, full }: { event: EventItem; signedIn: boolean | null; registered: boolean; full: boolean }) {
  const router = useRouter();
  const types = ticketTypes(event);
  const [typeId, setTypeId] = useState(types[0].id);
  const [qty, setQty] = useState(1);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!signedIn) return;
    const p = getProfile();
    getMe().then((m) => setForm((f) => ({ name: f.name || p.name || "", email: f.email || m.email, phone: f.phone || p.phone || "" }))).catch(() => {});
  }, [signedIn]);

  const left = event.registered === undefined ? 10 : Math.max(0, event.capacity - event.registered);
  const maxQty = Math.max(1, Math.min(10, left));
  const type = types.find((x) => x.id === typeId) ?? types[0];
  const sum = totals(type.price, qty);
  const set = (k: string, v: string) => setForm({ ...form, [k]: v });

  function proceed(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errs.email = "Enter a valid email address.";
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, "").replace(/^\+91/, ""))) errs.phone = "Enter a valid 10-digit mobile number.";
    if (qty < 1 || qty > maxQty) errs.qty = `Choose between 1 and ${maxQty} tickets.`;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    saveDraft({ eventId: event.id, ticketId: type.id, ticketName: type.name, price: type.price, qty, name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() });
    router.push(`/events/${event.id}/payment`);
  }
  const err = (k: string) => errors[k] && <p className="text-sm text-coral">{errors[k]}</p>;

  return (
    <section id="book" className="card space-y-4">
      <h2 className="section-title">Tickets</h2>
      <p className="text-sm opacity-70">Organizer: <b>{organizerOf(event)}</b></p>
      <div role="radiogroup" aria-label="Ticket category" className="grid gap-3 sm:grid-cols-3">
        {types.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={x.id === typeId} onClick={() => setTypeId(x.id)} className={`rounded-2xl border-2 p-3 text-left transition ${x.id === typeId ? "border-brand bg-brand/10" : "border-ink/10"}`}>
            <b>{x.name}</b><p className="text-xl font-bold text-brand">{x.price === 0 ? "Free" : rupee(x.price)}</p><p className="text-xs opacity-70">{x.perks}</p>
          </button>
        ))}
      </div>
      <p className="text-xs opacity-60">Sample prices for demonstration.</p>

      {registered ? <p className="rounded-xl bg-teal-brand/15 p-3 font-semibold text-teal-brand">✓ You already hold a ticket for this event.</p>
        : full ? <p className="rounded-xl bg-coral/10 p-3 font-semibold text-coral">This event is fully booked.</p>
        : signedIn === false ? <Link href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`} className="btn inline-block">Register Now</Link>
        : (
          <form onSubmit={proceed} noValidate className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Full name<input className="field" value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />{err("name")}</label>
            <label className="text-sm">Email<input className="field" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />{err("email")}</label>
            <label className="text-sm">Phone number<input className="field" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" />{err("phone")}</label>
            <div className="text-sm">Quantity
              <div className="flex items-center gap-3"><button type="button" className="btn !px-3" aria-label="Fewer tickets" onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b className="w-6 text-center">{qty}</b><button type="button" className="btn !px-3" aria-label="More tickets" onClick={() => setQty(Math.min(maxQty, qty + 1))}>+</button></div>{err("qty")}
            </div>
            <div className="rounded-2xl bg-ink/5 p-4 sm:col-span-2" aria-live="polite">
              <h3 className="font-bold">Booking summary</h3>
              <p className="flex justify-between"><span>{type.name} × {qty}</span><span>{rupee(sum.subtotal)}</span></p>
              <p className="flex justify-between text-sm opacity-80"><span>GST (18%)</span><span>{rupee(sum.gst)}</span></p>
              <p className="flex justify-between text-sm opacity-80"><span>Convenience fee</span><span>{rupee(sum.fee)}</span></p>
              <p className="mt-1 flex justify-between border-t border-ink/10 pt-1 text-lg font-bold"><span>Total</span><span>{rupee(sum.total)}</span></p>
            </div>
            <button className="btn sm:col-span-2">Proceed to Payment</button>
          </form>
        )}
      <div><h3 className="font-bold">Event instructions</h3><ul className="ml-5 list-disc text-sm opacity-80">{INSTRUCTIONS.map((i) => <li key={i}>{i}</li>)}</ul></div>
    </section>
  );
}
