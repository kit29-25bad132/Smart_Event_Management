// Feedback service. All feedback screens go through this file.
//
// BACKEND CONTRACT (for the backend developer). All routes need the login token (Authorization: Bearer).
//   POST   /api/feedback        body { event_id, overall_rating, organization_rating, venue_rating, comment }
//                               The server takes the user from the token. It must allow one feedback per user per event
//                               (409 if repeated) and only for events the user is registered for.
//   GET    /api/feedback/me     the logged-in user's own feedback
//   GET    /api/feedback        ADMIN ONLY (403 for others): all feedback, newest first
//   PATCH  /api/feedback/{id}   ADMIN ONLY, body { reply }
//   DELETE /api/feedback/{id}   ADMIN ONLY
// A feedback record looks like:
//   { id, event_id, event_title?, user_id?, user_name?, user_email, overall_rating, organization_rating,
//     venue_rating, comment, created_at, reply? }
// Until those routes exist (404/405/501 or no server address), feedback is kept on this device instead.
import { getProfile } from "@/lib/local";
import { addReview, deleteReview, replyTo, reviews, reviewsFor } from "@/lib/reviews";
import { getEvents, getMe } from "@/services/api";

export type Feedback = { id: string; eventId: string; eventTitle: string; userName: string; userEmail: string; overall: number; organization: number; venue: number; comment: string; createdAt: string; reply?: { text: string; at: string } };
export type FeedbackInput = { eventId: string; eventTitle: string; overall: number; organization: number; venue: number; comment: string };
export type Saved = { feedback: Feedback; where: "server" | "device" };

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";
const MOCK = process.env.NEXT_PUBLIC_USE_MOCKS === "true";
const token = () => (typeof window === "undefined" ? null : localStorage.getItem("token") ?? sessionStorage.getItem("token"));

class Unavailable extends Error {}

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  if (!BASE) throw new Unavailable();
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Unavailable(); }
  if ([404, 405, 501].includes(res.status)) throw new Unavailable();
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
  const list = await getEvents().catch(() => []);
  return Object.fromEntries(list.map((e) => [e.id, e.title]));
}
function fromLocal(r: ReturnType<typeof reviews>[number]): Feedback {
  return {
    id: r.id, eventId: r.eventId, eventTitle: r.eventTitle, userName: r.author, userEmail: r.userEmail ?? "",
    overall: r.rating, organization: r.organization ?? 0, venue: r.venue ?? 0, comment: r.text,
    createdAt: new Date(r.at).toISOString(), reply: r.reply ? { text: r.reply.text, at: new Date(r.reply.at).toISOString() } : undefined,
  };
}

async function whoAmI() {
  const me = await getMe();
  return { email: me.email, name: getProfile().name || me.email.split("@")[0] };
}

export async function listMyFeedback(): Promise<Feedback[]> {
  try {
    const [rows, titles] = await Promise.all([call<Record<string, unknown>[]>("/api/feedback/me"), titleMap()]);
    return rows.map((r) => fromApi(r, titles));
  } catch (e) {
    if (!(e instanceof Unavailable) || !MOCK) throw e;
  }
  const me = await whoAmI();
  return reviews().filter((r) => (r.userEmail ? r.userEmail === me.email : r.author === me.name)).map(fromLocal);
}

export async function listEventFeedback(eventId: string): Promise<Feedback[]> {
  try {
    const [rows, titles] = await Promise.all([call<Record<string, unknown>[]>(`/api/events/${encodeURIComponent(eventId)}/feedback`), titleMap()]);
    return rows.map((r) => fromApi(r, titles));
  } catch (e) {
    if (!(e instanceof Unavailable) || !MOCK) throw e;
  }
  return reviewsFor(eventId).map(fromLocal);
}

export async function submitFeedback(input: FeedbackInput): Promise<Saved> {
  const mine = await listMyFeedback();
  if (mine.some((f) => f.eventId === input.eventId)) throw new Error("You have already submitted feedback for this event.");
  const comment = input.comment.trim().slice(0, 1000);
  try {
    const row = await call<Record<string, unknown>>("/api/feedback", "POST", { event_id: input.eventId, overall_rating: input.overall, organization_rating: input.organization, venue_rating: input.venue, comment });
    const me = await whoAmI();
    const base = { event_id: input.eventId, event_title: input.eventTitle, user_name: me.name, user_email: me.email, overall_rating: input.overall, organization_rating: input.organization, venue_rating: input.venue, comment, created_at: new Date().toISOString() };
    return { feedback: fromApi({ ...base, ...row }, {}), where: "server" };
  } catch (e) {
    if (!(e instanceof Unavailable) || !MOCK) throw e;
  }
  const me = await whoAmI();
  addReview({ eventId: input.eventId, eventTitle: input.eventTitle, author: me.name, userEmail: me.email, rating: input.overall, organization: input.organization, venue: input.venue, text: comment });
  const saved = reviews().find((r) => r.eventId === input.eventId && r.userEmail === me.email)!;
  return { feedback: fromLocal(saved), where: "device" };
}

export async function listAllFeedback(): Promise<Feedback[]> {
  try {
    const [rows, titles] = await Promise.all([call<Record<string, unknown>[]>("/api/feedback"), titleMap()]);
    return rows.map((r) => fromApi(r, titles));
  } catch (e) {
    if (!(e instanceof Unavailable) || !MOCK) throw e;
  }
  return reviews().map(fromLocal);
}

export async function replyToFeedback(id: string, text: string): Promise<void> {
  try { await call("/api/feedback/" + encodeURIComponent(id), "PATCH", { reply: text.trim() }); return; } catch (e) { if (!(e instanceof Unavailable) || !MOCK) throw e; }
  replyTo(id, text);
}
export async function removeFeedback(id: string): Promise<void> {
  try { await call("/api/feedback/" + encodeURIComponent(id), "DELETE"); return; } catch (e) { if (!(e instanceof Unavailable) || !MOCK) throw e; }
  deleteReview(id);
}
