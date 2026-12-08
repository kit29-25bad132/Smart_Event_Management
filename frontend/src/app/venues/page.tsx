"use client";
import { useEffect, useState } from "react";
import { getVenues, Venue } from "@/services/api";

export default function Venues() {
  const [list, setList] = useState<Venue[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { getVenues().then(setList).catch((e) => setError(`${e.message}. Log in to see venues.`)); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Venues</h1>
      <p className="text-coral">{error}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {list.map((v) => (
          <div key={v.id} className="card border-t-4 border-brand">
            <b className="text-lg">{v.name}</b><p className="opacity-70">{v.location}</p><p>{v.capacity} seats</p>
          </div>
        ))}
      </div>
    </div>
  );
}
