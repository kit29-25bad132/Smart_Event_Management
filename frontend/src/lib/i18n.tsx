"use client";

// English-only text helper. Components call t("English text") or t("Hello {name}", { name }).
type Vars = Record<string, string | number>;

export const loc = () => "en-IN";

const fill = (s: string, v?: Vars) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);
const t = (s: string, v?: Vars) => fill(s, v);

export function LangProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useT() {
  return { t };
}
