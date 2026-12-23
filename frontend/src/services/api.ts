import type { ChatReply, EventItem, Registration } from "@/lib/types";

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
    const detail = err?.error?.message ?? (typeof err?.detail === "string" ? err.detail : null);
    throw new Error(detail ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const getEvents = async (): Promise<EventItem[]> => http("/api/events?status=PUBLISHED&page_size=100");
export const getAdminEvents = async (): Promise<EventItem[]> => http("/api/events/manage?page_size=100");
export const getEvent = async (id: string): Promise<EventItem> => http(`/api/events/${id}`);
export const register = async (id: string): Promise<void> => { await http(`/api/events/${id}/register`, "POST"); };
export async function myRegistrations(): Promise<Registration[]> {
  const mine = await http<{ id: string; event_id: string; status: string }[]>("/api/registrations/me");
  const tickets = await getTickets().catch(() => [] as ApiTicket[]);
  const active = mine.filter((r) => r.status.toLowerCase() !== "cancelled");
  const rows = await Promise.all(active.map(async (r) => {
    const event = await getEvent(r.event_id).catch(() => undefined);
    if (!event) return null;
    return { id: r.id, event, ticket: tickets.find((t) => t.registration_id === r.id) };
  }));
  return rows.filter((row): row is NonNullable<typeof row> => row !== null);
}
export async function cancelRegistration(eventId: string): Promise<void> {
  await http(`/api/events/${eventId}/register`, "DELETE");
}
export const login = async (email: string, password: string, turnstileToken: string, remember = true) => {
  const r = await http<{ access_token: string }>("/api/auth/login", "POST", { email, password, turnstile_token: turnstileToken });
  localStorage.removeItem("token"); sessionStorage.removeItem("token");
  (remember ? localStorage : sessionStorage).setItem("token", r.access_token);
};
export const signUp = async (email: string, password: string, turnstileToken: string) => {
  const r = await http<{ access_token: string }>("/api/auth/register", "POST", { email, password, turnstile_token: turnstileToken });
  localStorage.removeItem("token"); sessionStorage.removeItem("token");
  localStorage.setItem("token", r.access_token);
};

async function runChat(message: string, sessionId?: string): Promise<ChatReply> {
  const r = await http<{ intent: string | null; tool_results: Record<string, unknown>[]; final_response: string; run_id?: string | null; session_id?: string | null }>("/api/agent/chat", "POST", { message, ...(sessionId ? { session_id: sessionId } : {}) });
  const steps = (r.tool_results ?? []).map((t) => ({ tool: String(t.tool ?? t.name ?? t.tool_name ?? "tool"), status: t.error || t.ok === false ? "failed" : "done" }));
  return { reply: r.final_response, steps, intent: r.intent ?? undefined, runId: r.run_id ?? undefined, sessionId: r.session_id ?? undefined };
}

export async function chat(message: string, sessionId?: string): Promise<ChatReply> {
  return runChat(message, sessionId);
}

export type AgentToolTrace = { id: string; tool_name: string; arguments?: Record<string, unknown> | null; result?: Record<string, unknown> | null; status: string; error_message?: string | null; latency_ms: number; created_at: string };
export type AgentRun = { id: string; session_id: string; user_id: string; request_id?: string | null; user_message: string; intent?: string | null; status: string; final_response?: string | null; error_message?: string | null; provider?: string | null; model?: string | null; latency_ms: number; prompt_tokens?: number | null; completion_tokens?: number | null; created_at: string; tool_calls: AgentToolTrace[] };
export const getAgentRuns = async (limit = 20): Promise<{ items: AgentRun[]; total: number }> => http(`/api/agent/runs?limit=${limit}`);
export type AuditLogEntry = { id: string; user_id?: string | null; action: string; resource_type: string; resource_id?: string | null; outcome: string; request_id?: string | null; details?: Record<string, unknown> | null; created_at: string };
export const getAuditLogs = async (limit = 50): Promise<{ items: AuditLogEntry[]; total: number }> => http(`/api/audit-logs?limit=${limit}`);

export type Venue = { id: string; name: string; location: string; capacity: number };
export const getRole = async (): Promise<string> => token() ? (await http<{ role: string }>("/api/auth/me")).role.toUpperCase() : "";
export const getVenues = async (): Promise<Venue[]> => http("/api/venues");
export const getSavedEventIds = async (): Promise<string[]> => (await http<{ event_id: string }[]>("/api/saved-events")).map((x) => x.event_id);
export const saveEvent = async (id: string): Promise<void> => { await http(`/api/saved-events/${id}`, "POST"); };
export const removeSavedEvent = async (id: string): Promise<void> => { await http(`/api/saved-events/${id}`, "DELETE"); };
export type ApiNotification = { id: string; kind: string; text: string; href?: string; read_at?: string; created_at: string };
export const getNotifications = async (): Promise<ApiNotification[]> => http("/api/notifications");
export const markNotificationRead = async (id: string): Promise<void> => { await http(`/api/notifications/${id}/read`, "PATCH"); };
export const markAllNotificationsRead = async (): Promise<void> => { await http("/api/notifications/read-all", "POST"); };
export type ApiTicket = { id: string; registration_id: string; public_code: string; event_id: string; event_title: string; starts_at: string; ends_at: string; venue: string; status: string; checked_in_at?: string };
export const getTickets = async (): Promise<ApiTicket[]> => http("/api/tickets/me");
export const checkInTicket = async (code: string): Promise<{ ticket_id: string; checked_in_at: string }> => http(`/api/tickets/${encodeURIComponent(code)}/check-in`, "POST");
export const getEventTickets = async (eventId: string): Promise<ApiTicket[]> => http(`/api/events/${eventId}/tickets`);
export const getUsers = async (): Promise<{ id: string; email: string; role: string }[]> => http("/api/users");
export type NewEvent = { title: string; venue_id: string; starts_at: string; ends_at: string; capacity: number };
export async function createEvent(data: NewEvent): Promise<void> {
  await http("/api/events", "POST", { ...data, status: "PUBLISHED" });
}
export async function cancelEvent(id: string): Promise<void> {
  await http(`/api/events/${id}`, "DELETE");
}

export const updateProfile = async (d: { email?: string; password?: string; full_name?: string; phone?: string; avatar_url?: string }): Promise<void> => { await http("/api/users/me", "PATCH", d); };

export const getMe = async (): Promise<{ email: string; role: string; full_name?: string; phone?: string; avatar_url?: string }> => http("/api/users/me");

export type Verdict = { ok: boolean; reason: string; event?: EventItem; participant?: string };
export async function verifyTicket(regId: string, eventId: string): Promise<Verdict> {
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
  const [list, users] = await Promise.all([http<AdminReg[]>(`/api/events/${eventId}/registrations`), getUsers().catch(() => [] as { id: string; email: string }[])]);
  return list.map((r) => ({ ...r, email: users.find((u) => u.id === r.user_id)?.email }));
}
export async function updateEvent(id: string, data: Partial<NewEvent> & { description?: string }): Promise<void> {
  await http(`/api/events/${id}`, "PATCH", data);
}
export async function saveVenue(data: { name: string; location: string; capacity: number }, id?: string): Promise<void> {
  await (id ? http(`/api/venues/${id}`, "PATCH", data) : http("/api/venues", "POST", data));
}
