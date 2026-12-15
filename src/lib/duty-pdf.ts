import "server-only";
import type { World } from "./data";
import { noLogin, personName } from "./people";
import { PdfReport } from "./pdf";
import { tripTimes } from "./schedule";
import { timelineItems } from "./timeline";
import { fmtDate, fmtDateTime, fmtLongDate, fmtTime, istDayKey } from "./time";
import { busesMissing, carLabel, tripVendor, vendorBuses, vendorBusTrips, vendorLine, vendorTrips } from "./vendors";
import { LABELS, type CabVendor, type DignitaryContact, type GroupTrip, type Profile, type Transfer } from "./types";

// Landscape A4 PDFs for duty sheets (driver, volunteer, cab vendor), the day timeline and the master sheet.
// Downloaded directly by /api/duty/[kind]/[id], no print dialog.

const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");
const lines = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join("\n");
const withPhone = (p?: Profile | null) => (p ? join(personName(p), p.phone) : "");
const OUTSIDE = "Contains guest phone numbers. Please keep private.";
const ALL_IST = "All times are IST.";

export const byTripTime = (a: Transfer, b: Transfer) => +new Date(a.pickup_at ?? a.dispatch_at ?? 0) - +new Date(b.pickup_at ?? b.dispatch_at ?? 0);

/** Trips as a table. `who`: whose sheet it is, which decides the last columns. */
function tripTable(pdf: PdfReport, w: World, trips: Transfer[], who: "driver" | "escort" | "vendor") {
  const place = (id: string | null) => (id ? w.byId.place.get(id)?.name ?? "" : "");
  const leave = trips.some((t) => t.show_dispatch);
  const head = [
    "Date",
    "Pickup",
    "Drop",
    ...(leave ? ["Leave by"] : []),
    "Guest",
    "Route",
    ...(who === "driver" ? [] : [who === "vendor" ? "Assigned car and driver" : "Car and driver"]),
    ...(who === "escort" ? [] : ["Escort"]),
  ];
  const rows = trips.map((t) => {
    const tt = tripTimes(t, w.settings);
    const d = w.byId.dignitary.get(t.dignitary_id);
    const f = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
    const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
    const vendor = tripVendor(t, w);
    const flight = f
      ? join(
          `${f.flight_number}${f.terminal ? ` T${f.terminal}` : ""}`,
          f.seat && `seat ${f.seat}`,
          f.direction === "arrival" ? `lands ${fmtTime(f.estimated_arr ?? f.scheduled_arr)}` : `departs ${fmtTime(f.estimated_dep ?? f.scheduled_dep)}`,
        )
      : "";
    // The car's number and type, the driver; on the vendor's own sheet a missing car is flagged in red.
    const car = v
      ? lines(join(carLabel(v), v.reg_number && v.vehicle_type, !!v.capacity && `${v.capacity} seats`), join(v.driver_name && `Driver: ${v.driver_name}`, v.driver_phone), who === "escort" && vendor && `Vendor: ${vendorLine(vendor)}`)
      : who === "vendor"
        ? "NO CAR ASSIGNED"
        : vendor
          ? lines("CAR AWAITED", `Vendor: ${vendorLine(vendor)}`)
          : "NOT ASSIGNED";
    return [
      fmtDate(tt.main),
      t.show_pickup && tt.pickup ? fmtTime(tt.pickup) : "",
      t.show_drop && tt.drop ? fmtTime(tt.drop) : "",
      ...(leave ? [t.show_dispatch && tt.dispatch ? fmtTime(tt.dispatch) : ""] : []),
      lines(d?.full_name, w.guestPhone.get(t.dignitary_id), flight, t.notes && `Note: ${t.notes}`),
      lines(`${place(t.from_place_id)} -> ${place(t.to_place_id)}`, LABELS.transferKind[t.kind]),
      ...(who === "driver" ? [] : [car]),
      ...(who === "escort" ? [] : [t.escort_id ? withPhone(w.byId.profile.get(t.escort_id)) : ""]),
    ];
  });
  const widths: Record<number, number> = { 0: 58, 1: 44, 2: 44 };
  if (leave) widths[3] = 48;
  pdf.table(head, rows, widths);
}

function groupTable(pdf: PdfReport, w: World, trips: GroupTrip[]) {
  const place = (id: string | null) => (id ? w.byId.place.get(id)?.name ?? "" : "");
  const sorted = [...trips].sort((a, b) => +new Date(a.starts_at ?? 0) - +new Date(b.starts_at ?? 0));
  pdf.table(
    ["What", "Leaves", "Return", "From -> To", "Buses", "In-charge", "Notes"],
    sorted.map((g) => [
      g.title,
      g.starts_at ? fmtDateTime(g.starts_at) : "",
      g.return_at ? fmtDateTime(g.return_at) : "",
      `${place(g.from_place_id)} -> ${place(g.to_place_id)}`,
      g.vehicle_ids
        .map((id) => w.byId.vehicle.get(id))
        .filter((v) => !!v)
        .map((v) => join(carLabel(v), v.driver_name, v.driver_phone))
        .join("\n"),
      [...g.incharge_ids.map((id) => withPhone(w.byId.profile.get(id))), ...g.other_incharges.map((p) => join(p.name, p.phone))].filter(Boolean).join("\n"),
      lines(g.passengers, g.notes),
    ]),
    { 0: 110, 1: 80, 2: 80 },
  );
}

const live = (g: GroupTrip) => g.status !== "cancelled";

/** Bus trips on a vendor's sheet: their buses on each trip, or NO BUS ASSIGNED (red) when they still owe buses. */
function busTable(pdf: PdfReport, w: World, trips: GroupTrip[], c: CabVendor) {
  const place = (id: string | null) => (id ? w.byId.place.get(id)?.name ?? "" : "");
  pdf.table(
    ["What", "Leaves", "Return", "From -> To", "Buses needed", "Assigned buses and drivers", "In-charge"],
    trips.map((g) => {
      const mine = vendorBuses(g, c, w);
      const missing = g.vendor_id === c.id ? busesMissing(g, w) : 0;
      const assigned = mine.length
        ? lines(
            ...mine.map((v) => join(join(carLabel(v), v.reg_number && v.vehicle_type, !!v.capacity && `${v.capacity} seats`), join(v.driver_name && `Driver: ${v.driver_name}`, v.driver_phone))),
            missing > 0 && `${missing} MORE NEEDED`,
          )
        : "NO BUS ASSIGNED";
      return [
        lines(g.title, LABELS.groupTripStatus[g.status], g.passengers),
        g.starts_at ? fmtDateTime(g.starts_at) : "",
        g.return_at ? fmtDateTime(g.return_at) : "",
        `${place(g.from_place_id)} -> ${place(g.to_place_id)}`,
        join(g.buses_needed ? `${g.buses_needed}` : "", !!g.seats_each && `${g.seats_each} seats each`),
        assigned,
        [...g.incharge_ids.map((id) => withPhone(w.byId.profile.get(id))), ...g.other_incharges.map((p) => join(p.name, p.phone))].filter(Boolean).join("\n"),
      ];
    }),
    { 1: 78, 2: 78, 4: 70 },
  );
}

export function driverDutyPdf(w: World, vehicleId: string): PdfReport | null {
  const v = w.byId.vehicle.get(vehicleId);
  if (!v) return null;
  const trips = w.transfers.filter((t) => t.vehicle_id === v.id && t.status !== "cancelled").sort(byTripTime);
  const groups = w.groupTrips.filter((g) => live(g) && g.vehicle_ids.includes(v.id));
  const vendor = v.vendor_id ? w.byId.vendor.get(v.vendor_id) : null;
  const pdf = new PdfReport(
    w.settings.event_name,
    `Driver duty sheet: ${join(v.driver_name, carLabel(v))}`,
    join(v.driver_phone, v.vehicle_type, vendor?.name ?? v.vendor),
    OUTSIDE,
  );
  pdf.heading(`Trips (${trips.length})`);
  tripTable(pdf, w, trips, "driver");
  if (groups.length) {
    pdf.heading("Group trips (bus)");
    groupTable(pdf, w, groups);
  }
  pdf.note(`${ALL_IST} Please leave at the "Leave by" time and call the guest or the escort if anything changes.`);
  return pdf;
}

export function vendorDutyPdf(w: World, vendorId: string): PdfReport | null {
  const c = w.byId.vendor.get(vendorId);
  if (!c) return null;
  const trips = vendorTrips(c, w);
  const cars = w.vehicles.filter((v) => v.vendor_id === c.id && v.active);
  const buses = vendorBusTrips(c, w);
  const awaited = trips.filter((t) => !t.vehicle_id).length;
  const busGap = buses.filter((g) => g.vendor_id === c.id && busesMissing(g, w) > 0).length;
  const pdf = new PdfReport(
    w.settings.event_name,
    `Vendor duty sheet: ${c.name}`,
    join(
      c.contact_name,
      [c.phone, c.alt_phone].filter(Boolean).join(" / "),
      `${trips.length} car trip${trips.length === 1 ? "" : "s"}`,
      buses.length > 0 && `${buses.length} bus trip${buses.length === 1 ? "" : "s"}`,
      awaited > 0 && `${awaited} need a car`,
      busGap > 0 && `${busGap} need buses`,
    ),
    OUTSIDE,
  );
  if (trips.length || !buses.length) {
    pdf.heading(`Car trips (${trips.length})`);
    tripTable(pdf, w, trips, "vendor");
  }
  if (buses.length) {
    pdf.heading(`Bus trips (${buses.length})`);
    busTable(pdf, w, buses, c);
  }
  if (cars.length) {
    pdf.heading("Vehicles and drivers");
    pdf.table(
      ["Vehicle", "Type", "Seats", "Driver", "Driver phone", "Trips"],
      cars.map((v) => [
        carLabel(v),
        v.vehicle_type,
        v.capacity,
        v.driver_name,
        v.driver_phone,
        trips.filter((t) => t.vehicle_id === v.id).length + buses.filter((g) => g.vehicle_ids.includes(v.id)).length || "",
      ]),
    );
  }
  pdf.note(`${ALL_IST} Where it says NO CAR ASSIGNED or NO BUS ASSIGNED, please send the vehicle number, driver name and phone.`);
  return pdf;
}

export function volunteerDutyPdf(w: World, profileId: string, contacts: Map<string, DignitaryContact>): PdfReport | null {
  const p = w.byId.profile.get(profileId);
  if (!p) return null;
  const trips = w.transfers.filter((t) => t.escort_id === p.id && t.status !== "cancelled").sort(byTripTime);
  const groups = w.groupTrips.filter((g) => live(g) && g.incharge_ids.includes(p.id));
  const guests = w.dignitaries.filter((d) => d.liaison_id === p.id);
  const tasks = w.tasks.filter((t) => t.assignee_id === p.id && t.status !== "done");
  const pdf = new PdfReport(w.settings.event_name, `Duty sheet: ${personName(p)}`, join(p.phone, LABELS.role[p.role], !noLogin(p.email) && p.email));
  if (groups.length) {
    pdf.heading("Group trips you are in charge of");
    groupTable(pdf, w, groups);
  }
  pdf.heading(`Trips to escort (${trips.length})`);
  tripTable(pdf, w, trips, "escort");
  if (guests.length) {
    pdf.heading("Attendees you are liaison for");
    pdf.table(
      ["Attendee", "Phone", "Stay", "Diet / needs"],
      guests.map((g) => {
        const stay = w.stays.find((s) => s.dignitary_id === g.id && s.status !== "cancelled");
        const where = stay?.place_id ? w.byId.place.get(stay.place_id)?.name : null;
        return [
          lines(g.full_name, join(g.designation, g.organization)),
          contacts.get(g.id)?.phone ?? w.guestPhone.get(g.id),
          stay ? lines(join(where, stay.room_number && `room ${stay.room_number}`), stay.check_in && `${fmtDateTime(stay.check_in)} -> ${stay.check_out ? fmtDateTime(stay.check_out) : ""}`) : "",
          [g.diet, g.accessibility].filter(Boolean).join("; "),
        ];
      }),
    );
  }
  if (tasks.length) {
    pdf.heading(`Open tasks (${tasks.length})`);
    pdf.table(
      ["Task", "Due", "Priority", "Status"],
      tasks.map((t) => [lines(t.title, t.description), t.due_at ? fmtDateTime(t.due_at) : "", LABELS.taskPriority[t.priority], LABELS.taskStatus[t.status]]),
      { 1: 100, 2: 60, 3: 70 },
    );
  }
  pdf.note(ALL_IST);
  return pdf;
}

export function timelinePdf(w: World, day: string): PdfReport {
  const items = timelineItems(w).filter((e) => istDayKey(e.at) === day);
  const pdf = new PdfReport(w.settings.event_name, `Timeline: ${fmtLongDate(`${day}T12:00:00+05:30`)}`, `${items.length} items`);
  pdf.table(
    ["Time", "What", "Details"],
    items.map((e) => [fmtTime(e.at), e.title, e.detail]),
    { 0: 50, 1: 300 },
  );
  pdf.note(ALL_IST);
  return pdf;
}

export function masterSheetPdf(w: World): PdfReport {
  const pl = (id: string | null) => (id ? w.byId.place.get(id)?.name ?? "" : "");
  const pdf = new PdfReport(w.settings.event_name, "Attendee master sheet", `${w.dignitaries.length} attendees`);
  pdf.table(
    ["#", "Attendee", "Team arranges", "Arrival", "Stay", "Departure", "Cars", "Liaison", "Needs"],
    w.dignitaries.map((d, i) => {
      const fl = w.flights.filter((f) => f.dignitary_id === d.id);
      const stays = w.stays.filter((s) => s.dignitary_id === d.id && s.status !== "cancelled");
      const trips = w.transfers.filter((t) => t.dignitary_id === d.id && t.status !== "cancelled").sort(byTripTime);
      return [
        i + 1,
        lines(d.full_name, w.guestPhone.get(d.id), join(d.designation, d.organization), d.category),
        [d.manage_travel && "travel", d.manage_stay && "stay"].filter(Boolean).join(" + ") || "own",
        fl
          .filter((f) => f.direction === "arrival")
          .map((f) => join(f.flight_number, f.origin && `from ${f.origin}`, fmtDateTime(f.estimated_arr ?? f.scheduled_arr), pl(f.airport_id)))
          .join("\n"),
        stays.map((s) => join(pl(s.place_id) + (s.room_number ? `, ${s.room_number}` : ""), `${fmtDateTime(s.check_in)} -> ${fmtDateTime(s.check_out)}`)).join("\n"),
        fl
          .filter((f) => f.direction === "departure")
          .map((f) => join(f.flight_number, fmtDateTime(f.estimated_dep ?? f.scheduled_dep), pl(f.airport_id)))
          .join("\n"),
        trips
          .map((t) => {
            const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
            const tt = tripTimes(t, w.settings);
            const times = [t.show_pickup && `pickup ${fmtDateTime(tt.pickup)}`, t.show_drop && tt.drop && `drop ${fmtDateTime(tt.drop)}`].filter(Boolean).join(", ");
            return `${LABELS.transferKind[t.kind]}: ${times} · ${v ? join(carLabel(v), v.driver_name, v.driver_phone) : "no car"}`;
          })
          .join("\n"),
        d.liaison_id ? personName(w.byId.profile.get(d.liaison_id)) : "",
        [d.diet, d.accessibility, d.protocol_notes].filter(Boolean).join("; "),
      ];
    }),
    { 0: 20, 1: 110, 2: 50 },
  );
  return pdf;
}
