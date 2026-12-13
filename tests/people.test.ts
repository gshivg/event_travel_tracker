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
