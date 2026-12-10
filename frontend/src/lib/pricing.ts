import { categoryOf } from "@/lib/categories";
import type { EventItem } from "@/lib/mocks";

// SAMPLE DATA. Replace ticketTypes(), organizerOf() and the tax rules with values from the backend later.
const BASE: Record<string, number> = { Hackathons: 299, Workshops: 499, Business: 999, Seminars: 199, Conferences: 799, Cultural: 0, Sports: 149, Technology: 399, Other: 299 };
export type TicketType = { id: string; name: string; price: number; perks: string };

export function ticketTypes(e: EventItem): TicketType[] {
  const b = BASE[categoryOf(e)] ?? 299;
  if (b === 0) return [{ id: "regular", name: "Regular", price: 0, perks: "General entry" }, { id: "vip", name: "VIP", price: 499, perks: "Front seats and refreshments" }];
  return [
    { id: "regular", name: "Regular", price: b, perks: "General entry" },
    { id: "premium", name: "Premium", price: b * 2, perks: "Priority seating and certificate" },
    { id: "vip", name: "VIP", price: Math.round(b * 3.5), perks: "Front row, refreshments and networking lounge" },
  ];
}
export const GST = 0.18;
export const FEE = 25;
export function totals(price: number, qty: number) {
  const subtotal = price * qty;
  const gst = Math.round(subtotal * GST * 100) / 100;
  const fee = subtotal > 0 ? FEE : 0;
  return { subtotal, gst, fee, total: Math.round((subtotal + gst + fee) * 100) / 100 };
}
export const rupee = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const priceFrom = (e: EventItem) => { const p = Math.min(...ticketTypes(e).map((t) => t.price)); return p === 0 ? "Free" : `From ${rupee(p)}`; };
export const organizerOf = (e: EventItem) => `${categoryOf(e)} Team, SmartEvent`;
export const INSTRUCTIONS = ["Carry a valid photo ID.", "Arrive 30 minutes before the start time.", "Show the QR code on your ticket at the entrance.", "Tickets cannot be shared between events."];
