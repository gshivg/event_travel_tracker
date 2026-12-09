import type { World } from "./data";
import { busyWindow } from "./schedule";
import { fmtDateTime, fmtTime } from "./time";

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
          title: `Vehicle ${v?.reg_number ?? ""} double-booked`,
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

  for (const t of live) {
    const who = name(t.dignitary_id);
    // 4. No vehicle / driver
    if (!t.vehicle_id) {
      out.push({ level: "warning", title: `No vehicle assigned`, detail: `${who} · ${t.kind} ${fmtDateTime(t.pickup_at)}`, href: `/transfers/${t.id}` });
    } else {
      const v = w.byId.vehicle.get(t.vehicle_id);
      if (v && !v.driver_phone) out.push({ level: "info", title: `Driver phone missing for ${v.reg_number}`, detail: who, href: `/vehicles/${v.id}` });
    }
    // 5. Travel time unknown
    if (t.travel_min == null) {
      out.push({
        level: "info",
        title: "Travel time unknown",
        detail: `${who}: add map coordinates to both places so the dispatch time can be calculated`,
        href: `/transfers/${t.id}`,
      });
    }
    // 6. Driver should already have left
    if (t.status === "planned" && t.dispatch_at && +new Date(t.dispatch_at) < now) {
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

  const order = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
