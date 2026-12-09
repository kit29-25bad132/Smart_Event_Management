export function addToCalendar(title: string, start: string, end?: string) {
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const s = +new Date(start);
  const e = end ? +new Date(end) : s + 7200000;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SmartEvent//EN", "BEGIN:VEVENT", `UID:${s}@smartevent`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`, `SUMMARY:${title}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "event.ics";
  a.click();
}
