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
