"use client";
import { useEffect, useState } from "react";
import { AdminReg, getAdminEvents, getEventTickets, getRegistrations } from "@/services/api";
import type { EventItem } from "@/lib/types";

const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;

export default function Registrations() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [id, setId] = useState("");
  const [regs, setRegs] = useState<AdminReg[]>([]);
  const [att, setAtt] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  useEffect(() => { getAdminEvents().then((l) => { setEvents(l); setId(l[0]?.id ?? ""); }).catch((e) => setMsg(e.message)); }, []);
  useEffect(() => { if (id) Promise.all([getRegistrations(id), getEventTickets(id)]).then(([rows, tickets]) => { setRegs(rows); setAtt(Object.fromEntries(tickets.filter((t) => t.checked_in_at).map((t) => [t.registration_id, t.checked_in_at!] ))); }).catch((e) => setMsg(e.message)); }, [id]);

  const live = regs.filter((r) => r.status.toLowerCase() !== "cancelled");
  const here = live.filter((r) => att[r.id]).length;
  const event = events.find((e) => e.id === id);
  function exportCsv() {
    const rows = [["Participant", "Status", "Registered at", "Checked in"], ...regs.map((r) => [r.email ?? r.user_id, r.status, new Date(r.registered_at).toLocaleString("en-IN"), att[r.id] ? "Yes" : "No"])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `registrations-${event?.title ?? "event"}.csv`; a.click();
  }
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Registrations and attendance</h1>
      <p className="text-coral" role="alert">{msg}</p>
      <div className="card flex flex-wrap items-end gap-3">
        <label className="flex-1 text-sm">Event<select className="field" value={id} onChange={(e) => setId(e.target.value)}>{events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
        <button className="btn" onClick={exportCsv} disabled={!regs.length}>Export CSV</button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Registered", live.length], ["Cancelled", regs.length - live.length], ["Checked in", here], ["Seats filled", `${event ? Math.round((live.length / event.capacity) * 100) : 0}%`]].map(([l, v]) => <div key={l} className="card"><b className="block text-3xl text-brand">{v}</b>{l}</div>)}
      </div>
      <div className="card overflow-x-auto !p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5"><tr><th className="p-3">Participant</th><th className="p-3">Status</th><th className="p-3">Registered</th><th className="p-3">Attendance</th></tr></thead>
          <tbody>
            {regs.length === 0 && <tr><td className="p-3 opacity-70" colSpan={4}>No registrations for this event yet.</td></tr>}
            {regs.map((r) => (
              <tr key={r.id} className="border-t border-ink/10">
                <td className="p-3">{r.email ?? r.user_id}</td>
                <td className="p-3"><span className={`badge ${r.status.toLowerCase() === "cancelled" ? "!bg-coral/15 !text-coral" : ""}`}>{r.status}</span></td>
                <td className="p-3">{new Date(r.registered_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="p-3">{att[r.id] ? "✓ Checked in" : "Not yet"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs opacity-60">Check-ins come from the tickets scanned on this device.</p>
    </div>
  );
}
