// Read coordinates from whatever people copy out of Google Maps (or elsewhere):
//   "29.864912, 77.896612"           right-click / long-press on a spot
//   29°51'53.7"N 77°53'47.8"E        the place panel (degrees, minutes, seconds)
//   https://www.google.com/maps/place/…/@29.86,77.89,17z/data=…!3d29.8649!4d77.8966
//   https://maps.google.com/?q=29.86,77.89   …?ll= / query= / destination=
// Short share links (maps.app.goo.gl/…) must be expanded first (see resolveMapsLink).

export interface LatLng {
  lat: number;
  lng: number;
}

const valid = (lat: number, lng: number): LatLng | null =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
    ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }
    : null;

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

function fromDms(text: string): LatLng | null {
  const re = /(\d{1,3})\s*°\s*(\d{1,2})?\s*['′’]?\s*(\d{1,2}(?:\.\d+)?)?\s*(?:["″”]|'')?\s*([NSEW])/gi;
  const parts = [...text.matchAll(re)].map((m) => {
    const v = Number(m[1]) + Number(m[2] ?? 0) / 60 + Number(m[3] ?? 0) / 3600;
    const dir = m[4].toUpperCase();
    return { v: dir === "S" || dir === "W" ? -v : v, axis: dir === "N" || dir === "S" ? "lat" : "lng" };
  });
  const lat = parts.find((p) => p.axis === "lat");
  const lng = parts.find((p) => p.axis === "lng");
  return lat && lng ? valid(lat.v, lng.v) : null;
}

export function parseCoords(input: string): LatLng | null {
  const text = decodeURIComponent(input.trim().replace(/\+/g, " "));
  if (!text) return null;

  // Exact pin of a place in a Google Maps URL: …!3d<lat>!4d<lng>
  const pin = [...text.matchAll(new RegExp(String.raw`!3d${NUM}!4d${NUM}`, "g"))].pop();
  if (pin) return valid(Number(pin[1]), Number(pin[2]));

  // ?q= / ?query= / ?ll= / destination= / center=
  const param = text.match(new RegExp(String.raw`[?&](?:q|query|ll|destination|center|daddr|sll)=(?:loc:)?\s*${NUM}\s*,\s*${NUM}`, "i"));
  if (param) return valid(Number(param[1]), Number(param[2]));

  // Map centre: /@<lat>,<lng>,<zoom>
  const at = text.match(new RegExp(String.raw`@${NUM},${NUM}`));
  if (at) return valid(Number(at[1]), Number(at[2]));

  if (/°/.test(text)) return fromDms(text);

  // Plain "lat, lng" or "lat lng"
  const plain = text.match(new RegExp(String.raw`^\(?\s*${NUM}\s*[,\s]\s*${NUM}\s*\)?$`));
  if (plain) return valid(Number(plain[1]), Number(plain[2]));

  return null;
}

/** Rough India bounding box, to catch swapped latitude/longitude. */
export const looksLikeIndia = (c: LatLng) => c.lat > 6 && c.lat < 37.5 && c.lng > 68 && c.lng < 98;

export const isShortMapsLink = (s: string) => /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\//i.test(s.trim());
