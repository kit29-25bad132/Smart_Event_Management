"use client";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";

export default function HumanCheck({ onChange }: { onChange: (ok: boolean) => void }) {
  const { t } = useT();
  const [q, setQ] = useState<[number, number]>([0, 0]);
  const [a, setA] = useState("");
  const fresh = () => { setQ([2 + Math.floor(Math.random() * 8), 2 + Math.floor(Math.random() * 8)]); setA(""); onChange(false); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fresh, []);
  return (
    <div className="card border border-brand/30">
      <p className="font-semibold">🛡 {t("Prove you are human")}</p>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-lg">{q[0]} + {q[1]} =</span>
        <input className="field w-24" inputMode="numeric" aria-label="Answer" value={a}
          onChange={(e) => { setA(e.target.value); onChange(Number(e.target.value) === q[0] + q[1]); }} />
        <button type="button" onClick={fresh} aria-label="New question">↻</button>
      </div>
    </div>
  );
}
