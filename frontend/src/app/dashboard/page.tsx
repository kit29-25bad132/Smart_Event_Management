"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import EventCard from "@/components/EventCard";
import { categoryOf, styleOf } from "@/lib/categories";
import { ApiNotification, getEvents, getMe, getNotifications, getSavedEventIds, myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/types";

const endOf = (e: EventItem) => (e.ends_at ? +new Date(e.ends_at) : +new Date(e.starts_at) + 7200000);
const fmt = (d: string | number) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function Dashboard() {
  const { t } = useT();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [mine, setMine] = useState<EventItem[]>([]);
  const [name, setName] = useState("");
  const [log, setLog] = useState<ApiNotification[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setNow(Date.now());
    Promise.all([
      getEvents().then(setEvents),
      myRegistrations().then((r) => setMine(r.map((x) => x.event))),
      getMe().then((m) => setName(m.full_name || m.email.split("@")[0])),
      getSavedEventIds().then(setSaved).catch(() => setSaved([])),
      getNotifications().then(setLog).catch(() => setLog([])),
    ]).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const upcoming = mine.filter((e) => endOf(e) > now).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  const completed = mine.filter((e) => endOf(e) <= now);
  const next = upcoming[0];
  const daysLeft = next ? Math.max(0, Math.ceil((+new Date(next.starts_at) - now) / 86400000)) : 0;
  const hour = new Date(now || Date.now()).getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const byCat: Record<string, number> = {};
  mine.forEach((e) => { const c = categoryOf(e); byCat[c] = (byCat[c] ?? 0) + 1; });
  const liked = new Set([...mine, ...events.filter((e) => saved.includes(e.id))].map(categoryOf));
  const mineIds = new Set(mine.map((e) => e.id));
  const recommended = events
    .filter((e) => +new Date(e.starts_at) > now && !mineIds.has(e.id) && (e.registered ?? 0) < e.capacity)
    .map((e) => ({ e, why: liked.has(categoryOf(e)) ? `Because you like ${categoryOf(e)}` : "Popular right now", score: (liked.has(categoryOf(e)) ? 2 : 0) + (e.registered ?? 0) / e.capacity }))
    .sort((a, b) => b.score - a.score).slice(0, 3);
  const stats: [number, string, string][] = [[mine.length, "Registered events", "🎟️"], [upcoming.length, "Upcoming", "⏳"], [completed.length, "Completed", "✅"], [saved.length, "Saved", "♥"]];

  if (loading) return <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-ink/10" />)}</div>;
  return (
    <div className="space-y-8">
      <section className="hero fade-up rounded-3xl p-6 text-white">
        <p className="opacity-80">{greeting}</p>
        <h1 className="text-3xl font-bold sm:text-4xl">{t("Welcome back")}, {name || "there"}</h1>
        {next ? <p className="mt-2">Your next event, <b>{next.title}</b>, starts {daysLeft === 0 ? "today" : `in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}.</p> : <p className="mt-2">You have no upcoming events. Find one to join.</p>}
      </section>
      {error && <p className="text-coral" role="alert">{error}</p>}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([n, l, i]) => <div key={l} className="card card-lift"><span className="text-2xl">{i}</span><b className="block text-3xl text-brand">{n}</b>{t(l)}</div>)}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t("Quick actions")}</h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/events" className="btn">{t("Browse events")}</Link>
          <Link href="/ai-assistant" className="btn">{t("Ask the assistant")}</Link>
          <Link href="/registrations" className="btn">{t("My tickets")}</Link>
          <Link href="/profile" className="btn">{t("Edit profile")}</Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-3">
          <h2 className="section-title">{t("Your events by category")}</h2>
          {Object.keys(byCat).length === 0 && <p className="opacity-70">Register for an event to see this chart.</p>}
          {Object.entries(byCat).map(([c, n]) => (
            <div key={c}>
              <p className="text-sm">{styleOf(c).icon} {c}: {n}</p>
              <div className="h-3 rounded-full bg-ink/10"><div className="h-3 rounded-full" style={{ width: `${(n / mine.length) * 100}%`, background: styleOf(c).from }} /></div>
            </div>
          ))}
        </div>
        <div className="card space-y-2">
          <h2 className="section-title">{t("Recent activity")}</h2>
          {log.length === 0 && <p className="opacity-70">Your registration and event notifications will appear here.</p>}
          {log.slice(0, 5).map((a) => <p key={a.id} className="text-sm"><b>{a.text}</b><br /><span className="opacity-60">{fmt(a.created_at)}</span></p>)}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t("Recommended for you")}</h2>
        {recommended.length === 0 ? <p className="opacity-70">No recommendations right now.</p> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recommended.map(({ e, why }) => <div key={e.id}><p className="mb-1 text-sm font-semibold text-brand">✨ {why}</p><EventCard event={e} /></div>)}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t("Registration history")}</h2>
        {mine.length === 0 ? <p className="opacity-70">No registrations yet. <Link href="/events" className="text-brand">Find an event</Link></p> : (
          <div className="card divide-y divide-ink/10 !p-0">
            {[...mine].sort((a, b) => +new Date(b.starts_at) - +new Date(a.starts_at)).map((e) => (
              <Link key={e.id} href={`/events/${e.id}`} className="flex items-center justify-between gap-3 p-4">
                <span><b>{e.title}</b><br /><span className="text-sm opacity-60">{fmt(e.starts_at)}</span></span>
                <span className={`badge ${endOf(e) > now ? "" : "!bg-teal-brand/15 !text-teal-brand"}`}>{endOf(e) > now ? t("Upcoming") : t("Completed")}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
