"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getRole, myRegistrations } from "@/services/api";
import { syncNotes, unreadCount } from "@/lib/notify";
import { LANGS, Lang, useT } from "@/lib/i18n";

const publicLinks = [["/", "Home"], ["/events", "Events"], ["/about", "About"]];
const memberLinks = [["/dashboard", "Dashboard"], ["/events", "Events"], ["/registrations", "My Registrations"], ["/ai-assistant", "AI Assistant"], ["/venues", "Venues"], ["/profile", "Profile"]];
const guarded = ["/dashboard", "/registrations", "/profile", "/ai-assistant", "/notifications", "/admin"];
const IDLE_MS = 15 * 60 * 1000;
const getToken = () => localStorage.getItem("token") ?? sessionStorage.getItem("token");

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const { t, lang, setLang } = useT();
  const [role, setRole] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [unread, setUnread] = useState(0);

  const logout = () => {
    localStorage.removeItem("token"); sessionStorage.removeItem("token");
    setSignedIn(false); setRole(""); setOpen(false); setConfirm(false); router.replace("/");
  };

  useEffect(() => {
    setOpen(false);
    const has = !!getToken();
    setSignedIn(has);
    if (!has) setRole("");
    else getRole().then((r) => {
      setRole(r);
      if (path.startsWith("/admin") && r !== "ADMIN") router.replace("/dashboard");
    }).catch(() => setRole(""));
    if (!has && guarded.some((g) => path.startsWith(g))) router.replace("/login");
  }, [path, router]);

  useEffect(() => {
    const upd = () => setUnread(unreadCount());
    upd();
    window.addEventListener("notes-changed", upd);
    if (getToken() && Date.now() - Number(sessionStorage.getItem("last-sync") ?? 0) > 300000) {
      sessionStorage.setItem("last-sync", String(Date.now()));
      myRegistrations().then((r) => syncNotes(r.map((x) => x.event))).catch(() => {});
    }
    return () => window.removeEventListener("notes-changed", upd);
  }, [path]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", localStorage.getItem("theme") === "dark");
    const out = () => { if (getToken()) logout(); };
    let idle = setTimeout(out, IDLE_MS);
    const reset = () => { clearTimeout(idle); idle = setTimeout(out, IDLE_MS); };
    const key = (e: KeyboardEvent) => { reset(); if ((e.ctrlKey || e.metaKey) && e.key === "k" && getToken()) { e.preventDefault(); router.push("/ai-assistant"); } };
    window.addEventListener("keydown", key);
    window.addEventListener("mousemove", reset);
    window.addEventListener("click", reset);
    return () => { clearTimeout(idle); window.removeEventListener("keydown", key); window.removeEventListener("mousemove", reset); window.removeEventListener("click", reset); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const theme = () => localStorage.setItem("theme", document.documentElement.classList.toggle("dark") ? "dark" : "light");
  const links = signedIn ? [...memberLinks, ...(role === "ADMIN" ? [["/admin", "Admin panel"]] : [])] : publicLinks;
  const active = (h: string) => ((h === "/" ? path === "/" : path.startsWith(h)) ? "text-marigold" : "opacity-90 hover:opacity-100");

  return (
    <nav className="sticky top-0 z-40 bg-ink/95 text-white shadow backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand to-marigold">S</span>SmartEvent
        </Link>
        <div className="hidden flex-1 items-center justify-center gap-6 text-sm lg:flex">
          {signedIn !== null && links.map(([h, l]) => <Link key={h} href={h} className={active(h)}>{t(l)}</Link>)}
        </div>
        <div className="ml-auto flex items-center gap-3 lg:ml-0">
          <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded bg-white/15 px-1 py-1 text-sm">
            {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k} className="text-ink">{v}</option>)}
          </select>
          <button onClick={theme} aria-label="Switch light or dark mode">◐</button>
          {signedIn === true && (
            <>
              <Link href="/notifications" aria-label="Notifications" className="relative">🔔{unread > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-coral px-1 text-xs">{unread}</span>}</Link>
              <button onClick={() => setConfirm(true)} className="hidden rounded-xl border border-white/60 px-4 py-1.5 text-sm font-semibold lg:block">{t("Log out")}</button>
            </>
          )}
          {signedIn === false && (
            <>
              <Link href="/login" className="hidden rounded-xl border border-white/60 px-4 py-1.5 text-sm font-semibold sm:block">{t("Sign In")}</Link>
              <Link href="/register" className="btn !py-1.5 !text-sm !bg-marigold !text-ink">{t("Get started")}</Link>
            </>
          )}
          <button className="lg:hidden" onClick={() => setOpen(!open)} aria-label="Open menu" aria-expanded={open}>{open ? "✕" : "☰"}</button>
        </div>
      </div>
      {open && (
        <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-3 lg:hidden">
          {links.map(([h, l]) => <Link key={h} href={h} className={active(h)}>{t(l)}</Link>)}
          {signedIn === true && <button className="text-left text-coral" onClick={() => setConfirm(true)}>{t("Log out")}</button>}
          {signedIn === false && <Link href="/login" className="sm:hidden">{t("Sign In")}</Link>}
        </div>
      )}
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
