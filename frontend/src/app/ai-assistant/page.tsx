"use client";
import { useState } from "react";
import { chat } from "@/services/api";

type Msg = { me: boolean; text: string; steps?: { tool: string; status: string }[] };

export default function Assistant() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    setText(""); setBusy(true);
    setMsgs((m) => [...m, { me: true, text: q }]);
    try {
      const r = await chat(q);
      setMsgs((m) => [...m, { me: false, text: r.reply, steps: r.steps }]);
    } catch (err) {
      setMsgs((m) => [...m, { me: false, text: `${(err as Error).message}. Try again.` }]);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-bold">Ask SmartEvent</h1>
      {msgs.map((m, i) => (
        <div key={i} className={`max-w-[85%] rounded-2xl p-3 ${m.me ? "ml-auto bg-brand text-white" : "bg-white"}`}>
          {m.steps?.map((s, j) => (
            <p key={j} className={`text-sm ${s.status === "failed" ? "text-coral" : "text-teal-brand"}`}>{s.tool}: {s.status}</p>
          ))}
          <p>{m.text}</p>
        </div>
      ))}
      {busy && <p>Working on it…</p>}
      <form onSubmit={send} className="flex gap-2">
        <input className="field" aria-label="Message" placeholder="Register me for the AI workshop" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={busy}>Send</button>
      </form>
    </div>
  );
}
