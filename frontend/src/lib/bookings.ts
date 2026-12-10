import { events } from "@/lib/mocks";
import { totals } from "@/lib/pricing";
import { register } from "@/services/api";

// Booking details are kept on this device. INTEGRATION POINT: replace createBooking() and bookings()
// with the real booking and payment endpoints when the backend provides them.
const MOCK = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
export type Draft = { eventId: string; ticketId: string; ticketName: string; price: number; qty: number; name: string; email: string; phone: string };
export type Booking = Draft & { id: string; eventTitle: string; total: number; at: number; method: string };
const DRAFT = "booking-draft", KEY = "bookings";

export const saveDraft = (d: Draft) => sessionStorage.setItem(DRAFT, JSON.stringify(d));
export function loadDraft(): Draft | null { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? "null"); } catch { return null; } }
export const clearDraft = () => sessionStorage.removeItem(DRAFT);
export function bookings(): Booking[] { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } }
export const bookingFor = (eventId: string) => bookings().find((b) => b.eventId === eventId);

export async function createBooking(d: Draft, eventTitle: string, method: string): Promise<Booking> {
  await register(d.eventId); // existing registration API: fails if already registered or the event is full
  if (MOCK && d.qty > 1) { const e = events.find((x) => x.id === d.eventId); if (e && e.registered !== undefined) e.registered += d.qty - 1; }
  const b: Booking = { ...d, id: "SE-BK-" + Math.random().toString(36).slice(2, 8).toUpperCase(), eventTitle, total: totals(d.price, d.qty).total, at: Date.now(), method };
  try { localStorage.setItem(KEY, JSON.stringify([b, ...bookings()].slice(0, 100))); } catch { /* storage full */ }
  return b;
}
