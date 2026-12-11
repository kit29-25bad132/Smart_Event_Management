"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StarInput from "@/components/StarInput";
import { useT } from "@/lib/i18n";
import { Feedback, listMyFeedback, submitFeedback } from "@/lib/feedback";
import { myRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

const MAX = 1000;
const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const Stars = ({ n }: { n: number }) => <span className="text-marigold" aria-label={`${n} out of 5`}>{"★".repeat(n)}<span className="opacity-30">{"★".repeat(5 - n)}</span></span>;

export default function FeedbackPage() {
  const { t } = useT();
  const router = useRouter();
  const [events, setEvents] = useState<EventItem[]>();
  const [mine, setMine] = useState<Feedback[]>([]);
  const [loadError, setLoadError] = useState("");
  const [eventId, setEventId] = useState("");
  const [r, setR] = useState({ overall: 0, organization: 0, venue: 0 });
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<[string, boolean]>(["", true]);

  useEffect(() => {
    if (!(localStorage.getItem("token") ?? sessionStorage.getItem("token"))) { router.replace("/login?next=" + encodeURIComponent("/dashboard/feedback")); return; }
    const pre = new URLSearchParams(window.location.search).get("event") ?? "";
    Promise.all([myRegistrations(), listMyFeedback()]).then(([regs, fb]) => {
      const seen = new Set<string>();
      const evs = regs.map((x) => x.event).filter((e) => e && !seen.has(e.id) && !!seen.add(e.id));
      setEvents(evs); setMine(fb);
      setEventId(evs.find((e) => e.id === pre && !fb.some((f) => f.eventId === e.id))?.id ?? "");
    }).catch((e) => setLoadError(e.message));
  }, [router]);

  const done = (id: string) => mine.find((f) => f.eventId === id);
  const chosen = events?.find((e) => e.id === eventId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const bad = t("Choose a rating from 1 to 5.");
    if (!chosen) errs.event = t("Select the event you attended.");
    else if (done(chosen.id)) errs.event = t("You have already submitted feedback for this event.");
    if (r.overall < 1) errs.overall = bad;
    if (r.organization < 1) errs.organization = bad;
    if (r.venue < 1) errs.venue = bad;
    if (comment.length > MAX) errs.comment = t("Comments can be up to {n} characters.", { n: MAX });
    setErrors(errs); setMsg(["", true]);
    if (Object.keys(errs).length || !chosen) return;
    setBusy(true);
    try {
      const saved = await submitFeedback({ eventId: chosen.id, eventTitle: chosen.title, ...r, comment });
      setMine([saved.feedback, ...mine.filter((f) => f.eventId !== chosen.id)]);
      setMsg([t("Thank you! Your feedback for {title} has been submitted.", { title: chosen.title }) + (saved.where === "device" ? " " + t("It is saved on this device.") : ""), true]);
      setEventId(""); setR({ overall: 0, organization: 0, venue: 0 }); setComment("");
    } catch (err) {
      setMsg([(err as Error).message || t("Could not submit your feedback. Please try again."), false]);
    } finally { setBusy(false); }
  }
  const pick = (id: string) => { setEventId(id); setMsg(["", true]); document.getElementById("feedback-form")?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  if (loadError) return <p className="text-coral" role="alert">{loadError}</p>;
  if (!events) return <div className="h-64 animate-pulse rounded-2xl bg-ink/10" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">{t("Feedback")}</h1>
        <Link href="/dashboard" className="font-semibold text-brand">← {t("Back to dashboard")}</Link>
      </div>
      {events.length === 0 ? (
        <div className="card text-center"><p className="text-4xl">⭐</p><p className="mt-2 font-semibold">{t("Register for an event to share your feedback.")}</p><Link href="/events" className="btn mt-3">{t("Find an event")}</Link></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          <form id="feedback-form" onSubmit={submit} noValidate className="card space-y-4 lg:col-span-3">
            <h2 className="section-title">{t("Share your feedback")}</h2>
            <label className="block text-sm font-semibold">{t("Event")}
              <select className="field mt-1 font-normal" value={eventId} onChange={(e) => { setEventId(e.target.value); setMsg(["", true]); }}>
                <option value="">{t("Select an event you registered for")}</option>
                {events.map((e) => <option key={e.id} value={e.id} disabled={!!done(e.id)}>{e.title}{done(e.id) ? ` (${t("feedback submitted")})` : ""}</option>)}
              </select>
              {errors.event && <span className="block text-sm font-normal text-coral" role="alert">{errors.event}</span>}
            </label>
            <StarInput label={t("Overall experience")} value={r.overall} onChange={(n) => setR({ ...r, overall: n })} error={errors.overall} />
            <StarInput label={t("Event organization")} value={r.organization} onChange={(n) => setR({ ...r, organization: n })} error={errors.organization} />
            <StarInput label={t("Venue")} value={r.venue} onChange={(n) => setR({ ...r, venue: n })} error={errors.venue} />
            <label className="block text-sm font-semibold">{t("Comments and suggestions (optional)")}
              <textarea className="field mt-1 font-normal" rows={4} maxLength={MAX + 50} placeholder={t("What went well? What can we improve?")} value={comment} onChange={(e) => setComment(e.target.value)} />
              <span className={`block text-right text-xs font-normal ${comment.length > MAX ? "text-coral" : "opacity-60"}`}>{comment.length}/{MAX}</span>
              {errors.comment && <span className="block text-sm font-normal text-coral" role="alert">{errors.comment}</span>}
            </label>
            <button className="btn w-full sm:w-auto" disabled={busy}>{busy ? t("Submitting…") : t("Submit feedback")}</button>
            {msg[0] && <p role={msg[1] ? "status" : "alert"} className={`text-sm font-semibold ${msg[1] ? "text-teal-brand" : "text-coral"}`}>{msg[0]}</p>}
          </form>

          <section className="card space-y-3 lg:col-span-2">
            <h2 className="section-title">{t("Your feedback status")}</h2>
            {events.map((e) => {
              const f = done(e.id);
              return (
                <div key={e.id} className="space-y-1 border-t border-ink/10 pt-3 first:border-0 first:pt-0">
                  <div className="flex items-start justify-between gap-2">
                    <b>{e.title}</b>
                    <span className={`badge shrink-0 ${f ? "" : "!bg-ink/10 !text-ink dark:!text-white"}`}>{f ? `✓ ${t("Submitted")}` : t("Not submitted")}</span>
                  </div>
                  {f ? (
                    <div className="space-y-1 text-sm">
                      <p>{t("Overall experience")}: <Stars n={f.overall} /></p>
                      <p>{t("Event organization")}: <Stars n={f.organization} /></p>
                      <p>{t("Venue")}: <Stars n={f.venue} /></p>
                      {f.comment && <p className="opacity-80">“{f.comment}”</p>}
                      <p className="text-xs opacity-60">{t("Submitted on {date}", { date: when(f.createdAt) })}</p>
                      {f.reply && <p className="rounded-lg bg-brand/10 p-2"><b>{t("Organizer response:")}</b> {f.reply.text}</p>}
                    </div>
                  ) : <button type="button" className="text-sm font-semibold text-brand" onClick={() => pick(e.id)}>{t("Give feedback")} →</button>}
                </div>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}
