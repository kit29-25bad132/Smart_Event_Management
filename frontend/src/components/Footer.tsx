import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-12 bg-ink px-4 py-8 text-white">
      <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-6">
        <div>
          <b className="text-lg">SmartEvent</b>
          <p className="max-w-xs text-sm opacity-70">Find events, get tickets and let the AI assistant do the booking.</p>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          {[["/events", "Events"], ["/venues", "Venues"], ["/ai-assistant", "Assistant"], ["/about", "About us"]].map(([h, l]) => <Link key={h} href={h} className="opacity-80 hover:opacity-100">{l}</Link>)}
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-5xl text-xs opacity-60">© 2026 SmartEvent. An Infosys internship project.</p>
    </footer>
  );
}
