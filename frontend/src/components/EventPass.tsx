"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { EventItem } from "@/lib/mocks";
import { getSavedEventIds, removeSavedEvent, saveEvent } from "@/services/api";

const colors = ["#5B3DF5", "#C2418F", "#0F766E", "#B45309"];
export const savedIds = (): string[] => { try { return JSON.parse(localStorage.getItem("saved") ?? "[]"); } catch { return []; } };

export default function EventPass({ event, children, onSave }: { event: EventItem; children?: React.ReactNode; onSave?: () => void }) {
  const d = new Date(event.starts_at);
  const taken = event.registered;
  const full = taken !== undefined && taken >= event.capacity;
  const color = colors[[...event.title].reduce((n, c) => n + c.charCodeAt(0), 0) % colors.length];
  const [saved, setSaved] = useState(false);
  useEffect(() => { getSavedEventIds().then((ids) => { localStorage.setItem("saved", JSON.stringify(ids)); setSaved(ids.includes(event.id)); }).catch(() => setSaved(savedIds().includes(event.id))); }, [event.id]);
  async function toggle() {
    const rest = savedIds().filter((i) => i !== event.id);
    if (saved) await removeSavedEvent(event.id); else await saveEvent(event.id);
    localStorage.setItem("saved", JSON.stringify(saved ? rest : [...rest, event.id]));
    setSaved(!saved);
    onSave?.();
  }
  return (
    <article className="pass">
      <div className="stub" style={{ background: color }}>
        <span className="text-3xl font-bold">{d.getDate()}</span>
        <span>{d.toLocaleString("en-IN", { month: "short" })}</span>
      </div>
      <div className="flex-1 p-4">
        <div className="flex justify-between gap-2">
          <Link href={`/events/${event.id}`} className="text-lg font-bold">{event.title}</Link>
          <button onClick={toggle} aria-label="Save event" aria-pressed={saved} className="text-2xl text-coral">{saved ? "♥" : "♡"}</button>
        </div>
        <p className="text-sm opacity-70">{event.venue} {d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</p>
        {taken === undefined ? <p className="text-sm">Capacity {event.capacity}</p> : (
          <>
            <div className="my-2 h-2 rounded-full bg-ink/10">
              <div className="h-2 rounded-full" style={{ width: `${Math.min(100, (taken / event.capacity) * 100)}%`, background: color }} />
            </div>
            <p className={`text-sm ${full ? "text-coral" : "text-teal-brand"}`}>{full ? "Full" : `${event.capacity - taken} seats left`}</p>
          </>
        )}
        {children}
      </div>
    </article>
  );
}
