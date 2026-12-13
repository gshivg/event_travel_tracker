import type { Profile } from "./types";

export const personName = (p?: Profile | null) => (p ? p.full_name || p.email.split("@")[0] : "Unassigned");

/** Placeholder address of a team member added without sign-up (migration 012). */
export const NO_LOGIN_DOMAIN = "@no-login.invalid";
export const noLogin = (email?: string | null) => !!email && email.toLowerCase().endsWith(NO_LOGIN_DOMAIN);
