import type { Flight, Place } from "./types";

type F = Pick<Flight, "direction" | "origin" | "destination" | "airport_id" | "terminal">;

const hasTerminal = (name: string, term: string) => new RegExp(`\\b(T|Terminal)\\s*${term.replace(/[^\w]/g, "")}\\b`, "i").test(name);

/**
 * The place for an airport code on a flight. Several places can share a code (one per terminal, e.g.
 * "Indira Gandhi International Airport T1" and "... T3"), so for our end of the flight the terminal typed
 * on the flight wins, then the airport chosen on it, then the first place with the code.
 */
export function airportPlace(code: string | null | undefined, places: Place[], f?: F): Place | null {
  if (!code) return null;
  const c = code.trim().toUpperCase();
  const ours = f?.airport_id ? places.find((x) => x.id === f.airport_id) : null;
  const ourEnd = f && (f.direction === "arrival" ? f.destination : f.origin)?.trim().toUpperCase() === c;
  const same = places.filter((x) => x.code?.trim().toUpperCase() === c || (ourEnd && x.id === ours?.id));
  const term = ourEnd ? f?.terminal?.trim().replace(/^t(erminal)?\s*/i, "") : "";
  return (term ? same.find((x) => hasTerminal(x.name, term)) : undefined) ?? (ourEnd && ours ? ours : undefined) ?? same[0] ?? null;
}

/** "Name (CODE)", or just the code when no place matches. */
export function airportName(code: string | null | undefined, places: Place[], f?: F): string {
  if (!code) return "";
  const p = airportPlace(code, places, f);
  return p ? `${p.name} (${code.trim().toUpperCase()})` : code.trim().toUpperCase();
}

/** Our airport on a flight with its terminal, without repeating a terminal already in the name. */
export function ourAirportLabel(f: F, places: Place[]): string {
  const p = airportPlace(f.direction === "arrival" ? f.destination : f.origin, places, f) ?? (f.airport_id ? places.find((x) => x.id === f.airport_id) ?? null : null);
  const term = f.terminal?.trim().replace(/^t(erminal)?\s*/i, "");
  if (!p) return term ? `T${term}` : "";
  return term && !hasTerminal(p.name, term) ? `${p.name} · T${term}` : p.name;
}
