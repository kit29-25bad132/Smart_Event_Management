"use client";
import { createContext, useContext, useMemo, useState } from "react";

// English-only text helper. Components call t("English text") or t("Hello {name}", { name }).
type Vars = Record<string, string | number>;

export const loc = () => "en-IN";

const fill = (s: string, v?: Vars) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);
const t = (s: string, v?: Vars) => fill(s, v);

type Language = "en";
type I18nContext = { lang: Language; setLang: (lang: Language) => void; t: typeof t };
const Context = createContext<I18nContext | null>(null);

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>("en");
  const value = useMemo(() => ({ lang, setLang, t }), [lang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useT() {
  const context = useContext(Context);
  if (!context) throw new Error("useT must be used inside LangProvider");
  return context;
}
