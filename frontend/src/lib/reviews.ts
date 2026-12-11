// Feedback records kept on this device. They are used when the server has no feedback API yet.
export type Review = { id: string; eventId: string; eventTitle: string; author: string; rating: number; text: string; at: number; reply?: { text: string; at: number }; userEmail?: string; organization?: number; venue?: number };
const KEY = "reviews";

export function reviews(): Review[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}
const save = (r: Review[]) => { try { localStorage.setItem(KEY, JSON.stringify(r.slice(0, 300))); } catch { /* storage full */ } };
export const reviewsFor = (eventId: string) => reviews().filter((r) => r.eventId === eventId);
export function addReview(r: Omit<Review, "id" | "at">) {
  const rest = reviews().filter((x) => !(x.eventId === r.eventId && (r.userEmail ? x.userEmail === r.userEmail : x.author === r.author)));
  save([{ ...r, id: Math.random().toString(36).slice(2) + Date.now().toString(36), at: Date.now() }, ...rest]);
}
export const replyTo = (id: string, text: string) => save(reviews().map((r) => (r.id === id ? { ...r, reply: text.trim() ? { text: text.trim(), at: Date.now() } : undefined } : r)));
export const deleteReview = (id: string) => save(reviews().filter((r) => r.id !== id));
export const average = (list: Review[]) => (list.length ? list.reduce((n, r) => n + r.rating, 0) / list.length : 0);
