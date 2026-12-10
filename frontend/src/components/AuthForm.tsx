"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login, signUp } from "@/services/api";
import TurnstileBox, { resetCaptcha } from "@/components/TurnstileBox";
import { useT } from "@/lib/i18n";

const rules: [RegExp, string][] = [[/.{8,}/, "8+ characters"], [/[A-Z]/, "Upper case"], [/[a-z]/, "Lower case"], [/\d/, "Number"], [/[^A-Za-z0-9]/, "Symbol"]];

export default function AuthForm({ isNew = false }: { isNew?: boolean }) {
  const router = useRouter();
  const { t } = useT();
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [terms, setTerms] = useState(false);
  const [token, setToken] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const score = rules.filter(([r]) => r.test(pw)).length;

  useEffect(() => { if (localStorage.getItem("token") ?? sessionStorage.getItem("token")) { router.replace("/dashboard"); return; } if (window.location.search.includes("expired=1")) setFormError("Your session expired. Please log in again."); }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");
    if (Date.now() < lockUntil) return setFormError("Too many attempts. Please wait 30 seconds.");
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const errs: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(f.email)) errs.email = "Enter a valid email address.";
    if (pw.length < 8) errs.password = "Password must be at least 8 characters.";
    if (isNew && score < 4) errs.password = "Use 8+ characters with at least three of: upper case, lower case, number, symbol.";
    if (isNew && f.confirm !== pw) errs.confirm = "Passwords do not match.";
    if (isNew && !terms) errs.terms = "Please accept the terms to continue.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (!token) return setFormError("Please complete the human verification.");
    setBusy(true);
    try {
      const v = await fetch("/verify-captcha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).then((r) => r.json());
      if (!v.ok) throw new Error("Human verification failed. Please try again.");
      if (isNew) await signUp(f.email, pw); else await login(f.email, pw, remember);
      setFails(0);
      router.replace("/dashboard");
    } catch (err) {
      if (fails + 1 >= 3) { setLockUntil(Date.now() + 30000); setFails(0); } else setFails(fails + 1);
      setFormError((err as Error).message);
      setToken(""); resetCaptcha();
    }
    setBusy(false);
  }

  const err = (k: string) => errors[k] && <p className="text-sm text-coral">{errors[k]}</p>;
  return (
    <div className="mx-auto my-6 grid max-w-3xl overflow-hidden rounded-3xl bg-white shadow-xl md:grid-cols-2 dark:bg-[#1D1A3D]">
      <aside className="hero hidden flex-col justify-between p-8 text-white md:flex">
        <b className="text-2xl">SmartEvent</b>
        <div>
          <h2 className="text-3xl font-bold">{t(isNew ? "Join SmartEvent" : "Welcome back")}</h2>
          <p className="mt-2 opacity-80">Discover events, get tickets and let the AI assistant do the booking.</p>
        </div>
        <p className="text-sm opacity-70">Secure sign in with human verification.</p>
      </aside>
      <form onSubmit={submit} noValidate className="space-y-3 p-6">
        <h1 className="text-2xl font-bold md:hidden">SmartEvent</h1>
        <h2 className="text-2xl font-bold">{t(isNew ? "Create account" : "Log in")}</h2>
        {formError && <p role="alert" className="rounded-lg bg-coral/10 p-2 text-coral">{formError}</p>}
        <label className="block">{t("Email")}<input className="field" name="email" type="email" autoComplete="email" /></label>
        {err("email")}
        <label className="block">{t("Password")}
          <div className="relative">
            <input className="field pr-16" name="password" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={isNew ? "new-password" : "current-password"} />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-2 text-sm text-brand">{show ? t("Hide") : t("Show")}</button>
          </div>
        </label>
        {err("password")}
        {isNew && (
          <>
            <div className="flex gap-1" aria-label="Password strength">
              {rules.map((_, i) => <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < score ? (score < 3 ? "#E5484D" : score < 5 ? "#FFB000" : "#0F9D8A") : "#cfcfe0" }} />)}
            </div>
            <label className="block">{t("Confirm password")}<input className="field" name="confirm" type={show ? "text" : "password"} autoComplete="new-password" /></label>
            {err("confirm")}
            <label className="flex items-start gap-2"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1" />I agree to the terms and privacy policy.</label>
            {err("terms")}
          </>
        )}
        {!isNew && <label className="flex items-center gap-2"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t("Remember me")}</label>}
        <TurnstileBox onToken={setToken} />
        <button className="btn w-full" disabled={busy}>{busy ? t("Please wait…") : t(isNew ? "Create account" : "Log in")}</button>
        <Link href={isNew ? "/login" : "/register"} className="block text-center text-brand">{t(isNew ? "Already have an account? Log in" : "New here? Create an account")}</Link>
      </form>
    </div>
  );
}
