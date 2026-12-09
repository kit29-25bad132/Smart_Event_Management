"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import EventPass from "@/components/EventPass";
import { getEvents } from "@/services/api";
import { useT } from "@/lib/i18n";
import type { EventItem } from "@/lib/mocks";

const steps = [["1. Sign up", "Create your free account in a minute."], ["2. Ask or browse", "Search events, or just tell the assistant what you want."], ["3. Get your ticket", "Register, then add it to your calendar."]];

export default function Home() {
  const { t } = useT();
  const [list, setList] = useState<EventItem[]>([]);
  useEffect(() => {
    getEvents()
      .then((l) => setList(l.filter((e) => +new Date(e.starts_at) > Date.now()).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)).slice(0, 3)))
      .catch(() => {});
  }, []);
  return (
    <div className="space-y-8">
      <section className="hero rounded-3xl p-8 text-white">
        <h1 className="max-w-xl text-4xl font-bold sm:text-5xl">{t("Discover and join events with one smart assistant")}</h1>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/register" className="rounded-lg bg-marigold px-5 py-2 font-bold text-ink">{t("Get started")}</Link>
          <Link href="/login" className="rounded-lg border border-white px-5 py-2 font-semibold">{t("Log in")}</Link>
          <Link href="/events" className="px-3 py-2 underline">{t("Browse events")}</Link>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">{t("Upcoming events")}</h2>
        {list.length ? list.map((e) => <EventPass key={e.id} event={e} />) : <p>No upcoming events yet.</p>}
      </section>
      <section className="grid gap-3 sm:grid-cols-3">
        {steps.map(([h, p]) => <div key={h} className="card"><b>{h}</b><p className="opacity-70">{p}</p></div>)}
      </section>
    </div>
  );
}
