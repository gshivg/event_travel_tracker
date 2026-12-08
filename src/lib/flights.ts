import "server-only";
import { istDayKey } from "./time";
import type { Flight } from "./types";

export function flightTrackerHref(flightNumber: string) {
  return `https://www.flightradar24.com/data/flights/${flightNumber.replace(/\s+/g, "").toLowerCase()}`;
}

export const liveFlightsEnabled = () => !!process.env.AIRLABS_API_KEY;

export interface LiveFlight {
  status: string;
  estimated_dep: string | null;
  estimated_arr: string | null;
}

const utc = (s?: string | null) => (s ? new Date(`${s.replace(" ", "T")}:00Z`).toISOString() : null);

/**
 * Live status from AirLabs (free plan: 1,000 requests/month).
 * AirLabs only knows today's/the next flight with that number, so the result is used only
 * if it is for the same day as our booking.
 */
export async function fetchLiveFlight(f: Flight): Promise<{ ok: true; data: LiveFlight } | { ok: false; error: string }> {
  const key = process.env.AIRLABS_API_KEY;
  if (!key) return { ok: false, error: "Live flight status is not set up (AIRLABS_API_KEY missing)." };
  const code = f.flight_number.replace(/\s+/g, "").toUpperCase();
  try {
    const res = await fetch(`https://airlabs.co/api/v9/flight?flight_iata=${encodeURIComponent(code)}&api_key=${key}`, {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const json = await res.json();
    if (json.error) return { ok: false, error: json.error.message ?? "Flight lookup failed" };
    const r = json.response;
    if (!r) return { ok: false, error: "No live data for this flight yet (usually available on the day)." };
    const dep = utc(r.dep_time_utc);
    const ours = f.scheduled_dep ?? f.scheduled_arr;
    if (dep && ours && istDayKey(dep) !== istDayKey(ours) && Math.abs(new Date(dep).getTime() - new Date(ours).getTime()) > 20 * 3600_000) {
      return { ok: false, error: `Live data is for ${istDayKey(dep)}, not this booking's date. Try again on the day.` };
    }
    const status = [r.status, r.delayed ? `delayed ${r.delayed} min` : null].filter(Boolean).join(" · ");
    return {
      ok: true,
      data: {
        status: status || "scheduled",
        estimated_dep: utc(r.dep_actual_utc) ?? utc(r.dep_estimated_utc),
        estimated_arr: utc(r.arr_actual_utc) ?? utc(r.arr_estimated_utc),
      },
    };
  } catch {
    return { ok: false, error: "Could not reach the flight status service." };
  }
}
