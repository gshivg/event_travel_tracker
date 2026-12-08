import type { World } from "./data";
import { personName } from "./data";
import { directionsHref } from "./phone";
import { fmtDateTime } from "./time";
import type { Transfer } from "./types";

/** Ready-to-send WhatsApp message for the driver. */
export function driverMessage(t: Transfer, w: World) {
  const d = w.byId.dignitary.get(t.dignitary_id);
  const from = t.from_place_id ? w.byId.place.get(t.from_place_id) : null;
  const to = t.to_place_id ? w.byId.place.get(t.to_place_id) : null;
  const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
  const f = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
  const esc = t.escort_id ? w.byId.profile.get(t.escort_id) : null;
  const lines = [
    `*${w.settings.event_name} – ${t.kind === "pickup" ? "Airport pickup" : t.kind === "drop" ? "Airport drop" : "Trip"}*`,
    `Guest: ${d?.full_name ?? ""}${d?.designation ? ` (${d.designation})` : ""}`,
    f ? `Flight: ${f.flight_number}${f.terminal ? `, Terminal ${f.terminal}` : ""}` : null,
    `From: ${from?.name ?? ""}`,
    `To: ${to?.name ?? ""}`,
    `Leave by: ${fmtDateTime(t.dispatch_at)}`,
    t.kind === "pickup" ? `Be at airport by: ${fmtDateTime(t.reach_by)}` : `Guest pickup: ${fmtDateTime(t.pickup_at)}`,
    v ? `Vehicle: ${v.reg_number}` : null,
    esc ? `Escort: ${personName(esc)}${esc.phone ? ` ${esc.phone}` : ""}` : null,
    t.notes ? `Note: ${t.notes}` : null,
    directionsHref(from, to) ? `Route: ${directionsHref(from, to)}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}
