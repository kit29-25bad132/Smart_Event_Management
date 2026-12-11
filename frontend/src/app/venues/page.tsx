"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { rupee } from "@/lib/pricing";
import { CITIES, SampleVenue, VenueType } from "@/lib/venues-sample";
import { listVenues } from "@/services/venues";

const VenueMap = dynamic(() => import("@/components/VenueMap"), { ssr: false, loading: () => <div className="h-80 animate-pulse rounded-2xl bg-ink/10" /> });

const TYPES: VenueType[] = ["Auditorium", "Conference hall", "Convention centre", "Open ground", "Hotel hall"];
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const km = (a: [number, number], b: [number, number]) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export default function Venues() {
  const [all, setAll] = useState<SampleVenue[]>();
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [city, setCity] = useState("All");
  const [type, setType] = useState("All");
  const [cap, setCap] = useState(0);
  const [price, setPrice] = useState(0);
  const [sel, setSel] = useState("");
  const [me, setMe] = useState<[number, number] | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { listVenues().then(setAll).catch((e) => setError(e.message)); }, []);

  const shown = useMemo(() => {
    const words = norm(q);
    return (all ?? [])
      .filter((v) => norm(`${v.name} ${v.city} ${v.address} ${v.type}`).includes(words))
      .filter((v) => city === "All" || v.city === city)
      .filter((v) => type === "All" || v.type === type)
      .filter((v) => v.capacity >= cap && (price === 0 || v.priceFrom <= price))
      .sort((a, b) => (me ? km(me, [a.lat, a.lng]) - km(me, [b.lat, b.lng]) : 0));
  }, [all, q, city, type, cap, price, me]);
  const pins = useMemo(() => shown.map((v) => ({ id: v.id, name: v.name, address: `${v.address}`, lat: v.lat, lng: v.lng })), [shown]);
  const pick = useCallback((id: string) => { setSel(id); document.getElementById(`v-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, []);
  const selected = shown.some((v) => v.id === sel) ? sel : "";
  const filtered = q || city !== "All" || type !== "All" || cap || price;
  const clear = () => { setQ(""); setCity("All"); setType("All"); setCap(0); setPrice(0); setSel(""); };
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => { setMe([p.coords.latitude, p.coords.longitude]); setMsg("Sorted by distance from your location."); }, () => setMsg("Location permission was denied."), { timeout: 8000 });

  if (error) return <p className="text-coral">{error}</p>;
  if (!all) return <div className="h-64 animate-pulse rounded-2xl bg-ink/10" />;
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Find a venue</h1>
      <section className="card space-y-3">
        <div className="flex gap-2">
          <input className="field" aria-label="Search venues" placeholder="Search by city, venue name or location" value={q} onChange={(e) => setQ(e.target.value)} />
          {filtered && <button className="rounded-xl border border-coral px-4 font-semibold text-coral" onClick={clear}>Clear</button>}
          <button className="btn" onClick={locate} title="Sort by distance from me">📍 Near me</button>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">{Object.keys(CITIES).map((c) => <button key={c} onClick={() => setCity(city === c ? "All" : c)} className={`rounded-full border border-brand px-3 py-1 ${city === c ? "bg-brand text-white" : ""}`}>{c}</button>)}</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">Venue type<select className="field" value={type} onChange={(e) => setType(e.target.value)}><option>All</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="text-sm">Minimum capacity<select className="field" value={cap} onChange={(e) => setCap(Number(e.target.value))}>{[[0, "Any"], [200, "200+"], [500, "500+"], [1000, "1,000+"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="text-sm">Maximum price per day<select className="field" value={price} onChange={(e) => setPrice(Number(e.target.value))}>{[[0, "Any"], [50000, "Up to ₹50,000"], [100000, "Up to ₹1,00,000"], [200000, "Up to ₹2,00,000"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
        <p className="text-sm" role="status">{shown.length} venue{shown.length === 1 ? "" : "s"} found. {msg}</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="order-2 space-y-3 lg:order-1">
          {shown.length === 0 && <div className="card text-center"><p className="text-4xl">🔍</p><p className="mt-2 font-semibold">No venues match your search.</p><button className="btn mt-3" onClick={clear}>Clear search</button></div>}
          {shown.map((v) => (
            <article key={v.id} id={`v-${v.id}`} className={`card card-lift cursor-pointer space-y-2 ${v.id === selected ? "ring-2 ring-brand" : ""}`} onClick={() => setSel(v.id)}>
              <div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-bold">{v.name}</h2><p className="text-sm opacity-70">{v.address}</p></div><span className="badge">{v.type}</span></div>
              <p className="text-sm"><span className="text-marigold">★</span> <b>{v.rating}</b> ({v.reviews} reviews) · {v.capacity.toLocaleString("en-IN")} seats · from {rupee(v.priceFrom)}/day{me && ` · ${km(me, [v.lat, v.lng]).toFixed(0)} km away`}</p>
              <p className="flex flex-wrap gap-1">{v.facilities.map((f) => <span key={f} className="badge !bg-ink/5 !text-ink dark:!text-white">{f}</span>)}</p>
              {v.id === selected && <p className="text-sm opacity-80">🅿️ {v.parking} · ♿ {v.accessibility}</p>}
              <a className="inline-block text-sm font-semibold text-brand" href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>Get directions ↗</a>
            </article>
          ))}
        </div>
        <div className="order-1 lg:sticky lg:top-20 lg:order-2 lg:self-start">
          <VenueMap pins={pins} selected={selected} onSelect={pick} me={me} />
          <p className="mt-1 text-xs opacity-60">Sample venues for demonstration. Click a pin or a card to see details.</p>
        </div>
      </div>
    </div>
  );
}
