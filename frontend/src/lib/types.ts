export type EventItem = { id: string; title: string; venue?: string; venue_id?: string; starts_at: string; ends_at?: string; capacity: number; registered?: number; description: string; status?: string };
export type Registration = { id: string; event: EventItem };
export type ChatReply = { reply: string; steps: { tool: string; status: string }[]; intent?: string };
