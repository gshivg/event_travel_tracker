import type { World } from "./data";
import { personName } from "./people";
import { directionsHref } from "./phone";
import { fmtDateTime, fmtTime } from "./time";
import { tripTimes } from "./schedule";
import type { Transfer } from "./types";
import { carLabel } from "./vendors";

/** Ready-to-send WhatsApp message for the driver. */
export function driverMessage(t: Transfer, w: World) {
  const d = w.byId.dignitary.get(t.dignitary_id);
  const from = t.from_place_id ? w.byId.place.get(t.from_place_id) : null;
  const to = t.to_place_id ? w.byId.place.get(t.to_place_id) : null;
  const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
  const f = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
  const esc = t.escort_id ? w.byId.profile.get(t.escort_id) : null;
  const tt = tripTimes(t, w.settings);
  const landing = f?.direction === "arrival" ? f.estimated_arr ?? f.scheduled_arr : null;
  const lines = [
    `*${w.settings.event_name} – ${t.kind === "pickup" ? "Airport pickup" : t.kind === "drop" ? "Airport drop" : "Trip"}*`,
    `Guest: ${d?.full_name ?? ""}${d?.designation ? ` (${d.designation})` : ""}`,
    w.guestPhone.get(t.dignitary_id) ? `Guest phone: ${w.guestPhone.get(t.dignitary_id)}` : null,
    f ? `Flight: ${f.flight_number}${f.terminal ? `, Terminal ${f.terminal}` : ""}${landing ? `, lands ${fmtTime(landing)}` : ""}` : null,
    `From: ${from?.name ?? ""}`,
    `To: ${to?.name ?? ""}`,
    t.show_pickup ? `Pickup: ${fmtDateTime(tt.pickup)}` : null,
    t.show_drop && tt.drop ? `Drop: ${fmtDateTime(tt.drop)}` : null,
    t.show_dispatch ? `Leave by: ${fmtDateTime(tt.dispatch)}` : null,
    v ? `Vehicle: ${carLabel(v)}` : null,
    esc ? `Escort: ${personName(esc)}${esc.phone ? ` ${esc.phone}` : ""}` : null,
    t.notes ? `Note: ${t.notes}` : null,
    directionsHref(from, to) ? `Route: ${directionsHref(from, to)}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}
