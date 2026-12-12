import type { World } from "./data";
import { fmtDateTime, fmtTime } from "./time";
import { tripTimes } from "./schedule";
import { LABELS, type CabVendor, type Transfer, type Vehicle } from "./types";

type W = Pick<World, "byId" | "settings"> & Partial<Pick<World, "guestPhone">>;

/** How to name a car on screen: its number, or "Innova, number awaited" while the vendor hasn't sent one. */
export function carLabel(v: Pick<Vehicle, "reg_number" | "vehicle_type"> | null | undefined): string {
  if (!v) return "";
  return v.reg_number || `${v.vehicle_type || "Car"}, number awaited`;
}

/** The vendor a car belongs to (a vendor record, else the old free-text name). */
export function carVendorName(v: Vehicle | null | undefined, w: Pick<World, "byId">): string | null {
  if (!v) return null;
  return (v.vendor_id ? w.byId.vendor.get(v.vendor_id)?.name : null) ?? v.vendor ?? null;
}

/** The vendor a trip is booked with: set on the trip, else the vendor of its car. */
export function tripVendor(t: Transfer, w: Pick<World, "byId">): CabVendor | null {
  if (t.vendor_id) return w.byId.vendor.get(t.vendor_id) ?? null;
  const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
  return v?.vendor_id ? w.byId.vendor.get(v.vendor_id) ?? null : null;
}

/** "Agency · Contact person · phone" for tables and PDFs. */
export function vendorLine(c: CabVendor | null | undefined): string {
  if (!c) return "";
  return [c.name, c.contact_name, c.phone].filter(Boolean).join(" · ");
}

/** Trips booked with this vendor (on the trip itself or through one of its cars), not cancelled, in time order. */
export function vendorTrips(c: CabVendor, w: W & Pick<World, "transfers">): Transfer[] {
  return w.transfers
    .filter((t) => t.status !== "cancelled" && tripVendor(t, w)?.id === c.id)
    .sort((a, b) => (tripTimes(a, w.settings).main ?? "9").localeCompare(tripTimes(b, w.settings).main ?? "9"));
}

/** Ready-to-send WhatsApp message to the vendor: their upcoming trips, and which still need a car and driver. */
export function vendorMessage(c: CabVendor, w: W & Pick<World, "transfers">, now = Date.now()): string {
  const trips = vendorTrips(c, w).filter((t) => t.status === "planned" && +new Date(tripTimes(t, w.settings).main ?? now) >= now - 60 * 60_000);
  const lines = [`*${w.settings.event_name}: cab bookings with ${c.name}*`, ""];
  if (!trips.length) lines.push("No upcoming trips right now.");
  trips.forEach((t, i) => {
    const tt = tripTimes(t, w.settings);
    const d = w.byId.dignitary.get(t.dignitary_id);
    const f = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
    const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
    const place = (id: string | null) => (id ? w.byId.place.get(id)?.name ?? "" : "");
    const landing = f?.direction === "arrival" ? f.estimated_arr ?? f.scheduled_arr : null;
    lines.push(
      [
        `${i + 1}. ${fmtDateTime(tt.pickup ?? tt.dispatch)}: ${LABELS.transferKind[t.kind]}`,
        t.show_dispatch && tt.dispatch ? `   Car leaves by ${fmtTime(tt.dispatch)}` : null,
        `   ${place(t.from_place_id)} -> ${place(t.to_place_id)}`,
        `   Guest: ${[d?.full_name, w.guestPhone?.get(t.dignitary_id)].filter(Boolean).join(", ")}${f ? ` · ${f.flight_number}${landing ? ` lands ${fmtTime(landing)}` : ""}` : ""}`,
        v ? `   Car: ${[v.reg_number, v.driver_name, v.driver_phone].filter(Boolean).join(", ")}` : "   *Car and driver: please confirm*",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  });
  return lines.join("\n");
}
