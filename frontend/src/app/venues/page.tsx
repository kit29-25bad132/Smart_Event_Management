"use client";
import { useEffect, useMemo, useState } from "react";
import { getVenues, Venue } from "@/services/api";

export default function Venues() {
  const [all, setAll] = useState<Venue[]>();
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { getVenues().then(setAll).catch((e) => setError(e.message)); }, []);
  const shown = useMemo(() => (all ?? []).filter((v) => `${v.name} ${v.location}`.toLowerCase().includes(q.toLowerCase().trim())), [all, q]);
  if (error) return <p className="text-coral" role="alert">{error}</p>;
  if (!all) return <div className="h-64 animate-pulse rounded-2xl bg-ink/10" />;
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Available venues</h1>
      <section className="card space-y-3">
        <input className="field" aria-label="Search venues" placeholder="Search by venue name or location" value={q} onChange={(e) => setQ(e.target.value)} />
        <p className="text-sm" role="status">{shown.length} venue{shown.length === 1 ? "" : "s"} found</p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        {shown.map((v) => <article key={v.id} className="card card-lift space-y-2"><h2 className="text-lg font-bold">{v.name}</h2><p className="opacity-70">{v.location}</p><p>{v.capacity.toLocaleString("en-IN")} seats</p></article>)}
        {shown.length === 0 && <div className="card text-center md:col-span-2">No venues match your search.</div>}
      </div>
    </div>
  );
}
