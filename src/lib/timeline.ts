import type { World } from "./data";
import { eventMeet } from "./events";
import { personName } from "./people";
import { flightTime, tripTimes } from "./schedule";
import { fmtTime, istDayKey, nowMs } from "./time";
import { carLabel } from "./vendors";

export type TimelineKind = "land" | "takeoff" | "car" | "stay" | "bus" | "event";
export type TimelineItem = { at: string; kind: TimelineKind; title: string; detail: string; href: string; tone?: "danger" | "warn" | "muted" };

/** Every flight, car, check-in, bus and event with a time, in time order (shared by the Timeline page and its PDF). */
export function timelineItems(world: World): TimelineItem[] {
  const name = (id: string) => world.byId.dignitary.get(id)?.full_name ?? "Guest";
  const place = (id: string | null) => (id ? world.byId.place.get(id)?.name ?? "?" : "?");
  const out: TimelineItem[] = [];

  for (const f of world.flights) {
    const at = flightTime(f, f.direction === "arrival" ? "arr" : "dep");
    if (!at) continue;
    out.push({
      at,
      kind: f.direction === "arrival" ? "land" : "takeoff",
      title: `${name(f.dignitary_id)}: ${f.flight_number} ${f.direction === "arrival" ? "lands" : "departs"}`,
      detail: [f.origin && `${f.origin} → ${f.destination ?? ""}`, f.airport_id && place(f.airport_id), f.live_status].filter(Boolean).join(" · "),
      href: `/flights/${f.id}`,
      tone: f.live_status?.toLowerCase().includes("delay") ? "warn" : undefined,
    });
  }
  for (const t of world.transfers) {
    if (t.status === "cancelled") continue;
    const v = t.vehicle_id ? world.byId.vehicle.get(t.vehicle_id) : null;
    const car = v ? `${carLabel(v)}${v.driver_name ? ` (${v.driver_name})` : ""}` : "no car yet";
    const tt = tripTimes(t, world.settings);
    if (t.show_dispatch && t.dispatch_at)
      out.push({
        at: t.dispatch_at,
        kind: "car",
        title: `Dispatch ${car}`,
        detail: `for ${name(t.dignitary_id)}: ${place(t.from_place_id)} → ${place(t.to_place_id)}`,
        href: `/transfers/${t.id}`,
        tone: !v ? "danger" : t.status === "planned" && +new Date(t.dispatch_at) < nowMs() ? "danger" : undefined,
      });
    if (t.show_drop && tt.drop)
      out.push({ at: tt.drop, kind: "car", title: `Drop: ${name(t.dignitary_id)} reaches ${place(t.to_place_id)}`, detail: car, href: `/transfers/${t.id}`, tone: "muted" });
    if (t.show_pickup && t.pickup_at)
      out.push({
        at: t.pickup_at,
        kind: "car",
        title: `Pickup: ${name(t.dignitary_id)} gets into the car`,
        detail: `${place(t.from_place_id)} → ${place(t.to_place_id)} · ${car}${t.escort_id ? ` · escort ${personName(world.byId.profile.get(t.escort_id))}` : ""}`,
        href: `/transfers/${t.id}`,
      });
  }
  for (const s of world.stays) {
    if (s.status === "cancelled") continue;
    const where = `${place(s.place_id)}${s.room_number ? `, room ${s.room_number}` : ""}`;
    if (s.check_in) out.push({ at: s.check_in, kind: "stay", title: `${name(s.dignitary_id)} checks in`, detail: where, href: `/stays/${s.id}`, tone: "muted" });
    if (s.check_out) out.push({ at: s.check_out, kind: "stay", title: `${name(s.dignitary_id)} checks out`, detail: where, href: `/stays/${s.id}`, tone: "muted" });
  }
  for (const g of world.groupTrips) {
    if (g.status === "cancelled") continue;
    const route = `${place(g.from_place_id)} → ${place(g.to_place_id)}`;
    const leads = [...g.incharge_ids.map((id) => personName(world.byId.profile.get(id))), ...g.other_incharges.map((p) => p.name)];
    const buses = g.buses_needed ? `${g.vehicle_ids.length}/${g.buses_needed} buses` : `${g.vehicle_ids.length} buses`;
    const detail = `${route} · ${buses}${leads.length ? ` · in-charge ${leads.join(", ")}` : " · no in-charge"}`;
    const href = `/vehicles#trip-${g.id}`;
    if (g.starts_at) out.push({ at: g.starts_at, kind: "bus", title: `${g.title}: buses leave`, detail, href, tone: leads.length ? undefined : "warn" });
    if (g.return_at) out.push({ at: g.return_at, kind: "bus", title: `${g.title}: return`, detail: `${place(g.to_place_id)} → ${place(g.from_place_id)}`, href, tone: "muted" });
  }
  for (const e of world.events) {
    const meet = eventMeet(e, world.groupTrips);
    const at = e.starts_at ?? meet.at;
    if (!at) continue;
    const venue = e.place_id ? place(e.place_id) : null;
    const gather = meet.at && meet.at !== at ? `guests meet ${meet.placeId ? `at ${place(meet.placeId)} ` : ""}${fmtTime(meet.at)}` : null;
    out.push({ at, kind: "event", title: e.title, detail: [venue, gather].filter(Boolean).join(" · "), href: `/events` });
  }
  return out.sort((a, b) => +new Date(a.at) - +new Date(b.at));
}

/** The day to show: the one asked for, else today, else the next day with something on, else the first. */
export function timelineDay(items: TimelineItem[], asked?: string | null): { days: string[]; day: string | undefined } {
  const days = [...new Set(items.map((e) => istDayKey(e.at)))];
  const todayKey = istDayKey(new Date());
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : days.includes(todayKey) ? todayKey : days.find((d) => d > todayKey) ?? days[0];
  return { days, day };
}
