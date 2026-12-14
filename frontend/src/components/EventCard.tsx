"use client";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { categoryOf, styleOf } from "@/lib/categories";
import { priceFrom } from "@/lib/pricing";
import { savedIds } from "@/components/EventPass";
import type { EventItem } from "@/lib/mocks";
import { getSavedEventIds, removeSavedEvent, saveEvent } from "@/services/api";

export default function EventCard({ event, onSave }: { event: EventItem; onSave?: () => void }) {
  const { t } = useT();
  const cat = categoryOf(event);
  const c = styleOf(cat);
  const d = new Date(event.starts_at);
  const taken = event.registered;
  const full = taken !== undefined && taken >= event.capacity;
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
    <article className="card card-lift group flex flex-col overflow-hidden !p-0">
      <div className="relative flex h-40 items-end overflow-hidden p-3 text-white">
        <div aria-hidden className="absolute inset-0 transition-transform duration-500 group-hover:scale-110" style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }} />
        <span className="absolute right-3 top-1 text-6xl opacity-30" aria-hidden>{c.icon}</span>
        <span className="badge relative !bg-white/25 !text-white">{t(cat)}</span>
        <span className="absolute bottom-3 right-3 rounded-full bg-marigold px-3 py-1 text-xs font-bold text-ink">{priceFrom(event)}</span>
        <button onClick={toggle} aria-label="Save event" aria-pressed={saved} className="absolute left-3 top-2 text-2xl">{saved ? "♥" : "♡"}</button>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/events/${event.id}`} className="text-lg font-bold">{event.title}</Link>
        <p className="text-sm opacity-70">
          {d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}{event.venue ? ` · ${event.venue}` : ""}
        </p>
        <p className="line-clamp-2 text-sm opacity-80">{event.description}</p>
        <div className="mt-auto">
          {taken === undefined ? <p className="text-sm">Capacity {event.capacity}</p> : (
            <>
              <div className="h-2 rounded-full bg-ink/10"><div className="h-2 rounded-full" style={{ width: `${Math.min(100, (taken / event.capacity) * 100)}%`, background: full ? "#E5484D" : c.from }} /></div>
              <p className={`mt-1 text-sm font-semibold ${full ? "text-coral" : "text-teal-brand"}`}>{full ? t("Fully booked") : `${event.capacity - taken} ${t("seats left")}`}</p>
            </>
          )}
          <Link href={`/events/${event.id}`} className="btn mt-3 w-full text-center">{full ? t("View details") : `${t("View and register")} →`}</Link>
        </div>
      </div>
    </article>
  );
}
