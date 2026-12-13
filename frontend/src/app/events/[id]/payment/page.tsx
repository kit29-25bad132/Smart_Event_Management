"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { clearDraft, Draft, loadDraft } from "@/lib/bookings";
import { getEvent, myRegistrations, register } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function Payment() {
  const id = String(useParams().id);
  const router = useRouter();
  const [event, setEvent] = useState<EventItem>();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [already, setAlready] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!(localStorage.getItem("token") ?? sessionStorage.getItem("token"))) return void router.replace("/login?next=" + encodeURIComponent(`/events/${id}`));
    const saved = loadDraft();
    if (!saved || saved.eventId !== id) return void router.replace(`/events/${id}`);
    setDraft(saved);
    getEvent(id).then((e) => e ? setEvent(e) : router.replace("/events")).catch((e) => setMsg(e.message));
    myRegistrations().then((r) => setAlready(r.some((x) => x.event.id === id))).catch(() => {});
  }, [id, router]);

  async function confirmRegistration() {
    if (already || busy) return;
    setBusy(true); setMsg("");
    try { await register(id); clearDraft(); router.push("/registrations"); }
    catch (e) { setMsg((e as Error).message || "Registration failed. Please try again."); setBusy(false); }
  }

  if (!draft || !event) return <p>{msg || "Loading…"}</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href={`/events/${id}`} className="text-brand">← Back to event</Link>
      <h1 className="text-3xl font-bold">Confirm registration</h1>
      <p className="rounded-xl bg-teal-brand/15 p-3 font-semibold">This event is free. No payment or card details are required.</p>
      {already && <p className="rounded-xl bg-coral/10 p-3 text-coral">You are already registered. <Link href="/registrations" className="underline">View your ticket</Link></p>}
      <section className="card space-y-3">
        <h2 className="section-title">{event.title}</h2>
        <p>{new Date(event.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}{event.venue ? ` · ${event.venue}` : ""}</p>
        <p className="text-sm opacity-70">Registration for {draft.name} ({draft.email})</p>
        <p role="alert" className="text-coral">{msg}</p>
        <button className="btn w-full" onClick={confirmRegistration} disabled={busy || already}>{busy ? "Registering…" : already ? "Already registered" : "Confirm free registration"}</button>
      </section>
    </div>
  );
}
