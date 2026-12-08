"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import EventPass, { savedIds } from "@/components/EventPass";
import { getEvents } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function Events() {
  const [list, setList] = useState<EventItem[]>();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("All");
  const [now, setNow] = useState(Date.now());
  const [, refresh] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    getEvents().then(setList).catch((e) => setError(e.message));
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (error) return <p className="text-coral">{error}</p>;
  if (!list) return <p>Loading events…</p>;

  const next = list.filter((e) => +new Date(e.starts_at) > now).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))[0];
  const left = next ? Math.floor((+new Date(next.starts_at) - now) / 1000) : 0;
  const saved = tab === "Saved" ? savedIds() : [];
  const shown = list.filter((e) =>
    e.title.toLowerCase().includes(q.toLowerCase()) &&
    (tab !== "Saved" || saved.includes(e.id)) &&
    (tab !== "Seats open" || (e.registered ?? 0) < e.capacity));

  return (
    <div className="space-y-4">
      {next && (
        <section className="hero rounded-3xl p-6 text-white">
          <p>Next up</p>
          <h1 className="text-3xl font-bold sm:text-4xl">{next.title}</h1>
          <div className="my-4 flex gap-3">
            {[["days", left / 86400], ["hours", (left % 86400) / 3600], ["min", (left % 3600) / 60], ["sec", left % 60]].map(([label, v]) => (
              <div key={label} className="w-16 rounded-xl bg-white/15 py-2 text-center">
                <b className="block text-2xl tabular-nums">{Math.floor(Number(v))}</b>{label}
              </div>
            ))}
          </div>
          <Link href={`/events/${next.id}`} className="inline-block rounded-lg bg-marigold px-4 py-2 font-bold text-ink">View and register</Link>
        </section>
      )}
      <input className="field" aria-label="Search events" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex gap-2">
        {["All", "Seats open", "Saved"].map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full border border-brand px-4 py-1 ${tab === t ? "bg-brand text-white" : ""}`}>{t}</button>
        ))}
      </div>
      {shown.length ? shown.map((e) => <EventPass key={e.id} event={e} onSave={() => refresh((n) => n + 1)} />) : <p>Nothing here yet. Try another filter or search.</p>}
    </div>
  );
}
