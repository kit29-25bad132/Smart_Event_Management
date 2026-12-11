export default function Bars({ rows, color = "#5B3DF5", unit = "" }: { rows: [string, number][]; color?: string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="opacity-60">No data yet.</p>}
      {rows.map(([label, v]) => (
        <div key={label}>
          <p className="flex justify-between gap-2 text-sm"><span className="truncate">{label}</span><b>{v}{unit}</b></p>
          <div className="h-2.5 rounded-full bg-ink/10"><div className="h-2.5 rounded-full" style={{ width: `${(v / max) * 100}%`, background: color }} /></div>
        </div>
      ))}
    </div>
  );
}
