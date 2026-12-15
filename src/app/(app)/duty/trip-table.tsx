import type { World } from "@/lib/data";
import { personName } from "@/lib/data";
import { fmtDate, fmtTime } from "@/lib/time";
import { LABELS, type Transfer } from "@/lib/types";
import { tripTimes } from "@/lib/schedule";
import { carLabel, tripVendor, vendorLine } from "@/lib/vendors";

/** Plain, print-friendly list of trips. */
export function TripTable({ trips, world, show }: { trips: Transfer[]; world: World; show: "driver" | "escort" | "vendor" }) {
  if (!trips.length) return <p className="text-sm text-muted">No trips.</p>;
  const leaveCol = trips.some((t) => t.show_dispatch);
  return (
    <table className="w-full border-collapse text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-2 [&_td]:align-top [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted">
      <thead>
        <tr>
          <th>Date</th>
          <th>Pickup</th>
          <th>Drop</th>
          {leaveCol && <th>Leave by</th>}
          <th>Guest</th>
          <th>Route</th>
          {show !== "driver" && <th>{show === "vendor" ? "Assigned car / driver" : "Car / driver"}</th>}
          {show !== "escort" && <th>Escort</th>}
          <th className="print:hidden">Status</th>
        </tr>
      </thead>
      <tbody>
        {trips.map((t) => {
          const d = world.byId.dignitary.get(t.dignitary_id);
          const f = t.flight_id ? world.byId.flight.get(t.flight_id) : null;
          const v = t.vehicle_id ? world.byId.vehicle.get(t.vehicle_id) : null;
          const e = t.escort_id ? world.byId.profile.get(t.escort_id) : null;
          const vendor = tripVendor(t, world);
          const from = t.from_place_id ? world.byId.place.get(t.from_place_id) : null;
          const to = t.to_place_id ? world.byId.place.get(t.to_place_id) : null;
          const tt = tripTimes(t, world.settings);
          return (
            <tr key={t.id}>
              <td className="whitespace-nowrap">{fmtDate(tt.main)}</td>
              <td className="font-semibold tabular-nums">{t.show_pickup ? fmtTime(tt.pickup) : ""}</td>
              <td className="tabular-nums">{t.show_drop ? fmtTime(tt.drop) : ""}</td>
              {leaveCol && <td className="tabular-nums">{t.show_dispatch ? fmtTime(tt.dispatch) : ""}</td>}
              <td>
                <div className="font-medium">{d?.full_name}</div>
                {world.guestPhone.get(t.dignitary_id) && <div className="text-xs tabular-nums">{world.guestPhone.get(t.dignitary_id)}</div>}
                {f && (
                  <div className="text-xs text-muted">
                    {f.flight_number}
                    {f.terminal ? ` T${f.terminal}` : ""}{f.seat ? ` · seat ${f.seat}` : ""} · {f.direction === "arrival" ? `lands ${fmtTime(f.estimated_arr ?? f.scheduled_arr)}` : `departs ${fmtTime(f.estimated_dep ?? f.scheduled_dep)}`}
                  </div>
                )}
                {t.notes && <div className="text-xs text-muted">{t.notes}</div>}
              </td>
              <td>
                {from?.name} → {to?.name}
                <div className="text-xs text-muted">{LABELS.transferKind[t.kind]}</div>
              </td>
              {show !== "driver" && (
                <td>
                  {v ? (
                    <>
                      {carLabel(v)}
                      {v.reg_number && v.vehicle_type && <span className="text-muted"> · {v.vehicle_type}</span>}
                      <div className="text-xs">
                        {v.driver_name} <span className="tabular-nums">{v.driver_phone}</span>
                      </div>
                      {vendor && show === "escort" && <div className="text-xs text-muted">{vendorLine(vendor)}</div>}
                    </>
                  ) : show === "vendor" ? (
                    <span className="font-bold text-danger">NO CAR ASSIGNED</span>
                  ) : vendor ? (
                    <>
                      <span className="font-medium text-warn">car awaited</span>
                      {show === "escort" && <div className="text-xs text-muted">{vendorLine(vendor)}</div>}
                    </>
                  ) : (
                    "not assigned"
                  )}
                </td>
              )}
              {show !== "escort" && (
                <td>
                  {e ? (
                    <>
                      {personName(e)}
                      <div className="text-xs tabular-nums">{e.phone}</div>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              )}
              <td className="print:hidden">{LABELS.transferStatus[t.status]}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export const byTime = (a: Transfer, b: Transfer) => +new Date(a.pickup_at ?? a.dispatch_at ?? 0) - +new Date(b.pickup_at ?? b.dispatch_at ?? 0);
