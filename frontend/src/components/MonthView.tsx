"use client";
import Link from "next/link";
import type { EventItem } from "@/lib/mocks";

export default function MonthView({ events }: { events: EventItem[] }) {
  const now = new Date();
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const offset = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const cells = [...Array(offset).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="card">
      <h2 className="mb-2 text-xl font-bold">{now.toLocaleString("en-IN", { month: "long", year: "numeric" })}</h2>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold opacity-60">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => (
          <div key={i} className={`min-h-14 rounded-lg p-1 text-xs ${d ? "bg-ink/5" : ""} ${d === now.getDate() ? "ring-2 ring-marigold" : ""}`}>
            {d || ""}
            {events.filter((e) => { const x = new Date(e.starts_at); return d && x.getDate() === d && x.getMonth() === now.getMonth(); })
              .map((e) => <Link key={e.id} href={`/events/${e.id}`} className="mt-1 block truncate rounded bg-brand px-1 text-white">{e.title}</Link>)}
          </div>
        ))}
      </div>
    </div>
  );
}
