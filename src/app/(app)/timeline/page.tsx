import Link from "next/link";
import { BedDouble, Bus, Car, PartyPopper, Plane, PlaneLanding, PlaneTakeoff } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { eventMeet } from "@/lib/events";
import { flightTime, tripTimes } from "@/lib/schedule";
import { fmtLongDate, fmtTime, istDayKey, nowMs } from "@/lib/time";
import { Card, Empty, PageHeader, cx } from "@/components/ui";
import { AutoRefresh, PrintButton } from "@/components/misc";
import { carLabel } from "@/lib/vendors";

type Ev = { at: string; icon: typeof Car; title: string; detail: string; href: string; tone?: "danger" | "warn" | "muted" };

export default async function TimelinePage({ searchParams }: PageProps<"/timeline">) {
  await requireMember();
  const world = await loadWorld();
  const name = (id: string) => world.byId.dignitary.get(id)?.full_name ?? "Guest";
  const place = (id: string | null) => (id ? world.byId.place.get(id)?.name ?? "?" : "?");
  const events: Ev[] = [];

  for (const f of world.flights) {
    const at = flightTime(f, f.direction === "arrival" ? "arr" : "dep");
    if (!at) continue;
    events.push({
      at,
      icon: f.direction === "arrival" ? PlaneLanding : PlaneTakeoff,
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
      events.push({
        at: t.dispatch_at,
        icon: Car,
        title: `Dispatch ${car}`,
        detail: `for ${name(t.dignitary_id)}: ${place(t.from_place_id)} → ${place(t.to_place_id)}`,
        href: `/transfers/${t.id}`,
        tone: !v ? "danger" : t.status === "planned" && +new Date(t.dispatch_at) < nowMs() ? "danger" : undefined,
      });
    if (t.show_drop && tt.drop)
      events.push({
        at: tt.drop,
        icon: Car,
        title: `Drop: ${name(t.dignitary_id)} reaches ${place(t.to_place_id)}`,
        detail: car,
        href: `/transfers/${t.id}`,
        tone: "muted",
      });
    if (t.show_pickup && t.pickup_at)
      events.push({
        at: t.pickup_at,
        icon: Car,
        title: `Pickup: ${name(t.dignitary_id)} gets into the car`,
        detail: `${place(t.from_place_id)} → ${place(t.to_place_id)} · ${car}${t.escort_id ? ` · escort ${personName(world.byId.profile.get(t.escort_id))}` : ""}`,
        href: `/transfers/${t.id}`,
      });
  }
  for (const s of world.stays) {
    if (s.status === "cancelled") continue;
    const where = `${place(s.place_id)}${s.room_number ? `, room ${s.room_number}` : ""}`;
    if (s.check_in) events.push({ at: s.check_in, icon: BedDouble, title: `${name(s.dignitary_id)} checks in`, detail: where, href: `/stays/${s.id}`, tone: "muted" });
    if (s.check_out) events.push({ at: s.check_out, icon: BedDouble, title: `${name(s.dignitary_id)} checks out`, detail: where, href: `/stays/${s.id}`, tone: "muted" });
  }
  for (const g of world.groupTrips) {
    if (g.status === "cancelled") continue;
    const route = `${place(g.from_place_id)} → ${place(g.to_place_id)}`;
    const leads = [...g.incharge_ids.map((id) => personName(world.byId.profile.get(id))), ...g.other_incharges.map((p) => p.name)];
    const buses = g.buses_needed ? `${g.vehicle_ids.length}/${g.buses_needed} buses` : `${g.vehicle_ids.length} buses`;
    const detail = `${route} · ${buses}${leads.length ? ` · in-charge ${leads.join(", ")}` : " · no in-charge"}`;
    const href = `/vehicles#trip-${g.id}`;
    if (g.starts_at) events.push({ at: g.starts_at, icon: Bus, title: `${g.title}: buses leave`, detail, href, tone: leads.length ? undefined : "warn" });
    if (g.return_at) events.push({ at: g.return_at, icon: Bus, title: `${g.title}: return`, detail: `${place(g.to_place_id)} → ${place(g.from_place_id)}`, href, tone: "muted" });
  }
  for (const e of world.events) {
    const meet = eventMeet(e, world.groupTrips);
    const at = e.starts_at ?? meet.at;
    if (!at) continue;
    const venue = e.place_id ? place(e.place_id) : null;
    const gather = meet.at && meet.at !== at ? `guests meet ${meet.placeId ? `at ${place(meet.placeId)} ` : ""}${fmtTime(meet.at)}` : null;
    events.push({ at, icon: PartyPopper, title: e.title, detail: [venue, gather].filter(Boolean).join(" · "), href: `/events`, tone: undefined });
  }
  events.sort((a, b) => +new Date(a.at) - +new Date(b.at));

  const days = [...new Set(events.map((e) => istDayKey(e.at)))];
  const sp = await searchParams;
  const todayKey = istDayKey(new Date());
  const day = (sp.day as string) ?? (days.includes(todayKey) ? todayKey : days.find((d) => d > todayKey) ?? days[0]);
  const list = events.filter((e) => istDayKey(e.at) === day);
  const now = nowMs();
  const nextIdx = list.findIndex((e) => +new Date(e.at) >= now);

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Timeline" sub="Every flight, car and check-in by the hour (IST)." actions={<PrintButton />} />
      <div className="no-print mb-4 flex gap-1 overflow-x-auto pb-1">
        {days.map((d) => (
          <Link
            key={d}
            href={`/timeline?day=${d}`}
            className={cx("shrink-0 rounded-md px-3 py-1.5 text-sm", d === day ? "bg-fg text-bg" : "text-muted hover:bg-subtle", d === todayKey && d !== day && "font-medium text-fg")}
          >
            {fmtLongDate(`${d}T12:00:00+05:30`).split(",").slice(0, 2).join(",")}
          </Link>
        ))}
      </div>
      <h2 className="mb-3 hidden text-lg font-semibold print:block">{day && fmtLongDate(`${day}T12:00:00+05:30`)}</h2>
      <Card className="print-plain">
        {list.length === 0 ? (
          <Empty>
            <Plane className="mx-auto mb-2 text-muted" size={20} />
            Nothing scheduled.
          </Empty>
        ) : (
          <ol className="relative">
            {list.map((e, i) => (
              <li key={i} className={cx("flex gap-3 px-4 py-2.5", i > 0 && "border-t border-border", i === nextIdx && day === todayKey && "bg-accent/5")}>
                <div className={cx("w-12 shrink-0 pt-0.5 text-sm font-medium tabular-nums", +new Date(e.at) < now && "text-muted")}>{fmtTime(e.at)}</div>
                <e.icon size={16} className={cx("mt-1 shrink-0", e.tone === "danger" ? "text-danger" : e.tone === "warn" ? "text-warn" : "text-muted")} />
                <Link href={e.href} className="min-w-0 flex-1 hover:underline">
                  <div className={cx("text-sm", e.tone === "danger" && "text-danger", e.tone === "muted" ? "text-muted" : "font-medium")}>{e.title}</div>
                  <div className="text-xs text-muted">{e.detail}</div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
