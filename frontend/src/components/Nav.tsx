"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getRole, myRegistrations } from "@/services/api";
import { syncNotes, unreadCount } from "@/lib/notify";
import { LANGS, Lang, useT } from "@/lib/i18n";

const links = [["/events", "Events"], ["/dashboard", "Dashboard"], ["/ai-assistant", "Assistant"], ["/venues", "Venues"], ["/about", "About us"]];
const adminLinks = [["/admin/events", "Manage events"], ["/admin/users", "Users"], ["/admin/scan", "Scan tickets"], ["/admin/agent-activity", "Activity"]];
const guarded = ["/dashboard", "/registrations", "/profile", "/ai-assistant", "/admin"];
const IDLE_MS = 15 * 60 * 1000;
const getToken = () => localStorage.getItem("token") ?? sessionStorage.getItem("token");

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const { t, lang, setLang } = useT();
  const [role, setRole] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const upd = () => setUnread(unreadCount());
    upd();
    window.addEventListener("notes-changed", upd);
    const mock = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
    if ((mock || getToken()) && Date.now() - Number(sessionStorage.getItem("last-sync") ?? 0) > 300000) {
      sessionStorage.setItem("last-sync", String(Date.now()));
      myRegistrations().then((r) => syncNotes(r.map((x) => x.event))).catch(() => {});
    }
    return () => window.removeEventListener("notes-changed", upd);
  }, [path]);

  const logout = () => {
    localStorage.removeItem("token"); sessionStorage.removeItem("token");
    setSignedIn(false); setRole(""); setMenu(false); setConfirm(false); router.push("/login");
  };

  useEffect(() => {
    setOpen(false); setMenu(false);
    const has = !!getToken();
    setSignedIn(has);
    getRole().then((r) => {
      setRole(r);
      if (process.env.NEXT_PUBLIC_USE_MOCKS === "false" && path.startsWith("/admin") && r !== "ADMIN") router.push("/events");
    }).catch(() => setRole(""));
    if (process.env.NEXT_PUBLIC_USE_MOCKS === "false" && !has && guarded.some((g) => path.startsWith(g))) router.push("/login");
  }, [path, router]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", localStorage.getItem("theme") === "dark");
    const out = () => { if (getToken()) logout(); };
    let idle = setTimeout(out, IDLE_MS);
    const reset = () => { clearTimeout(idle); idle = setTimeout(out, IDLE_MS); };
    const key = (e: KeyboardEvent) => { reset(); if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); router.push("/ai-assistant"); } };
    window.addEventListener("keydown", key);
    window.addEventListener("mousemove", reset);
    window.addEventListener("click", reset);
    return () => { clearTimeout(idle); window.removeEventListener("keydown", key); window.removeEventListener("mousemove", reset); window.removeEventListener("click", reset); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const theme = () => localStorage.setItem("theme", document.documentElement.classList.toggle("dark") ? "dark" : "light");
  const active = (h: string) => (path.startsWith(h) ? "text-marigold" : "opacity-90 hover:opacity-100");
  const menuItems = [["/profile", "Profile"], ["/registrations", "My tickets"], ...(role === "ADMIN" ? adminLinks : [])];

  return (
    <nav className="sticky top-0 z-40 bg-ink/95 text-white shadow backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
        <Link href="/" className="mr-auto flex items-center gap-2 text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand to-marigold">S</span>SmartEvent
        </Link>
        <div className="hidden items-center gap-5 md:flex">
          {links.map(([h, l]) => <Link key={h} href={h} className={active(h)}>{t(l)}</Link>)}
        </div>
        <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded bg-white/15 px-1 py-1">
          {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k} className="text-ink">{v}</option>)}
        </select>
        <Link href="/notifications" aria-label="Notifications" className="relative">🔔{unread > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-coral px-1 text-xs">{unread}</span>}</Link>
        <button onClick={theme} aria-label="Switch light or dark mode">◐</button>
        {signedIn ? (
          <div className="relative">
            <button onClick={() => setMenu(!menu)} aria-label="Account menu" className="flex h-8 w-8 items-center justify-center rounded-full bg-brand font-bold">{role === "ADMIN" ? "A" : "U"}</button>
            {menu && (
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-xl bg-white p-2 text-ink shadow-xl">
                {menuItems.map(([h, l]) => <Link key={h} href={h} className="block rounded p-2 hover:bg-mist">{t(l)}</Link>)}
                <button className="block w-full rounded p-2 text-left text-coral hover:bg-mist" onClick={() => { setMenu(false); setConfirm(true); }}>{t("Log out")}</button>
              </div>
            )}
          </div>
        ) : <Link href="/login" className="btn !py-1">{t("Log in")}</Link>}
        <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Open menu" aria-expanded={open}>{open ? "✕" : "☰"}</button>
      </div>
      {open && <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-3 md:hidden">{links.map(([h, l]) => <Link key={h} href={h} className={active(h)}>{t(l)}</Link>)}</div>}
      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="card w-80 text-ink">
            <p className="font-bold">Log out of SmartEvent?</p>
            <div className="mt-4 flex justify-end gap-3"><button onClick={() => setConfirm(false)}>Stay</button><button className="btn" onClick={logout}>Log out</button></div>
          </div>
        </div>
      )}
    </nav>
  );
}
