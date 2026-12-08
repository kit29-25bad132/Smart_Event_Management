export type EventItem = { id: string; title: string; venue?: string; venue_id?: string; starts_at: string; capacity: number; registered?: number; description: string };
export type Registration = { id: string; event: EventItem };
export type ChatReply = { reply: string; steps: { tool: string; status: string }[] };

export const events: EventItem[] = [
  { id: "1", title: "AI agents workshop", venue: "Hall A", starts_at: "2026-12-12T10:00:00", capacity: 60, registered: 41, description: "Build a tool-calling agent." },
  { id: "2", title: "Cloud deployment bootcamp", venue: "Lab 2", starts_at: "2026-12-13T14:00:00", capacity: 30, registered: 30, description: "Ship an app online." },
  { id: "3", title: "Design systems meetup", venue: "Auditorium", starts_at: "2026-12-18T16:00:00", capacity: 120, registered: 35, description: "Consistent UI at scale." },
];
export const regs: Registration[] = [];
