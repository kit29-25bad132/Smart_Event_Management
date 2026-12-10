"use client";
import { useEffect, useState } from "react";
import { getVenues, saveVenue, Venue } from "@/services/api";

export default function ManageVenues() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [edit, setEdit] = useState<Venue | "new" | null>(null);
  const [msg, setMsg] = useState("");
  const load = () => getVenues().then(setVenues).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      await saveVenue({ name: f.name.trim(), location: f.location.trim(), capacity: Number(f.capacity) }, edit && edit !== "new" ? edit.id : undefined);
      setMsg("Venue saved."); setEdit(null); load();
    } catch (err) { setMsg((err as Error).message); }
  }
  const cur = edit && edit !== "new" ? edit : null;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-3xl font-bold">Venues</h1><button className="btn" onClick={() => setEdit("new")}>+ New venue</button></div>
      <p role="status">{msg}</p>
      {edit && (
        <form key={cur?.id ?? "new"} onSubmit={submit} className="card grid gap-3 sm:grid-cols-3">
          <label className="text-sm">Name<input className="field" name="name" defaultValue={cur?.name} required /></label>
          <label className="text-sm">Location<input className="field" name="location" defaultValue={cur?.location} required /></label>
          <label className="text-sm">Capacity<input className="field" name="capacity" type="number" min="1" defaultValue={cur?.capacity} required /></label>
          <div className="flex gap-3 sm:col-span-3"><button className="btn">Save</button><button type="button" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}
      <div className="card divide-y divide-ink/10 !p-0">
        {venues.map((v) => <div key={v.id} className="flex items-center justify-between p-4"><span><b>{v.name}</b><br /><span className="text-sm opacity-60">{v.location} · {v.capacity} seats</span></span><button className="font-semibold text-brand" onClick={() => setEdit(v)}>Edit</button></div>)}
        {venues.length === 0 && <p className="p-4 opacity-70">No venues yet.</p>}
      </div>
      <p className="text-xs opacity-60">Map position, facilities and parking are edited on the public Venues page.</p>
    </div>
  );
}
