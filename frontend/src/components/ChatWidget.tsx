"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { chat } from "@/services/api";

export default function ChatWidget() {
  const path = usePathname();
  const [auth, setAuth] = useState(false);
  const previousToken = useRef<string | null>(null);
  useEffect(() => {
    const currentToken = localStorage.getItem("token") ?? sessionStorage.getItem("token");
    if (previousToken.current !== currentToken) {
      setMsgs([{ me: false, text: "Hi! Ask me about events or registration." }]);
      setOpen(false);
      setBusy(false);
      setSessionId(undefined);
      previousToken.current = currentToken;
    }
    setAuth(!!currentToken);
  }, [path]);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<{ me: boolean; text: string }[]>([{ me: false, text: "Hi! Ask me about events or registration." }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>();
  if (path === "/ai-assistant" || !auth) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    const requestToken = previousToken.current;
    setText(""); setBusy(true);
    setMsgs((m) => [...m, { me: true, text: q }]);
    try {
      const r = await chat(q, sessionId);
      if (previousToken.current !== requestToken) return;
      if (r.sessionId) setSessionId(r.sessionId);
      setMsgs((m) => [...m, { me: false, text: r.reply }]);
    }
    catch (err) { if (previousToken.current !== requestToken) return; setMsgs((m) => [...m, { me: false, text: `${(err as Error).message}. Please log in or try again.` }]); }
    setBusy(false);
  }
  return (
    <div className="fixed bottom-4 right-4 z-50">
      {open && (
        <div className="card mb-2 flex h-96 w-80 flex-col border border-brand/30 shadow-xl">
          <b className="mb-2">SmartEvent assistant</b>
          <div className="flex-1 space-y-2 overflow-y-auto">
            {msgs.map((m, i) => <p key={i} className={`max-w-[90%] rounded-xl p-2 text-sm ${m.me ? "ml-auto bg-brand text-white" : "bg-ink/10"}`}>{m.text}</p>)}
            {busy && <p className="text-sm">Working on it…</p>}
          </div>
          <form onSubmit={send} className="mt-2 flex gap-1">
            <input className="field" aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" />
            <button className="btn">➤</button>
          </form>
        </div>
      )}
      <button onClick={() => setOpen(!open)} aria-label="Open assistant" className="ml-auto block h-14 w-14 rounded-full bg-marigold text-2xl shadow-lg">{open ? "✕" : "💬"}</button>
    </div>
  );
}
