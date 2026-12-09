"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import EventPass from "@/components/EventPass";
import { getEvents, getVenues } from "@/services/api";
import { useT } from "@/lib/i18n";
import type { EventItem } from "@/lib/mocks";

const features = [["🔎", "Smart search", "Find events by name, date or open seats."], ["🤖", "AI assistant", "Ask in plain language and let the assistant register you."], ["📊", "Seat tracking", "See how full an event is before you decide."], ["📅", "Calendar view", "See the whole month and add events to your calendar."], ["🌐", "Multilingual", "Use SmartEvent in English, Hindi or Tamil."], ["🔒", "Secure sign in", "Human verification, session timeout and protected pages."]];
const steps = [["1. Sign up", "Create your free account in a minute."], ["2. Ask or browse", "Search events, or tell the assistant what you want."], ["3. Get your ticket", "Register, then add the event to your calendar."]];
// Sample feedback for the design. Replace with real feedback before the final demo.
const quotes = [["Booking took less than a minute.", "Student attendee"], ["The assistant found the workshop I wanted.", "Workshop participant"], ["Everything is in one place.", "Event organiser"]];

export default function Home() {
  const { t } = useT();
  const [all, setAll] = useState<EventItem[]>([]);
  const [venues, setVenues] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    getEvents().then(setAll).catch(() => {});
    getVenues().then((v) => setVenues(v.length)).catch(() => {});
  }, []);
  const upcoming = all.filter((e) => +new Date(e.starts_at) > now).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  const fill = (e: EventItem) => (e.registered ?? 0) / e.capacity;
  const featured = upcoming.reduce<EventItem | undefined>((best, e) => (!best || fill(e) > fill(best) ? e : best), undefined);
  const days = featured ? Math.max(0, Math.ceil((+new Date(featured.starts_at) - now) / 86400000)) : 0;
  const stats: [number, string][] = [[all.length, "Events"], [upcoming.length, "Upcoming"], [all.reduce((n, e) => n + e.capacity, 0), "Total seats"], ...(venues !== null ? [[venues, "Venues"] as [number, string]] : [])];

  return (
    <div className="space-y-12">
      <section className="hero fade-up rounded-3xl p-8 text-white sm:p-12">
        <span className="badge !bg-white/20 !text-white">AI-powered event management</span>
        <h1 className="mt-3 max-w-2xl text-4xl font-bold sm:text-5xl">{t("Discover and join events with one smart assistant")}</h1>
        <p className="mt-3 max-w-xl opacity-85">SmartEvent helps you find events, register in seconds and manage your tickets. Ask the assistant in plain language and it does the work.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/events" className="btn !bg-marigold !text-ink">{t("Explore Events")}</Link>
          <Link href="/ai-assistant" className="btn-outline">{t("Discover AI Features")}</Link>
        </div>
      </section>

      {stats.some(([n]) => n > 0) && (
        <section aria-label={t("Platform statistics")} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(([n, l]) => <div key={l} className="card card-lift text-center"><b className="block text-3xl text-brand">{n}</b>{l}</div>)}
        </section>
      )}

      {featured && (
        <section className="space-y-3">
          <h2 className="section-title">{t("Featured event")}</h2>
          <div className="card flex flex-wrap items-center justify-between gap-4 border-l-8 border-marigold">
            <div>
              <span className="badge">{days === 0 ? "Today" : `In ${days} day${days === 1 ? "" : "s"}`}</span>
              <h3 className="mt-2 text-2xl font-bold">{featured.title}</h3>
              <p className="opacity-70">{[featured.venue, new Date(featured.starts_at).toLocaleDateString("en-IN", { dateStyle: "long" })].filter(Boolean).join(" · ")}</p>
            </div>
            <Link href={`/events/${featured.id}`} className="btn">View and register</Link>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="section-title">{t("Upcoming events")}</h2>
        {upcoming.length ? upcoming.slice(0, 3).map((e) => <EventPass key={e.id} event={e} />) : <p>No upcoming events yet. Check back soon.</p>}
        <Link href="/events" className="inline-block font-semibold text-brand">See all events →</Link>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t("Key features")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {features.map(([i, h, p]) => <div key={h} className="card card-lift"><span className="text-3xl">{i}</span><b className="mt-2 block">{h}</b><p className="opacity-70">{p}</p></div>)}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{t("How it works")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {steps.map(([h, p]) => <div key={h} className="card border-t-4 border-brand"><b>{h}</b><p className="opacity-70">{p}</p></div>)}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">What people say <span className="text-sm font-normal opacity-60">(sample feedback)</span></h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {quotes.map(([q, who]) => <figure key={q} className="card"><blockquote>“{q}”</blockquote><figcaption className="mt-2 text-sm opacity-60">{who}</figcaption></figure>)}
        </div>
      </section>

      <section className="hero rounded-3xl p-8 text-center text-white">
        <h2 className="text-3xl font-bold">Ready for your next event?</h2>
        <Link href="/register" className="btn mt-4 !bg-marigold !text-ink">{t("Get started")}</Link>
      </section>
    </div>
  );
}
