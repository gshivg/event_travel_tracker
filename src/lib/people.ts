import type { Profile } from "./types";

export const personName = (p?: Profile | null) => (p ? p.full_name || p.email.split("@")[0] : "Unassigned");
