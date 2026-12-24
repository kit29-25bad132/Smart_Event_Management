"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import { listEventFeedback, type Feedback } from "@/lib/feedback";
import { myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/types";

export default function Reviews({ event }: { event: EventItem }) {
  const { t } = useT();
  const [list, setList] = useState<Feedback[]>([]);
  const [registered, setRegistered] = useState(false);
  useEffect(() => {
    listEventFeedback(event.id).then(setList).catch(() => setList([]));
    myRegistrations().then((r) => setRegistered(r.some((x) => x.event.id === event.id))).catch(() => setRegistered(false));
  }, [event.id]);

  const avg = list.length ? list.reduce((sum, r) => sum + r.overall, 0) / list.length : 0;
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
          <p><b>{r.userName}</b> <span className="text-marigold">{"★".repeat(r.overall)}</span><span className="opacity-30">{"★".repeat(5 - r.overall)}</span></p>
          {r.comment && <p>{r.comment}</p>}
          {r.reply && <p className="mt-2 rounded-lg bg-brand/10 p-2 text-sm"><b>{t("Organizer response:")}</b> {r.reply.text}</p>}
        </div>
      ))}
    </section>
  );
}
