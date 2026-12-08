"use client";
import { useEffect, useState } from "react";
import EventPass from "@/components/EventPass";
import { getEvents, myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function Dashboard() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [mine, setMine] = useState<EventItem[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    getEvents().then(setEvents).catch((e) => setError(e.message));
    myRegistrations().then((r) => setMine(r.map((x) => x.event))).catch((e) => setError(e.message));
  }, []);
  const stats = [["Events", events.length], ["My tickets", mine.length], ["Total capacity", events.reduce((n, e) => n + e.capacity, 0)]];
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Dashboard</h1>
      <p className="text-coral">{error}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map(([label, v]) => <div key={label} className="card"><b className="block text-4xl text-brand">{v}</b>{label}</div>)}
      </div>
      <h2 className="text-xl font-bold">Your upcoming events</h2>
      {mine.length ? mine.map((e) => <EventPass key={e.id} event={e} />) : <p>No tickets yet. Register for an event to see it here.</p>}
    </div>
  );
}
