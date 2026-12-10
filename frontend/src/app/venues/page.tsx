"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { getEvents, getRole, getVenues, Venue } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

const VenueMap = dynamic(() => import("@/components/VenueMap"), { ssr: false, loading: () => <div className="h-80 animate-pulse rounded-2xl bg-ink/10" /> });

type Info = { address?: string; phone?: string; lat?: number; lng?: number; facilities?: string; parking?: string; accessibility?: string };
const KEY = "venue-info";

const km = (a: [number, number], b: [number, number]) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
async function geocode(q: string): Promise<[number, number] | null> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
  const d = await r.json();
  return d[0] ? [Number(d[0].lat), Number(d[0].lon)] : null;
}

export default function Venues() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [admin, setAdmin] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState("");
  const [origin, setOrigin] = useState<[number, number] | null>(null);
  const [from, setFrom] = useState("");
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    setNow(Date.now());
    try { setInfo(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { /* none saved */ }
    getVenues().then(setVenues).catch((e) => setError(`${e.message}. Log in to see venues.`));
    getEvents().then(setEvents).catch(() => {});
    getRole().then((r) => setAdmin(r === "ADMIN")).catch(() => {});
  }, []);

  const dist = (v: Venue) => { const i = info[v.id]; return origin && i?.lat != null && i?.lng != null ? km(origin, [i.lat, i.lng]) : null; };
  const shown = venues
    .filter((v) => `${v.name} ${v.location} ${info[v.id]?.address ?? ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (dist(a) ?? 1e9) - (dist(b) ?? 1e9));
  const pins = useMemo(() => shown.filter((v) => info[v.id]?.lat != null && info[v.id]?.lng != null).map((v) => ({ id: v.id, name: v.name, lat: info[v.id].lat!, lng: info[v.id].lng! })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [venues, info, q]);
  const pick = useCallback((id: string) => { setSel(id); setEdit(null); }, []);
  const v = venues.find((x) => x.id === sel);
  const i = v ? info[v.id] ?? {} : {};

  function save(next: Info) {
    if (!v) return;
    const all = { ...info, [v.id]: next };
    setInfo(all); localStorage.setItem(KEY, JSON.stringify(all)); setEdit(null); setMsg("Venue details saved on this device.");
  }
  async function findOnMap() {
    if (!edit) return;
    setMsg("Searching…");
    try {
      const p = await geocode(edit.address || `${v?.name} ${v?.location}`);
      if (!p) return setMsg("Address not found. Try adding the city.");
      setEdit({ ...edit, lat: p[0], lng: p[1] }); setMsg("Location found. Check it, then save.");
    } catch { setMsg("Could not reach the map search service."); }
  }
  async function setOriginByText() {
    if (!from.trim()) return;
    setMsg("Searching…");
    try { const p = await geocode(from); if (p) { setOrigin(p); setMsg(`Distances are measured from ${from}.`); } else setMsg("Place not found."); }
    catch { setMsg("Could not reach the map search service."); }
  }
  const locate = () => navigator.geolocation?.getCurrentPosition(
    (p) => { setOrigin([p.coords.latitude, p.coords.longitude]); setMsg("Distances are measured from your location."); },
    () => setMsg("Location permission was denied."), { timeout: 8000 });
  const directions = v ? (i.lat != null && i.lng != null ? `${i.lat},${i.lng}` : encodeURIComponent(`${v.name} ${i.address ?? v.location}`)) : "";
  const upcoming = v ? events.filter((e) => e.venue === v.name && +new Date(e.starts_at) > now) : [];

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Venues</h1>
      {error && <p className="text-coral">{error}</p>}
      <section className="card grid gap-3 md:grid-cols-2">
        <input className="field" placeholder="Search by city, address or venue" aria-label="Search venues" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex gap-2">
          <input className="field" placeholder="Distance from (city or place)" aria-label="Distance from" value={from} onChange={(e) => setFrom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setOriginByText()} />
          <button className="btn" onClick={setOriginByText}>Go</button>
          <button className="btn" onClick={locate} aria-label="Use my location" title="Use my location">📍</button>
        </div>
        {msg && <p role="status" className="text-sm md:col-span-2">{msg}</p>}
      </section>

      <div className="grid gap-4 md:grid-cols-5">
        <div className="space-y-2 md:col-span-2">
          {shown.length === 0 && <p className="card">No venues match.</p>}
          {shown.map((x) => (
            <button key={x.id} onClick={() => pick(x.id)} className={`card card-lift block w-full text-left ${x.id === sel ? "ring-2 ring-brand" : ""}`}>
              <b>{x.name}</b> {info[x.id]?.lat != null && <span title="On the map">📍</span>}
              <p className="text-sm opacity-70">{x.location}</p>
              <p className="text-sm">{x.capacity} seats{dist(x) !== null && ` · ${dist(x)!.toFixed(1)} km away`}</p>
            </button>
          ))}
        </div>
        <div className="space-y-2 md:col-span-3">
          <VenueMap pins={pins} selected={sel} onSelect={pick} me={origin} />
          {pins.length === 0 && <p className="text-sm opacity-70">No venue locations yet.{admin ? " Select a venue and add its address to place it on the map." : ""}</p>}
        </div>
      </div>

      {v && (
        <section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title">{v.name}</h2>
            <span className="flex gap-3">
              <a className="btn" href={`https://www.google.com/maps/dir/?api=1&destination=${directions}`} target="_blank" rel="noopener noreferrer">Get directions ↗</a>
              {admin && !edit && <button className="rounded-xl border border-brand px-4 py-2 font-semibold text-brand" onClick={() => setEdit({ ...i })}>Edit details</button>}
            </span>
          </div>
          {edit ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {([["address", "Address"], ["phone", "Contact phone"], ["facilities", "Facilities (comma separated)"], ["parking", "Parking"], ["accessibility", "Accessibility"]] as const).map(([k, l]) => (
                <label key={k} className="block text-sm">{l}<input className="field" value={edit[k] ?? ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>
              ))}
              <div className="flex items-end gap-2 text-sm"><span>Lat {edit.lat?.toFixed(4) ?? "-"}, Lng {edit.lng?.toFixed(4) ?? "-"}</span><button className="btn" onClick={findOnMap}>Find on map</button></div>
              <div className="flex gap-3 sm:col-span-2"><button className="btn" onClick={() => save(edit)}>Save</button><button onClick={() => setEdit(null)}>Cancel</button></div>
              <p className="text-xs opacity-60 sm:col-span-2">Saved on this device only.</p>
            </div>
          ) : (
            <dl className="grid gap-3 sm:grid-cols-2">
              {([["Area", v.location], ["Address", i.address], ["Contact", i.phone], ["Capacity", `${v.capacity} seats`], ["Parking", i.parking], ["Accessibility", i.accessibility]] as const).map(([k, val]) => (
                <div key={k}><dt className="text-sm opacity-60">{k}</dt><dd className="font-semibold">{val || "Not added yet"}</dd></div>
              ))}
              <div className="sm:col-span-2"><dt className="text-sm opacity-60">Facilities</dt><dd className="mt-1 flex flex-wrap gap-2">{i.facilities ? i.facilities.split(",").map((f) => <span key={f} className="badge">{f.trim()}</span>) : "Not added yet"}</dd></div>
            </dl>
          )}
          <div>
            <h3 className="font-bold">Upcoming events here</h3>
            {upcoming.length === 0 ? <p className="opacity-70">No upcoming events at this venue.</p> : upcoming.map((e) => <Link key={e.id} href={`/events/${e.id}`} className="block text-brand">{e.title} · {new Date(e.starts_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</Link>)}
          </div>
        </section>
      )}
    </div>
  );
}
