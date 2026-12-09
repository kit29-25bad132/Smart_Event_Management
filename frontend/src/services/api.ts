import { events, regs, ChatReply, EventItem, Registration } from "@/lib/mocks";

const MOCK = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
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
    window.location.href = "/login?expired=1";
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
  const venues = await http<{ id: string; name: string }[]>("/api/venues").catch(() => []);
  return list.map((e) => ({ ...e, venue: venues.find((v) => v.id === e.venue_id)?.name }));
}
export const getEvents = async (): Promise<EventItem[]> => MOCK ? [...events] : withVenues(await http("/api/events?status=PUBLISHED&page_size=100"));
export const getEvent = async (id: string): Promise<EventItem | undefined> => MOCK ? events.find((e) => e.id === id) : (await withVenues([await http(`/api/events/${id}`)]))[0];
export const register = async (id: string): Promise<void> => MOCK ? mockRegister(id) : http(`/api/events/${id}/register`, "POST");
export async function myRegistrations(): Promise<Registration[]> {
  if (MOCK) return [...regs];
  const mine = await http<{ id: string; event_id: string; status: string }[]>("/api/registrations/me");
  return Promise.all(mine.filter((r) => r.status.toLowerCase() !== "cancelled").map(async (r) => ({ id: r.id, event: (await getEvent(r.event_id))! })));
}
export async function cancelRegistration(eventId: string): Promise<void> {
  if (!MOCK) return http(`/api/events/${eventId}/register`, "DELETE");
  const i = regs.findIndex((r) => r.event.id === eventId);
  if (i >= 0) { regs[i].event.registered!--; regs.splice(i, 1); }
}
async function auth(path: string, email: string, password: string, remember = true) {
  if (MOCK) return;
  const r = await http<{ access_token: string }>(path, "POST", { email, password });
  localStorage.removeItem("token"); sessionStorage.removeItem("token");
  (remember ? localStorage : sessionStorage).setItem("token", r.access_token);
}
export const login = (email: string, password: string, remember = true) => auth("/api/auth/login", email, password, remember);
export const signUp = async (email: string, password: string) => {
  if (MOCK) return;
  await http("/api/auth/register", "POST", { email, password });
  await auth("/api/auth/login", email, password);
};

async function runChat(message: string): Promise<ChatReply> {
  if (!MOCK) {
    const r = await http<{ final_response: string }>("/api/agent/chat", "POST", { message });
    return { reply: r.final_response, steps: [] };
  }
  if (!/register/i.test(message)) return { reply: "Sample mode: try “Register me for the AI workshop”.", steps: [] };
  try {
    mockRegister("1");
    return { reply: "You’re registered for the AI agents workshop.", steps: [{ tool: "search_events", status: "done" }, { tool: "register_participant", status: "done" }] };
  } catch (e) {
    return { reply: (e as Error).message, steps: [{ tool: "register_participant", status: "failed" }] };
  }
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
export const getRole = async (): Promise<string> => MOCK ? "ADMIN" : token() ? (await http<{ role: string }>("/api/auth/me")).role.toUpperCase() : "";
export const getVenues = async (): Promise<Venue[]> => MOCK ? [...venues] : http("/api/venues");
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

export const updateProfile = async (d: { email?: string; password?: string }): Promise<void> => MOCK ? undefined : http("/api/users/me", "PATCH", d);

export const getMe = async (): Promise<{ email: string; role: string }> => MOCK ? { email: "demo@smartevent.com", role: "ADMIN" } : http("/api/users/me");
