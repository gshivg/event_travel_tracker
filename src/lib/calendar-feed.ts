import { DEFAULT_SETTINGS, tripTimes } from "./schedule";
import { fmtDateTime } from "./time";
import type { GroupTrip, Settings, Transfer } from "./types";
import type { IcsEvent } from "./ics";

export interface Feed {
  person: string;
  settings: Partial<Settings> | null;
  tasks: { id: string; title: string; description: string | null; due_at: string; priority: string }[];
  trips: (Transfer & { guest: string; from_name: string | null; to_name: string | null; vehicle: string | null; driver: string | null; driver_phone: string | null; flight: string | null })[];
  group_trips: (GroupTrip & { from_name: string | null; to_name: string | null })[];
  reminders: { id: string; title: string; notes: string | null; remind_at: string }[];
}

const kindLabel = { pickup: "Airport pickup", drop: "Airport drop", local: "Trip" } as const;

/** Turn one person's duty sheet into calendar events. */
export function feedEvents(feed: Feed, site: string): IcsEvent[] {
  const s: Settings = { ...DEFAULT_SETTINGS, ...(feed.settings ?? {}) };
  const events: IcsEvent[] = [];

  for (const t of feed.tasks) {
    events.push({
      uid: `task-${t.id}`,
      start: t.due_at,
      summary: `Task: ${t.title}`,
      description: [t.priority === "urgent" || t.priority === "high" ? `Priority: ${t.priority}` : null, t.description].filter(Boolean).join("\n"),
      url: `${site}/tasks/${t.id}`,
      alarmMin: 30,
    });
  }

  for (const t of feed.trips) {
    const tt = tripTimes(t, s);
    const start = (t.show_dispatch ? tt.dispatch : null) ?? tt.pickup ?? tt.dispatch;
    if (!start) continue;
    const times = [
      t.show_dispatch && tt.dispatch && `Driver leaves: ${fmtDateTime(tt.dispatch)}`,
      t.show_pickup && tt.pickup && `Pickup: ${fmtDateTime(tt.pickup)}`,
      t.show_drop && tt.drop && `Drop: ${fmtDateTime(tt.drop)}`,
    ];
    events.push({
      uid: `trip-${t.id}`,
      start,
      end: tt.drop,
      summary: `Escort: ${t.guest} · ${kindLabel[t.kind]}`,
      location: t.from_name,
      description: [
        `${t.from_name ?? "?"} → ${t.to_name ?? "?"}`,
        t.flight ? `Flight ${t.flight}` : null,
        ...times,
        t.vehicle ? `Car: ${t.vehicle}${t.driver ? `, ${t.driver}` : ""}${t.driver_phone ? ` ${t.driver_phone}` : ""}` : "Car: not assigned yet",
        t.notes,
      ]
        .filter(Boolean)
        .join("\n"),
      url: `${site}/transfers/${t.id}`,
      alarmMin: 45,
    });
  }

  for (const g of feed.group_trips) {
    if (!g.starts_at) continue;
    events.push({
      uid: `group-${g.id}`,
      start: g.starts_at,
      end: g.return_at ?? new Date(+new Date(g.starts_at) + 2 * 3600_000).toISOString(),
      summary: `In-charge: ${g.title}`,
      location: g.from_name,
      description: [
        `${g.from_name ?? "?"} → ${g.to_name ?? "?"}`,
        g.buses_needed ? `Buses: ${g.buses_needed} × ${g.seats_each ?? "?"}-seater` : null,
        g.return_at ? `Return: ${fmtDateTime(g.return_at)}` : null,
        g.passengers,
        g.notes,
      ]
        .filter(Boolean)
        .join("\n"),
      url: `${site}/vehicles#trip-${g.id}`,
      alarmMin: 60,
    });
  }

  for (const r of feed.reminders) {
    events.push({ uid: `reminder-${r.id}`, start: r.remind_at, summary: `⏰ ${r.title}`, description: r.notes, url: `${site}/reminders`, alarmMin: 0 });
  }
  return events;
}
