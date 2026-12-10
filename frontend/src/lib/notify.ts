import type { EventItem } from "@/lib/mocks";

// Notifications are built from your own activity and your registered events, and kept on this device.
export type Kind = "registered" | "ticket" | "reminder" | "changed" | "cancelled";
export type Note = { id: string; kind: Kind; text: string; at: number; read: boolean; href?: string };
const KEY = "notes", SNAP = "event-snapshot";

const load = (): Note[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
function save(n: Note[]) {
  try { localStorage.setItem(KEY, JSON.stringify(n.slice(0, 100))); } catch { /* storage full */ }
  window.dispatchEvent(new Event("notes-changed"));
}
export const notes = load;
export const unreadCount = () => load().filter((n) => !n.read).length;
export function addNote(id: string, kind: Kind, text: string, href?: string) {
  const all = load();
  if (all.some((n) => n.id === id)) return;
  save([{ id, kind, text, at: Date.now(), read: false, href }, ...all]);
}
export const markRead = (id: string) => save(load().map((n) => (n.id === id ? { ...n, read: true } : n)));
export const markAllRead = () => save(load().map((n) => ({ ...n, read: true })));
export const clearNotes = () => save([]);

export function syncNotes(events: EventItem[]) {
  let snap: Record<string, { s: string; v?: string }> = {};
  try { snap = JSON.parse(localStorage.getItem(SNAP) ?? "{}"); } catch { /* first run */ }
  const now = Date.now();
  for (const e of events) {
    const prev = snap[e.id];
    const href = `/events/${e.id}`;
    if (prev && prev.s !== e.starts_at) addNote(`chg-${e.id}-${e.starts_at}`, "changed", `${e.title} moved to ${new Date(e.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.`, href);
    if (prev && e.venue && prev.v && prev.v !== e.venue) addNote(`venue-${e.id}-${e.venue}`, "changed", `${e.title} has a new venue: ${e.venue}.`, href);
    if (e.status?.toUpperCase() === "CANCELLED") addNote(`cx-${e.id}`, "cancelled", `${e.title} has been cancelled.`, href);
    const ms = +new Date(e.starts_at) - now;
    if (ms > 0 && ms <= 86400000) addNote(`rem-${e.id}`, "reminder", `${e.title} starts in ${Math.max(1, Math.round(ms / 3600000))} hour(s).`, href);
    else if (ms > 86400000 && ms <= 3 * 86400000) addNote(`rem3-${e.id}`, "reminder", `${e.title} starts in ${Math.round(ms / 86400000)} days.`, href);
    snap[e.id] = { s: e.starts_at, v: e.venue };
  }
  try { localStorage.setItem(SNAP, JSON.stringify(snap)); } catch { /* storage full */ }
}
