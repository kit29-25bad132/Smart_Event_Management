"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "@/services/api";

type Note = { id: string; kind: "registered" | "ticket" | "reminder" | "changed" | "cancelled"; text: string; at: number; read: boolean; href?: string };

const icon = { registered: "🎟️", ticket: "🎫", reminder: "⏰", changed: "🔄", cancelled: "⚠️" };

export default function Notifications() {
  const { t } = useT();
  const router = useRouter();
  const [list, setList] = useState<Note[]>([]);
  const [tab, setTab] = useState("All");
  useEffect(() => {
    getNotifications().then((rows) => setList(rows.map((n) => ({ id: n.id, kind: n.kind as Note["kind"], text: n.text, at: +new Date(n.created_at), read: !!n.read_at, href: n.href })))).catch(() => setList([]));
  }, []);
  const shown = list.filter((n) => tab === "All" || !n.read);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">{t("Notifications")}</h1>
        <span className="flex gap-4 text-sm font-semibold">
          <button className="text-brand" onClick={async () => { await markAllNotificationsRead(); setList(list.map((n) => ({ ...n, read: true }))); }}>{t("Mark all read")}</button>
        </span>
      </div>
      <div className="flex gap-2">{["All", "Unread"].map((x) => <button key={x} onClick={() => setTab(x)} className={`rounded-full border border-brand px-4 py-1 ${tab === x ? "bg-brand text-white" : ""}`}>{t(x)}</button>)}</div>
      {shown.length === 0 && <div className="card text-center"><p className="text-4xl">🔔</p><p className="mt-2">You are all caught up.</p></div>}
      {shown.map((n) => (
        <button key={n.id} onClick={async () => { if (!n.read) { await markNotificationRead(n.id); setList(list.map((x) => x.id === n.id ? { ...x, read: true } : x)); } if (n.href) router.push(n.href); }} className={`card card-lift flex w-full items-start gap-3 text-left ${n.read ? "opacity-70" : "border-l-4 border-brand"}`}>
          <span className="text-2xl">{icon[n.kind]}</span>
          <span className="flex-1"><b className={n.read ? "font-normal" : ""}>{n.text}</b><br /><span className="text-xs opacity-60">{new Date(n.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span></span>
          {!n.read && <span className="mt-1 h-2 w-2 rounded-full bg-brand" aria-label="Unread" />}
        </button>
      ))}
    </div>
  );
}
