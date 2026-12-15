import { describe, expect, test } from "bun:test";
import { noLogin, personName } from "../src/lib/people";
import type { Profile } from "../src/lib/types";

describe("team members added without sign-up", () => {
  const p = (email: string, full_name: string | null = null): Profile =>
    ({ id: "x", email, full_name, phone: null, role: "volunteer", active: true, created_at: "" }) as Profile;

  test("placeholder address is recognised", () => {
    expect(noLogin("member-abc123@no-login.invalid")).toBe(true);
    expect(noLogin("MEMBER-ABC@NO-LOGIN.INVALID")).toBe(true);
    expect(noLogin("someone@example.org")).toBe(false);
    expect(noLogin(null)).toBe(false);
  });

  test("name is shown, not the placeholder", () => {
    expect(personName(p("member-abc@no-login.invalid", "Test Volunteer"))).toBe("Test Volunteer");
  });
});

import { itineraryPdf } from "../src/lib/itinerary-pdf";
import type { World } from "../src/lib/data";

describe("itinerary with little entered", () => {
  test("no 'to be confirmed' style placeholders", () => {
    const d = { id: "d1", full_name: "Test Guest", manage_travel: true, manage_stay: true, liaison_id: null } as never;
    const f = { id: "f1", dignitary_id: "d1", direction: "arrival", flight_number: "6E 123", origin: null, destination: null, scheduled_arr: null } as never;
    const t = { id: "t1", dignitary_id: "d1", kind: "pickup", from_place_id: null, to_place_id: null, pickup_at: "2026-12-18T05:00:00Z", status: "planned", show_drop: true } as never;
    const s = { id: "s1", dignitary_id: "d1", place_id: null, check_in: "2026-12-18T08:00:00Z", check_out: "2026-12-21T05:00:00Z", status: "planned" } as never;
    const w = {
      flights: [f], transfers: [t], stays: [s], places: [], events: [], groupTrips: [], vendors: [],
      settings: { event_name: "Test Event", itinerary_contacts: [], pickup_buffer_min: 30, drop_buffer_min: 180, dispatch_lead_min: 15 },
      byId: { place: new Map(), flight: new Map([["f1", f]]), profile: new Map(), vehicle: new Map(), vendor: new Map() },
    } as unknown as World;
    for (const world of [w, { ...w, flights: [], transfers: [], stays: [] } as World]) {
      const raw = new TextDecoder("latin1").decode(itineraryPdf(world, d));
      expect(raw).not.toMatch(/to be confirmed|shared here soon|share your|on your own|\(\?\)/i);
    }
  });
});

import { vendorDutyPdf } from "../src/lib/duty-pdf";

describe("vendor duty sheet", () => {
  test("a trip without a car says NO CAR ASSIGNED; a car's number and driver are listed", () => {
    const c = { id: "c1", name: "Test Cabs", contact_name: null, phone: "9000000040", alt_phone: null, email: null, notes: null };
    const v = { id: "v1", reg_number: "UK08 TEST", vehicle_type: "Innova", capacity: null, driver_name: "Test Driver", driver_phone: "9000000050", vendor: null, vendor_id: "c1", notes: null, active: true };
    const base = { dignitary_id: "d1", flight_id: null, kind: "drop", from_place_id: null, to_place_id: null, dispatch_at: null, reach_by: null, travel_min: null, escort_id: null, status: "planned", notes: null, show_pickup: true, show_drop: true, show_dispatch: false };
    const w = {
      transfers: [
        { ...base, id: "a", pickup_at: "2026-12-18T05:00:00Z", vehicle_id: null, vendor_id: "c1" },
        { ...base, id: "b", pickup_at: "2026-12-18T07:00:00Z", vehicle_id: "v1", vendor_id: null },
      ],
      vehicles: [v], vendors: [c], groupTrips: [], guestPhone: new Map(),
      settings: { event_name: "Test Event", traffic_buffer_pct: 0, fixed_buffer_min: 0, airport_reporting_min: 0, arrival_exit_min: 0, driver_lead_min: 0 },
      byId: { dignitary: new Map([["d1", { id: "d1", full_name: "Guest One" }]]), place: new Map(), flight: new Map(), profile: new Map(), vehicle: new Map([["v1", v]]), vendor: new Map([["c1", c]]) },
    } as unknown as World;
    const raw = new TextDecoder("latin1").decode(vendorDutyPdf(w, "c1")!.finish());
    expect(raw).toContain("NO CAR ASSIGNED");
    expect(raw).toContain("UK08 TEST");
    expect(raw).toContain("9000000050");
  });
});

import { vendorBusTrips, vendorMessage } from "../src/lib/vendors";

describe("buses from a vendor", () => {
  const c = { id: "c1", name: "Test Travels", contact_name: null, phone: "9000000041", alt_phone: null, email: null, notes: null };
  const bus = { id: "b1", reg_number: "UK07 BUS1", vehicle_type: "Bus", capacity: 50, driver_name: "Bus Driver", driver_phone: "9000000051", vendor: null, vendor_id: "c1", notes: null, active: true };
  const g = (p: object) => ({ id: "g", title: "Banquet buses", status: "planned", starts_at: "2026-12-19T12:30:00Z", return_at: null, from_place_id: null, to_place_id: null, buses_needed: 2, seats_each: 50, passengers: null, vehicle_ids: [], incharge_ids: [], other_incharges: [], notes: null, vendor_id: null, ...p });
  const world = (groupTrips: object[]) =>
    ({
      transfers: [], vehicles: [bus], vendors: [c], groupTrips, guestPhone: new Map(),
      settings: { event_name: "Test Event", traffic_buffer_pct: 0, fixed_buffer_min: 0, airport_reporting_min: 0, arrival_exit_min: 0, driver_lead_min: 0 },
      byId: { dignitary: new Map(), place: new Map(), flight: new Map(), profile: new Map(), vehicle: new Map([["b1", bus]]), vendor: new Map([["c1", c]]) },
    }) as unknown as World;

  test("trips booked with the vendor, or using their bus, are theirs", () => {
    const w = world([g({ id: "a", vendor_id: "c1" }), g({ id: "b", vehicle_ids: ["b1"] }), g({ id: "x" }), g({ id: "y", vendor_id: "c1", status: "cancelled" })]);
    expect(vendorBusTrips(c, w).map((x) => x.id)).toEqual(["a", "b"]);
  });

  test("duty sheet: NO BUS ASSIGNED, then the bus with its driver and how many more", () => {
    const none = new TextDecoder("latin1").decode(vendorDutyPdf(world([g({ vendor_id: "c1" })]), "c1")!.finish());
    expect(none).toContain("NO BUS ASSIGNED");
    const one = new TextDecoder("latin1").decode(vendorDutyPdf(world([g({ vendor_id: "c1", vehicle_ids: ["b1"] })]), "c1")!.finish());
    expect(one).toContain("UK07 BUS1");
    expect(one).toContain("9000000051");
    expect(one).toContain("1 MORE NEEDED");
  });

  test("WhatsApp message lists the bus trips", () => {
    const msg = vendorMessage(c, world([g({ vendor_id: "c1" })]), Date.parse("2026-12-15T00:00:00Z"));
    expect(msg).toContain("*Buses*");
    expect(msg).toContain("Banquet buses");
    expect(msg).toContain("2 buses: please confirm");
    expect(msg).not.toContain("No upcoming trips");
  });
});
