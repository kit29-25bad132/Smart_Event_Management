"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import { average, Review } from "@/lib/reviews";
import { listEventFeedback } from "@/lib/feedback";
import { myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

// Shows the ratings for an event. Feedback is given from the Feedback section of the user dashboard.
export default function Reviews({ event }: { event: EventItem }) {
  const { t } = useT();
  const [list, setList] = useState<Review[]>([]);
  const [registered, setRegistered] = useState(false);
  useEffect(() => {
    listEventFeedback(event.id).then((rows) => setList(rows.map((r) => ({ id: r.id, eventId: r.eventId, eventTitle: r.eventTitle, author: r.userName, userEmail: r.userEmail, rating: r.overall, organization: r.organization, venue: r.venue, text: r.comment, at: +new Date(r.createdAt), reply: r.reply ? { text: r.reply.text, at: +new Date(r.reply.at) } : undefined })))).catch(() => setList([]));
    myRegistrations().then((r) => setRegistered(r.some((x) => x.event.id === event.id))).catch(() => setRegistered(false));
  }, [event.id]);

  const avg = average(list);
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">{t("Ratings and reviews")}</h2>
        {list.length > 0 && <span className="badge !text-sm">★ {avg.toFixed(1)} · {t(list.length === 1 ? "1 review" : "{n} reviews", { n: list.length })}</span>}
      </div>
      {registered
        ? <Link href={`/dashboard/feedback?event=${encodeURIComponent(event.id)}`} className="btn inline-block">{t("Give feedback for this event")}</Link>
        : <p className="text-sm opacity-70">{t("Register for this event to give feedback.")}</p>}
      {list.map((r) => (
        <div key={r.id} className="border-t border-ink/10 pt-3">
          <p><b>{r.author}</b> <span className="text-marigold">{"★".repeat(r.rating)}</span><span className="opacity-30">{"★".repeat(5 - r.rating)}</span></p>
          {r.text && <p>{r.text}</p>}
          {r.reply && <p className="mt-2 rounded-lg bg-brand/10 p-2 text-sm"><b>{t("Organizer response:")}</b> {r.reply.text}</p>}
        </div>
      ))}
    </section>
  );
}
