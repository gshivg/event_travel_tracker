import type { Flight, Place, TransferKind } from "./types";

const HUB = new Set(["airport", "station"]);
const norm = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

/**
 * An arrival should end at our airport (and a departure start there). True when the From/To
 * codes are the wrong way round, e.g. an arrival typed as "DED → BLR".
 */
export function flightLooksReversed(f: Pick<Flight, "direction" | "origin" | "destination">, airport: Place | null | undefined): boolean {
  const code = norm(airport?.code);
  if (!code) return false;
  const [from, to] = [norm(f.origin), norm(f.destination)];
  return f.direction === "arrival" ? from === code && to !== code : to === code && from !== code;
}

/**
 * A pickup goes from the airport/station to where the guest stays; a drop goes the other way.
 * True when it is entered backwards (e.g. a pickup "Hostel → Airport").
 */
export function transferLooksReversed(kind: TransferKind, from: Place | null | undefined, to: Place | null | undefined): boolean {
  if (!from || !to) return false;
  const [fromHub, toHub] = [HUB.has(from.kind), HUB.has(to.kind)];
  if (kind === "pickup") return toHub && !fromHub;
  if (kind === "drop") return fromHub && !toHub;
  return false;
}
