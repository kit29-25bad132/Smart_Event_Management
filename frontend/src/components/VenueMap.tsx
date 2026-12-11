"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LMap, LatLngTuple } from "leaflet";

export type Pin = { id: string; name: string; address?: string; lat: number; lng: number };

export default function VenueMap({ pins, selected, onSelect, me }: { pins: Pin[]; selected: string; onSelect: (id: string) => void; me: LatLngTuple | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const group = useRef<LayerGroup | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current).setView([20.59, 78.96], 4);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map.current);
        group.current = L.layerGroup().addTo(map.current);
      }
      group.current?.clearLayers();
      const pts: LatLngTuple[] = [];
      pins.forEach((p) => {
        const on = p.id === selected;
        const icon = L.divIcon({ className: "", html: `<div style="font-size:${on ? 38 : 28}px;line-height:1">📍</div>`, iconSize: [30, 30], iconAnchor: [15, 30] });
        const pop = document.createElement("div");
        const b = document.createElement("b");
        b.textContent = p.name;
        pop.append(b, document.createElement("br"), document.createTextNode(p.address ?? ""));
        const marker = L.marker([p.lat, p.lng], { icon, title: p.name }).bindPopup(pop).on("click", () => onSelect(p.id)).addTo(group.current!);
        if (on) marker.openPopup();
        pts.push([p.lat, p.lng]);
      });
      if (me) { L.circleMarker(me, { radius: 8, color: "#5B3DF5", fillOpacity: 0.8 }).bindTooltip("You").addTo(group.current!); pts.push(me); }
      const sel = pins.find((p) => p.id === selected);
      if (sel) map.current.setView([sel.lat, sel.lng], Math.max(map.current.getZoom(), 15));
      else if (pts.length) map.current.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
    })();
    return () => { cancelled = true; };
  }, [pins, selected, me, onSelect]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);
  return <div ref={el} className="z-0 h-80 w-full rounded-2xl md:h-[26rem]" role="application" aria-label="Venue map" />;
}
