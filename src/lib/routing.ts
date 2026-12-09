import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Place } from "./types";

// Free OpenStreetMap services, no API key needed.
// OSRM gives driving time without live traffic, so the app adds a traffic buffer (Settings).
const OSRM = process.env.OSRM_URL ?? "https://router.project-osrm.org";
const NOMINATIM = "https://nominatim.openstreetmap.org";
const UA = "event-travel-tracker/1.0 (event logistics tool)";

export interface RouteInfo {
  minutes: number;
  km: number;
}

export async function osrmRoute(from: Place, to: Place): Promise<RouteInfo | null> {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) return null;
  const url = `${OSRM}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const json = await res.json();
    const r = json?.routes?.[0];
    if (!r) return null;
    return { minutes: Math.round(r.duration / 60), km: Math.round(r.distance / 100) / 10 };
  } catch {
    return null;
  }
}

/** Travel time between two places, cached in the `routes` table. */
export async function getRoute(
  supabase: SupabaseClient,
  from: Place | null | undefined,
  to: Place | null | undefined,
  { force = false } = {},
): Promise<RouteInfo | null> {
  if (!from || !to) return null;
  if (from.id === to.id) return { minutes: 0, km: 0 };
  if (!force) {
    const { data } = await supabase
      .from("routes")
      .select("minutes, km")
      .or(
        `and(from_place_id.eq.${from.id},to_place_id.eq.${to.id}),and(from_place_id.eq.${to.id},to_place_id.eq.${from.id})`,
      )
      .limit(1)
      .maybeSingle();
    if (data) return { minutes: data.minutes, km: Number(data.km) };
  }
  const r = await osrmRoute(from, to);
  if (r) {
    await supabase
      .from("routes")
      .upsert({ from_place_id: from.id, to_place_id: to.id, minutes: r.minutes, km: r.km, checked_at: new Date().toISOString() });
  }
  return r;
}

export interface GeoResult {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export async function geocode(q: string): Promise<GeoResult[]> {
  const url = `${NOMINATIM}/search?format=jsonv2&limit=6&countrycodes=in&q=${encodeURIComponent(q)}`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en" }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];
    const json = (await res.json()) as Array<{ name?: string; display_name: string; lat: string; lon: string }>;
    return json.map((r) => ({
      name: r.name || r.display_name.split(",")[0],
      address: r.display_name,
      lat: Number(r.lat),
      lng: Number(r.lon),
    }));
  } catch {
    return [];
  }
}

// Campus paths: OSRM's car profile avoids roads tagged private (common on campuses),
// so buggy routes use the bike profile of the free FOSSGIS router instead.
const CAMPUS_ROUTER = process.env.CAMPUS_ROUTER_URL ?? "https://routing.openstreetmap.de/routed-bike";

/** A line along the paths through the stops, in order: [[lat, lng], …] and its length. */
export async function campusPath(stops: Place[]): Promise<{ line: [number, number][]; km: number }> {
  const pts = stops.filter((p) => p.lat != null && p.lng != null);
  const straight = (): { line: [number, number][]; km: number } => {
    const line = pts.map((p) => [p.lat!, p.lng!] as [number, number]);
    let km = 0;
    for (let i = 1; i < line.length; i++) km += haversineKm(line[i - 1], line[i]);
    return { line, km: Math.round(km * 100) / 100 };
  };
  if (pts.length < 2) return straight();
  try {
    const coords = pts.map((p) => `${p.lng},${p.lat}`).join(";");
    const res = await fetch(`${CAMPUS_ROUTER}/route/v1/driving/${coords}?overview=full&geometries=geojson`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(10_000),
    });
    const r = (await res.json())?.routes?.[0];
    if (!r) return straight();
    return {
      line: (r.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng]),
      km: Math.round(r.distance / 10) / 100,
    };
  } catch {
    return straight();
  }
}

export function haversineKm(a: [number, number], b: [number, number]) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
