"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getRole } from "@/services/api";

const links = [["/dashboard", "Dashboard"], ["/events", "Events"], ["/registrations", "My tickets"], ["/ai-assistant", "Assistant"], ["/venues", "Venues"], ["/login", "Log in"]];

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const [role, setRole] = useState("");
  useEffect(() => { getRole().then(setRole).catch(() => setRole("")); }, [path]);
  const shown = role === "ADMIN" ? [...links, ["/admin/events", "Manage"], ["/admin/users", "Users"], ["/admin/agent-activity", "Activity"]] : links;
  useEffect(() => {
    document.documentElement.classList.toggle("dark", localStorage.getItem("theme") === "dark");
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); router.push("/ai-assistant"); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [router]);
  const theme = () => localStorage.setItem("theme", document.documentElement.classList.toggle("dark") ? "dark" : "light");
  return (
    <nav className="flex flex-wrap items-center gap-4 bg-ink px-4 py-3 text-white">
      <strong className="mr-auto text-lg">SmartEvent</strong>
      {shown.map(([href, label]) => (
        <Link key={href} href={href} className={path.startsWith(href) ? "text-marigold" : ""}>{label}</Link>
      ))}
      <button onClick={theme} aria-label="Switch light or dark mode">◐</button>
    </nav>
  );
}
