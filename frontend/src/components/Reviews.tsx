"use client";
import { useEffect, useState } from "react";
import { getProfile } from "@/lib/local";
import { addReview, average, Review, reviewsFor } from "@/lib/reviews";
import { getMe, myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function Reviews({ event }: { event: EventItem }) {
  const [list, setList] = useState<Review[]>([]);
  const [registered, setRegistered] = useState(false);
  const [author, setAuthor] = useState("");
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    setList(reviewsFor(event.id));
    myRegistrations().then((r) => setRegistered(r.some((x) => x.event.id === event.id))).catch(() => setRegistered(false));
    getMe().then((m) => setAuthor(getProfile().name || m.email.split("@")[0])).catch(() => {});
  }, [event.id]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) return setMsg("Please choose a star rating.");
    addReview({ eventId: event.id, eventTitle: event.title, author: author || "Participant", rating, text: text.trim().slice(0, 1000) });
    setList(reviewsFor(event.id)); setText(""); setMsg("Thank you for your feedback.");
  }
  const avg = average(list);
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">Ratings and reviews</h2>
        {list.length > 0 && <span className="badge !text-sm">★ {avg.toFixed(1)} · {list.length} review{list.length === 1 ? "" : "s"}</span>}
      </div>
      {registered ? (
        <form onSubmit={submit} className="space-y-2">
          <div role="radiogroup" aria-label="Rating" className="flex gap-1 text-3xl">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => setRating(n)} className={n <= rating ? "text-marigold" : "opacity-30"}>★</button>)}
          </div>
          <textarea className="field" rows={3} maxLength={1000} placeholder="Share your experience (optional)" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn">Submit feedback</button>
          <span role="status" className="ml-3 text-sm">{msg}</span>
        </form>
      ) : <p className="text-sm opacity-70">Register for this event to leave a review.</p>}
      {list.map((r) => (
        <div key={r.id} className="border-t border-ink/10 pt-3">
          <p><b>{r.author}</b> <span className="text-marigold">{"★".repeat(r.rating)}</span><span className="opacity-30">{"★".repeat(5 - r.rating)}</span></p>
          {r.text && <p>{r.text}</p>}
          {r.reply && <p className="mt-2 rounded-lg bg-brand/10 p-2 text-sm"><b>Organizer response:</b> {r.reply.text}</p>}
        </div>
      ))}
      <p className="text-xs opacity-60">Reviews are saved on this device only.</p>
    </section>
  );
}
