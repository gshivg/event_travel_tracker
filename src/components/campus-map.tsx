"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";

export interface MapStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kind: string;
}
export interface MapRoute {
  id: string;
  name: string;
  color: string;
  line: [number, number][];
}
export interface MapBuggy {
  id: string;
  name: string;
  driver: string | null;
  lat: number;
  lng: number;
  color: string;
  stale: boolean;
  label: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** OpenStreetMap map of campus stops, buggy routes and live buggy positions. */
export function CampusMap({ stops, routes, buggies, center }: { stops: MapStop[]; routes: MapRoute[]; buggies: MapBuggy[]; center: [number, number] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(center, 16);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      const g = layer.current!;
      g.clearLayers();
      const bounds: [number, number][] = [];
      for (const r of routes) {
        if (r.line.length < 2) continue;
        L.polyline(r.line, { color: r.color, weight: 5, opacity: 0.75 }).bindTooltip(esc(r.name), { sticky: true }).addTo(g);
        bounds.push(...r.line);
      }
      for (const s of stops) {
        L.circleMarker([s.lat, s.lng], { radius: 5, color: "#18181b", weight: 1.5, fillColor: "#ffffff", fillOpacity: 1 })
          .bindTooltip(esc(s.name), { direction: "top" })
          .addTo(g);
        bounds.push([s.lat, s.lng]);
      }
      for (const b of buggies) {
        const icon = L.divIcon({
          className: "",
          iconSize: [0, 0],
          html: `<div style="transform:translate(-50%,-50%);display:flex;align-items:center;gap:4px;white-space:nowrap;opacity:${b.stale ? 0.55 : 1}">
            <span style="width:16px;height:16px;border-radius:9999px;background:${b.color};border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35)"></span>
            <span style="font:600 11px system-ui;background:#fff;color:#111;padding:1px 5px;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.3)">${esc(b.name)}</span></div>`,
        });
        L.marker([b.lat, b.lng], { icon })
          .bindPopup(`<b>${esc(b.name)}</b>${b.driver ? `<br>${esc(b.driver)}` : ""}<br><span style="color:#666">${esc(b.label)}</span>`)
          .addTo(g);
        bounds.push([b.lat, b.lng]);
      }
      if (!fitted.current && bounds.length > 1) {
        map.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 17 });
        fitted.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stops, routes, buggies, center]);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );

  return <div ref={el} className="campus-map h-[420px] w-full overflow-hidden rounded-lg border border-border" />;
}
