"use client";
import { useEffect, useState } from "react";
import EventPass from "@/components/EventPass";
import { logActivity } from "@/lib/local";
import { myRegistrations, cancelRegistration } from "@/services/api";
import type { Registration } from "@/lib/mocks";

function addToCalendar(title: string, start: string) {
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const s = +new Date(start);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SmartEvent//EN", "BEGIN:VEVENT", `UID:${s}@smartevent`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(s)}`, `DTEND:${f(s + 7200000)}`, `SUMMARY:${title}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "event.ics";
  a.click();
}

function clashes(list: Registration[]) {
  const span = (e: Registration["event"]) => [+new Date(e.starts_at), e.ends_at ? +new Date(e.ends_at) : +new Date(e.starts_at) + 7200000];
  const out: string[] = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    const [s1, e1] = span(a.event), [s2, e2] = span(b.event);
    if (s1 < e2 && s2 < e1) out.push(`${a.event.title} and ${b.event.title} overlap.`);
  }));
  return out;
}

export default function Tickets() {
  const [list, setList] = useState<Registration[]>();
  const [confirmId, setConfirmId] = useState<string>();
  const [error, setError] = useState("");
  const load = () => myRegistrations().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function cancel(id: string) {
    if (confirmId !== id) return setConfirmId(id);
    try { const title = list?.find((r) => r.event.id === id)?.event.title ?? "an event"; await cancelRegistration(id); logActivity(`Cancelled registration for ${title}`); setConfirmId(undefined); await load(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">My tickets</h1>
      <p className="text-coral" role="alert">{error}</p>
      {clashes(list ?? []).map((c) => <p key={c} className="rounded-lg bg-marigold/30 p-2">⚠ Time clash: {c}</p>)}
      {list?.length === 0 && <p>No tickets yet. Pick an event to get one.</p>}
      {list?.map((r) => (
        <EventPass key={r.id} event={r.event}>
          <button className="mr-4 mt-2 font-semibold text-brand" onClick={() => addToCalendar(r.event.title, r.event.starts_at)}>Add to calendar</button>
          <button className="mt-2 font-semibold text-coral" onClick={() => cancel(r.event.id)}>
            {confirmId === r.event.id ? "Tap again to confirm cancel" : "Cancel registration"}
          </button>
        </EventPass>
      ))}
    </div>
  );
}
