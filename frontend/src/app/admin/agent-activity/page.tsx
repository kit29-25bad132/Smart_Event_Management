"use client";
import { runs } from "@/services/api";

export default function AgentActivity() {
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-bold">Agent activity</h1>
      <p className="opacity-70">Shows chats from this browser since the last refresh.</p>
      {runs.length === 0 && <p>No runs yet. Ask the assistant something first.</p>}
      {runs.map((r, i) => (
        <details key={i} className="card">
          <summary><b className={r.ok ? "text-teal-brand" : "text-coral"}>{r.ok ? "Answered" : "Failed"}</b> {r.request} ({r.ms} ms)</summary>
          <p className="mt-2">{r.reply}</p>
        </details>
      ))}
    </div>
  );
}
