"use client";
import { useEffect, useState } from "react";
import Bars from "@/components/Bars";
import { average, deleteReview, replyTo, Review, reviews } from "@/lib/reviews";

export default function Feedback() {
  const [list, setList] = useState<Review[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirmId, setConfirmId] = useState("");
  const refresh = () => setList(reviews());
  useEffect(refresh, []);
  const byEvent: Record<string, Review[]> = {};
  list.forEach((r) => (byEvent[r.eventTitle] = [...(byEvent[r.eventTitle] ?? []), r]));
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Feedback</h1>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card"><b className="block text-3xl text-brand">{list.length ? `★ ${average(list).toFixed(1)}` : "–"}</b>Average rating from {list.length} review{list.length === 1 ? "" : "s"}</div>
        <section className="card space-y-2"><h2 className="font-bold">Average rating by event</h2><Bars color="#FFB000" rows={Object.entries(byEvent).map(([t, r]): [string, number] => [t, Math.round(average(r) * 10) / 10])} /></section>
      </div>
      {list.length === 0 && <p className="card opacity-70">No feedback yet. Reviews appear after participants rate an event.</p>}
      {list.map((r) => (
        <article key={r.id} className="card space-y-2">
          <p><b>{r.eventTitle}</b> · {r.author} · <span className="text-marigold">{"★".repeat(r.rating)}</span></p>
          {r.text && <p>{r.text}</p>}
          {r.reply && <p className="rounded-lg bg-brand/10 p-2 text-sm"><b>Your response:</b> {r.reply.text}</p>}
          <div className="flex gap-2">
            <input className="field" aria-label="Organizer response" placeholder="Write a response" maxLength={500} value={drafts[r.id] ?? ""} onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} />
            <button className="btn" onClick={() => { replyTo(r.id, drafts[r.id] ?? ""); setDrafts({ ...drafts, [r.id]: "" }); refresh(); }}>Reply</button>
          </div>
          <button className="text-sm font-semibold text-coral" onClick={() => { if (confirmId === r.id) { deleteReview(r.id); setConfirmId(""); refresh(); } else setConfirmId(r.id); }}>{confirmId === r.id ? "Tap again to delete" : "Delete review"}</button>
        </article>
      ))}
      <p className="text-xs opacity-60">Reviews are saved on the device where they were written.</p>
    </div>
  );
}
