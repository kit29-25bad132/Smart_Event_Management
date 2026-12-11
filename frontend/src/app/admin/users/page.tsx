"use client";
import { useEffect, useState } from "react";
import { getUsers } from "@/services/api";

export default function Users() {
  const [list, setList] = useState<{ id: string; email: string; role: string }[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { getUsers().then(setList).catch((e) => setError(e.message)); }, []);
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-bold">Users</h1>
      <p className="text-coral">{error}</p>
      <input className="field" placeholder="Search by email" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.filter((u) => u.email.includes(q.toLowerCase())).map((u) => (
        <div key={u.id} className="card flex justify-between"><span>{u.email}</span><b>{u.role}</b></div>
      ))}
    </div>
  );
}
