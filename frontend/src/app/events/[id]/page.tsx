"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import EventPass from "@/components/EventPass";
import { getEvent, register } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function EventDetails() {
  const id = String(useParams().id);
  const [event, setEvent] = useState<EventItem>();
  const [msg, setMsg] = useState("");
  useEffect(() => { getEvent(id).then((e) => e ? setEvent({ ...e }) : setMsg("Event not found.")).catch((e) => setMsg(e.message)); }, [id]);
  if (!event) return <p>{msg || "Loading…"}</p>;

  async function join() {
    try {
      await register(id);
      const fresh = await getEvent(id);
      if (fresh) setEvent({ ...fresh });
      setMsg("Registered. Your ticket is in My tickets.");
    } catch (e) { setMsg((e as Error).message); }
  }
  return (
    <div className="space-y-4">
      <EventPass event={event}><p className="my-3">{event.description}</p>
        <button className="btn" onClick={join} disabled={(event.registered ?? 0) >= event.capacity}>Register</button>
      </EventPass>
      <p role="status">{msg}</p>
    </div>
  );
}
