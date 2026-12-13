"use client";
import { useEffect, useRef, useState } from "react";
import { checkInTicket, getRole } from "@/services/api";

type Result = { ok: boolean; reason: string; used?: boolean };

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

  useEffect(() => { getRole().then((r) => setAdmin(r === "ADMIN")).catch(() => setAdmin(false)); return stop; }, []);

  async function handle(text: string) {
    if (!text.trim().startsWith("SE-")) return setResult({ ok: false, reason: "This is not a server-backed SmartEvent ticket." });
    try { await checkInTicket(text.trim()); setResult({ ok: true, reason: "Valid ticket. Checked in on the server." }); }
    catch (e) { setResult({ ok: false, reason: `Could not verify: ${(e as Error).message}` }); }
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
              <p className="mt-2 text-ink dark:text-white">The server recorded this attendance attempt.</p>
            </div>
          )}
          <p className="text-xs opacity-60">Check-ins are verified and recorded by the backend against the server ticket.</p>
        </section>
      </div>
      <p className="text-xs opacity-60">Attendance history is stored in the backend and is available through the administrator registration view.</p>
    </div>
  );
}
