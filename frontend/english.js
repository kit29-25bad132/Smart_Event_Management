// english.js - makes SmartEvent English only. Nothing else is changed.
// Run inside the frontend folder:  node english.js
const fs = require("fs");
if (!fs.existsSync("src/app")) { console.log("Run this inside the frontend folder."); process.exit(1); }
const read = (f) => fs.readFileSync(f, "utf8");
const problems = [];
function rep(f, from, to) {
  if (!fs.existsSync(f)) { problems.push(f + " (file missing)"); return; }
  const s = read(f);
  const ok = typeof from === "string" ? s.includes(from) : from.test(s);
  if (!ok) { problems.push(f + " (text not found)"); return; }
  fs.writeFileSync(f, typeof from === "string" ? s.split(from).join(to) : s.replace(from, to));
}

// 1. English-only text helper (all t("...") calls keep working)
fs.writeFileSync("src/lib/i18n.tsx", `"use client";

// English-only text helper. Components call t("English text") or t("Hello {name}", { name }).
type Vars = Record<string, string | number>;

export const loc = () => "en-IN";

const fill = (s: string, v?: Vars) => (v ? s.replace(/\\{(\\w+)\\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);
const t = (s: string, v?: Vars) => fill(s, v);

export function LangProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useT() {
  return { t };
}
`);

// 2. Remove the language menus
rep("src/components/Nav.tsx", 'import { LANGS, Lang, useT } from "@/lib/i18n";', 'import { useT } from "@/lib/i18n";');
rep("src/components/Nav.tsx", "const { t, lang, setLang } = useT();", "const { t } = useT();");
rep("src/components/Nav.tsx", /\s*<select aria-label=\{t\("Language"\)\}[\s\S]*?<\/select>/, "");
rep("src/app/profile/page.tsx", 'import { LANGS, Lang, useT } from "@/lib/i18n";', 'import { useT } from "@/lib/i18n";');
rep("src/app/profile/page.tsx", "  const { lang, setLang } = useT();\n", "");
rep("src/app/profile/page.tsx", /\s*<label className="block">\{t\("Language"\)\}<select[\s\S]*?<\/select><\/label>/, "");

// 3. Delete Hindi and Tamil files
fs.rmSync("src/locales", { recursive: true, force: true });

// 4. Home page feature card that mentions Hindi and Tamil
rep("src/app/page.tsx", '["🌐", "Multilingual", "Use SmartEvent in English, Hindi or Tamil."]', '["🎫", "QR tickets", "Get a QR ticket for every booking and show it at the entrance."]');

if (problems.length) { console.log("\nCould not change:"); problems.forEach((p) => console.log(" - " + p)); }
console.log("\nDone. English only. Now run: npm run dev");
