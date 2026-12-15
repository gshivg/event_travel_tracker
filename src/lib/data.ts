import "server-only";
import { cache } from "react";
import { getSupabase } from "./auth";
import { DEFAULT_SETTINGS } from "./schedule";
import type { Buggy, BuggyRoute, CabVendor, Dignitary, EventItem, Flight, GroupTrip, Reminder, Place, Profile, Settings, Stay, Task, Transfer, Vehicle } from "./types";

export interface World {
  dignitaries: Dignitary[];
  stays: Stay[];
  flights: Flight[];
  transfers: Transfer[];
  vehicles: Vehicle[];
  places: Place[];
  profiles: Profile[];
  tasks: Task[];
  groupTrips: GroupTrip[];
  /** False until migration 004 (group trips) has been run. */
  groupTripsReady: boolean;
  events: EventItem[];
  /** False until migration 006 (events) has been run. */
  eventsReady: boolean;
  vendors: CabVendor[];
  /** False until migration 007 (cab vendors) has been run. */
  vendorsReady: boolean;
  /** False until migration 008 (contacts printed on itineraries) has been run. */
  itineraryContactsReady: boolean;
  /** False until migration 009 (faculty contact per attendee) has been run. */
  facultyReady: boolean;
  /** Migration 011 run: flights have a seat number. */
  seatReady: boolean;
  /** Migration 013 run: group trips have a bus vendor. */
  busVendorReady: boolean;
  /** Guest phone numbers, by attendee id. Row-level security limits these to coordinators, the guest's liaison and escorts. */
  guestPhone: Map<string, string>;
  settings: Settings;
  byId: {
    dignitary: Map<string, Dignitary>;
    place: Map<string, Place>;
    vehicle: Map<string, Vehicle>;
    profile: Map<string, Profile>;
    flight: Map<string, Flight>;
    vendor: Map<string, CabVendor>;
  };
}

const index = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));

/** The whole event fits comfortably in memory (≈50 guests), so pages load everything once per request. */
export const loadWorld = cache(async (): Promise<World> => {
  const supabase = await getSupabase();
  const [d, s, f, t, v, p, pr, tk, st, gt, ev, cv, fc, fs, gc, gv] = await Promise.all([
    supabase.from("dignitaries").select("*").order("full_name"),
    supabase.from("stays").select("*").order("check_in", { nullsFirst: false }),
    supabase.from("flights").select("*").order("scheduled_arr", { nullsFirst: false }),
    supabase.from("transfers").select("*").order("pickup_at", { nullsFirst: false }),
    supabase.from("vehicles").select("*").order("reg_number"),
    supabase.from("places").select("*").order("name"),
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("tasks").select("*").order("due_at", { nullsFirst: false }),
    supabase.from("app_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("group_trips").select("*").order("starts_at", { nullsFirst: false }),
    supabase.from("events").select("*").order("starts_at", { nullsFirst: false }),
    supabase.from("cab_vendors").select("*").order("name"),
    supabase.from("dignitaries").select("faculty_name").limit(1),
    supabase.from("flights").select("seat").limit(1),
    supabase.from("dignitary_contacts").select("dignitary_id, phone"),
    supabase.from("group_trips").select("vendor_id").limit(1),
  ]);
  const world = {
    dignitaries: (d.data ?? []) as Dignitary[],
    stays: (s.data ?? []) as Stay[],
    flights: (f.data ?? []) as Flight[],
    transfers: (t.data ?? []) as Transfer[],
    vehicles: (v.data ?? []) as Vehicle[],
    places: (p.data ?? []) as Place[],
    profiles: (pr.data ?? []) as Profile[],
    tasks: (tk.data ?? []) as Task[],
    groupTrips: ((gt.data ?? []) as GroupTrip[]).map((g) => ({ ...g, other_incharges: Array.isArray(g.other_incharges) ? g.other_incharges : [] })),
    groupTripsReady: !gt.error,
    events: (ev.data ?? []) as EventItem[],
    eventsReady: !ev.error,
    vendors: (cv.data ?? []) as CabVendor[],
    vendorsReady: !cv.error,
    facultyReady: !fc.error,
    seatReady: !fs.error,
    busVendorReady: !gv.error,
    guestPhone: new Map(((gc.data ?? []) as { dignitary_id: string; phone: string | null }[]).filter((c) => c.phone).map((c) => [c.dignitary_id, c.phone!])),
    itineraryContactsReady: !!st.data && "itinerary_contacts" in st.data,
    settings: { ...DEFAULT_SETTINGS, ...((st.data as Partial<Settings>) ?? {}) },
  };
  return {
    ...world,
    byId: {
      dignitary: index(world.dignitaries),
      place: index(world.places),
      vehicle: index(world.vehicles),
      profile: index(world.profiles),
      flight: index(world.flights),
      vendor: index(world.vendors),
    },
  };
});

export { personName } from "./people";

export const loadBuggies = cache(async () => {
  const supabase = await getSupabase();
  const [b, r] = await Promise.all([
    supabase.from("buggies").select("*").order("name"),
    supabase.from("buggy_routes").select("*").order("name"),
  ]);
  return {
    buggies: (b.data ?? []) as Buggy[],
    routes: ((r.data ?? []) as BuggyRoute[]).map((x) => ({ ...x, km: x.km == null ? null : Number(x.km) })),
    /** Set when migration 003 has not been run yet. */
    missingTables: !!(b.error && /buggies|relation|schema cache/i.test(b.error.message)),
  };
});

/** Reminders the signed-in person created or is tagged in (row-level security does the filtering). */
export const loadMyReminders = cache(async (openOnly = false) => {
  const supabase = await getSupabase();
  let q = supabase.from("reminders").select("*").order("remind_at");
  if (openOnly) q = q.is("done_at", null);
  const { data, error } = await q;
  return { reminders: (data ?? []) as Reminder[], ready: !error };
});
