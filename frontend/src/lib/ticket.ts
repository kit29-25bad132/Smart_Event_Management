export async function downloadTicket(t: { id: string; title: string; when: string; venue: string; who: string; payload: string }) {
  const QRCode = (await import("qrcode")).default;
  const qr = await QRCode.toDataURL(t.payload, { margin: 1, width: 320 });
  const image = new Image();
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Could not load ticket QR")); image.src = qr; });
  const c = document.createElement("canvas"); c.width = 900; c.height = 600;
  const g = c.getContext("2d"); if (!g) throw new Error("Canvas is unavailable");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#211b45"; g.font = "bold 36px sans-serif"; g.fillText("SmartEvent ticket", 36, 58);
  g.font = "bold 28px sans-serif"; g.fillText(t.title.slice(0, 42), 36, 125); g.font = "20px sans-serif";
  g.fillText(t.when, 36, 175); g.fillText(t.venue.slice(0, 42), 36, 215); g.fillText(`Participant: ${t.who}`.slice(0, 48), 36, 255); g.fillText(`Ticket: ${t.id}`, 36, 295);
  g.drawImage(image, 540, 120, 300, 300);
  const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = `ticket-${t.id}.png`; a.click();
}
