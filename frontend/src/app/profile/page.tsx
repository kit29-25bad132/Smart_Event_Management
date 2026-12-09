"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { savedIds } from "@/components/EventPass";
import { LANGS, Lang, useT } from "@/lib/i18n";
import { getProfile, saveProfile } from "@/lib/local";
import { getEvents, getMe, updateProfile } from "@/services/api";
import type { EventItem } from "@/lib/mocks";

export default function Profile() {
  const router = useRouter();
  const { lang, setLang } = useT();
  const [me, setMe] = useState({ email: "", role: "" });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatar, setAvatar] = useState("");
  const [theme, setTheme] = useState("light");
  const [saved, setSaved] = useState<EventItem[]>([]);
  const [msg, setMsg] = useState<[string, boolean]>(["", true]);
  const [pwMsg, setPwMsg] = useState<[string, boolean]>(["", true]);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    const p = getProfile();
    setName(p.name ?? ""); setPhone(p.phone ?? ""); setAvatar(p.avatar ?? "");
    setTheme(localStorage.getItem("theme") === "dark" ? "dark" : "light");
    getMe().then(setMe).catch((e) => setMsg([e.message, false]));
    getEvents().then((l) => { const ids = savedIds(); setSaved(l.filter((e) => ids.includes(e.id))); }).catch(() => {});
  }, []);

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return setMsg(["Please choose an image file.", false]);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 160;
      const s = Math.min(img.width, img.height);
      c.getContext("2d")?.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
      const url = c.toDataURL("image/jpeg", 0.8);
      setAvatar(url); saveProfile({ avatar: url }); setMsg(["Photo updated.", true]);
    };
    img.src = URL.createObjectURL(file);
  }

  async function saveDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    if (phone && !/^\+?[\d\s-]{7,15}$/.test(phone)) return setMsg(["Enter a valid phone number.", false]);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg(["Enter a valid email address.", false]);
    try {
      if (email !== me.email) { await updateProfile({ email }); setMe({ ...me, email }); }
      saveProfile({ name: name.trim(), phone: phone.trim() });
      setMsg(["Profile saved.", true]);
    } catch (err) { setMsg([(err as Error).message, false]); }
  }

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const strong = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(f.pw)).length >= 3;
    if (f.pw.length < 8 || !strong) return setPwMsg(["Use 8+ characters with at least three of: upper case, lower case, number, symbol.", false]);
    if (f.pw !== f.confirm) return setPwMsg(["Passwords do not match.", false]);
    try { await updateProfile({ password: f.pw }); form.reset(); setPwMsg(["Password changed.", true]); }
    catch (err) { setPwMsg([(err as Error).message, false]); }
  }

  function chooseTheme(v: string) {
    setTheme(v); localStorage.setItem("theme", v);
    document.documentElement.classList.toggle("dark", v === "dark");
  }
  function removeSaved(id: string) {
    localStorage.setItem("saved", JSON.stringify(savedIds().filter((i) => i !== id)));
    setSaved(saved.filter((e) => e.id !== id));
  }
  function logout() {
    localStorage.removeItem("token"); sessionStorage.removeItem("token");
    router.push("/login");
  }
  const initial = (name || me.email || "?")[0].toUpperCase();

  return (
    <div className="space-y-6">
      <section className="hero fade-up flex flex-wrap items-center gap-4 rounded-3xl p-6 text-white">
        {avatar ? <img src={avatar} alt="Your profile" className="h-20 w-20 rounded-full border-4 border-white/40 object-cover" /> : <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/20 text-3xl font-bold">{initial}</span>}
        <div>
          <h1 className="text-2xl font-bold">{name || me.email.split("@")[0] || "My profile"}</h1>
          <p className="opacity-80">{me.email}</p>
          <span className="badge !bg-white/20 !text-white">{me.role ? me.role.toUpperCase() : "USER"}</span>
        </div>
        <label className="btn-outline ml-auto cursor-pointer">Change photo<input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" /></label>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={saveDetails} className="card space-y-3">
          <h2 className="section-title">Personal details</h2>
          <label className="block">Full name<input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block">Email<input className="field" name="email" type="email" key={me.email} defaultValue={me.email} /></label>
          <label className="block">Phone number<input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></label>
          <p className="text-xs opacity-60">Name, phone and photo are saved on this device only. The email is saved to your account.</p>
          <button className="btn">Save changes</button>
          <p role="status" className={msg[1] ? "text-teal-brand" : "text-coral"}>{msg[0]}</p>
        </form>

        <form onSubmit={changePassword} className="card space-y-3">
          <h2 className="section-title">Change password</h2>
          <label className="block">New password<input className="field" name="pw" type="password" autoComplete="new-password" /></label>
          <label className="block">Confirm new password<input className="field" name="confirm" type="password" autoComplete="new-password" /></label>
          <button className="btn">Change password</button>
          <p role="status" className={pwMsg[1] ? "text-teal-brand" : "text-coral"}>{pwMsg[0]}</p>
        </form>

        <section className="card space-y-3">
          <h2 className="section-title">Preferences</h2>
          <label className="block">Language<select className="field" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="block">Theme<select className="field" value={theme} onChange={(e) => chooseTheme(e.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label>
        </section>

        <section className="card space-y-2">
          <h2 className="section-title">My events</h2>
          <Link href="/registrations" className="block font-semibold text-brand">My registrations and tickets →</Link>
          <Link href="/dashboard" className="block font-semibold text-brand">Dashboard →</Link>
          <h3 className="pt-2 font-bold">Saved events</h3>
          {saved.length === 0 && <p className="opacity-70">Tap ♥ on an event to save it.</p>}
          {saved.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2"><Link href={`/events/${e.id}`} className="text-brand">{e.title}</Link><button onClick={() => removeSaved(e.id)} className="text-sm text-coral">Remove</button></div>
          ))}
        </section>
      </div>

      <section className="card flex items-center justify-between">
        <div><h2 className="section-title">Account</h2><p className="opacity-70">Log out on this device.</p></div>
        <button className="btn !bg-coral" onClick={() => (confirm ? logout() : setConfirm(true))}>{confirm ? "Tap again to log out" : "Log out"}</button>
      </section>
    </div>
  );
}
