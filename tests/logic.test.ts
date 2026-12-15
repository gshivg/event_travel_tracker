import { describe, expect, test } from "bun:test";
import { computeSchedule, bufferedTravel, tripTimes, DEFAULT_SETTINGS as S } from "../src/lib/schedule";
import { fromInput, toInput, istDayKey, fmtTime } from "../src/lib/time";
import { waNumber } from "../src/lib/phone";
import { findWarnings } from "../src/lib/clashes";
import { pickDate } from "../src/lib/excel";
import { flightLooksReversed, transferLooksReversed } from "../src/lib/route-check";
import { duringVisit, eventMeet, eventTime } from "../src/lib/events";
import type { Flight, Place, Transfer } from "../src/lib/types";
import type { World } from "../src/lib/data";
import type { EventItem, GroupTrip } from "../src/lib/types";

const flight = (p: Partial<Flight>): Flight => ({
  id: "f1", dignitary_id: "d1", direction: "arrival", flight_number: "6E 1", airline: null, origin: null, destination: null,
  airport_id: null, terminal: null, scheduled_dep: null, scheduled_arr: null, estimated_dep: null, estimated_arr: null,
  live_status: null, live_checked_at: null, pnr: null, ticket_path: null, notes: null, ...p,
});

describe("IST time handling", () => {
  test("datetime-local input is read as IST regardless of server timezone", () => {
    expect(fromInput("2026-12-20T14:30")).toBe("2026-12-20T09:00:00.000Z");
    expect(toInput("2026-12-20T09:00:00.000Z")).toBe("2026-12-20T14:30");
    expect(fmtTime("2026-12-20T09:00:00.000Z")).toBe("14:30");
  });
  test("IST day boundary", () => {
    expect(istDayKey("2026-12-20T18:29:00Z")).toBe("2026-12-20");
    expect(istDayKey("2026-12-20T18:31:00Z")).toBe("2026-12-21");
  });
});

describe("dispatch schedule", () => {
  test("buffered travel = map × (1 + traffic%) + fixed", () => {
    expect(bufferedTravel(60, S)).toBe(Math.ceil(60 * 1.3) + 15); // 93
  });
  test("airport pickup: driver leaves so as to be there when the flight lands", () => {
    const lands = "2026-12-20T09:00:00.000Z"; // 14:30 IST
    const s = computeSchedule({ kind: "pickup", flight: flight({ scheduled_arr: lands }), travelMin: 60, manualPickup: null, settings: S });
    expect(s.reach_by).toBe(lands);
    expect(fmtTime(s.dispatch_at)).toBe("12:57"); // 14:30 − 93 min
    expect(fmtTime(s.pickup_at)).toBe("15:00"); // + 30 min exit
  });
  test("pickup follows a delay (estimated time wins)", () => {
    const s = computeSchedule({
      kind: "pickup",
      flight: flight({ scheduled_arr: "2026-12-20T09:00:00.000Z", estimated_arr: "2026-12-20T10:00:00.000Z" }),
      travelMin: 60, manualPickup: null, settings: S,
    });
    expect(fmtTime(s.dispatch_at)).toBe("13:57");
  });
  test("airport drop: guest at airport 2 h before departure", () => {
    const departs = "2026-12-22T11:30:00.000Z"; // 17:00 IST
    const s = computeSchedule({ kind: "drop", flight: flight({ direction: "departure", scheduled_dep: departs }), travelMin: 60, manualPickup: null, settings: S });
    expect(fmtTime(s.reach_by)).toBe("15:00");
    expect(fmtTime(s.pickup_at)).toBe("13:27"); // 15:00 − 93
    expect(fmtTime(s.dispatch_at)).toBe("13:07"); // − 20 lead
  });
  test("local trip uses the manual pickup time", () => {
    const s = computeSchedule({ kind: "local", travelMin: 10, manualPickup: "2026-12-21T04:30:00.000Z", settings: S });
    expect(fmtTime(s.pickup_at)).toBe("10:00");
    expect(fmtTime(s.dispatch_at)).toBe("09:40");
  });
  test("unknown travel time → no dispatch time rather than a wrong one", () => {
    const s = computeSchedule({ kind: "pickup", flight: flight({ scheduled_arr: "2026-12-20T09:00:00.000Z" }), travelMin: null, manualPickup: null, settings: S });
    expect(s.dispatch_at).toBeNull();
  });
});

describe("phone numbers", () => {
  test("Indian numbers get the 91 prefix for WhatsApp", () => {
    expect(waNumber("98765 43210")).toBe("919876543210");
    expect(waNumber("09876543210")).toBe("919876543210");
    expect(waNumber("+91-98765-43210")).toBe("919876543210");
    expect(waNumber("+1 415 555 0100")).toBe("14155550100");
  });
});

describe("Excel dates", () => {
  test("text and Excel cells are read as IST", () => {
    expect(pickDate({ arrivaltime: "2026-12-20 14:30" }, "arrival time")).toBe("2026-12-20T09:00:00.000Z");
    expect(pickDate({ arrivaltime: "20/12/2026 2:30 PM" }, "arrival time")).toBe("2026-12-20T09:00:00.000Z");
    expect(pickDate({ arrivaltime: new Date(Date.UTC(2026, 11, 20, 14, 30)) }, "arrival time")).toBe("2026-12-20T09:00:00.000Z");
    expect(pickDate({ arrivaltime: "soon" }, "arrival time")).toBeNull();
  });
});

describe("clash detection", () => {
  const tr = (p: Partial<Transfer>): Transfer => ({
    id: Math.random().toString(), dignitary_id: "d1", flight_id: null, kind: "local", from_place_id: "p1", to_place_id: "p2",
    pickup_at: null, dispatch_at: null, reach_by: null, travel_min: 30, distance_km: 10, auto_schedule: true,
    vehicle_id: "v1", escort_id: null, status: "planned", notes: null, show_pickup: true, show_drop: true, show_dispatch: true, ...p,
  });
  const world = (transfers: Transfer[], groupTrips: GroupTrip[] = []): World => ({
    dignitaries: [], stays: [], flights: [], transfers, vehicles: [{ id: "v1", reg_number: "UK08", vehicle_type: null, capacity: null, driver_name: "R", driver_phone: "1", vendor: null, notes: null, active: true }],
    places: [], profiles: [], tasks: [], groupTrips, groupTripsReady: true, events: [], eventsReady: true, vendors: [], vendorsReady: true, itineraryContactsReady: true, facultyReady: true, seatReady: true, busVendorReady: true, guestPhone: new Map(), settings: S,
    byId: { dignitary: new Map(), place: new Map(), vehicle: new Map([["v1", { id: "v1", reg_number: "UK08" } as never]]), profile: new Map(), flight: new Map(), vendor: new Map() },
  });
  const future = Date.parse("2026-12-20T00:00:00Z");
  test("same car, overlapping trips → critical", () => {
    const w = world([
      tr({ dispatch_at: "2026-12-20T04:00:00Z", pickup_at: "2026-12-20T04:20:00Z", reach_by: "2026-12-20T05:30:00Z" }),
      tr({ dispatch_at: "2026-12-20T05:00:00Z", pickup_at: "2026-12-20T05:20:00Z", reach_by: "2026-12-20T06:30:00Z" }),
    ]);
    expect(findWarnings(w, future).some((x) => x.level === "critical" && x.title.includes("double-booked"))).toBe(true);
  });
  test("same car, separate trips → no clash", () => {
    const w = world([
      tr({ dispatch_at: "2026-12-20T04:00:00Z", pickup_at: "2026-12-20T04:20:00Z", reach_by: "2026-12-20T05:30:00Z" }),
      tr({ dispatch_at: "2026-12-20T08:00:00Z", pickup_at: "2026-12-20T08:20:00Z", reach_by: "2026-12-20T09:30:00Z" }),
    ]);
    expect(findWarnings(w, future).some((x) => x.title.includes("double-booked"))).toBe(false);
  });
  const trip = (p: Partial<GroupTrip>): GroupTrip => ({
    id: "g1", title: "Banquet buses", status: "planned", starts_at: "2026-12-19T12:30:00Z", return_at: null, from_place_id: null, to_place_id: null,
    buses_needed: 3, seats_each: 52, passengers: null, vehicle_ids: [], incharge_ids: [], other_incharges: [], notes: null, ...p,
  });
  test("group trip: no in-charge, buses missing", () => {
    const titles = findWarnings(world([], [trip({ vehicle_ids: ["v1"] })]), future - 86400_000 * 2).map((x) => x.title);
    expect(titles).toContain("No in-charge: Banquet buses");
    expect(titles).toContain("1 of 3 buses added: Banquet buses");
  });
  test("group trip using a car that is on another trip at that time → double-booked", () => {
    const w = world(
      [tr({ dispatch_at: "2026-12-19T13:00:00Z", pickup_at: "2026-12-19T13:20:00Z", reach_by: "2026-12-19T14:00:00Z" })],
      [trip({ vehicle_ids: ["v1"], incharge_ids: ["u1"] })],
    );
    expect(findWarnings(w, future - 86400_000 * 2).some((x) => x.level === "critical" && x.detail.startsWith("Banquet buses overlaps"))).toBe(true);
  });
  test("leave time not used: warn on the pickup time instead", () => {
    const w = world([tr({ show_dispatch: false, dispatch_at: "2026-12-20T04:00:00Z", pickup_at: "2026-12-20T04:20:00Z" })]);
    const titles = findWarnings(w, Date.parse("2026-12-20T04:10:00Z")).map((x) => x.title);
    expect(titles.some((x) => x.startsWith("Dispatch overdue"))).toBe(false);
    expect(titles.some((x) => x.startsWith("Pickup time passed"))).toBe(false);
    expect(findWarnings(w, Date.parse("2026-12-20T04:30:00Z")).some((x) => x.title.startsWith("Pickup time passed"))).toBe(true);
  });
  test("airport pickup: drop time is worked out from the drive, not the landing time", () => {
    // landed 10:10 IST (stored as reach_by), guest in car 10:40, 79 min drive → 30% + 15 min buffer = 118 min
    const t = tr({ kind: "pickup", reach_by: "2026-12-17T04:40:00Z", pickup_at: "2026-12-17T05:10:00Z", dispatch_at: "2026-12-17T02:42:00Z", travel_min: 79, show_dispatch: false });
    const tt = tripTimes(t, S);
    expect(fmtTime(tt.pickup)).toBe("10:40");
    expect(fmtTime(tt.drop)).toBe("12:38");
    expect(tt.main).toBe(t.pickup_at);
  });
  test("dispatch time passed while still planned → overdue", () => {
    const w = world([tr({ dispatch_at: "2026-12-20T04:00:00Z", pickup_at: "2026-12-20T04:20:00Z" })]);
    expect(findWarnings(w, Date.parse("2026-12-20T04:10:00Z")).some((x) => x.title.startsWith("Dispatch overdue"))).toBe(true);
  });
});

describe("team-arranged vs self-arranged attendees", () => {
  const person = (id: string, manage_travel: boolean, manage_stay: boolean) =>
    ({ id, full_name: id, designation: null, organization: null, category: null, diet: null, accessibility: null, protocol_notes: null, notes: null, liaison_id: null, manage_travel, manage_stay, created_at: "" });
  const w = (people: ReturnType<typeof person>[], flights: Flight[]): World => ({
    dignitaries: people, stays: [], flights, transfers: [], vehicles: [], places: [], profiles: [], tasks: [], groupTrips: [], groupTripsReady: true, events: [], eventsReady: true, vendors: [], vendorsReady: true, itineraryContactsReady: true, facultyReady: true, seatReady: true, busVendorReady: true, guestPhone: new Map(), settings: S,
    byId: { dignitary: new Map(people.map((p) => [p.id, p])), place: new Map(), vehicle: new Map(), profile: new Map(), flight: new Map(flights.map((f) => [f.id, f])), vendor: new Map() },
  });
  const now = Date.parse("2026-12-10T00:00:00Z");
  test("no 'car'/'room' warnings for someone arranging everything themselves", () => {
    const warnings = findWarnings(w([person("student", false, false)], [flight({ id: "fs", dignitary_id: "student", scheduled_arr: "2026-12-20T09:00:00Z" })]), now);
    expect(warnings).toEqual([]);
  });
  test("team-arranged attendee: flight without car and missing room are flagged", () => {
    const titles = findWarnings(w([person("vip", true, true)], [flight({ id: "fv", dignitary_id: "vip", scheduled_arr: "2026-12-20T09:00:00Z" })]), now).map((x) => x.title);
    expect(titles.some((t) => t.startsWith("No pickup arranged"))).toBe(true);
    expect(titles.some((t) => t.startsWith("No room yet"))).toBe(true);
  });
  test("team arranges only the stay: room flagged, flight not", () => {
    const titles = findWarnings(w([person("mixed", false, true)], [flight({ id: "fm", dignitary_id: "mixed", scheduled_arr: "2026-12-20T09:00:00Z" })]), now).map((x) => x.title);
    expect(titles.some((t) => t.startsWith("No room yet"))).toBe(true);
    expect(titles.some((t) => t.startsWith("No pickup"))).toBe(false);
  });
});

import { looksLikeIndia, parseCoords } from "../src/lib/coords";

describe("coordinates pasted from Google Maps", () => {
  const iitr = { lat: 29.864912, lng: 77.896612 };
  test.each([
    ["right-click copy", "29.864912, 77.896612"],
    ["no space", "29.864912,77.896612"],
    ["space only", "29.864912 77.896612"],
    ["brackets", "(29.864912, 77.896612)"],
    ["place link with pin", "https://www.google.com/maps/place/IIT+Roorkee/@29.8640,77.8900,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d29.864912!4d77.896612!16s"],
    ["map centre link", "https://www.google.com/maps/@29.864912,77.896612,17z"],
    ["q= link", "https://maps.google.com/?q=29.864912,77.896612"],
    ["api query link", "https://www.google.com/maps/search/?api=1&query=29.864912%2C77.896612"],
  ])("%s", (_, text) => {
    expect(parseCoords(text)).toEqual(iitr);
  });
  test("degrees/minutes/seconds", () => {
    const c = parseCoords(`29°51'53.7"N 77°53'47.8"E`)!;
    expect(c.lat).toBeCloseTo(29.86492, 4);
    expect(c.lng).toBeCloseTo(77.89661, 4);
  });
  test("rejects junk and flags swapped values", () => {
    expect(parseCoords("Hotel Prakash")).toBeNull();
    expect(parseCoords("123, 456")).toBeNull();
    expect(looksLikeIndia(parseCoords("77.896612, 29.864912")!)).toBe(false);
    expect(looksLikeIndia(iitr)).toBe(true);
  });
});

import { parseNamePhoneLines } from "../src/lib/phone";

describe("in-charges typed as 'Name, phone' lines", () => {
  test("various separators", () => {
    expect(parseNamePhoneLines("Asha Rao, 98765 43210\nDev Patel - +91 98765 43210\nRavi\n\n")).toEqual([
      { name: "Asha Rao", phone: "98765 43210" },
      { name: "Dev Patel", phone: "+91 98765 43210" },
      { name: "Ravi", phone: null },
    ]);
  });
});

import { buildIcs, fold } from "../src/lib/ics";
import { feedEvents, type Feed } from "../src/lib/calendar-feed";

describe("calendar feed", () => {
  test("long lines fold at 75 bytes without breaking characters", () => {
    const folded = fold("DESCRIPTION:" + "é→".repeat(60));
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n ").join("")).toBe("DESCRIPTION:" + "é→".repeat(60));
  });
  test("escort trip, in-charge duty, task and reminder become events", () => {
    const feed: Feed = {
      person: "Asha",
      settings: null,
      tasks: [{ id: "t1", title: "Confirm buses", description: null, due_at: "2026-12-18T06:30:00Z", priority: "high" }],
      trips: [{
        id: "x1", dignitary_id: "d", flight_id: null, kind: "pickup", from_place_id: null, to_place_id: null, pickup_at: "2026-12-17T05:10:00Z",
        dispatch_at: "2026-12-17T02:42:00Z", reach_by: "2026-12-17T04:40:00Z", travel_min: 79, distance_km: 65, auto_schedule: true, vehicle_id: null,
        escort_id: "me", status: "planned", notes: null, show_pickup: true, show_drop: true, show_dispatch: false,
        guest: "Guest One", from_name: "Jolly Grant Airport", to_name: "Visitors' Hostel", vehicle: "UK08 1234", driver: "Ram", driver_phone: "9000000000", flight: "6E 101",
      }],
      group_trips: [{ id: "g1", title: "Banquet buses", status: "planned", starts_at: "2026-12-19T12:30:00Z", return_at: null, from_place_id: null, to_place_id: null,
        buses_needed: 3, seats_each: 52, passengers: null, vehicle_ids: [], incharge_ids: ["me"], other_incharges: [], notes: null, from_name: "IIT Roorkee", to_name: "Homtel" }],
      reminders: [{ id: "r1", title: "Call vendor", notes: null, remind_at: "2026-12-16T04:30:00Z" }],
    };
    const ics = buildIcs("IEEE ANTS · Asha", feedEvents(feed, "https://x.app"), new Date("2026-12-10T00:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(4);
    expect(ics).toContain("SUMMARY:Escort: Guest One · Airport pickup");
    expect(ics).toContain("DTSTART:20261217T051000Z"); // starts at pickup, since driver-leaves is not used
    expect(ics).toContain("DTEND:20261217T070800Z"); // ends at the drop time
    expect(ics).toContain("SUMMARY:In-charge: Banquet buses");
    expect(ics).not.toContain("Driver leaves");
    expect(ics).toContain("Jolly Grant Airport → Visitors' Hostel");
  });
});

describe("backwards routes", () => {
  const airport = { id: "a", name: "Test Airport", kind: "airport", code: "DED" } as Place;
  const hostel = { id: "h", name: "Test Hostel", kind: "hostel", code: null } as Place;
  test("arrival typed with our airport first", () => {
    expect(flightLooksReversed({ direction: "arrival", origin: "DED", destination: "BLR" }, airport)).toBe(true);
    expect(flightLooksReversed({ direction: "arrival", origin: "BLR", destination: "DED" }, airport)).toBe(false);
    expect(flightLooksReversed({ direction: "departure", origin: "BLR", destination: "ded" }, airport)).toBe(true);
    expect(flightLooksReversed({ direction: "arrival", origin: null, destination: null }, airport)).toBe(false);
  });
  test("pickup going to the airport", () => {
    expect(transferLooksReversed("pickup", hostel, airport)).toBe(true);
    expect(transferLooksReversed("pickup", airport, hostel)).toBe(false);
    expect(transferLooksReversed("drop", airport, hostel)).toBe(true);
    expect(transferLooksReversed("local", hostel, airport)).toBe(false);
  });
});

describe("departure trips", () => {
  const dep = flight({ direction: "departure", scheduled_dep: "2026-12-20T04:30:00.000Z", scheduled_arr: "2026-12-20T07:30:00.000Z" });
  test("a trip saved as a pickup still uses the take-off time", () => {
    for (const kind of ["drop", "pickup"] as const) {
      const s = computeSchedule({ kind, flight: dep, travelMin: 79, manualPickup: null, settings: S });
      expect(fmtTime(s.reach_by)).toBe("08:00"); // 2 h before the 10:00 take-off
      expect(fmtTime(s.pickup_at)).toBe("06:02"); // minus 79 min × 1.3 + 15
      expect(fmtTime(s.dispatch_at)).toBe("05:42");
    }
  });
  test("drive time unknown: uses a typed pickup time", () => {
    const s = computeSchedule({ kind: "drop", flight: dep, travelMin: null, manualPickup: "2026-12-20T00:30:00.000Z", settings: S });
    expect(fmtTime(s.pickup_at)).toBe("06:00");
    expect(fmtTime(s.reach_by)).toBe("08:00");
  });
});

describe("events", () => {
  const ev = (p: Partial<EventItem>): EventItem => ({
    id: "e1", title: "Ganga Aarti", starts_at: "2026-12-18T12:30:00.000Z", ends_at: null, place_id: "venue", meet_at: null,
    meet_place_id: null, group_trip_id: null, for_all: true, guest_note: null, notes: null, created_at: "", ...p,
  });
  const trip = { id: "g1", status: "confirmed", starts_at: "2026-12-18T11:00:00.000Z", from_place_id: "gate" } as GroupTrip;

  test("meeting time and point come from the linked buses when not set", () => {
    const m = eventMeet(ev({ group_trip_id: "g1" }), [trip]);
    expect(m.at).toBe(trip.starts_at);
    expect(m.placeId).toBe("gate");
    expect(eventTime(ev({ group_trip_id: "g1" }), [trip])).toBe(trip.starts_at!);
  });
  test("the event's own meeting time wins; cancelled buses are ignored", () => {
    expect(eventMeet(ev({ group_trip_id: "g1", meet_at: "2026-12-18T10:30:00.000Z" }), [trip]).at).toBe("2026-12-18T10:30:00.000Z");
    const m = eventMeet(ev({ group_trip_id: "g1" }), [{ ...trip, status: "cancelled" }]);
    expect(m.trip).toBeNull();
    expect(eventTime(ev({ group_trip_id: "g1" }), [{ ...trip, status: "cancelled" }])).toBe("2026-12-18T12:30:00.000Z");
  });
  test("during the visit", () => {
    const from = "2026-12-17T04:00:00.000Z", to = "2026-12-19T04:00:00.000Z";
    expect(duringVisit("2026-12-18T12:30:00.000Z", from, to)).toBe(true);
    expect(duringVisit("2026-12-20T12:30:00.000Z", from, to)).toBe(false);
    expect(duringVisit("2026-12-16T12:30:00.000Z", from, to)).toBe(false);
    expect(duringVisit("2026-12-20T12:30:00.000Z", null, null)).toBe(true);
    expect(duringVisit(null, from, to)).toBe(true);
  });
});

import { carLabel, carVendorName, tripVendor, vendorMessage, vendorTrips } from "../src/lib/vendors";
import { driverMessage } from "../src/lib/messages";
import type { CabVendor, Vehicle } from "../src/lib/types";

describe("cab vendors", () => {
  const agency: CabVendor = { id: "c1", name: "Test Cabs", contact_name: "Manager", phone: "9000000000", alt_phone: null, email: null, notes: null };
  const other: CabVendor = { ...agency, id: "c2", name: "Other Cabs" };
  const car = (p: Partial<Vehicle>): Vehicle => ({ id: "v1", reg_number: "UK08", vehicle_type: null, capacity: null, driver_name: "R", driver_phone: "1", vendor: null, vendor_id: null, notes: null, active: true, ...p });
  const trip = (p: Partial<Transfer>): Transfer => ({
    id: "t", dignitary_id: "d1", flight_id: null, kind: "pickup", from_place_id: null, to_place_id: null,
    pickup_at: "2026-12-18T05:00:00Z", dispatch_at: null, reach_by: null, travel_min: 30, distance_km: 10, auto_schedule: true,
    vehicle_id: null, vendor_id: null, escort_id: null, status: "planned", notes: null, show_pickup: true, show_drop: true, show_dispatch: false, ...p,
  });
  const world = (transfers: Transfer[], vehicles: Vehicle[]) =>
    ({
      transfers, vehicles, vendors: [agency, other], settings: S, guestPhone: new Map([["d1", "9000000099"]]),
      byId: { dignitary: new Map([["d1", { id: "d1", full_name: "Guest One" }]]), place: new Map(), flight: new Map(), profile: new Map(), vehicle: new Map(vehicles.map((v) => [v.id, v])), vendor: new Map([agency, other].map((c) => [c.id, c])) },
    }) as unknown as World;

  test("the trip's own vendor wins; otherwise the car's vendor", () => {
    const w = world([], [car({ vendor_id: "c2" })]);
    expect(tripVendor(trip({ vendor_id: "c1", vehicle_id: "v1" }), w)?.name).toBe("Test Cabs");
    expect(tripVendor(trip({ vehicle_id: "v1" }), w)?.name).toBe("Other Cabs");
    expect(tripVendor(trip({}), w)).toBeNull();
  });

  test("old free-text vendor on a car still shows", () => {
    const w = world([], []);
    expect(carVendorName(car({ vendor: "Typed Agency" }), w)).toBe("Typed Agency");
    expect(carVendorName(car({ vendor: "Typed Agency", vendor_id: "c1" }), w)).toBe("Test Cabs");
  });

  test("vendor's trip list and WhatsApp message flag trips still needing a car", () => {
    const w = world(
      [
        trip({ id: "a", vendor_id: "c1", pickup_at: "2026-12-18T06:00:00Z" }),
        trip({ id: "b", vehicle_id: "v1", pickup_at: "2026-12-18T04:00:00Z" }),
        trip({ id: "x", vendor_id: "c1", status: "cancelled" }),
        trip({ id: "y", vendor_id: "c2" }),
      ],
      [car({ vendor_id: "c1" })],
    );
    expect(vendorTrips(agency, w).map((t) => t.id)).toEqual(["b", "a"]);
    const msg = vendorMessage(agency, w, Date.parse("2026-12-17T00:00:00Z"));
    expect(msg).toContain("Test Cabs");
    expect(msg).toContain("Car: UK08, R, 1");
    expect(msg).toContain("please confirm");
    expect(msg.match(/Guest One/g)?.length).toBe(2);
    expect(msg).toContain("Guest: Guest One, 9000000099");
  });

  test("driver's WhatsApp message carries the guest's phone", () => {
    const w = world([], [car({})]);
    expect(driverMessage(trip({ vehicle_id: "v1" }), w)).toContain("Guest phone: 9000000099");
  });
  test("a car without a number gets a readable label", () => {
    expect(carLabel(car({}))).toBe("UK08");
    expect(carLabel(car({ reg_number: null, vehicle_type: "Innova" }))).toBe("Innova, number awaited");
    expect(carLabel(car({ reg_number: null }))).toBe("Car, number awaited");
  });
});

import { guestReadyTime } from "../src/lib/itinerary-pdf";

describe("guest 'be ready by' time", () => {
  // Times in IST (+05:30); the result is compared as IST clock time.
  const at = (hm: string) => fmtTime(guestReadyTime(`2026-12-20T${hm}:00+05:30`));
  test("rounds to a simple time, never more than 10 min later", () => {
    expect(at("15:52")).toBe("16:00");
    expect(at("16:00")).toBe("16:00");
    expect(at("15:40")).toBe("15:30");
    expect(at("15:48")).toBe("15:45");
    expect(at("15:21")).toBe("15:30");
    expect(at("15:10")).toBe("15:00");
  });
});

import { airportName, ourAirportLabel } from "../src/lib/airports";

describe("airport with several terminals", () => {
  const place = (id: string, name: string, code: string | null): Place => ({ id, name, code, kind: "airport" }) as unknown as Place;
  const places = [place("t1", "Test Intl Airport T1", "DEL"), place("t3", "Test Intl Airport T3", "DEL")];
  const fl = (p: Partial<Flight>) => ({ direction: "arrival", origin: "BAKU", destination: "DEL", airport_id: null, terminal: null, ...p }) as Flight;

  test("the terminal typed on the flight picks the place", () => {
    expect(airportName("DEL", places, fl({ terminal: "3" }))).toBe("Test Intl Airport T3 (DEL)");
    expect(airportName("DEL", places, fl({ terminal: "T3", airport_id: "t1" }))).toBe("Test Intl Airport T3 (DEL)");
  });
  test("otherwise the flight's airport, then the first with the code", () => {
    expect(airportName("DEL", places, fl({ airport_id: "t3" }))).toBe("Test Intl Airport T3 (DEL)");
    expect(airportName("DEL", places, fl({}))).toBe("Test Intl Airport T1 (DEL)");
    expect(airportName("BAKU", places, fl({ terminal: "3" }))).toBe("BAKU");
  });
  test("departure: our end is the origin; the label doesn't repeat the terminal", () => {
    const dep = fl({ direction: "departure", origin: "DEL", destination: "ALA", terminal: "3", airport_id: "t1" });
    expect(airportName("DEL", places, dep)).toBe("Test Intl Airport T3 (DEL)");
    expect(ourAirportLabel(dep, places)).toBe("Test Intl Airport T3");
    expect(ourAirportLabel(fl({ terminal: "2", airport_id: "t1" }), places)).toBe("Test Intl Airport T1 · T2");
  });
});
