"use client";

export default function StarInput({ label, value, onChange, error }: { label: string; value: number; onChange: (n: number) => void; error?: string }) {
  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex gap-1 text-3xl">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => onChange(n)} className={`px-0.5 ${n <= value ? "text-marigold" : "opacity-30"}`}>★</button>
        ))}
      </div>
      {error && <p className="text-sm text-coral" role="alert">{error}</p>}
    </div>
  );
}
