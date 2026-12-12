import type { World } from "./data";
import { busyWindow, kindForFlight } from "./schedule";
import { fmtDateTime, fmtTime } from "./time";
import { carLabel } from "./vendors";
import { flightLooksReversed, transferLooksReversed } from "./route-check";

export type WarningLevel = "critical" | "warning" | "info";

export interface Warning {
  level: WarningLevel;
  title: string;
  detail: string;
  href: string;
}

const overlap = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

export function findWarnings(w: World, now = Date.now()): Warning[] {
  const out: Warning[] = [];
  const name = (id: string) => w.byId.dignitary.get(id)?.full_name ?? "Guest";
  const live = w.transfers.filter((t) => t.status !== "cancelled" && t.status !== "completed");

  // 1. Same vehicle or same escort booked twice at once
  const windows = live.map((t) => ({ t, win: busyWindow(t, w.settings) })).filter((x) => x.win) as {
    t: (typeof live)[number];
    win: [number, number];
  }[];
  for (let i = 0; i < windows.length; i++) {
    for (let j = i + 1; j < windows.length; j++) {
      const a = windows[i], b = windows[j];
      if (!overlap(a.win, b.win)) continue;
      if (a.t.vehicle_id && a.t.vehicle_id === b.t.vehicle_id) {
        const v = w.byId.vehicle.get(a.t.vehicle_id);
        out.push({
          level: "critical",
          title: `Vehicle ${v ? carLabel(v) : ""} double-booked`,
          detail: `${name(a.t.dignitary_id)} (${fmtDateTime(a.t.dispatch_at ?? a.t.pickup_at)}) overlaps ${name(b.t.dignitary_id)} (${fmtDateTime(b.t.dispatch_at ?? b.t.pickup_at)})`,
          href: `/transfers/${a.t.id}`,
        });
      }
      if (a.t.escort_id && a.t.escort_id === b.t.escort_id) {
        const p = w.byId.profile.get(a.t.escort_id);
        out.push({
          level: "warning",
          title: `${p?.full_name ?? "Volunteer"} escorting two trips at once`,
          detail: `${name(a.t.dignitary_id)} and ${name(b.t.dignitary_id)} around ${fmtDateTime(a.t.pickup_at)}`,
          href: `/transfers/${b.t.id}`,
        });
      }
    }
  }

  // 2. Same room booked twice at once
  const stays = w.stays.filter((s) => s.status !== "cancelled" && s.place_id && s.room_number && s.check_in && s.check_out);
  for (let i = 0; i < stays.length; i++) {
    for (let j = i + 1; j < stays.length; j++) {
      const a = stays[i], b = stays[j];
      if (a.place_id !== b.place_id || a.room_number!.trim().toLowerCase() !== b.room_number!.trim().toLowerCase()) continue;
      const wa: [number, number] = [+new Date(a.check_in!), +new Date(a.check_out!)];
      const wb: [number, number] = [+new Date(b.check_in!), +new Date(b.check_out!)];
      if (overlap(wa, wb)) {
        out.push({
          level: "critical",
          title: `Room ${a.room_number} at ${w.byId.place.get(a.place_id!)?.name ?? "?"} double-booked`,
          detail: `${name(a.dignitary_id)} and ${name(b.dignitary_id)}${a.sharing_with || b.sharing_with ? " (ignore if they are sharing)" : ""}`,
          href: `/stays/${b.id}`,
        });
      }
    }
  }

  // 3. Flights without a car (only for people whose travel the team arranges)
  for (const f of w.flights) {
    if (!w.byId.dignitary.get(f.dignitary_id)?.manage_travel) continue;
    const kind = f.direction === "arrival" ? "pickup" : "drop";
    const has = w.transfers.some((t) => t.status !== "cancelled" && (t.flight_id === f.id || (t.dignitary_id === f.dignitary_id && t.kind === kind && !t.flight_id)));
    const when = f.direction === "arrival" ? f.scheduled_arr : f.scheduled_dep;
    if (!has && (!when || +new Date(when) > now - 6 * 3600_000)) {
      out.push({
        level: "critical",
        title: `No ${kind} arranged for ${f.flight_number}`,
        detail: `${name(f.dignitary_id)} · ${f.direction} ${fmtDateTime(when)}`,
        href: `/transfers/new?dignitary=${f.dignitary_id}&flight=${f.id}`,
      });
    }
  }

  for (const f of w.flights)
    if (flightLooksReversed(f, w.byId.place.get(f.airport_id ?? "")))
      out.push({ level: "warning", title: `Flight backwards: ${f.flight_number}`, detail: `${name(f.dignitary_id)} · ${f.direction} entered as ${f.origin} → ${f.destination}`, href: `/flights/${f.id}` });

  for (const t of live) {
    const who = name(t.dignitary_id);
    // 4. No vehicle / driver
    if (!t.vehicle_id) {
      const c = t.vendor_id ? w.byId.vendor.get(t.vendor_id) : null;
      out.push({
        level: "warning",
        title: c ? `Car not confirmed by ${c.name}` : `No vehicle assigned`,
        detail: `${who} · ${t.kind} ${fmtDateTime(t.pickup_at)}${c ? ` · ask ${[c.contact_name, c.phone].filter(Boolean).join(" ") || "the vendor"} for the car and driver` : ""}`,
        href: `/transfers/${t.id}`,
      });
    } else {
      const v = w.byId.vehicle.get(t.vehicle_id);
      if (v && !v.driver_phone) out.push({ level: "info", title: `Driver phone missing for ${carLabel(v)}`, detail: who, href: `/vehicles/${v.id}` });
    }
    // 4b. Type doesn't match the linked flight, or entered the wrong way round
    const tf = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
    if (tf && t.kind !== "local" && t.kind !== kindForFlight(tf))
      out.push({ level: "critical", title: `Wrong trip type: ${who}`, detail: `Saved as a ${t.kind} for ${tf.flight_number}, which is a ${tf.direction}. Its times are wrong; open it and press "Fix and recalculate"`, href: `/transfers/${t.id}` });
    else if (transferLooksReversed(t.kind, w.byId.place.get(t.from_place_id ?? ""), w.byId.place.get(t.to_place_id ?? "")))
      out.push({ level: "warning", title: `Route backwards: ${who}`, detail: `This ${t.kind} goes the wrong way. Open it and press "Swap From and To"`, href: `/transfers/${t.id}` });
    // 5. Travel time unknown
    if (t.travel_min == null) {
      out.push({
        level: "info",
        title: "Travel time unknown",
        detail: `${who}: add map coordinates to both places so the dispatch time can be calculated`,
        href: `/transfers/${t.id}`,
      });
    }
    // 6. Driver should already have left (or, if the leave time isn't used, the pickup time has passed)
    if (!t.show_dispatch && t.status === "planned" && t.pickup_at && +new Date(t.pickup_at) < now) {
      out.push({
        level: "critical",
        title: `Pickup time passed: ${who}`,
        detail: `Pickup was ${fmtTime(t.pickup_at)} and the trip is still "planned"`,
        href: `/transfers/${t.id}`,
      });
    }
    if (t.show_dispatch && t.status === "planned" && t.dispatch_at && +new Date(t.dispatch_at) < now) {
      out.push({
        level: "critical",
        title: `Dispatch overdue: ${who}`,
        detail: `Driver should have left at ${fmtTime(t.dispatch_at)} and the trip is still "planned"`,
        href: `/transfers/${t.id}`,
      });
    }
  }

  // 7. Team arranges their stay / travel, but nothing is entered yet
  for (const d of w.dignitaries) {
    if (d.manage_stay && !w.stays.some((s) => s.dignitary_id === d.id && s.status !== "cancelled"))
      out.push({ level: "warning", title: `No room yet for ${d.full_name}`, detail: "The team arranges their stay, but no accommodation is entered", href: `/stays/new?dignitary=${d.id}` });
    if (d.manage_travel && !w.flights.some((f) => f.dignitary_id === d.id) && !w.transfers.some((t) => t.dignitary_id === d.id && t.status !== "cancelled"))
      out.push({ level: "info", title: `No travel details for ${d.full_name}`, detail: "The team arranges their travel, but no flight or car is entered", href: `/attendees/${d.id}` });
  }

  // 8. Overdue tasks
  for (const t of w.tasks) {
    if (t.status !== "done" && t.due_at && +new Date(t.due_at) < now) {
      out.push({ level: "warning", title: `Overdue task: ${t.title}`, detail: `Due ${fmtDateTime(t.due_at)}`, href: `/tasks/${t.id}` });
    }
  }

  // 9. Group trips (buses): in-charges, missing buses, a bus booked for two things at once
  const tripWindow = (g: World["groupTrips"][number]): [number, number] | null =>
    g.starts_at ? [+new Date(g.starts_at) - 30 * 60_000, (g.return_at ? +new Date(g.return_at) : +new Date(g.starts_at) + 3 * 3600_000) + 60 * 60_000] : null;
  const activeTrips = w.groupTrips.filter((g) => g.status !== "cancelled" && g.status !== "done");
  for (const g of activeTrips) {
    if (g.starts_at && +new Date(g.starts_at) < now - 12 * 3600_000) continue;
    const label = `${g.title}${g.starts_at ? ` · ${fmtDateTime(g.starts_at)}` : ""}`;
    const href = `/vehicles/trips/${g.id}`;
    if (!g.incharge_ids.length && !g.other_incharges.length) out.push({ level: "warning", title: `No in-charge: ${g.title}`, detail: label, href });
    const have = g.vehicle_ids.filter((id) => w.byId.vehicle.has(id)).length;
    if (g.buses_needed && have < g.buses_needed)
      out.push({ level: "info", title: `${have} of ${g.buses_needed} buses added: ${g.title}`, detail: "Add the bus numbers and drivers when they are confirmed", href });
    const win = tripWindow(g);
    if (!win) continue;
    for (const t of windows) {
      if (t.t.vehicle_id && g.vehicle_ids.includes(t.t.vehicle_id) && overlap(win, t.win))
        out.push({
          level: "critical",
          title: `Vehicle ${carLabel(w.byId.vehicle.get(t.t.vehicle_id))} double-booked`,
          detail: `${g.title} overlaps the trip for ${name(t.t.dignitary_id)} (${fmtDateTime(t.t.dispatch_at ?? t.t.pickup_at)})`,
          href,
        });
    }
  }
  for (let i = 0; i < activeTrips.length; i++) {
    for (let j = i + 1; j < activeTrips.length; j++) {
      const a = activeTrips[i], b = activeTrips[j];
      const wa = tripWindow(a), wb = tripWindow(b);
      const shared = a.vehicle_ids.filter((v) => b.vehicle_ids.includes(v));
      if (wa && wb && shared.length && overlap(wa, wb))
        out.push({
          level: "critical",
          title: `Vehicle ${carLabel(w.byId.vehicle.get(shared[0]))} double-booked`,
          detail: `${a.title} overlaps ${b.title}`,
          href: `/vehicles/trips/${b.id}`,
        });
    }
  }

  const order = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
