"use client";
import { useEffect, useMemo, useState } from "react";
import Bars from "@/components/Bars";
import { Feedback, listAllFeedback, removeFeedback, replyToFeedback } from "@/lib/feedback";

const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);
const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const Stars = ({ n }: { n: number }) => <span className="text-marigold" aria-label={`${n} out of 5`}>{"★".repeat(n)}<span className="opacity-30">{"★".repeat(Math.max(0, 5 - n))}</span></span>;

export default function AdminFeedback() {
  const [all, setAll] = useState<Feedback[]>();
  const [error, setError] = useState("");
  const [eventId, setEventId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirmId, setConfirmId] = useState("");
  const load = () => listAllFeedback().then((l) => { setAll(l); setError(""); }).catch((e) => { setError(e.message); setAll([]); });
  useEffect(() => { load(); }, []);

  const events = useMemo(() => {
    const m = new Map<string, string>();
    (all ?? []).forEach((f) => m.set(f.eventId, f.eventTitle));
    return [...m.entries()];
  }, [all]);
  const list = (all ?? []).filter((f) => !eventId || f.eventId === eventId).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const perEvent = events.map(([id, title]) => {
    const rows = (all ?? []).filter((f) => f.eventId === id);
    return { id, title, count: rows.length, overall: mean(rows.map((r) => r.overall)), organization: mean(rows.map((r) => r.organization)), venue: mean(rows.map((r) => r.venue)) };
  }).filter((e) => !eventId || e.id === eventId);

  async function act(fn: () => Promise<void>) {
    try { await fn(); setError(""); } catch (e) { setError((e as Error).message); }
    await load();
  }
  if (!all) return <div className="h-40 animate-pulse rounded-2xl bg-ink/10" />;
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Feedback</h1>
      {error && <p className="card text-coral" role="alert">{error}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="card"><b className="block text-3xl text-brand">{list.length}</b>Total feedback submissions{eventId ? " for this event" : ""}</div>
        <div className="card"><b className="block text-3xl text-brand">{list.length ? `★ ${one(mean(list.map((f) => f.overall)))}` : "–"}</b>Average overall rating</div>
        <label className="card block text-sm font-semibold">Filter by event
          <select className="field mt-1 font-normal" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">All events</option>
            {events.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card space-y-2"><h2 className="font-bold">Average rating by event</h2><Bars color="#FFB000" rows={perEvent.map((e): [string, number] => [e.title, Math.round(e.overall * 10) / 10])} /></section>
        <section className="card overflow-x-auto">
          <h2 className="mb-2 font-bold">Ratings breakdown</h2>
          <table className="w-full min-w-[26rem] text-left text-sm">
            <thead><tr className="opacity-60"><th className="py-1">Event</th><th>Feedback</th><th>Overall</th><th>Organization</th><th>Venue</th></tr></thead>
            <tbody>{perEvent.map((e) => <tr key={e.id} className="border-t border-ink/10"><td className="py-1.5 pr-2 font-semibold">{e.title}</td><td>{e.count}</td><td>★ {one(e.overall)}</td><td>★ {one(e.organization)}</td><td>★ {one(e.venue)}</td></tr>)}</tbody>
          </table>
          {perEvent.length === 0 && <p className="opacity-60">No data yet.</p>}
        </section>
      </div>

      {list.length === 0 && <p className="card opacity-70">No feedback yet. It appears here after participants submit feedback from their dashboard.</p>}
      {list.map((f) => (
        <article key={f.id} className="card space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-bold">{f.eventTitle}</p><p className="text-sm opacity-80">{f.userName}{f.userEmail ? ` · ${f.userEmail}` : ""}</p></div>
            <p className="text-sm opacity-70">{new Date(f.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
          </div>
          <div className="grid gap-1 text-sm sm:grid-cols-3">
            <p>Overall <Stars n={f.overall} /></p>
            <p>Organization <Stars n={f.organization} /></p>
            <p>Venue <Stars n={f.venue} /></p>
          </div>
          {f.comment && <p>{f.comment}</p>}
          {f.reply && <p className="rounded-lg bg-brand/10 p-2 text-sm"><b>Your response:</b> {f.reply.text}</p>}
          <div className="flex gap-2">
            <input className="field" aria-label="Organizer response" placeholder="Write a response" maxLength={500} value={drafts[f.id] ?? ""} onChange={(e) => setDrafts({ ...drafts, [f.id]: e.target.value })} />
            <button className="btn" onClick={() => act(async () => { await replyToFeedback(f.id, drafts[f.id] ?? ""); setDrafts({ ...drafts, [f.id]: "" }); })}>Reply</button>
          </div>
          <button className="text-sm font-semibold text-coral" onClick={() => { if (confirmId === f.id) { setConfirmId(""); act(() => removeFeedback(f.id)); } else setConfirmId(f.id); }}>{confirmId === f.id ? "Tap again to delete" : "Delete feedback"}</button>
        </article>
      ))}
    </div>
  );
}
