/** Normalise an Indian/intl phone number to digits with country code (for wa.me). */
export function waNumber(phone?: string | null) {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0") && d.length === 11) d = "91" + d.slice(1);
  else if (d.length === 10) d = "91" + d;
  return d.length >= 10 ? d : null;
}

export function telHref(phone?: string | null) {
  if (!phone) return null;
  const d = phone.replace(/[^\d+]/g, "");
  return d ? `tel:${d}` : null;
}

export function waHref(phone?: string | null, text?: string) {
  const n = waNumber(phone);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function mapsHref(place?: { lat: number | null; lng: number | null; name?: string; address?: string | null } | null) {
  if (!place) return null;
  if (place.lat != null && place.lng != null)
    return `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`;
  const q = place.address || place.name;
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

export function directionsHref(
  from?: { lat: number | null; lng: number | null } | null,
  to?: { lat: number | null; lng: number | null } | null,
) {
  if (!from || !to || from.lat == null || to.lat == null) return null;
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`;
}

/**
 * "Asha Rao, 98765 43210" / "Dev P - +91 98765 43210" / "Ravi" (one per line) → [{ name, phone }].
 * The phone is the trailing run of digits (8+), the name is everything before it.
 */
export function parseNamePhoneLines(text: string): { name: string; phone: string | null }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.*?)[\s,;:\-–—]*(\+?\d[\d\s-]{6,}\d)$/);
      if (m && m[2].replace(/\D/g, "").length >= 8) return { name: m[1].trim() || "In-charge", phone: m[2].replace(/\s+/g, " ").trim() };
      return { name: l, phone: null };
    });
}

export const namePhoneLines = (list: { name: string; phone: string | null }[]) => list.map((p) => (p.phone ? `${p.name}, ${p.phone}` : p.name)).join("\n");
