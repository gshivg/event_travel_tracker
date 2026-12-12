import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { World } from "@/lib/data";
import { personName } from "@/lib/data";
import { fmtDateTime, fmtDuration, fmtTime, relative, nowMs } from "@/lib/time";
import { LABELS, type Transfer } from "@/lib/types";
import { directionsHref } from "@/lib/phone";
import { Contact } from "./contact";
import { ActionButton, QuickSelect } from "./forms";
import { opts } from "./status";
import { Badge, cx } from "./ui";
import { fixTransferForFlight, setTransferStatus, swapTransferRoute } from "@/app/(app)/transfers/actions";
import { transferLooksReversed } from "@/lib/route-check";
import { driverMessage } from "@/lib/messages";
import { kindForFlight, tripTimes } from "@/lib/schedule";
import { carLabel, tripVendor } from "@/lib/vendors";

export function TransferCard({ t, world, canEdit, showDate = true }: { t: Transfer; world: World; canEdit: boolean; showDate?: boolean }) {
  const d = world.byId.dignitary.get(t.dignitary_id);
  const from = t.from_place_id ? world.byId.place.get(t.from_place_id) : null;
  const to = t.to_place_id ? world.byId.place.get(t.to_place_id) : null;
  const v = t.vehicle_id ? world.byId.vehicle.get(t.vehicle_id) : null;
  const esc = t.escort_id ? world.byId.profile.get(t.escort_id) : null;
  const vendor = tripVendor(t, world);
  const f = t.flight_id ? world.byId.flight.get(t.flight_id) : null;
  const now = nowMs();
  const times = tripTimes(t, world.settings);
  const overdue = t.status === "planned" && times.main && +new Date(times.main) < now;
  const soon = t.status === "planned" && times.main && +new Date(times.main) - now < 60 * 60_000 && !overdue;
  const fmt = showDate ? fmtDateTime : fmtTime;
  const dir = directionsHref(from, to);
  const wrongKind = f && t.kind !== "local" && t.kind !== kindForFlight(f);
  const reversed = !wrongKind && transferLooksReversed(t.kind, from, to);

  return (
    <div className={cx("space-y-3 px-4 py-3", overdue && "bg-red-500/5")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/transfers/${t.id}`} className="font-medium hover:underline">
            {d?.full_name ?? "Guest"}
          </Link>
          {world.guestPhone.get(t.dignitary_id) && (
            <a href={`tel:${world.guestPhone.get(t.dignitary_id)}`} className="ml-2 text-xs tabular-nums text-muted hover:underline">
              {world.guestPhone.get(t.dignitary_id)}
            </a>
          )}
          <span className="ml-2 text-xs text-muted">{LABELS.transferKind[t.kind]}</span>
          {f && (
            <span className="ml-2 text-xs text-muted">
              · {f.flight_number}
              {f.direction === "arrival" && (f.estimated_arr ?? f.scheduled_arr) ? ` lands ${fmtTime(f.estimated_arr ?? f.scheduled_arr)}` : ""}
              {f.direction === "departure" && (f.estimated_dep ?? f.scheduled_dep) ? ` departs ${fmtTime(f.estimated_dep ?? f.scheduled_dep)}` : ""}
              {f.live_status ? ` (${f.live_status})` : ""}
            </span>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-sm text-muted">
            {from?.name ?? "?"} <ArrowRight size={12} /> {to?.name ?? "?"}
            {t.travel_min != null && <span>· {fmtDuration(t.travel_min)} drive{t.distance_km ? `, ${t.distance_km} km` : ""}</span>}
            {dir && (
              <a href={dir} target="_blank" rel="noreferrer" className="underline">
                map
              </a>
            )}
          </div>
          {wrongKind && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-warn">
              <span>
                Saved as a {t.kind}, but {f.flight_number} is {f.direction === "arrival" ? "an arrival" : "a departure"}, so the times are wrong.
              </span>
              {canEdit && <ActionButton action={fixTransferForFlight.bind(null, t.id)}>Fix and recalculate</ActionButton>}
            </div>
          )}
          {reversed && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-warn">
              <span>
                Route looks backwards: a {t.kind === "pickup" ? "pickup should go from the airport / station to where they stay" : "drop should end at the airport / station"}.
              </span>
              {canEdit && <ActionButton action={swapTransferRoute.bind(null, t.id)}>Swap From and To</ActionButton>}
            </div>
          )}
        </div>
        {canEdit ? (
          <QuickSelect action={setTransferStatus.bind(null, t.id)} name="status" value={t.status} options={opts(LABELS.transferStatus)} />
        ) : (
          <Badge>{LABELS.transferStatus[t.status]}</Badge>
        )}
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
        {t.show_pickup && (
          <div>
            <span className="text-muted">Pickup </span>
            <span className={cx("font-medium tabular-nums", !t.show_dispatch && overdue && "text-danger", !t.show_dispatch && soon && "text-warn")}>{fmt(times.pickup)}</span>
            {!t.show_dispatch && times.pickup && t.status === "planned" && <span className="ml-1 text-xs text-muted">({relative(times.pickup, now)})</span>}
          </div>
        )}
        {t.show_drop && (
          <div>
            <span className="text-muted">Drop </span>
            <span className="font-medium tabular-nums">{times.drop ? fmt(times.drop) : "—"}</span>
          </div>
        )}
        {t.show_dispatch && (
          <div>
            <span className="text-muted">Driver leaves </span>
            <span className={cx("font-medium tabular-nums", overdue && "text-danger", soon && "text-warn")}>{fmt(times.dispatch)}</span>
            {times.dispatch && t.status === "planned" && <span className="ml-1 text-xs text-muted">({relative(times.dispatch, now)})</span>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {v ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge>{carLabel(v)}</Badge>
            <Contact phone={v.driver_phone} name={v.driver_name} message={driverMessage(t, world)} />
          </div>
        ) : (
          <span className={cx("text-sm", vendor ? "text-warn" : "text-danger")}>{vendor ? `Car and driver awaited from ${vendor.name}` : "No vehicle assigned"}</span>
        )}
        {vendor && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Vendor:</span>
            <Link href={`/transfers/vendors/${vendor.id}`} className="hover:underline">
              {vendor.name}
            </Link>
            <Contact phone={vendor.phone} name={vendor.contact_name} />
          </div>
        )}
        {esc && (
          <div className="text-sm">
            <span className="text-muted">Escort: </span>
            <Contact phone={esc.phone} name={personName(esc)} />
          </div>
        )}
      </div>
    </div>
  );
}
