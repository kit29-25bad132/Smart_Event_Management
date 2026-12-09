"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login, signUp } from "@/services/api";
import HumanCheck from "@/components/HumanCheck";
import { useT } from "@/lib/i18n";

const strength = (p: string) => [/.{8,}/, /[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;

export default function AuthForm({ isNew = false }: { isNew?: boolean }) {
  const router = useRouter();
  const { t } = useT();
  const [error, setError] = useState("");
  const [human, setHuman] = useState(false);
  const [pw, setPw] = useState("");
  const [fails, setFails] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const s = strength(pw);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (Date.now() < lockUntil) return setError("Too many attempts. Please wait 30 seconds.");
    if (isNew && s < 4) return setError("Use a stronger password: 8+ characters with upper case, lower case, a number or a symbol.");
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      await (isNew ? signUp : login)(f.email, f.password);
      setFails(0);
      router.push("/events");
    } catch (err) {
      if (fails + 1 >= 3) { setLockUntil(Date.now() + 30000); setFails(0); } else setFails(fails + 1);
      setError((err as Error).message);
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-8 max-w-sm space-y-3">
      <h1 className="text-3xl font-bold">{t(isNew ? "Create account" : "Log in")}</h1>
      <input className="field" name="email" type="email" placeholder="Email" autoComplete="email" required />
      <input className="field" name="password" type="password" placeholder="Password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={isNew ? "new-password" : "current-password"} required />
      {isNew && (
        <div aria-label="Password strength" className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i <= s ? (s < 3 ? "#E5484D" : s < 5 ? "#FFB000" : "#0F9D8A") : "#cfcfe0" }} />)}
        </div>
      )}
      <HumanCheck onChange={setHuman} />
      <p className="text-coral" role="alert">{error}</p>
      <button className="btn w-full" disabled={!human}>{t(isNew ? "Create account" : "Log in")}</button>
      <Link href={isNew ? "/login" : "/register"} className="block text-brand">{t(isNew ? "Log in" : "Create account")}</Link>
    </form>
  );
}
