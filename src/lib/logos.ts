import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export interface Logo {
  data: Uint8Array;
  format: "PNG" | "JPEG";
}

/**
 * Logo files for the itinerary header live in src/assets/logos (PNG or JPG; PDFs cannot embed SVG):
 *   ieee-ants.png  (left)   iitr.png  (right)
 * A missing file is replaced by a text wordmark, so the PDF still works without them.
 */
const DIR = path.join(process.cwd(), "src", "assets", "logos");

function load(name: string): Logo | undefined {
  for (const [ext, format] of [
    ["png", "PNG"],
    ["jpg", "JPEG"],
    ["jpeg", "JPEG"],
  ] as const) {
    const file = path.join(DIR, `${name}.${ext}`);
    if (existsSync(file)) return { data: new Uint8Array(readFileSync(file)), format };
  }
  return undefined;
}

export function loadLogos(): { left?: Logo; right?: Logo } {
  return { left: load("ieee-ants"), right: load("iitr") };
}
