"use client";
import { useEffect, useState } from "react";
import Bars from "@/components/Bars";
import { categoryOf } from "@/lib/categories";
import { Feedback, listAllFeedback } from "@/lib/feedback";
import { AdminReg, getAdminEvents, getRegistrations, getUsers, getVenues } from "@/services/api";
import type { EventItem } from "@/lib/types";

const active = (r: AdminReg) => r.status.toLowerCase() !== "cancelled";
const count = (m: Record<string, number>): [string, number][] => Object.entries(m).sort((a, b) => b[1] - a[1]);

export default function AdminHome() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [regs, setRegs] = useState<Record<string, AdminReg[]>>({});
  const [venues, setVenues] = useState(0);
  const [users, setUsers] = useState<{ role: string }[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [rating, setRating] = useState("–");
  const [recentFeedback, setRecentFeedback] = useState<Feedback[]>([]);

  useEffect(() => {
    setNow(Date.now());
    Promise.all([getAdminEvents(), getVenues(), getUsers().catch(() => []), listAllFeedback()]).then(async ([ev, ve, us, feedback]) => {
      setEvents(ev); setVenues(ve.length); setUsers(us); setRecentFeedback(feedback.slice(0, 5));
      setRating(feedback.length ? `★ ${(feedback.reduce((sum, row) => sum + row.overall, 0) / feedback.length).toFixed(1)}` : "–");
      const all = await Promise.all(ev.map((e) => getRegistrations(e.id).catch(() => [] as AdminReg[])));
      setRegs(Object.fromEntries(ev.map((e, i) => [e.id, all[i]])));
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-40 animate-pulse rounded-2xl bg-ink/10" />;
  const n = (e: EventItem) => (regs[e.id] ?? []).filter(active).length;
  const all = Object.values(regs).flat();
  const total = all.filter(active).length;
  const fill = events.length ? Math.round((events.reduce((s, e) => s + n(e) / e.capacity, 0) / events.length) * 100) : 0;
  const byCat: Record<string, number> = {}, byVenue: Record<string, number> = {};
  events.forEach((e) => { byCat[categoryOf(e)] = (byCat[categoryOf(e)] ?? 0) + n(e); byVenue[e.venue ?? "Unassigned"] = (byVenue[e.venue ?? "Unassigned"] ?? 0) + 1; });
  const days: [string, number][] = [6, 5, 4, 3, 2, 1, 0].map((d) => {
    const day = new Date(now - d * 86400000);
    return [day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }), all.filter((r) => new Date(r.registered_at).toDateString() === day.toDateString()).length];
  });
  const stats: [string, string][] = [["Events", String(events.length)], ["Upcoming", String(events.filter((e) => e.status === "PUBLISHED" && +new Date(e.starts_at) > now).length)], ["Registrations", String(total)], ["Cancelled", String(all.length - total)], ["Users", String(users.length)], ["Venues", String(venues)], ["Seats filled", `${fill}%`], ["Average rating", rating]];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Admin dashboard</h1>
      {error && <p className="text-coral" role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([l, v]) => <div key={l} className="card card-lift"><b className="block text-3xl text-brand">{v}</b>{l}</div>)}</div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-2"><h2 className="section-title">Top events by registrations</h2><Bars rows={events.map((e): [string, number] => [e.title, n(e)]).sort((a, b) => b[1] - a[1]).slice(0, 6)} /></section>
        <section className="card space-y-2"><h2 className="section-title">Registrations, last 7 days</h2><Bars rows={days} color="#0F9D8A" /></section>
        <section className="card space-y-2"><h2 className="section-title">Registrations by category</h2><Bars rows={count(byCat)} color="#C2418F" /></section>
        <section className="card space-y-2"><h2 className="section-title">Events per venue</h2><Bars rows={count(byVenue)} color="#FFB000" /></section>
        <section className="card space-y-2"><h2 className="section-title">Participants</h2><p>{users.filter((u) => u.role.toUpperCase() === "ADMIN").length} admins, {users.filter((u) => u.role.toUpperCase() !== "ADMIN").length} participants</p><p>{events.filter((e) => n(e) >= e.capacity).length} events fully booked</p></section>
        <section className="card space-y-1"><h2 className="section-title">Latest feedback</h2>{recentFeedback.map((f) => <p key={f.id} className="text-sm"><b>{f.eventTitle}</b> — {f.comment}</p>)}{recentFeedback.length === 0 && <p className="opacity-60">No feedback yet.</p>}</section>
      </div>
    </div>
  );
}
