import type { EventItem, GroupTrip } from "./types";

/**
 * When and where guests gather for an event: its own meeting time and point, or else
 * the departure of the buses linked to it.
 */
export function eventMeet(e: EventItem, groupTrips: GroupTrip[]) {
  const t = e.group_trip_id ? groupTrips.find((g) => g.id === e.group_trip_id && g.status !== "cancelled") : undefined;
  return {
    at: e.meet_at ?? t?.starts_at ?? null,
    placeId: e.meet_place_id ?? t?.from_place_id ?? null,
    trip: t ?? null,
  };
}

/** The time an event is listed under: the meeting time, else the start. */
export const eventTime = (e: EventItem, groupTrips: GroupTrip[]) => eventMeet(e, groupTrips).at ?? e.starts_at;

/** Whether an event falls inside a guest's visit (with a few hours' slack either side). Unknown visit → true. */
export function duringVisit(at: string | null, from: string | null | undefined, to: string | null | undefined) {
  if (!at) return true;
  const t = +new Date(at);
  const slack = 3 * 3600_000;
  if (from && t < +new Date(from) - slack) return false;
  if (to && t > +new Date(to) + slack) return false;
  return true;
}
