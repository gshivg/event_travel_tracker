import { describe, expect, test } from "bun:test";
import { computeSchedule, bufferedTravel, DEFAULT_SETTINGS as S } from "../src/lib/schedule";
import { fromInput, toInput, istDayKey, fmtTime } from "../src/lib/time";
import { waNumber } from "../src/lib/phone";
import { findWarnings } from "../src/lib/clashes";
import { pickDate } from "../src/lib/excel";
import type { Flight, Transfer } from "../src/lib/types";
import type { World } from "../src/lib/data";
import type { GroupTrip } from "../src/lib/types";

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
    vehicle_id: "v1", escort_id: null, status: "planned", notes: null, ...p,
  });
  const world = (transfers: Transfer[], groupTrips: GroupTrip[] = []): World => ({
    dignitaries: [], stays: [], flights: [], transfers, vehicles: [{ id: "v1", reg_number: "UK08", vehicle_type: null, capacity: null, driver_name: "R", driver_phone: "1", vendor: null, notes: null, active: true }],
    places: [], profiles: [], tasks: [], groupTrips, groupTripsReady: true, settings: S,
    byId: { dignitary: new Map(), place: new Map(), vehicle: new Map([["v1", { id: "v1", reg_number: "UK08" } as never]]), profile: new Map(), flight: new Map() },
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
  test("dispatch time passed while still planned → overdue", () => {
    const w = world([tr({ dispatch_at: "2026-12-20T04:00:00Z", pickup_at: "2026-12-20T04:20:00Z" })]);
    expect(findWarnings(w, Date.parse("2026-12-20T04:10:00Z")).some((x) => x.title.startsWith("Dispatch overdue"))).toBe(true);
  });
});

describe("team-arranged vs self-arranged attendees", () => {
  const person = (id: string, manage_travel: boolean, manage_stay: boolean) =>
    ({ id, full_name: id, designation: null, organization: null, category: null, diet: null, accessibility: null, protocol_notes: null, notes: null, liaison_id: null, manage_travel, manage_stay, created_at: "" });
  const w = (people: ReturnType<typeof person>[], flights: Flight[]): World => ({
    dignitaries: people, stays: [], flights, transfers: [], vehicles: [], places: [], profiles: [], tasks: [], groupTrips: [], groupTripsReady: true, settings: S,
    byId: { dignitary: new Map(people.map((p) => [p.id, p])), place: new Map(), vehicle: new Map(), profile: new Map(), flight: new Map(flights.map((f) => [f.id, f])) },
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
