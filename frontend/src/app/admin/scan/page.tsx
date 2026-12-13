"use client";
import { useEffect, useRef, useState } from "react";
import { attendance, attendedAt, markAttended, parsePayload, ticketId } from "@/lib/ticket";
import { checkInTicket, getRole, verifyTicket, Verdict } from "@/services/api";

type Result = Verdict & { used?: number };
const time = (t: number) => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export default function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const busy = useRef(false);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState("");
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [log, setLog] = useState(attendance());

  useEffect(() => { getRole().then((r) => setAdmin(r === "ADMIN")).catch(() => setAdmin(false)); return stop; }, []);

  async function handle(text: string) {
    if (text.trim().startsWith("SE-")) {
      try { await checkInTicket(text.trim()); return setResult({ ok: true, reason: "Valid ticket. Checked in on the server." }); }
      catch (e) { return setResult({ ok: false, reason: `Could not verify: ${(e as Error).message}` }); }
    }
    const p = parsePayload(text);
    if (!p) return setResult({ ok: false, reason: "This is not a SmartEvent ticket." });
    try {
      const v = await verifyTicket(p.regId, p.eventId);
      const used = attendedAt(p.regId);
      if (v.ok && used) return setResult({ ...v, ok: false, reason: `Already used. Checked in at ${time(used)}.`, used });
      if (v.ok) { markAttended(p.regId, { title: v.event?.title ?? "Event", who: v.participant ?? ticketId(p.regId) }); setLog(attendance()); return setResult({ ...v, reason: "Valid ticket. Checked in." }); }
      setResult(v);
    } catch (e) { setResult({ ok: false, reason: `Could not verify: ${(e as Error).message}` }); }
  }

  async function start() {
    setMsg("");
    try {
      const jsQR = (await import("jsqr")).default;
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      stream.current = s;
      video.current!.srcObject = s;
      await video.current!.play();
      setOn(true);
      const canvas = document.createElement("canvas");
      const tick = async () => {
        const v = video.current;
        if (!v || !stream.current) return;
        if (v.readyState === v.HAVE_ENOUGH_DATA && !busy.current) {
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          const g = canvas.getContext("2d", { willReadFrequently: true })!;
          g.drawImage(v, 0, 0);
          const img = g.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(img.data, img.width, img.height);
          if (found?.data) { busy.current = true; await handle(found.data); setTimeout(() => { busy.current = false; }, 2500); }
        }
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch { setMsg("Camera is not available. Allow camera access, or paste the ticket code below."); }
  }
  function stop() {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null; setOn(false);
  }

  if (admin === null) return <p>Loading…</p>;
  if (!admin) return <p className="card text-coral">Only administrators can verify tickets.</p>;
  const entries = Object.entries(log).sort((a, b) => b[1].at - a[1].at);
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Scan tickets</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-3">
          <div className="relative overflow-hidden rounded-2xl bg-ink">
            <video ref={video} muted playsInline className={`h-64 w-full object-cover ${on ? "" : "hidden"}`} />
            {!on && <p className="flex h-64 items-center justify-center text-white">Camera is off</p>}
          </div>
          <button className="btn w-full" onClick={on ? stop : start}>{on ? "Stop camera" : "Start camera"}</button>
          <p className="text-sm text-coral" role="alert">{msg}</p>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); handle(code); setCode(""); }}>
            <input className="field" placeholder="Or paste the ticket code" aria-label="Ticket code" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn">Verify</button>
          </form>
        </section>
        <section className="card space-y-2">
          <h2 className="section-title">Result</h2>
          {!result && <p className="opacity-70">Scan a ticket to see the result here.</p>}
          {result && (
            <div role="status" className={`rounded-2xl p-4 ${result.ok ? "bg-teal-brand/15 text-teal-brand" : "bg-coral/10 text-coral"}`}>
              <p className="text-2xl font-bold">{result.ok ? "✓ Valid" : result.used ? "⚠ Already used" : "✕ Not valid"}</p>
              <p>{result.reason}</p>
              {result.event && <p className="mt-2 text-ink dark:text-white"><b>{result.event.title}</b></p>}
              {result.participant && <p className="text-ink dark:text-white">{result.participant}</p>}
            </div>
          )}
          <p className="text-xs opacity-60">Check-ins are verified and recorded by the backend against the server ticket.</p>
        </section>
      </div>
      <section className="card space-y-2">
        <h2 className="section-title">Attendance on this device ({entries.length})</h2>
        {entries.length === 0 && <p className="opacity-70">No check-ins yet.</p>}
        {entries.map(([id, a]) => <p key={id} className="flex justify-between border-b border-ink/10 pb-1 text-sm"><span><b>{a.who}</b> · {a.title}</span><span className="opacity-60">{ticketId(id)} · {time(a.at)}</span></p>)}
      </section>
    </div>
  );
}
