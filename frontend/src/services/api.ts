import { priceFrom } from "@/lib/pricing";
import { events, regs, ChatReply, EventItem, Registration } from "@/lib/mocks";

const MOCK = process.env.NEXT_PUBLIC_USE_MOCKS === "true";
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

const token = () => (typeof window === "undefined" ? null : localStorage.getItem("token") ?? sessionStorage.getItem("token"));

async function http<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && token() && !path.startsWith("/api/auth/")) {
    localStorage.removeItem("token"); sessionStorage.removeItem("token");
    if (!window.location.pathname.startsWith("/login")) {
      window.location.replace(`/login?expired=1&next=${encodeURIComponent(window.location.pathname)}`);
    }
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error?.message ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

function mockRegister(id: string) {
  const e = events.find((x) => x.id === id)!;
  if (regs.some((r) => r.event.id === id)) throw new Error("You are already registered.");
  if (e.registered! >= e.capacity) throw new Error("This event is full.");
  e.registered!++;
  regs.push({ id: String(Date.now()), event: e });
}

async function withVenues(list: EventItem[]) {
  return list;
}
export const getEvents = async (): Promise<EventItem[]> => MOCK ? [...events] : withVenues(await http("/api/events?status=PUBLISHED&page_size=100"));
export const getEvent = async (id: string): Promise<EventItem | undefined> => MOCK ? events.find((e) => e.id === id) : (await withVenues([await http(`/api/events/${id}`)]))[0];
export const register = async (id: string): Promise<void> => MOCK ? mockRegister(id) : http(`/api/events/${id}/register`, "POST");
export async function myRegistrations(): Promise<Registration[]> {
  if (MOCK) return [...regs];
  const mine = await http<{ id: string; event_id: string; status: string }[]>("/api/registrations/me");
  const tickets = await getTickets().catch(() => []);
  return Promise.all(mine.filter((r) => r.status.toLowerCase() !== "cancelled").map(async (r) => ({ id: r.id, event: (await getEvent(r.event_id))!, ticket: tickets.find((t) => t.registration_id === r.id) })));
}
export async function cancelRegistration(eventId: string): Promise<void> {
  if (!MOCK) return http(`/api/events/${eventId}/register`, "DELETE");
  const i = regs.findIndex((r) => r.event.id === eventId);
  if (i >= 0) { regs[i].event.registered!--; regs.splice(i, 1); }
}
async function auth(path: string, email: string, password: string, turnstileToken: string, remember = true) {
  if (MOCK) { (remember ? localStorage : sessionStorage).setItem("token", "sample"); return; }
  const r = await http<{ access_token: string }>(path, "POST", { email, password, turnstile_token: turnstileToken });
  localStorage.removeItem("token"); sessionStorage.removeItem("token");
  (remember ? localStorage : sessionStorage).setItem("token", r.access_token);
}
export const login = (email: string, password: string, turnstileToken: string, remember = true) => auth("/api/auth/login", email, password, turnstileToken, remember);
export const signUp = async (email: string, password: string, turnstileToken: string) => {
  if (MOCK) { localStorage.setItem("token", "sample"); return; }
  await http("/api/auth/register", "POST", { email, password, turnstile_token: turnstileToken });
  await auth("/api/auth/login", email, password, turnstileToken);
};

async function runChat(message: string): Promise<ChatReply> {
  if (!MOCK) {
    const r = await http<{ intent: string | null; tool_results: Record<string, unknown>[]; final_response: string }>("/api/agent/chat", "POST", { message });
    const steps = (r.tool_results ?? []).map((t) => ({ tool: String(t.tool ?? t.name ?? t.tool_name ?? "tool"), status: t.error || t.ok === false ? "failed" : "done" }));
    return { reply: r.final_response, steps, intent: r.intent ?? undefined };
  }
  // Sample mode: simple local replies so the screens can be tested without the backend.
  const m = message.toLowerCase();
  const left = (e: EventItem) => (e.registered ?? 0) >= e.capacity ? "fully booked" : `${e.capacity - (e.registered ?? 0)} seats left`;
  const line = (e: EventItem) => `- **${e.title}**, ${new Date(e.starts_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${e.venue ?? "venue to be announced"}, ${left(e)}`;
  const named = events.find((e) => e.title.toLowerCase().split(" ").some((w) => w.length > 3 && m.includes(w)));
  if (/near me|nearby|near by/.test(m)) return { reply: "Open **Venues** and press **Near me** to sort venues by distance. You can also search by city.", steps: [], intent: "venues" };
  if (/\b(how|steps|process)\b.*\b(register|book)/.test(m)) return { reply: "To register:\n- Open an event and press **Register Now**.\n- Log in if asked.\n- Choose a ticket category and quantity, then press **Proceed to Payment**.\n- Your ticket appears in **My Registrations**.", steps: [], intent: "help" };
  if (/price|cost|how much/.test(m)) return { reply: `Ticket prices depend on the event and category. Sample prices:\n${events.slice(0, 5).map((e) => `- **${e.title}**: ${priceFrom(e)}`).join("\n")}`, steps: [{ tool: "get_event_details", status: "done" }], intent: "prices" };
  if (/recommend|suggest/.test(m)) {
    const top = [...events].filter((e) => (e.registered ?? 0) < e.capacity).sort((a, b) => (b.registered ?? 0) / b.capacity - (a.registered ?? 0) / a.capacity).slice(0, 3);
    return { reply: `Popular events with seats left:\n${top.map(line).join("\n")}`, steps: [{ tool: "search_events", status: "done" }], intent: "recommend" };
  }
  if (/register|book|sign me up/.test(m)) {
    const target = named ?? events[0];
    try {
      mockRegister(target.id);
      return { reply: `You are registered for **${target.title}**. Your ticket is in My tickets.`, steps: [{ tool: "search_events", status: "done" }, { tool: "register_participant", status: "done" }], intent: "register" };
    } catch (e) {
      return { reply: (e as Error).message, steps: [{ tool: "register_participant", status: "failed" }], intent: "register" };
    }
  }
  if (/where|venue|location|when|time|schedule/.test(m) && named)
    return { reply: `**${named.title}** is at ${named.venue ?? "a venue to be announced"} on ${new Date(named.starts_at).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" })}.`, steps: [{ tool: "get_event_details", status: "done" }], intent: "details" };
  if (/policy|refund|cancel|rule/.test(m))
    return { reply: "Sample mode: policy answers come from the connected assistant. To cancel a booking, open **My Registrations** and press **Cancel registration** on the ticket.", steps: [], intent: "policy" };
  const words = m.split(/\W+/).filter((w) => w.length > 3 && !["find", "show", "what", "which", "events", "event", "have", "this", "that", "with", "seats", "left", "there", "happening", "weekend", "month"].includes(w));
  let found = events.filter((e) => words.some((w) => `${e.title} ${e.description}`.toLowerCase().includes(w)));
  if (!found.length) found = events;
  if (/seat|open|available/.test(m)) found = found.filter((e) => (e.registered ?? 0) < e.capacity);
  return { reply: `I found ${found.length} event${found.length === 1 ? "" : "s"}:\n${found.slice(0, 5).map(line).join("\n")}\nSay "register me for" and an event name to book a seat.`, steps: [{ tool: "search_events", status: "done" }], intent: "search" };
}

export type Run = { request: string; reply: string; ms: number; ok: boolean };
export const runs: Run[] = [];
export async function chat(message: string): Promise<ChatReply> {
  const start = Date.now();
  try {
    const r = await runChat(message);
    runs.unshift({ request: message, reply: r.reply, ms: Date.now() - start, ok: true });
    return r;
  } catch (e) {
    runs.unshift({ request: message, reply: (e as Error).message, ms: Date.now() - start, ok: false });
    throw e;
  }
}

export type Venue = { id: string; name: string; location: string; capacity: number };
const venues: Venue[] = [
  { id: "v1", name: "Hall A", location: "Block 1", capacity: 80 },
  { id: "v2", name: "Lab 2", location: "Block 3", capacity: 30 },
  { id: "v3", name: "Auditorium", location: "Main building", capacity: 300 },
];
export const getRole = async (): Promise<string> => MOCK ? (token() ? "ADMIN" : "") : token() ? (await http<{ role: string }>("/api/auth/me")).role.toUpperCase() : "";
export const getVenues = async (): Promise<Venue[]> => MOCK ? [...venues] : http("/api/venues");
export const getSavedEventIds = async (): Promise<string[]> => MOCK ? savedIdsLocal() : (await http<{ event_id: string }[]>("/api/saved-events")).map((x) => x.event_id);
export const saveEvent = async (id: string): Promise<void> => { if (!MOCK) { await http(`/api/saved-events/${id}`, "POST"); return; } savedIdsLocal().push(id); }
export const removeSavedEvent = async (id: string): Promise<void> => { if (!MOCK) { await http(`/api/saved-events/${id}`, "DELETE"); return; } }
function savedIdsLocal(): string[] { try { return JSON.parse(localStorage.getItem("saved") ?? "[]"); } catch { return []; } }
export type ApiNotification = { id: string; kind: string; text: string; href?: string; read_at?: string; created_at: string };
export const getNotifications = async (): Promise<ApiNotification[]> => http("/api/notifications");
export const markNotificationRead = async (id: string): Promise<void> => { await http(`/api/notifications/${id}/read`, "PATCH"); };
export const markAllNotificationsRead = async (): Promise<void> => { await http("/api/notifications/read-all", "POST"); };
export type ApiTicket = { id: string; registration_id: string; public_code: string; event_id: string; event_title: string; starts_at: string; ends_at: string; venue: string; status: string; checked_in_at?: string };
export const getTickets = async (): Promise<ApiTicket[]> => http("/api/tickets/me");
export const checkInTicket = async (code: string): Promise<{ ticket_id: string; checked_in_at: string }> => http(`/api/tickets/${encodeURIComponent(code)}/check-in`, "POST");
export const getEventTickets = async (eventId: string): Promise<ApiTicket[]> => http(`/api/events/${eventId}/tickets`);
export const getUsers = async (): Promise<{ id: string; email: string; role: string }[]> => MOCK ? [{ id: "1", email: "admin@example.com", role: "ADMIN" }, { id: "2", email: "user@example.com", role: "USER" }] : http("/api/users");
export type NewEvent = { title: string; venue_id: string; starts_at: string; ends_at: string; capacity: number };
export async function createEvent(data: NewEvent): Promise<void> {
  if (!MOCK) return http("/api/events", "POST", { ...data, status: "PUBLISHED" });
  events.push({ ...data, id: String(Date.now()), venue: venues.find((v) => v.id === data.venue_id)?.name, registered: 0, description: "" });
}
export async function cancelEvent(id: string): Promise<void> {
  if (!MOCK) return http(`/api/events/${id}`, "DELETE");
  const i = events.findIndex((e) => e.id === id);
  if (i >= 0) events.splice(i, 1);
}

export const updateProfile = async (d: { email?: string; password?: string; full_name?: string; phone?: string; avatar_url?: string }): Promise<void> => MOCK ? undefined : http("/api/users/me", "PATCH", d);

export const getMe = async (): Promise<{ email: string; role: string; full_name?: string; phone?: string; avatar_url?: string }> => MOCK ? { email: "demo@smartevent.com", role: "ADMIN" } : http("/api/users/me");

export type Verdict = { ok: boolean; reason: string; event?: EventItem; participant?: string };
export async function verifyTicket(regId: string, eventId: string): Promise<Verdict> {
  if (MOCK) {
    const r = regs.find((x) => x.id === regId && x.event.id === eventId);
    return r ? { ok: true, reason: "Valid ticket", event: r.event, participant: "demo@smartevent.com" } : { ok: false, reason: "No matching registration found." };
  }
  const [list, users, event] = await Promise.all([
    http<{ id: string; user_id: string; status: string }[]>(`/api/events/${eventId}/registrations`),
    http<{ id: string; email: string }[]>("/api/users").catch(() => [] as { id: string; email: string }[]),
    getEvent(eventId).catch(() => undefined),
  ]);
  const r = list.find((x) => x.id === regId);
  if (!r) return { ok: false, reason: "No matching registration found.", event };
  if (r.status.toLowerCase() === "cancelled") return { ok: false, reason: "This registration was cancelled.", event };
  return { ok: true, reason: "Valid ticket", event, participant: users.find((u) => u.id === r.user_id)?.email };
}

export type AdminReg = { id: string; user_id: string; status: string; registered_at: string; email?: string };
export async function getRegistrations(eventId: string): Promise<AdminReg[]> {
  if (MOCK) {
    const e = events.find((x) => x.id === eventId);
    return Array.from({ length: e?.registered ?? 0 }, (_, i) => ({ id: `mock-${eventId}-${i}`, user_id: `u${i}`, status: "REGISTERED", registered_at: new Date(Date.now() - i * 5 * 3600000).toISOString(), email: `participant${i + 1}@example.com` }));
  }
  const [list, users] = await Promise.all([http<AdminReg[]>(`/api/events/${eventId}/registrations`), getUsers().catch(() => [] as { id: string; email: string }[])]);
  return list.map((r) => ({ ...r, email: users.find((u) => u.id === r.user_id)?.email }));
}
export async function updateEvent(id: string, data: Partial<NewEvent> & { description?: string }): Promise<void> {
  if (MOCK) {
    const e = events.find((x) => x.id === id);
    if (e) Object.assign(e, data, { venue: venues.find((v) => v.id === data.venue_id)?.name ?? e.venue });
    return;
  }
  return http(`/api/events/${id}`, "PATCH", data);
}
export async function saveVenue(data: { name: string; location: string; capacity: number }, id?: string): Promise<void> {
  if (MOCK) {
    if (id) Object.assign(venues.find((v) => v.id === id)!, data); else venues.push({ id: `v${Date.now()}`, ...data });
    return;
  }
  return id ? http(`/api/venues/${id}`, "PATCH", data) : http("/api/venues", "POST", data);
}
