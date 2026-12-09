"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getRole } from "@/services/api";
import { LANGS, Lang, useT } from "@/lib/i18n";

const links = [["/events", "Events"], ["/dashboard", "Dashboard"], ["/registrations", "My tickets"], ["/ai-assistant", "Assistant"], ["/venues", "Venues"], ["/profile", "Profile"], ["/about", "About us"]];
const guarded = ["/dashboard", "/registrations", "/profile", "/ai-assistant", "/admin"];
const IDLE_MS = 15 * 60 * 1000;

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const { t, lang, setLang } = useT();
  const [role, setRole] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  const logout = () => { localStorage.removeItem("token"); setSignedIn(false); setRole(""); router.push("/login"); };

  useEffect(() => {
    const has = !!localStorage.getItem("token");
    setSignedIn(has);
    getRole().then(setRole).catch(() => setRole(""));
    if (process.env.NEXT_PUBLIC_USE_MOCKS === "false" && !has && guarded.some((g) => path.startsWith(g))) router.push("/login");
  }, [path, router]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", localStorage.getItem("theme") === "dark");
    let idle = setTimeout(() => { if (localStorage.getItem("token")) logout(); }, IDLE_MS);
    const reset = () => { clearTimeout(idle); idle = setTimeout(() => { if (localStorage.getItem("token")) logout(); }, IDLE_MS); };
    const key = (e: KeyboardEvent) => { reset(); if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); router.push("/ai-assistant"); } };
    window.addEventListener("keydown", key);
    window.addEventListener("mousemove", reset);
    window.addEventListener("click", reset);
    return () => { clearTimeout(idle); window.removeEventListener("keydown", key); window.removeEventListener("mousemove", reset); window.removeEventListener("click", reset); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const theme = () => localStorage.setItem("theme", document.documentElement.classList.toggle("dark") ? "dark" : "light");
  const shown = role === "ADMIN" ? [...links, ["/admin/events", "Manage"], ["/admin/users", "Users"], ["/admin/agent-activity", "Activity"]] : links;

  return (
    <nav className="flex flex-wrap items-center gap-4 bg-ink px-4 py-3 text-white">
      <Link href="/" className="mr-auto text-lg font-bold">SmartEvent</Link>
      {shown.map(([href, label]) => (
        <Link key={href} href={href} className={path.startsWith(href) ? "text-marigold" : ""}>{t(label)}</Link>
      ))}
      {signedIn ? <button onClick={logout}>{t("Log out")}</button> : <Link href="/login">{t("Log in")}</Link>}
      <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded bg-white/15 px-1">
        {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k} className="text-ink">{v}</option>)}
      </select>
      <button onClick={theme} aria-label="Switch light or dark mode">◐</button>
    </nav>
  );
}
