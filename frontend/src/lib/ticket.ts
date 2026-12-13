// Ticket helpers. Check-ins are remembered on the device that scanned them.
export type Attendance = { at: number; title: string; who: string };
const KEY = "attendance";

export const ticketId = (regId: string) => "SE-" + regId.replace(/-/g, "").slice(0, 8).toUpperCase();
export const payloadOf = (regId: string, eventId: string) => `SMARTEVENT:${regId}:${eventId}`;
export function parsePayload(text: string): { regId: string; eventId: string } | null {
  const m = /^SMARTEVENT:([\w-]+):([\w-]+)$/.exec(text.trim());
  return m ? { regId: m[1], eventId: m[2] } : null;
}

export function attendance(): Record<string, Attendance> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; }
}
export const attendedAt = (regId: string) => attendance()[regId]?.at;
export function markAttended(regId: string, a: Omit<Attendance, "at">) {
  localStorage.setItem(KEY, JSON.stringify({ ...attendance(), [regId]: { ...a, at: Date.now() } }));
}

export async function downloadTicket(t: { id: string; title: string; when: string; venue: string; who: string; payload: string }) {
  const QR = (await import("qrcode")).default;
  const img = new Image();
  await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error("QR failed")); QR.toDataURL(t.payload, { margin: 1, width: 400 }).then((u) => (img.src = u)); });
  const c = document.createElement("canvas");
  c.width = 800; c.height = 400;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, 800, 400);
  const grad = g.createLinearGradient(0, 0, 800, 0);
  grad.addColorStop(0, "#1B1840"); grad.addColorStop(1, "#5B3DF5");
  g.fillStyle = grad; g.fillRect(0, 0, 800, 80);
  g.fillStyle = "#fff"; g.font = "bold 30px sans-serif"; g.fillText("SmartEvent ticket", 30, 52);
  g.fillStyle = "#1B1840"; g.font = "bold 28px sans-serif"; g.fillText(t.title, 30, 135, 420);
  g.font = "20px sans-serif";
  ([["Date", t.when], ["Venue", t.venue], ["Participant", t.who], ["Ticket ID", t.id]] as [string, string][]).forEach(([k, v], i) => {
    g.fillStyle = "#6b6b8a"; g.fillText(k, 30, 190 + i * 48);
    g.fillStyle = "#1B1840"; g.fillText(v, 160, 190 + i * 48, 290);
  });
  g.drawImage(img, 490, 105, 270, 270);
  const a = document.createElement("a");
  a.href = c.toDataURL("image/png"); a.download = `ticket-${t.id}.png`; a.click();
}
