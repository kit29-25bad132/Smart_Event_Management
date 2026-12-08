"use client";
import { useEffect, useState } from "react";
import { getEvents, getVenues, createEvent, cancelEvent, Venue } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function ManageEvents() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [msg, setMsg] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const fail = (e: Error) => setMsg(e.message);
  const load = () => getEvents().then(setEvents).catch(fail);
  useEffect(() => { load(); getVenues().then(setVenues).catch(fail); }, []);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (f.ends <= f.starts) return setMsg("End time must be after start time.");
    try {
      await createEvent({ title: f.title, venue_id: f.venue, capacity: Number(f.capacity), starts_at: new Date(f.starts).toISOString(), ends_at: new Date(f.ends).toISOString() });
      form.reset(); setMsg("Event created."); load();
    } catch (err) { fail(err as Error); }
  }
  async function cancel(id: string) {
    if (confirmId !== id) return setConfirmId(id);
    try { await cancelEvent(id); setMsg("Event cancelled."); load(); } catch (err) { fail(err as Error); }
  }
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-bold">Manage events</h1>
      <form onSubmit={add} className="card grid gap-3 sm:grid-cols-2">
        <input className="field" name="title" placeholder="Event title" required />
        <select className="field" name="venue" required>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
        <label>Starts<input className="field" name="starts" type="datetime-local" required /></label>
        <label>Ends<input className="field" name="ends" type="datetime-local" required /></label>
        <input className="field" name="capacity" type="number" min="1" placeholder="Capacity" required />
        <button className="btn">Create event</button>
      </form>
      <p role="status">{msg}</p>
      {events.map((ev) => (
        <div key={ev.id} className="card flex justify-between gap-3">
          <span>{ev.title}</span>
          <button className="text-coral" onClick={() => cancel(ev.id)}>{confirmId === ev.id ? "Confirm cancel" : "Cancel event"}</button>
        </div>
      ))}
    </div>
  );
}
