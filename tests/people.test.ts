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
