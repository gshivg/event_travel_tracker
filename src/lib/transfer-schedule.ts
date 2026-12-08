import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getRoute } from "./routing";
import { computeSchedule, DEFAULT_SETTINGS } from "./schedule";
import type { Flight, Place, Settings, TransferKind } from "./types";

export async function loadSettings(supabase: SupabaseClient): Promise<Settings> {
  const { data } = await supabase.from("app_settings").select("*").eq("id", 1).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...((data as Partial<Settings>) ?? {}) };
}

/** Work out travel time (OpenStreetMap) and the pickup / dispatch / reach-by times for a transfer. */
export async function planTransfer(
  supabase: SupabaseClient,
  input: { kind: TransferKind; flight_id: string | null; from_place_id: string | null; to_place_id: string | null; pickup_at: string | null },
  opts: { force?: boolean; settings?: Settings } = {},
) {
  const settings = opts.settings ?? (await loadSettings(supabase));
  const ids = [input.from_place_id, input.to_place_id].filter(Boolean) as string[];
  const [{ data: places }, flightRes] = await Promise.all([
    ids.length ? supabase.from("places").select("*").in("id", ids) : Promise.resolve({ data: [] as Place[] }),
    input.flight_id ? supabase.from("flights").select("*").eq("id", input.flight_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const byId = new Map(((places ?? []) as Place[]).map((p) => [p.id, p]));
  const route = await getRoute(supabase, byId.get(input.from_place_id ?? ""), byId.get(input.to_place_id ?? ""), { force: opts.force });
  const schedule = computeSchedule({
    kind: input.kind,
    flight: flightRes.data as Flight | null,
    travelMin: route?.minutes ?? null,
    manualPickup: input.pickup_at,
    settings,
  });
  return { ...schedule, travel_min: route?.minutes ?? null, distance_km: route?.km ?? null };
}

/** Re-time every auto-scheduled transfer linked to a flight (after a delay/early arrival). */
export async function rescheduleForFlight(supabase: SupabaseClient, flightId: string) {
  const settings = await loadSettings(supabase);
  const { data } = await supabase.from("transfers").select("*").eq("flight_id", flightId).eq("auto_schedule", true);
  for (const t of data ?? []) {
    const plan = await planTransfer(supabase, t, { settings });
    await supabase.rpc("set_transfer_schedule", {
      p_id: t.id,
      p_pickup: plan.pickup_at ?? t.pickup_at,
      p_dispatch: plan.dispatch_at,
      p_reach: plan.reach_by,
      p_travel_min: plan.travel_min,
      p_km: plan.distance_km,
    });
  }
}
