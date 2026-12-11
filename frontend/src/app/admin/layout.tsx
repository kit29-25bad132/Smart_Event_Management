"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getRole } from "@/services/api";

const items = [["/admin", "Dashboard", "📊"], ["/admin/events", "Events", "🗓️"], ["/admin/registrations", "Registrations", "🎟️"], ["/admin/venues", "Venues", "📍"], ["/admin/users", "Users", "👥"], ["/admin/feedback", "Feedback", "⭐"], ["/admin/scan", "Scan tickets", "📷"], ["/admin/agent-activity", "Activity", "🧾"]];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => { getRole().then((r) => setAdmin(r === "ADMIN")).catch(() => setAdmin(false)); }, []);
  if (admin === null) return <p>Loading…</p>;
  if (!admin) return <div className="card text-center"><p className="text-4xl">🔒</p><p className="mt-2 font-semibold">This area is for administrators only.</p><Link href="/events" className="btn mt-3">Back to events</Link></div>;
  return (
    <div className="grid gap-4 md:grid-cols-[13rem_1fr]">
      <nav aria-label="Admin" className="card flex gap-1 overflow-x-auto !p-2 md:flex-col md:self-start">
        <p className="hidden px-2 pt-1 text-xs font-bold uppercase opacity-60 md:block">Admin panel</p>
        {items.map(([h, l, i]) => <Link key={h} href={h} className={`shrink-0 rounded-lg px-3 py-2 ${(h === "/admin" ? path === h : path.startsWith(h)) ? "bg-brand text-white" : "hover:bg-brand/10"}`}>{i} {l}</Link>)}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
