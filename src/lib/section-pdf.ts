import "server-only";
import type { World } from "./data";
import { eventMeet, eventTime } from "./events";
import { noLogin, personName } from "./people";
import { PdfReport } from "./pdf";
import { tripTimes } from "./schedule";
import { ourAirportLabel } from "./airports";
import { carLabel, carVendorName, tripVendor, vendorLine, vendorTrips } from "./vendors";
import { fmtDate, fmtDateTime, fmtLongDate, fmtTime, istDayKey } from "./time";
import { LABELS, type Buggy, type BuggyRoute, type DignitaryContact, type Profile, type Transfer } from "./types";

/** The sections that have a PDF, with their file and report titles. */
export const PDF_SECTIONS = {
  attendees: "Attendees",
  stays: "Accommodation",
  flights: "Flights",
  transfers: "Road transfers",
  vehicles: "Vehicles and drivers",
  buggies: "E-buggies",
  events: "Events",
  tasks: "Tasks",
  places: "Places",
  team: "Team contacts",
} as const;
export type PdfSection = keyof typeof PDF_SECTIONS;

const when = (iso: string | null | undefined) => (iso ? fmtDateTime(iso) : "");
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");
const contactOf = (name: string | null | undefined, phone: string | null | undefined) => join(name, phone);

function helpers(w: World, contacts: Map<string, DignitaryContact>) {
  const guest = (id: string | null) => (id ? w.byId.dignitary.get(id)?.full_name ?? "" : "");
  const place = (id: string | null) => (id ? w.byId.place.get(id)?.name ?? "" : "");
  const person = (id: string | null) => (id ? personName(w.byId.profile.get(id)) : "");
  const personWithPhone = (p?: Profile | null) => (p ? contactOf(personName(p), p.phone) : "");
  const guestPhone = (id: string) => contacts.get(id)?.phone ?? "";
  return { guest, place, person, personWithPhone, guestPhone };
}

/** Group rows under their IST day, in date order. */
function byDay<T>(items: T[], at: (x: T) => string | null | undefined) {
  const days = new Map<string, { label: string; items: T[] }>();
  for (const x of items) {
    const iso = at(x);
    const key = iso ? istDayKey(iso) : "9999";
    if (!days.has(key)) days.set(key, { label: iso ? fmtLongDate(iso) : "No date yet", items: [] });
    days.get(key)!.items.push(x);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
}

function transferRows(w: World, list: Transfer[], h: ReturnType<typeof helpers>, { withDate = false, withVehicle = true } = {}) {
  const anyLeave = list.some((t) => t.show_dispatch);
  const head = [
    ...(withDate ? ["Date"] : []),
    "Pickup",
    "Drop",
    ...(anyLeave ? ["Driver leaves"] : []),
    "Guest",
    "Type",
    "Flight",
    "From -> To",
    ...(withVehicle ? ["Vehicle and driver"] : []),
    "Escort",
    "Status",
  ];
  const rows = list.map((t) => {
    const tt = tripTimes(t, w.settings);
    const f = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
    const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
    const vendor = tripVendor(t, w);
    const flight = f
      ? join(
          f.flight_number,
          f.direction === "arrival" ? `lands ${fmtTime(f.estimated_arr ?? f.scheduled_arr)}` : `departs ${fmtTime(f.estimated_dep ?? f.scheduled_dep)}`,
          f.terminal && `T${f.terminal}`,
          f.live_status,
        )
      : "";
    return [
      ...(withDate ? [fmtDate(tt.main)] : []),
      t.show_pickup ? fmtTime(tt.pickup) : "",
      t.show_drop && tt.drop ? fmtTime(tt.drop) : "",
      ...(anyLeave ? [t.show_dispatch ? fmtTime(tt.dispatch) : ""] : []),
      join(h.guest(t.dignitary_id), h.guestPhone(t.dignitary_id)),
      LABELS.transferKind[t.kind],
      flight,
      `${h.place(t.from_place_id)} -> ${h.place(t.to_place_id)}${t.notes ? `\nNote: ${t.notes}` : ""}`,
      ...(withVehicle ? [[v ? join(carLabel(v), v.driver_name, v.driver_phone) : vendor ? "CAR AWAITED" : "NOT ASSIGNED", vendor && `Vendor: ${vendorLine(vendor)}`].filter(Boolean).join("\n")] : []),
      t.escort_id ? h.personWithPhone(w.byId.profile.get(t.escort_id)) : "",
      LABELS.transferStatus[t.status],
    ];
  });
  return { head, rows };
}

function groupTripTable(pdf: PdfReport, w: World, h: ReturnType<typeof helpers>) {
  const trips = w.groupTrips.filter((g) => g.status !== "cancelled");
  pdf.heading("Group trips (buses)");
  pdf.table(
    ["What", "Leaves", "Return", "From -> To", "Buses", "In-charges", "Who travels / notes"],
    trips.map((g) => [
      join(g.title, LABELS.groupTripStatus[g.status]),
      when(g.starts_at),
      when(g.return_at),
      `${h.place(g.from_place_id)} -> ${h.place(g.to_place_id)}`,
      [
        `${g.vehicle_ids.length} of ${g.buses_needed ?? g.vehicle_ids.length} added${g.seats_each ? `, ${g.seats_each} seats each` : ""}`,
        g.vendor_id && `Vendor: ${vendorLine(w.byId.vendor.get(g.vendor_id))}`,
        ...g.vehicle_ids.map((id) => w.byId.vehicle.get(id)).filter(Boolean).map((v) => join(carLabel(v!), v!.driver_name, v!.driver_phone)),
      ]
        .filter(Boolean)
        .join("\n"),
      [...g.incharge_ids.map((id) => h.personWithPhone(w.byId.profile.get(id))), ...g.other_incharges.map((p) => contactOf(p.name, p.phone))].filter(Boolean).join("\n"),
      [g.passengers, g.notes].filter(Boolean).join("\n"),
    ]),
    { 0: 110, 1: 80, 2: 80 },
  );
}

/** Build one section's PDF from already-loaded data (row-level security has already filtered it). */
export function sectionPdf(
  section: PdfSection,
  w: World,
  contacts: Map<string, DignitaryContact>,
  buggyData: { buggies: Buggy[]; routes: BuggyRoute[] } = { buggies: [], routes: [] },
): PdfReport {
  const h = helpers(w, contacts);
  const event = w.settings.event_name;
  const title = PDF_SECTIONS[section];

  switch (section) {
    case "transfers": {
      const live = w.transfers.filter((t) => t.status !== "cancelled");
      const pdf = new PdfReport(event, title, `${live.length} trips`);
      for (const day of byDay(live, (t) => tripTimes(t, w.settings).main)) {
        day.items.sort((a, b) => (tripTimes(a, w.settings).main ?? "").localeCompare(tripTimes(b, w.settings).main ?? ""));
        pdf.heading(`${day.label} (${day.items.length})`);
        const { head, rows } = transferRows(w, day.items, h);
        pdf.table(head, rows, { 0: 40, 1: 40 });
      }
      if (!live.length) pdf.note("No road transfers yet.");
      if (w.groupTrips.length) groupTripTable(pdf, w, h);
      if (w.vendors.length) {
        pdf.heading("Cab vendors");
        pdf.table(
          ["Vendor", "Contact person", "Phone", "Other phone", "Email", "Trips", "Waiting for a car", "Notes"],
          w.vendors.map((c) => {
            const trips = vendorTrips(c, w);
            return [c.name, c.contact_name, c.phone, c.alt_phone, c.email, trips.length, trips.filter((t) => !t.vehicle_id && t.status === "planned").length || "", c.notes];
          }),
        );
      }
      return pdf;
    }

    case "stays": {
      const live = w.stays.filter((s) => s.status !== "cancelled");
      const pdf = new PdfReport(event, title, `${live.length} stays`);
      const places = new Map<string, typeof live>();
      for (const s of live) places.set(s.place_id ?? "", [...(places.get(s.place_id ?? "") ?? []), s]);
      for (const [pid, stays] of [...places.entries()].sort(([a], [b]) => h.place(a).localeCompare(h.place(b)))) {
        const p = w.byId.place.get(pid);
        pdf.heading(`${p?.name ?? "Place not set"} (${stays.length})`);
        if (p && (p.address || p.contact_phone)) pdf.note(join(p.address, p.contact_phone && `Desk: ${p.contact_phone}`));
        stays.sort((a, b) => (a.room_number ?? "").localeCompare(b.room_number ?? "", undefined, { numeric: true }) || h.guest(a.dignitary_id).localeCompare(h.guest(b.dignitary_id)));
        pdf.table(
          ["Room", "Guest", "Phone", "Check in", "Check out", "Status", "Sharing with", "Diet / access / notes"],
          stays.map((s) => {
            const d = w.byId.dignitary.get(s.dignitary_id);
            return [
              s.room_number,
              join(d?.full_name, d?.designation),
              h.guestPhone(s.dignitary_id),
              when(s.check_in),
              when(s.check_out),
              LABELS.stayStatus[s.status],
              s.sharing_with,
              [d?.diet, d?.accessibility, s.notes].filter(Boolean).join("\n"),
            ];
          }),
          { 0: 45 },
        );
      }
      const noRoom = w.dignitaries.filter((d) => d.manage_stay && !live.some((s) => s.dignitary_id === d.id));
      if (noRoom.length) {
        pdf.heading(`No room yet (${noRoom.length})`);
        pdf.table(["Guest", "Organisation", "Phone"], noRoom.map((d) => [join(d.full_name, d.designation), d.organization, h.guestPhone(d.id)]));
      }
      if (!live.length && !noRoom.length) pdf.note("No accommodation entered yet.");
      return pdf;
    }

    case "flights": {
      const pdf = new PdfReport(event, title, `${w.flights.length} flights`);
      for (const dir of ["arrival", "departure"] as const) {
        const list = w.flights
          .filter((f) => f.direction === dir)
          .map((f) => ({ f, at: dir === "arrival" ? f.estimated_arr ?? f.scheduled_arr : f.estimated_dep ?? f.scheduled_dep }))
          .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
        pdf.heading(`${dir === "arrival" ? "Arrivals" : "Departures"} (${list.length})`);
        pdf.table(
          [dir === "arrival" ? "Lands" : "Departs", "Guest", "Flight", "From -> To", "Airport", "PNR / seat", "Status", "Car"],
          list.map(({ f, at }) => {
            const scheduled = dir === "arrival" ? f.scheduled_arr : f.scheduled_dep;
            const car = w.transfers.find((t) => t.flight_id === f.id && t.status !== "cancelled");
            const v = car?.vehicle_id ? w.byId.vehicle.get(car.vehicle_id) : null;
            return [
              `${when(at)}${at !== scheduled && scheduled ? `\n(scheduled ${fmtTime(scheduled)})` : ""}`,
              join(h.guest(f.dignitary_id), h.guestPhone(f.dignitary_id)),
              join(f.flight_number, f.airline),
              `${f.origin ?? "?"} -> ${f.destination ?? "?"}`,
              ourAirportLabel(f, w.places),
              join(f.pnr, f.seat && `Seat ${f.seat}`),
              f.live_status,
              car
                ? join(`${dir === "arrival" ? "pickup" : "pickup at stay"} ${fmtTime(car.pickup_at)}`, v ? join(carLabel(v), v.driver_name, v.driver_phone) : "no vehicle yet")
                : "NO CAR ARRANGED",
            ];
          }),
          { 0: 85 },
        );
      }
      return pdf;
    }

    case "attendees": {
      const pdf = new PdfReport(event, title, `${w.dignitaries.length} people`);
      pdf.table(
        ["Name", "Organisation", "Phone / email", "Arrives", "Leaves", "Stay", "Diet / access / protocol", "Liaison / faculty"],
        w.dignitaries.map((d) => {
          const c = contacts.get(d.id);
          const arr = w.flights.find((f) => f.dignitary_id === d.id && f.direction === "arrival");
          const dep = w.flights.find((f) => f.dignitary_id === d.id && f.direction === "departure");
          const stay = w.stays.find((s) => s.dignitary_id === d.id && s.status !== "cancelled");
          return [
            join(d.full_name, d.category),
            join(d.designation, d.organization),
            [c?.phone, c?.email, c?.alt_contact_name && `PA: ${contactOf(c.alt_contact_name, c.alt_contact_phone)}`].filter(Boolean).join("\n"),
            arr ? join(arr.flight_number, when(arr.estimated_arr ?? arr.scheduled_arr)) : d.manage_travel ? "not entered" : "own travel",
            dep ? join(dep.flight_number, when(dep.estimated_dep ?? dep.scheduled_dep)) : "",
            stay ? join(h.place(stay.place_id), stay.room_number && `Room ${stay.room_number}`) : d.manage_stay ? "no room yet" : "own stay",
            [d.diet, d.accessibility, d.protocol_notes].filter(Boolean).join("\n"),
            [h.person(d.liaison_id), d.faculty_name || d.faculty_phone ? `Faculty: ${join(d.faculty_name, d.faculty_phone)}` : ""].filter(Boolean).join("\n"),
          ];
        }),
        { 0: 110 },
      );
      return pdf;
    }

    case "vehicles": {
      const pdf = new PdfReport(event, title, `${w.vehicles.filter((v) => v.active).length} active vehicles`);
      pdf.heading("Vehicles and drivers");
      pdf.table(
        ["Vehicle", "Type", "Seats", "Driver", "Phone", "Vendor", "Trips", "Notes"],
        w.vehicles.map((v) => [
          `${carLabel(v)}${v.active ? "" : " (inactive)"}`,
          v.vehicle_type,
          v.capacity,
          v.driver_name,
          v.driver_phone,
          carVendorName(v, w),
          w.transfers.filter((t) => t.vehicle_id === v.id && t.status !== "cancelled").length + w.groupTrips.filter((g) => g.status !== "cancelled" && g.vehicle_ids.includes(v.id)).length,
          v.notes,
        ]),
      );
      if (w.groupTrips.length) groupTripTable(pdf, w, h);
      for (const v of w.vehicles) {
        const trips = w.transfers
          .filter((t) => t.vehicle_id === v.id && t.status !== "cancelled")
          .sort((a, b) => (tripTimes(a, w.settings).main ?? "").localeCompare(tripTimes(b, w.settings).main ?? ""));
        if (!trips.length) continue;
        pdf.heading(`${carLabel(v)}: ${join(v.driver_name, v.driver_phone)} (${trips.length} trips)`);
        const { head, rows } = transferRows(w, trips, h, { withDate: true, withVehicle: false });
        pdf.table(head, rows, { 0: 55 });
      }
      return pdf;
    }

    case "buggies": {
      const { buggies, routes } = buggyData;
      const pdf = new PdfReport(event, title, `${buggies.length} buggies`);
      const incharge = w.settings.buggy_incharge_id ? w.byId.profile.get(w.settings.buggy_incharge_id) : null;
      if (incharge) pdf.note(`In-charge: ${h.personWithPhone(incharge)}`);
      const route = (id: string | null) => routes.find((r) => r.id === id);
      pdf.heading("Buggies and drivers");
      pdf.table(
        ["Buggy", "Driver", "Phone", "Seats", "Status", "Route", "Notes"],
        buggies.map((b) => [b.name, b.driver_name, b.driver_phone, b.seats, LABELS.buggyStatus[b.status], route(b.route_id)?.name, b.notes]),
      );
      pdf.heading("Routes");
      pdf.table(
        ["Route", "Stops", "Length", "Buggies", "Notes"],
        routes.map((r) => [
          r.name,
          r.stops.map((s) => h.place(s)).join(" -> "),
          r.km != null ? `${r.km.toFixed(1)} km` : "",
          buggies.filter((b) => b.route_id === r.id).map((b) => join(b.name, b.driver_name)).join("\n"),
          r.notes,
        ]),
        { 1: 300 },
      );
      return pdf;
    }

    case "tasks": {
      const open = w.tasks.filter((t) => t.status !== "done");
      const done = w.tasks.filter((t) => t.status === "done");
      const pdf = new PdfReport(event, title, `${open.length} open, ${done.length} done`);
      const rows = (list: typeof open) =>
        list.map((t) => [
          `${t.title}${t.description ? `\n${t.description.slice(0, 300)}` : ""}`,
          LABELS.taskCategory[t.category],
          LABELS.taskPriority[t.priority],
          LABELS.taskStatus[t.status],
          t.assignee_id ? h.personWithPhone(w.byId.profile.get(t.assignee_id)) : "Unassigned",
          when(t.due_at),
          h.guest(t.dignitary_id),
        ]);
      const head = ["Task", "Area", "Priority", "Status", "Assigned to", "Due", "Guest"];
      pdf.heading(`Open (${open.length})`);
      pdf.table(head, rows(open), { 0: 260 });
      if (done.length) {
        pdf.heading(`Done (${done.length})`);
        pdf.table(head, rows(done), { 0: 260 });
      }
      return pdf;
    }

    case "events": {
      const list = [...w.events].sort((a, b) => (eventTime(a, w.groupTrips) ?? "9999").localeCompare(eventTime(b, w.groupTrips) ?? "9999"));
      const pdf = new PdfReport(event, title, `${list.length} events`);
      if (!w.eventsReady) pdf.note("Events need the 006_events.sql database update.");
      for (const day of byDay(list, (e) => eventTime(e, w.groupTrips))) {
        pdf.heading(day.label);
        pdf.table(
          ["Time", "Event", "Venue", "Guests meet", "Buses", "Itineraries", "Note for guests", "Team notes"],
          day.items.map((e) => {
            const m = eventMeet(e, w.groupTrips);
            return [
              [e.starts_at && fmtTime(e.starts_at), e.ends_at && fmtTime(e.ends_at)].filter(Boolean).join(" - "),
              e.title,
              h.place(e.place_id),
              join(m.at && fmtTime(m.at), m.placeId && h.place(m.placeId)),
              m.trip ? join(m.trip.title, `${m.trip.vehicle_ids.length}${m.trip.buses_needed ? `/${m.trip.buses_needed}` : ""} buses`) : "",
              e.for_all ? "All guests" : "Pick per guest",
              e.guest_note,
              e.notes,
            ];
          }),
          { 0: 60, 5: 62 },
        );
      }
      return pdf;
    }

    case "places": {
      const pdf = new PdfReport(event, title, `${w.places.length} places`);
      pdf.table(
        ["Place", "Kind", "Code", "Address", "Desk phone", "Map location", "Notes"],
        [...w.places]
          .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
          .map((p) => [p.name, LABELS.placeKind[p.kind], p.code, p.address, p.contact_phone, p.lat != null && p.lng != null ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : "missing", p.notes]),
      );
      return pdf;
    }

    case "team": {
      const people = w.profiles.filter((p) => p.active);
      const pdf = new PdfReport(event, title, `${people.length} people`);
      pdf.table(
        ["Name", "Role", "Phone", "Email", "Escorting", "Open tasks"],
        people.map((p) => [
          personName(p),
          LABELS.role[p.role],
          p.phone,
          noLogin(p.email) ? "" : p.email,
          w.transfers.filter((t) => t.escort_id === p.id && t.status !== "cancelled" && t.status !== "completed").length || "",
          w.tasks.filter((t) => t.assignee_id === p.id && t.status !== "done").length || "",
        ]),
      );
      return pdf;
    }
  }
}

