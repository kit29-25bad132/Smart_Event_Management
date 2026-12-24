import type { EventItem } from "@/lib/types";
import { getEvents, getMe } from "@/services/api";

export type Feedback = { id: string; eventId: string; eventTitle: string; userName: string; userEmail: string; overall: number; organization: number; venue: number; comment: string; createdAt: string; reply?: { text: string; at: string } };
export type FeedbackInput = { eventId: string; eventTitle: string; overall: number; organization: number; venue: number; comment: string };
export type Saved = { feedback: Feedback; where: "server" };

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";
const token = () => (typeof window === "undefined" ? null : localStorage.getItem("token") ?? sessionStorage.getItem("token"));

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Unable to reach the server. Please check your connection and try again.");
  }
  if (res.status === 401) throw new Error("Your session has ended. Please log in again.");
  if (res.status === 403) throw new Error("You are not allowed to do this.");
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const m = err?.error?.message ?? err?.detail;
    throw new Error(typeof m === "string" ? m : res.status === 409 ? "You have already submitted feedback for this event." : `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
function fromApi(r: Record<string, unknown>, titles: Record<string, string>): Feedback {
  const eventId = String(r.event_id ?? "");
  const reply = r.reply;
  const replyText = typeof reply === "string" ? reply : reply && typeof reply === "object" ? str((reply as Record<string, unknown>).text) : "";
  const email = str(r.user_email) || str(r.email);
  return {
    id: String(r.id ?? ""), eventId, eventTitle: str(r.event_title) || titles[eventId] || "Event",
    userName: str(r.user_name) || str(r.name) || email.split("@")[0], userEmail: email,
    overall: num(r.overall_rating ?? r.overall ?? r.rating), organization: num(r.organization_rating ?? r.organization), venue: num(r.venue_rating ?? r.venue),
    comment: str(r.comment), createdAt: str(r.created_at) || new Date().toISOString(),
    reply: replyText ? { text: replyText, at: str(r.replied_at) || str(r.created_at) } : undefined,
  };
}
async function titleMap(): Promise<Record<string, string>> {
  const list: EventItem[] = await getEvents().catch(() => []);
  return Object.fromEntries(list.map((e) => [e.id, e.title]));
}

async function whoAmI() {
  const me = await getMe();
  return { email: me.email, name: me.full_name || me.email.split("@")[0] };
}

export async function listMyFeedback(): Promise<Feedback[]> {
  const [rows, titles] = await Promise.all([call<Record<string, unknown>[]>("/api/feedback/me"), titleMap()]);
  return rows.map((r) => fromApi(r, titles));
}

export async function listEventFeedback(eventId: string): Promise<Feedback[]> {
  const [rows, titles] = await Promise.all([call<Record<string, unknown>[]>(`/api/events/${encodeURIComponent(eventId)}/feedback`), titleMap()]);
  return rows.map((r) => fromApi(r, titles));
}

export async function submitFeedback(input: FeedbackInput): Promise<Saved> {
  const comment = input.comment.trim().slice(0, 1000);
  const row = await call<Record<string, unknown>>("/api/feedback", "POST", { event_id: input.eventId, overall_rating: input.overall, organization_rating: input.organization, venue_rating: input.venue, comment });
  const me = await whoAmI();
  const base = { event_id: input.eventId, event_title: input.eventTitle, user_name: me.name, user_email: me.email, overall_rating: input.overall, organization_rating: input.organization, venue_rating: input.venue, comment, created_at: new Date().toISOString() };
  return { feedback: fromApi({ ...base, ...row }, {}), where: "server" };
}

export async function listAllFeedback(): Promise<Feedback[]> {
  const [rows, titles] = await Promise.all([call<Record<string, unknown>[]>("/api/feedback"), titleMap()]);
  return rows.map((r) => fromApi(r, titles));
}

export async function replyToFeedback(id: string, text: string): Promise<void> {
  await call("/api/feedback/" + encodeURIComponent(id), "PATCH", { reply: text.trim() });
}
export async function removeFeedback(id: string): Promise<void> {
  await call("/api/feedback/" + encodeURIComponent(id), "DELETE");
}
