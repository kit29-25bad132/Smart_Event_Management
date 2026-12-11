"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import QrCode from "@/components/QrCode";
import { addToCalendar } from "@/lib/calendar";
import { getProfile, logActivity } from "@/lib/local";
import { addNote } from "@/lib/notify";
import { bookingFor } from "@/lib/bookings";
import { rupee } from "@/lib/pricing";
import { attendance, downloadTicket, payloadOf, ticketId } from "@/lib/ticket";
import { cancelRegistration, getMe, myRegistrations } from "@/services/api";
import type { Registration } from "@/lib/mocks";

const endOf = (e: Registration["event"]) => (e.ends_at ? +new Date(e.ends_at) : +new Date(e.starts_at) + 7200000);

function clashes(list: Registration[]) {
  const out: string[] = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    if (+new Date(a.event.starts_at) < endOf(b.event) && +new Date(b.event.starts_at) < endOf(a.event)) out.push(`${a.event.title} and ${b.event.title} overlap.`);
  }));
  return out;
}

export default function Tickets() {
  const { t } = useT();
  const [list, setList] = useState<Registration[]>();
  const [who, setWho] = useState("");
  const [att, setAtt] = useState<Record<string, { at: number }>>({});
  const [now, setNow] = useState(0);
  const [confirmId, setConfirmId] = useState<string>();
  const [msg, setMsg] = useState("");
  const load = () => myRegistrations().then(setList).catch((e) => setMsg(e.message));
  useEffect(() => {
    setNow(Date.now()); setAtt(attendance());
    load();
    getMe().then((m) => setWho(getProfile().name || m.email)).catch(() => {});
  }, []);

  async function cancel(id: string) {
    if (confirmId !== id) return setConfirmId(id);
    try {
      const title = list?.find((r) => r.event.id === id)?.event.title ?? "an event";
      await cancelRegistration(id); logActivity(`Cancelled registration for ${title}`); addNote(`cx-${id}-${Date.now()}`, "cancelled", `Your registration for ${title} was cancelled.`, "/registrations"); setConfirmId(undefined); await load();
    } catch (e) { setMsg((e as Error).message); }
  }
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setMsg("Ticket code copied."));

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">{t("My tickets")}</h1>
      <p className="text-coral" role="alert">{msg}</p>
      {clashes(list ?? []).map((c) => <p key={c} className="rounded-lg bg-marigold/30 p-2">⚠ Time clash: {c}</p>)}
      {!list && <div className="h-40 animate-pulse rounded-2xl bg-ink/10" />}
      {list?.length === 0 && <div className="card text-center"><p className="text-4xl">🎟️</p><p className="mt-2">No tickets yet.</p><Link href="/events" className="btn mt-3">Find an event</Link></div>}
      <div className="grid gap-4 md:grid-cols-2">
        {list?.map((r) => {
          const e = r.event;
          const used = att[r.id];
          const past = endOf(e) < now;
          const payload = payloadOf(r.id, e.id);
          const when = new Date(e.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
          return (
            <article key={r.id} className="card card-lift overflow-hidden !p-0">
              <div className="hero flex items-center justify-between p-3 text-white"><b>SmartEvent ticket</b>
                <span className="badge !bg-white/25 !text-white">{used ? `✓ ${t("Checked in")}` : past ? t("Past") : t("Confirmed")}</span></div>
              <div className="flex flex-wrap gap-4 p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <Link href={`/events/${e.id}`} className="text-lg font-bold">{e.title}</Link>
                  <p className="text-sm"><span className="opacity-60">{t("Ticket ID")}</span> <b>{ticketId(r.id)}</b></p>
                  {bookingFor(e.id) && <p className="text-sm"><span className="opacity-60">Booking</span> <b>{bookingFor(e.id)!.id}</b> · {bookingFor(e.id)!.ticketName} × {bookingFor(e.id)!.qty} · {rupee(bookingFor(e.id)!.total)} (simulated payment)</p>}
                  <p className="text-sm"><span className="opacity-60">{t("Participant")}</span> {who || "…"}</p>
                  <p className="text-sm"><span className="opacity-60">Date</span> {when}</p>
                  <p className="text-sm"><span className="opacity-60">Venue</span> {e.venue ?? "To be announced"}</p>
                </div>
                <QrCode value={payload} />
              </div>
              <div className="flex flex-wrap gap-4 border-t border-ink/10 p-3 text-sm font-semibold">
                <button className="text-brand" onClick={() => downloadTicket({ id: ticketId(r.id), title: e.title, when, venue: e.venue ?? "To be announced", who, payload }).catch(() => setMsg("Could not create the ticket image."))}>{t("Download")}</button>
                <button className="text-brand" onClick={() => copy(payload)}>Copy code</button>
                <button className="text-brand" onClick={() => addToCalendar(e.title, e.starts_at, e.ends_at)}>{t("Add to calendar")}</button>
                <button className="ml-auto text-coral" onClick={() => cancel(e.id)}>{confirmId === e.id ? "Tap again to cancel" : t("Cancel registration")}</button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
