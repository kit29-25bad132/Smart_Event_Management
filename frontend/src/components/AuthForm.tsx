"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login, signUp } from "@/services/api";

export default function AuthForm({ isNew = false }: { isNew?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      await (isNew ? signUp : login)(f.email, f.password);
      router.push("/events");
    } catch (err) { setError((err as Error).message); }
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-8 max-w-sm space-y-3">
      <h1 className="text-3xl font-bold">{isNew ? "Create account" : "Log in"}</h1>
      <input className="field" name="email" type="email" placeholder="Email" required />
      <input className="field" name="password" type="password" placeholder="Password" minLength={8} required />
      <p className="text-coral" role="alert">{error}</p>
      <button className="btn w-full">{isNew ? "Create account" : "Log in"}</button>
      <Link href={isNew ? "/login" : "/register"} className="block text-brand">{isNew ? "I have an account" : "Create an account"}</Link>
    </form>
  );
}
