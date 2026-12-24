"use client";
import { useCallback, useEffect, useState } from "react";
import { cancelEvent, createEvent, getAdminEvents, getVenues, NewEvent, updateEvent, Venue } from "@/services/api";
import type { EventItem } from "@/lib/types";

const local = (iso?: string) => { if (!iso) return ""; const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export default function ManageEvents() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [edit, setEdit] = useState<EventItem | "new" | null>(null);
  const [msg, setMsg] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const fail = useCallback((e: Error) => setMsg(e.message), []);
  const load = useCallback(() => getAdminEvents().then(setEvents).catch(fail), [fail]);
  useEffect(() => { load(); getVenues().then(setVenues).catch(fail); }, [load, fail]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (f.ends <= f.starts) return setMsg("End time must be after start time.");
    const data = { title: f.title.trim(), description: f.description, venue_id: f.venue, capacity: Number(f.capacity), starts_at: new Date(f.starts).toISOString(), ends_at: new Date(f.ends).toISOString() };
    try {
      if (edit === "new") await createEvent(data as NewEvent); else if (edit) await updateEvent(edit.id, data);
      setMsg(edit === "new" ? "Event created." : "Event updated."); setEdit(null); load();
    } catch (err) { fail(err as Error); }
  }
  async function cancel(id: string) {
    if (confirmId !== id) return setConfirmId(id);
    try { await cancelEvent(id); setMsg("Event cancelled."); setConfirmId(""); load(); } catch (err) { fail(err as Error); }
  }
  const cur = edit && edit !== "new" ? edit : null;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-3xl font-bold">Events</h1><button className="btn" onClick={() => setEdit("new")}>+ New event</button></div>
      <p role="status">{msg}</p>
      {edit && (
        <form key={cur?.id ?? "new"} onSubmit={submit} className="card grid gap-3 sm:grid-cols-2">
          <h2 className="section-title sm:col-span-2">{cur ? "Edit event" : "New event"}</h2>
          <label className="text-sm">Title<input className="field" name="title" defaultValue={cur?.title} required /></label>
          <label className="text-sm">Venue<select className="field" name="venue" defaultValue={cur?.venue_id ?? venues.find((v) => v.name === cur?.venue)?.id} required>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          <label className="text-sm">Starts<input className="field" name="starts" type="datetime-local" defaultValue={local(cur?.starts_at)} required /></label>
          <label className="text-sm">Ends<input className="field" name="ends" type="datetime-local" defaultValue={local(cur?.ends_at)} required /></label>
          <label className="text-sm">Capacity<input className="field" name="capacity" type="number" min="1" defaultValue={cur?.capacity} required /></label>
          <label className="text-sm sm:col-span-2">Description<textarea className="field" name="description" rows={3} defaultValue={cur?.description} /></label>
          <div className="flex gap-3 sm:col-span-2"><button className="btn">{cur ? "Save changes" : "Create event"}</button><button type="button" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}
      <div className="card divide-y divide-ink/10 !p-0">
        {events.length === 0 && <p className="p-4 opacity-70">No events yet.</p>}
        {events.map((ev) => (
          <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <span><b>{ev.title}</b> <span className="badge !bg-ink/10 !text-ink dark:!text-white">{ev.status}</span><br /><span className="text-sm opacity-60">{new Date(ev.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {ev.venue ?? "No venue"}</span></span>
            <span className="flex gap-4 text-sm font-semibold">{ev.status !== "CANCELLED" && ev.status !== "COMPLETED" && <button className="text-brand" onClick={() => setEdit(ev)}>Edit</button>}{ev.status !== "CANCELLED" && ev.status !== "COMPLETED" && <button className="text-coral" onClick={() => cancel(ev.id)}>{confirmId === ev.id ? "Tap again to cancel event" : "Cancel event"}</button>}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
