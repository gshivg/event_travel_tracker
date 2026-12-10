import type { Flight, Settings, Transfer, TransferKind } from "./types";
import { addMinutes } from "./time";

export const DEFAULT_SETTINGS: Settings = {
  event_name: "IEEE ANTS",
  traffic_buffer_pct: 30,
  fixed_buffer_min: 15,
  airport_reporting_min: 120,
  arrival_exit_min: 30,
  driver_lead_min: 20,
};

/** Map travel time + traffic % + fixed buffer. */
export function bufferedTravel(travelMin: number, s: Settings) {
  return Math.ceil(travelMin * (1 + s.traffic_buffer_pct / 100)) + s.fixed_buffer_min;
}

export function flightTime(f: Flight | null | undefined, which: "dep" | "arr") {
  if (!f) return null;
  return which === "dep" ? f.estimated_dep ?? f.scheduled_dep : f.estimated_arr ?? f.scheduled_arr;
}

/** A trip linked to a flight is a pickup for an arrival and a drop for a departure. */
export function kindForFlight(f: Pick<Flight, "direction">): TransferKind {
  return f.direction === "arrival" ? "pickup" : "drop";
}

export interface Schedule {
  pickup_at: string | null;
  dispatch_at: string | null;
  reach_by: string | null;
}

/**
 * pickup (arrival):   driver must be at the airport when the flight lands.
 *                     dispatch = landing − buffered travel; guest in car = landing + exit time.
 * drop (departure):   guest must reach airport `airport_reporting_min` before take-off.
 *                     guest in car = that − buffered travel; dispatch = guest in car − driver lead.
 * local / no flight:  guest in car = the time entered; dispatch = that − driver lead.
 */
export function computeSchedule(opts: {
  kind: TransferKind;
  flight?: Flight | null;
  travelMin: number | null;
  manualPickup: string | null;
  settings: Settings;
}): Schedule {
  const { flight, travelMin, manualPickup, settings: s } = opts;
  // The flight decides: a "pickup" linked to a departure would otherwise use its landing at the far end.
  const kind = flight ? kindForFlight(flight) : opts.kind;
  const travel = travelMin == null ? null : bufferedTravel(travelMin, s);

  if (kind === "pickup" && flight) {
    const arr = flightTime(flight, "arr");
    if (arr) {
      return {
        reach_by: arr,
        pickup_at: addMinutes(arr, s.arrival_exit_min),
        dispatch_at: travel == null ? null : addMinutes(arr, -travel),
      };
    }
  }
  if (kind === "drop" && flight) {
    const dep = flightTime(flight, "dep");
    if (dep) {
      const reach = addMinutes(dep, -s.airport_reporting_min);
      // Drive time unknown (a place has no map location): fall back to a pickup time typed in.
      const pickup = travel == null ? manualPickup : addMinutes(reach, -travel);
      return { reach_by: reach, pickup_at: pickup, dispatch_at: pickup ? addMinutes(pickup, -s.driver_lead_min) : null };
    }
  }
  if (!manualPickup) return { pickup_at: null, dispatch_at: null, reach_by: null };
  return {
    pickup_at: manualPickup,
    dispatch_at: addMinutes(manualPickup, -s.driver_lead_min),
    reach_by: travel == null ? null : addMinutes(manualPickup, travel),
  };
}

/** When the car (and escort) are busy, for clash detection. */
export function busyWindow(t: Transfer, s: Settings): [number, number] | null {
  const start = t.dispatch_at ?? t.pickup_at;
  if (!start) return null;
  const travel = t.travel_min == null ? 60 : bufferedTravel(t.travel_min, s);
  let end: string | null = null;
  if (t.kind === "pickup" && t.pickup_at) end = addMinutes(t.pickup_at, travel);
  else end = t.reach_by ?? (t.pickup_at ? addMinutes(t.pickup_at, travel) : null);
  if (!end) return null;
  return [new Date(start).getTime(), new Date(end).getTime()];
}

/**
 * The times people care about for a trip:
 * pickup = guest gets into the car; drop = guest arrives at the destination; dispatch = driver leaves.
 * For airport pickups the stored reach_by is the landing time, so the drop time is worked out from the drive.
 * `main` is the time a trip is planned around: the driver's leave time if that is shown, else the pickup time.
 */
export function tripTimes(t: Transfer, s: Settings) {
  const travel = t.travel_min == null ? null : bufferedTravel(t.travel_min, s);
  const afterPickup = t.reach_by && t.pickup_at && +new Date(t.reach_by) > +new Date(t.pickup_at);
  const drop = afterPickup ? t.reach_by : t.pickup_at && travel != null ? addMinutes(t.pickup_at, travel) : t.kind === "pickup" ? null : t.reach_by;
  const main = (t.show_dispatch ? t.dispatch_at ?? t.pickup_at : t.pickup_at ?? t.dispatch_at) ?? null;
  return { pickup: t.pickup_at, drop, dispatch: t.dispatch_at, main };
}
