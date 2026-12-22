"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import EventCard from "@/components/EventCard";
import MonthView from "@/components/MonthView";
import { CATEGORIES, categoryOf } from "@/lib/categories";
import { getEvents, getSavedEventIds } from "@/services/api";
import type { EventItem } from "@/lib/types";

const DAY = 86400000;
const WHEN = ["Upcoming", "Today", "This week", "This month", "Past"];

export default function Events() {
  const { t } = useT();
  const [list, setList] = useState<EventItem[]>();
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [when, setWhen] = useState("Upcoming");
  const [place, setPlace] = useState("All");
  const [open, setOpen] = useState(false);
  const [onlySaved, setOnlySaved] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [now, setNow] = useState(0);
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    setNow(Date.now());
    getEvents().then(setList).catch((e) => setError(e.message));
    getSavedEventIds().then(setSaved).catch(() => setSaved([]));
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (error) return <p className="text-coral">{error}</p>;
  if (!list) return <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-ink/10" />)}</div>;

  const next = list.filter((e) => +new Date(e.starts_at) > now).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))[0];
  const left = next ? Math.floor((+new Date(next.starts_at) - now) / 1000) : 0;
  const places = [...new Set(list.map((e) => e.venue).filter(Boolean))] as string[];
  const cats = [...new Set(list.map(categoryOf))];
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);

  function inWhen(e: EventItem) {
    const s = +new Date(e.starts_at);
    const d = new Date(s), n = new Date(now);
    if (when === "Upcoming") return s >= now;
    if (when === "Past") return s < now;
    if (when === "Today") return s >= +t0 && s < +t0 + DAY;
    if (when === "This week") return s >= now && s < now + 7 * DAY;
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  }
  const shown = list
    .filter((e) => `${e.title} ${e.description}`.toLowerCase().includes(q.toLowerCase()))
    .filter((e) => cat === "All" || categoryOf(e) === cat)
    .filter((e) => place === "All" || e.venue === place)
    .filter((e) => !open || (e.registered ?? 0) < e.capacity)
    .filter((e) => !onlySaved || saved.includes(e.id))
    .filter(inWhen)
    .sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  const reset = () => { setQ(""); setCat("All"); setWhen("Upcoming"); setPlace("All"); setOpen(false); setOnlySaved(false); };

  return (
    <div className="space-y-5">
      {next && (
        <section className="hero fade-up rounded-3xl p-6 text-white">
          <span className="badge !bg-white/20 !text-white">{t("Featured upcoming event")}</span>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{next.title}</h1>
          <p className="opacity-80">{[next.venue, new Date(next.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })].filter(Boolean).join(" · ")}</p>
          <div className="my-4 flex gap-3">
            {[["days", left / 86400], ["hours", (left % 86400) / 3600], ["min", (left % 3600) / 60], ["sec", left % 60]].map(([label, v]) => (
              <div key={label} className="w-16 rounded-xl bg-white/15 py-2 text-center"><b className="block text-2xl tabular-nums">{Math.floor(Number(v))}</b>{label}</div>
            ))}
          </div>
          <Link href={`/events/${next.id}`} className="btn !bg-marigold !text-ink">{t("View and register")}</Link>
        </section>
      )}

      <section className="card space-y-3">
        <input className="field" aria-label="Search events" placeholder={t("Search events by name or description")} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          {["All", ...Object.keys(CATEGORIES).filter((c) => cats.includes(c)), ...(cats.includes("Other") ? ["Other"] : [])].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`rounded-full border border-brand px-3 py-1 text-sm ${cat === c ? "bg-brand text-white" : ""}`}>{t(c)}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">{t("When")}<select className="field" value={when} onChange={(e) => setWhen(e.target.value)}>{WHEN.map((w) => <option key={w} value={w}>{t(w)}</option>)}</select></label>
          <label className="text-sm">{t("Location")}<select className="field" value={place} onChange={(e) => setPlace(e.target.value)}><option value="All">{t("All")}</option>{places.map((p) => <option key={p}>{p}</option>)}</select></label>
          <div className="flex items-end gap-4 text-sm">
            <label className="flex items-center gap-1"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />{t("Seats open")}</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={onlySaved} onChange={(e) => setOnlySaved(e.target.checked)} />{t("Saved")}</label>
          </div>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span>{shown.length} event{shown.length === 1 ? "" : "s"} found</span>
          <span className="flex gap-3">
            <button className="font-semibold text-brand" onClick={() => setCalendar(!calendar)}>{calendar ? t("Show cards") : t("Show calendar")}</button>
            <button className="font-semibold text-coral" onClick={reset}>{t("Clear filters")}</button>
          </span>
        </div>
      </section>

      {calendar ? <MonthView events={shown} /> : shown.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((e) => <EventCard key={e.id} event={e} onSave={() => getSavedEventIds().then(setSaved).catch(() => {})} />)}</div>
      ) : (
        <div className="card text-center"><p className="text-4xl">🔍</p><p className="mt-2 font-semibold">No events match your filters.</p><button className="btn mt-3" onClick={reset}>{t("Clear filters")}</button></div>
      )}
    </div>
  );
}
