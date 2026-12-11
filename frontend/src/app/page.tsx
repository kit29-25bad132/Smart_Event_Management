"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import EventPass from "@/components/EventPass";
import { getEvents } from "@/services/api";
import { useT } from "@/lib/i18n";
import type { EventItem } from "@/lib/mocks";

const stats = [["10K+", "Attendees"], ["300+", "Events Hosted"], ["50+", "Top Venues"], ["99.9%", "Uptime"]];
const floaters = [["🎟️", "left-[6%] top-[24%]", "0s"], ["📅", "right-[8%] top-[20%]", "1.2s"], ["🎤", "left-[11%] bottom-[26%]", "2.1s"], ["💡", "right-[12%] bottom-[22%]", "0.6s"], ["🎓", "left-[47%] top-[12%]", "1.8s"]];
const features = [["🔎", "Smart search", "Find events by name, date or open seats."], ["🤖", "AI assistant", "Ask in plain language and let the assistant register you."], ["📊", "Seat tracking", "See how full an event is before you decide."], ["📅", "Calendar view", "See the whole month and add events to your calendar."], ["🎫", "QR tickets", "Get a QR ticket for every booking and show it at the entrance."], ["🔒", "Secure sign in", "Human verification, session timeout and protected pages."]];
const steps = [["1. Sign up", "Create your free account in a minute."], ["2. Ask or browse", "Search events, or tell the assistant what you want."], ["3. Get your ticket", "Register, then add the event to your calendar."]];

export default function Home() {
  const router = useRouter();
  const { t } = useT();
  const [ready, setReady] = useState(false);
  const [upcoming, setUpcoming] = useState<EventItem[]>([]);

  useEffect(() => {
    if (localStorage.getItem("token") ?? sessionStorage.getItem("token")) { router.replace("/dashboard"); return; }
    setReady(true);
    getEvents()
      .then((l) => setUpcoming(l.filter((e) => +new Date(e.starts_at) > Date.now()).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)).slice(0, 3)))
      .catch(() => {});
  }, [router]);

  if (!ready) return <div className="min-h-[60vh]" />;
  return (
    <div>
      <section className="hero full-bleed relative -mt-4 overflow-hidden px-4 pb-16 pt-16 text-white sm:pt-24">
        <div aria-hidden className="grid-bg pointer-events-none absolute inset-0">
          <span className="orb -left-32 -top-24 h-96 w-96 bg-brand" />
          <span className="orb -bottom-32 -right-24 h-96 w-96 bg-[#C2418F]" style={{ animationDelay: "4s" }} />
          {floaters.map(([icon, pos, delay]) => <span key={icon} className={`float-icon absolute hidden text-4xl sm:block ${pos}`} style={{ animationDelay: delay }}>{icon}</span>)}
        </div>
        <div className="fade-up relative mx-auto max-w-5xl text-center">
          <span className="badge !bg-white/15 !text-white">✨ AI-powered event management</span>
          <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-extrabold leading-tight sm:text-6xl">Discover, Plan, &amp; <span className="grad-text">Experience Extraordinary Events</span></h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg opacity-85">Seamlessly browse conferences, workshops, and corporate gatherings — powered by AI-driven search, automated venue allocation, and real-time seat tracking.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/events" className="btn !bg-marigold !px-6 !py-3 !text-ink">{t("Explore All Events")} →</Link>
            <Link href="/register" className="btn-outline !px-6 !py-3">{t("Join SmartEvent")}</Link>
          </div>
          <dl className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-6 border-t border-white/15 pt-8 sm:grid-cols-4">
            {stats.map(([n, l]) => <div key={l}><dd className="text-3xl font-extrabold sm:text-4xl">{n}</dd><dt className="text-sm opacity-75">{l}</dt></div>)}
          </dl>
        </div>
      </section>

      <div className="space-y-12 pt-12">
        <section className="space-y-3">
          <h2 className="section-title">{t("Upcoming events")}</h2>
          {upcoming.length ? upcoming.map((e) => <EventPass key={e.id} event={e} />) : <p>No upcoming events yet. Check back soon.</p>}
          <Link href="/events" className="inline-block font-semibold text-brand">See all events →</Link>
        </section>
        <section className="space-y-3">
          <h2 className="section-title">{t("Key features")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">{features.map(([i, h, p]) => <div key={h} className="card card-lift"><span className="text-3xl">{i}</span><b className="mt-2 block">{h}</b><p className="opacity-70">{p}</p></div>)}</div>
        </section>
        <section className="space-y-3">
          <h2 className="section-title">{t("How it works")}</h2>
          <div className="grid gap-3 sm:grid-cols-3">{steps.map(([h, p]) => <div key={h} className="card border-t-4 border-brand"><b>{h}</b><p className="opacity-70">{p}</p></div>)}</div>
        </section>
        <section className="hero rounded-3xl p-8 text-center text-white">
          <h2 className="text-3xl font-bold">Ready for your next event?</h2>
          <Link href="/register" className="btn mt-4 !bg-marigold !text-ink">{t("Get started")}</Link>
        </section>
      </div>
    </div>
  );
}
