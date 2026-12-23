"use client";
import { useEffect, useState } from "react";
import { getAgentRuns, type AgentRun } from "@/services/api";

export default function AgentActivity() {
  const [runs, setRuns] = useState<AgentRun[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    const load = () => {
      getAgentRuns(50)
        .then((result) => {
          if (!active) return;
          setRuns(result.items);
          setTotal(result.total);
          setError("");
        })
        .catch((e) => {
          if (!active) return;
          setError((e as Error).message);
          setRuns([]);
        });
    };
    load();
    const timer = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (error) return <p className="text-coral" role="alert">{error}</p>;
  if (!runs) return <div className="h-48 animate-pulse rounded-2xl bg-ink/10" />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold">Agent activity</h1>
          <p className="opacity-70">Persisted agent runs across all users, newest first.</p>
        </div>
        <span className="badge">{total} total</span>
      </div>
      {runs.length === 0 && <p className="card opacity-70">No agent runs recorded yet.</p>}
      {runs.map((run) => {
        const ok = run.status === "COMPLETED";
        const open = !!expanded[run.id];
        return (
          <article key={run.id} className="card space-y-2">
            <button
              type="button"
              className="flex w-full flex-wrap items-center gap-2 text-left"
              aria-expanded={open}
              onClick={() => setExpanded((current) => ({ ...current, [run.id]: !current[run.id] }))}
            >
              <b className={ok ? "text-teal-brand" : "text-coral"}>{ok ? "Answered" : "Failed"}</b>
              <span className="min-w-0 flex-1 truncate">{run.user_message}</span>
              <span className="text-sm opacity-70">{run.latency_ms} ms</span>
              <span className="text-xs opacity-60">{new Date(run.created_at).toLocaleString()}</span>
            </button>
            <div className="flex flex-wrap gap-2 text-xs opacity-70">
              {run.intent && <span className="badge">intent: {run.intent}</span>}
              {run.provider && <span className="badge">{run.provider}{run.model ? ` / ${run.model}` : ""}</span>}
              <span className="badge">{run.tool_calls.length} tool call{run.tool_calls.length === 1 ? "" : "s"}</span>
              {run.request_id && <span className="badge">request: {run.request_id}</span>}
            </div>
            {open && (
              <div className="space-y-2 border-t border-ink/10 pt-2 text-sm">
                {run.final_response && <p className="whitespace-pre-wrap">{run.final_response}</p>}
                {run.error_message && <p className="text-coral">{run.error_message}</p>}
                {run.tool_calls.map((tool) => (
                  <div key={tool.id} className="rounded-lg bg-ink/5 p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{tool.tool_name}</b>
                      <span className={tool.status === "COMPLETED" ? "text-teal-brand" : "text-coral"}>{tool.status}</span>
                      <span className="opacity-60">{tool.latency_ms} ms</span>
                    </div>
                    {tool.error_message && <p className="text-coral">{tool.error_message}</p>}
                    {tool.arguments && <pre className="mt-1 overflow-x-auto text-xs">{JSON.stringify(tool.arguments, null, 2)}</pre>}
                    {tool.result && <pre className="mt-1 max-h-48 overflow-auto text-xs">{JSON.stringify(tool.result, null, 2)}</pre>}
                  </div>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
