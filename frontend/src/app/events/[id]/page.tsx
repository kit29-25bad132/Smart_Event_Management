"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import EventCard from "@/components/EventCard";
import Reviews from "@/components/Reviews";
import { savedIds } from "@/components/EventPass";
import { categoryOf, styleOf } from "@/lib/categories";
import { addToCalendar } from "@/lib/calendar";
import { logActivity } from "@/lib/local";
import { addNote } from "@/lib/notify";
import { getEvent, getEvents, register } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function EventDetails() {
  const id = String(useParams().id);
  const [event, setEvent] = useState<EventItem>();
  const [others, setOthers] = useState<EventItem[]>([]);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [now, setNow] = useState(0);

  async function load() {
    try {
      const e = await getEvent(id);
      if (!e) return setMsg("Event not found.");
      setEvent({ ...e });
      const all = await getEvents();
      setOthers(all.filter((x) => x.id !== id && categoryOf(x) === categoryOf(e)).slice(0, 2));
    } catch (err) { setMsg((err as Error).message); }
  }
  useEffect(() => { setNow(Date.now()); setSaved(savedIds().includes(id)); load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!event) return <p>{msg || "Loading…"}</p>;
  const cat = categoryOf(event);
  const c = styleOf(cat);
  const start = new Date(event.starts_at);
  const end = event.ends_at ? new Date(event.ends_at) : null;
  const hours = end ? Math.round(((+end - +start) / 3600000) * 10) / 10 : 0;
  const taken = event.registered;
  const full = taken !== undefined && taken >= event.capacity;
  const until = +start - now;
  const when = until > 0 ? `Starts in ${Math.floor(until / 86400000)} days ${Math.floor((until % 86400000) / 3600000)} hours` : "This event has already started";

  async function join() {
    setBusy(true); setMsg("");
    try { await register(id); setOk(true); setMsg("You are registered. Your ticket is in My tickets."); logActivity(`Registered for ${event!.title}`); addNote(`reg-${id}-${Date.now()}`, "registered", `You are registered for ${event!.title}.`, "/registrations"); addNote(`tkt-${id}-${Date.now()}`, "ticket", `Your ticket for ${event!.title} is ready.`, "/registrations"); await load(); }
    catch (err) { setOk(false); setMsg((err as Error).message); }
    setBusy(false);
  }
  function toggleSave() {
    const rest = savedIds().filter((i) => i !== id);
    localStorage.setItem("saved", JSON.stringify(saved ? rest : [...rest, id]));
    setSaved(!saved);
  }
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue ?? event.title)}`;

  return (
    <div className="space-y-6">
      <Link href="/events" className="text-brand">← All events</Link>
      <section className="fade-up flex min-h-48 flex-col justify-end rounded-3xl p-6 text-white" style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}>
        <span className="badge w-fit !bg-white/25 !text-white">{c.icon} {cat}</span>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{event.title}</h1>
        <p className="opacity-85">{when}</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          <section className="card"><h2 className="section-title">About this event</h2><p className="mt-2">{event.description || "No description yet."}</p></section>
          <section className="card">
            <h2 className="section-title">Schedule and venue</h2>
            <dl className="mt-2 grid gap-2 sm:grid-cols-2">
              <div><dt className="text-sm opacity-60">Date</dt><dd className="font-semibold">{start.toLocaleDateString("en-IN", { dateStyle: "full" })}</dd></div>
              <div><dt className="text-sm opacity-60">Time</dt><dd className="font-semibold">{start.toLocaleTimeString("en-IN", { timeStyle: "short" })}{end ? ` to ${end.toLocaleTimeString("en-IN", { timeStyle: "short" })} (${hours} h)` : ""}</dd></div>
              <div><dt className="text-sm opacity-60">Venue</dt><dd className="font-semibold">{event.venue ?? "To be announced"}</dd></div>
              <div><dt className="text-sm opacity-60">Directions</dt><dd><a href={maps} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand">Open in Google Maps ↗</a></dd></div>
            </dl>
          </section>
        </div>

        <aside className="card h-fit space-y-3">
          <h2 className="section-title">Registration</h2>
          {taken === undefined ? <p>Capacity: {event.capacity} seats</p> : (
            <>
              <div className="h-3 rounded-full bg-ink/10"><div className="h-3 rounded-full" style={{ width: `${Math.min(100, (taken / event.capacity) * 100)}%`, background: full ? "#E5484D" : c.from }} /></div>
              <p className={`font-semibold ${full ? "text-coral" : "text-teal-brand"}`}>{full ? "Fully booked" : `${event.capacity - taken} of ${event.capacity} seats left`}</p>
            </>
          )}
          <button className="btn w-full" onClick={join} disabled={busy || full}>{full ? "Fully booked" : busy ? "Registering…" : "Register now"}</button>
          <p role="status" className={ok ? "text-teal-brand" : "text-coral"}>{msg}</p>
          {ok && <Link href="/registrations" className="block font-semibold text-brand">Go to my tickets →</Link>}
          <div className="flex flex-wrap gap-4 border-t border-ink/10 pt-3 text-sm font-semibold text-brand">
            <button onClick={toggleSave}>{saved ? "♥ Saved" : "♡ Save"}</button>
            <button onClick={() => addToCalendar(event.title, event.starts_at, event.ends_at)}>Add to calendar</button>
            <button onClick={() => navigator.clipboard.writeText(window.location.href).then(() => { setOk(true); setMsg("Link copied."); })}>Copy link</button>
          </div>
        </aside>
      </div>

      <Reviews event={event} />

      {others.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">More {cat.toLowerCase()} events</h2>
          <div className="grid gap-4 sm:grid-cols-2">{others.map((e) => <EventCard key={e.id} event={e} />)}</div>
        </section>
      )}
    </div>
  );
}
