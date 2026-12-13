export type EventItem = { id: string; title: string; venue?: string; venue_id?: string; starts_at: string; ends_at?: string; capacity: number; registered?: number; description: string; status?: string };
export type Registration = { id: string; event: EventItem; ticket?: { public_code: string; checked_in_at?: string } };
export type ChatReply = { reply: string; steps: { tool: string; status: string }[]; intent?: string };

export const events: EventItem[] = [
  { id: "1", title: "AI agents workshop", venue: "Hall A", starts_at: "2026-12-12T10:00:00", ends_at: "2026-12-12T13:00:00", capacity: 60, registered: 41, description: "Build a tool-calling agent from scratch with guided, hands-on exercises." },
  { id: "2", title: "Cloud deployment bootcamp", venue: "Lab 2", starts_at: "2026-12-13T14:00:00", ends_at: "2026-12-13T17:00:00", capacity: 30, registered: 30, description: "Ship a web app online and learn how deployment pipelines work." },
  { id: "3", title: "Design systems meetup", venue: "Auditorium", starts_at: "2026-12-18T16:00:00", ends_at: "2026-12-18T18:00:00", capacity: 120, registered: 35, description: "Talks and demos on building consistent interfaces at scale." },
  { id: "4", title: "Campus hackathon 2026", venue: "Hall A", starts_at: "2026-12-20T09:00:00", ends_at: "2026-12-21T09:00:00", capacity: 100, registered: 62, description: "A 24-hour hackathon. Form a team, build a prototype and demo it to judges." },
  { id: "5", title: "Cultural night", venue: "Auditorium", starts_at: "2026-12-22T18:00:00", ends_at: "2026-12-22T21:00:00", capacity: 200, registered: 120, description: "Music, dance and drama performances by student groups." },
  { id: "6", title: "Inter-college cricket meet", venue: "Main ground", starts_at: "2027-01-05T08:00:00", ends_at: "2027-01-05T16:00:00", capacity: 80, registered: 20, description: "A one-day cricket tournament between college teams." },
  { id: "7", title: "Startup business summit", venue: "Auditorium", starts_at: "2027-01-10T10:00:00", ends_at: "2027-01-10T16:00:00", capacity: 150, registered: 99, description: "Founders share lessons on funding, marketing and building a team." },
];
export const regs: Registration[] = [];
