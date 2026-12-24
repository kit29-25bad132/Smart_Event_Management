"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import EventCard from "@/components/EventCard";
import { chat, getEvents } from "@/services/api";
import type { EventItem } from "@/lib/types";

type Step = { tool: string; status: string };
type Msg = { id: string; me: boolean; text: string; at: number; steps?: Step[]; failed?: boolean };
type Conv = { id: string; title: string; updated: number; msgs: Msg[] };

const KEY = "chats:user:";
const SUGGESTIONS = ["Find upcoming events", "Recommend events", "Find venues near me", "How to register for an event?", "What are the ticket prices?", "How can I cancel a booking?"];

function tokenKey(): string | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("token") ?? sessionStorage.getItem("token");
  if (!raw) return null;
  const part = raw.split(".")[1];
  if (!part) return raw;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64.padEnd(base64.length + (4 - base64.length % 4) % 4, "="))) as { sub?: string };
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
const CONFIRM = /CONFIRM CANCEL (?:EVENT|REGISTRATION) [0-9a-fA-F-]{36}/;
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const time = (t: number) => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <p key={i} className={line === "" ? "h-2" : line.startsWith("- ") ? "ml-4 list-item list-disc" : ""}>
          {line.replace(/^- /, "").split(/(\*\*[^*]+\*\*)/).map((s, j) => (s.startsWith("**") ? <b key={j}>{s.slice(2, -2)}</b> : s))}
        </p>
      ))}
    </>
  );
}

export default function Assistant() {
  const { t } = useT();
  const [convs, setConvs] = useState<Conv[]>([]);
  const [activeId, setActiveId] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = tokenKey();
    if (!id) { setLoaded(true); getEvents().then(setEvents).catch(() => {}); return; }
    const key = KEY + id;
    setHistoryKey(key);
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]") as Conv[];
      setConvs((current) => {
        if (current.length === 0) return saved;
        const known = new Set(current.map((c) => c.id));
        return [...current, ...saved.filter((c) => !known.has(c.id))].slice(0, 20);
      });
      setActiveId((current) => current || saved[0]?.id || "");
    } catch { /* start empty */ }
    setLoaded(true);
    getEvents().then(setEvents).catch(() => {});
  }, []);
  useEffect(() => { if (loaded && historyKey) try { localStorage.setItem(historyKey, JSON.stringify(convs)); } catch { /* storage full */ } }, [convs, loaded, historyKey]);

  const active = convs.find((c) => c.id === activeId);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [active?.msgs.length, busy]);

  const persist = (next: Conv[]) => {
    if (!loaded || !historyKey) return;
    try { localStorage.setItem(historyKey, JSON.stringify(next)); } catch { /* storage full */ }
  };
  const update = (fn: (cs: Conv[]) => Conv[]) => setConvs((cs) => {
    const next = fn(cs);
    persist(next);
    return next;
  });
  const add = (cid: string, m: Msg) => update((cs) => cs.map((c) => (c.id === cid ? { ...c, updated: Date.now(), msgs: [...c.msgs, m].slice(-100) } : c)));

  async function send(raw: string, retryOf?: string) {
    const message = raw.trim();
    if (!message || busy) return;
    let cid = activeId;
    if (!active) {
      cid = uid();
      update((cs) => [{ id: cid, title: message.slice(0, 40), updated: Date.now(), msgs: [] }, ...cs].slice(0, 20));
      setActiveId(cid);
    }
    if (retryOf) update((cs) => cs.map((c) => (c.id === cid ? { ...c, msgs: c.msgs.filter((m) => m.id !== retryOf) } : c)));
    else add(cid, { id: uid(), me: true, text: message, at: Date.now() });
    setText(""); setBusy(true);
    try {
      const r = await chat(message, cid);
      add(cid, { id: uid(), me: false, text: r.reply, at: Date.now(), steps: r.steps });
    } catch (err) {
      add(cid, { id: uid(), me: false, text: (err as Error).message || "Something went wrong.", at: Date.now(), failed: true });
    }
    setBusy(false);
  }

  const lastUser = (before: string) => { const i = active?.msgs.findIndex((m) => m.id === before) ?? -1; return [...(active?.msgs.slice(0, i) ?? [])].reverse().find((m) => m.me)?.text ?? ""; };
  const clear = () => { if (!confirmClear) return setConfirmClear(true); update((cs) => cs.map((c) => (c.id === activeId ? { ...c, msgs: [] } : c))); setConfirmClear(false); };
  const remove = (id: string) => { update((cs) => cs.filter((c) => c.id !== id)); if (id === activeId) setActiveId(""); };
  const mentioned = (m: Msg) => (m.me ? [] : events.filter((e) => m.text.toLowerCase().includes(e.title.toLowerCase())).slice(0, 3));
  const lastAi = [...(active?.msgs ?? [])].reverse().find((m) => !m.me);

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <aside className="card space-y-2 !p-3">
        <div className="flex gap-2">
          <button className="btn flex-1" onClick={() => { setActiveId(""); setShowHistory(false); }}>+ {t("New chat")}</button>
          <button className="rounded-xl border border-brand px-3 md:hidden" onClick={() => setShowHistory(!showHistory)} aria-label="Chat history">🕘</button>
        </div>
        <div className={`${showHistory ? "block" : "hidden"} space-y-1 md:block`}>
          <p className="text-xs font-bold uppercase opacity-60">{t("Chat history")}</p>
          {convs.length === 0 && <p className="text-sm opacity-60">No chats yet.</p>}
          {convs.map((c) => (
            <div key={c.id} className={`flex items-center gap-1 rounded-lg px-2 py-1 ${c.id === activeId ? "bg-brand/10" : ""}`}>
              <button className="flex-1 truncate text-left text-sm" onClick={() => { setActiveId(c.id); setShowHistory(false); }}>{c.title || "New chat"}</button>
              <button className="text-coral" aria-label={`Delete chat ${c.title}`} onClick={() => remove(c.id)}>✕</button>
            </div>
          ))}
        </div>
      </aside>

      <section className="card flex h-[75vh] flex-col !p-0">
        <header className="flex items-center justify-between border-b border-ink/10 p-4">
          <div><h1 className="text-xl font-bold">🤖 {t("Event assistant")}</h1><p className="text-sm opacity-60">Ask about events, venues, schedules and registration.</p></div>
          {active && active.msgs.length > 0 && <button className="text-sm font-semibold text-coral" onClick={clear}>{confirmClear ? "Tap again to clear" : t("Clear conversation")}</button>}
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {(!active || active.msgs.length === 0) && (
            <div className="space-y-3 text-center">
              <p className="text-5xl">👋</p>
              <p className="font-semibold">{t("How can I help you today?")}</p>
              <div className="flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-brand px-3 py-1 text-sm hover:bg-brand/10">{t(s)}</button>)}</div>
            </div>
          )}
          {active?.msgs.map((m) => (
            <div key={m.id} className={`flex gap-2 ${m.me ? "flex-row-reverse" : ""}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${m.me ? "bg-ink text-white" : "bg-brand/15"}`}>{m.me ? "U" : "🤖"}</span>
              <div className={`max-w-[85%] space-y-2 ${m.me ? "text-right" : ""}`}>
                <div className={`rounded-2xl p-3 text-left ${m.me ? "bg-brand text-white" : m.failed ? "bg-coral/10 text-coral" : "bg-ink/5"}`}>
                  {m.steps && m.steps.length > 0 && <div className="mb-2 flex flex-wrap gap-1">{m.steps.map((s, i) => <span key={i} className={`rounded-full px-2 py-0.5 text-xs ${s.status === "failed" ? "bg-coral/20 text-coral" : "bg-teal-brand/15 text-teal-brand"}`}>{s.status === "failed" ? "✕" : "✓"} {s.tool}</span>)}</div>}
                  <Rich text={m.text} />
                  {m.failed && <button className="mt-2 font-semibold underline" onClick={() => send(lastUser(m.id), m.id)}>Try again</button>}
                  {!m.me && m === lastAi && CONFIRM.test(m.text) && (
                    <button className="btn mt-2 !bg-coral" disabled={busy} onClick={() => send(m.text.match(CONFIRM)![0])}>Yes, confirm cancellation</button>
                  )}
                </div>
                {mentioned(m).length > 0 && <div className="grid gap-3 text-left sm:grid-cols-2">{mentioned(m).map((e) => <EventCard key={e.id} event={e} />)}</div>}
                <p className="text-xs opacity-50">{time(m.at)}</p>
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand/15">🤖</span>
              <div className="flex items-center gap-1 rounded-2xl bg-ink/5 px-4" aria-label="Assistant is typing">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-brand" style={{ animationDelay: `${i * 0.15}s` }} />)}</div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {active && active.msgs.length > 0 && !busy && (
          <div className="flex gap-2 overflow-x-auto px-4 pb-2">{SUGGESTIONS.slice(0, 4).map((s) => <button key={s} onClick={() => send(s)} className="shrink-0 rounded-full border border-brand/40 px-3 py-1 text-xs">{t(s)}</button>)}</div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2 border-t border-ink/10 p-3">
          <textarea className="field resize-none" rows={1} maxLength={4000} aria-label="Message" placeholder={t("Ask about events, venues or registration…")} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} />
          <button className="btn" disabled={busy || !text.trim()}>{t("Send")}</button>
        </form>
      </section>
    </div>
  );
}
