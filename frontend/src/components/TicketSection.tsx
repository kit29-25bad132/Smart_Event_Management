"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { register } from "@/services/api";
import type { EventItem } from "@/lib/types";

export default function TicketSection({ event, signedIn, registered, full }: { event: EventItem; signedIn: boolean | null; registered: boolean; full: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    if (!signedIn || registered || full || busy) return;
    setBusy(true); setError("");
    try { await register(event.id); router.push("/registrations"); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <section id="book" className="card space-y-4">
      <h2 className="section-title">Registration</h2>
      <p className="text-sm opacity-70">This event uses a free, server-backed registration. A unique ticket is created after confirmation.</p>
      {registered ? <p className="rounded-xl bg-teal-brand/15 p-3 font-semibold text-teal-brand">✓ You are already registered. Your server ticket is available in My Registrations.</p>
        : full ? <p className="rounded-xl bg-coral/10 p-3 font-semibold text-coral">This event is fully booked.</p>
        : signedIn === false ? <Link href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`} className="btn inline-block">Register Now</Link>
        : <button className="btn" onClick={confirm} disabled={busy || signedIn === null}>{busy ? "Registering…" : "Confirm free registration"}</button>}
      {error && <p className="text-coral" role="alert">{error}</p>}
      <div><h3 className="font-bold">Event instructions</h3><ul className="ml-5 list-disc text-sm opacity-80"><li>Carry a valid photo ID.</li><li>Arrive 30 minutes before the start time.</li><li>Show the server ticket QR code at the entrance.</li></ul></div>
    </section>
  );
}
