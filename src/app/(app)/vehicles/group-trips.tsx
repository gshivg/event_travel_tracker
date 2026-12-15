import Link from "next/link";
import { Bus, Plus } from "lucide-react";
import { personName, type World } from "@/lib/data";
import { fmtDate, fmtTime, nowMs } from "@/lib/time";
import { LABELS, type GroupTrip } from "@/lib/types";
import { Badge, Card, CardHeader, Empty, LinkButton, cx } from "@/components/ui";
import { QuickSelect } from "@/components/forms";
import { Contact } from "@/components/contact";
import { opts } from "@/components/status";
import { setGroupTripStatus } from "./actions";
import { carLabel } from "@/lib/vendors";

const tone = { planned: "amber", confirmed: "green", done: "neutral", cancelled: "neutral" } as const;

/** "In-charges" area on the Vehicles page: group bus trips and who is responsible for each. */
export function GroupTrips({ world, manager }: { world: World; manager: boolean }) {
  const now = nowMs();
  const place = (id: string | null) => (id ? world.byId.place.get(id)?.name ?? "?" : null);
  const finished = (g: GroupTrip) => g.status === "done" || g.status === "cancelled" || (!!g.starts_at && +new Date(g.return_at ?? g.starts_at) < now - 6 * 3600_000);
  const trips = [...world.groupTrips].sort((a, b) => Number(finished(a)) - Number(finished(b)) || +new Date(a.starts_at ?? 0) - +new Date(b.starts_at ?? 0));

  return (
    <Card id="incharges" className="scroll-mt-20">
      <CardHeader
        title="In-charges"
        sub="Group trips (buses) and who is responsible for each"
        action={
          manager &&
          world.groupTripsReady && (
            <LinkButton href="/vehicles/trips/new" size="sm">
              <Plus size={14} /> Add
            </LinkButton>
          )
        }
      />
      {!world.groupTripsReady ? (
        <div className="p-4 text-sm text-muted">
          Needs a one-time database update: an admin runs <code>supabase/migrations/004_group_trips_reminders.sql</code> in Supabase → SQL Editor.
        </div>
      ) : trips.length === 0 ? (
        <Empty>Nothing yet. Add the banquet buses, the Ganga Aarti buses, and so on.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {trips.map((g) => {
            const from = place(g.from_place_id), to = place(g.to_place_id);
            const buses = g.vehicle_ids.map((id) => world.byId.vehicle.get(id)).filter((v) => !!v);
            const busVendor = g.vendor_id ? world.byId.vendor.get(g.vendor_id) : null;
            const team = g.incharge_ids.map((id) => world.byId.profile.get(id)).filter((p) => !!p);
            const noInCharge = team.length === 0 && g.other_incharges.length === 0;
            return (
              <li key={g.id} id={`trip-${g.id}`} className={cx("scroll-mt-20 space-y-2.5 px-4 py-4", finished(g) && "opacity-60")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 font-medium">
                      <Bus size={16} className="text-muted" />
                      {manager ? (
                        <Link href={`/vehicles/trips/${g.id}`} className="hover:underline">
                          {g.title}
                        </Link>
                      ) : (
                        g.title
                      )}
                    </div>
                    <div className="mt-0.5 text-sm text-muted">
                      {[
                        g.starts_at && `${fmtDate(g.starts_at)}, ${fmtTime(g.starts_at)}`,
                        (from || to) && `${from ?? "?"} → ${to ?? "?"}`,
                        g.return_at && `return ${fmtTime(g.return_at)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  {manager ? (
                    <QuickSelect action={setGroupTripStatus.bind(null, g.id)} name="status" value={g.status} options={opts(LABELS.groupTripStatus)} />
                  ) : (
                    <Badge tone={tone[g.status]}>{LABELS.groupTripStatus[g.status]}</Badge>
                  )}
                </div>

                <div className="text-sm">
                  <span className="text-muted">In-charge{team.length + g.other_incharges.length === 1 ? "" : "s"}: </span>
                  {noInCharge ? (
                    <span className="text-danger">none yet</span>
                  ) : (
                    <span className="inline-flex flex-wrap gap-x-5 gap-y-1 align-middle">
                      {team.map((p) => (
                        <Contact key={p.id} phone={p.phone} name={personName(p)} />
                      ))}
                      {g.other_incharges.map((p, i) => (
                        <Contact key={i} phone={p.phone} name={p.name} />
                      ))}
                    </span>
                  )}
                </div>

                <div className="text-sm">
                  <span className="text-muted">Buses: </span>
                  {g.buses_needed || g.seats_each ? (
                    <span>
                      {g.buses_needed ?? "?"} × {g.seats_each ? `${g.seats_each}-seater` : "bus"}
                      {g.buses_needed && g.seats_each ? <span className="text-muted"> ({g.buses_needed * g.seats_each} seats)</span> : null}
                    </span>
                  ) : null}
                  {g.buses_needed ? (
                    <Badge tone={buses.length >= g.buses_needed ? "green" : "amber"} className="ml-2">
                      {buses.length} of {g.buses_needed} added
                    </Badge>
                  ) : null}
                  {busVendor && (
                    <span className="ml-2">
                      <span className="text-muted">from </span>
                      <Link href={`/duty/vendor/${busVendor.id}`} className="underline">
                        {busVendor.name}
                      </Link>
                    </span>
                  )}
                  {buses.length > 0 && (
                    <ul className="mt-1.5 space-y-1">
                      {buses.map((v) => (
                        <li key={v.id} className="flex flex-wrap items-center gap-x-3">
                          <span className="font-medium tabular-nums">{carLabel(v)}</span>
                          <Contact phone={v.driver_phone} name={v.driver_name} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {(g.passengers || g.notes) && <p className="text-xs text-muted">{[g.passengers, g.notes].filter(Boolean).join(" · ")}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
