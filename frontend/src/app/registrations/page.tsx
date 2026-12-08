"use client";
import { useEffect, useState } from "react";
import EventPass from "@/components/EventPass";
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

export default function Tickets() {
  const [list, setList] = useState<Registration[]>();
  const [confirmId, setConfirmId] = useState<string>();
  const [error, setError] = useState("");
  const load = () => myRegistrations().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function cancel(id: string) {
    if (confirmId !== id) return setConfirmId(id);
    try { await cancelRegistration(id); await load(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">My tickets</h1>
      <p className="text-coral" role="alert">{error}</p>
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
