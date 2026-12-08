// Every time in the app is shown and entered in Indian Standard Time,
// whatever the server or browser timezone is.
export const TZ = "Asia/Kolkata";
const IST_OFFSET_MIN = 330;

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts });
const timeF = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
const dateF = fmt({ weekday: "short", day: "numeric", month: "short" });
const longDateF = fmt({ weekday: "long", day: "numeric", month: "long" });

export function fmtTime(iso?: string | null) {
  return iso ? timeF.format(new Date(iso)) : "—";
}
export function fmtDate(iso?: string | null) {
  return iso ? dateF.format(new Date(iso)) : "—";
}
export function fmtLongDate(iso?: string | null) {
  return iso ? longDateF.format(new Date(iso)) : "—";
}
export function fmtDateTime(iso?: string | null) {
  return iso ? `${dateF.format(new Date(iso))}, ${timeF.format(new Date(iso))}` : "—";
}

/** "YYYY-MM-DD" of the IST calendar day. */
export function istDayKey(iso: string | Date) {
  const d = new Date(typeof iso === "string" ? iso : iso.getTime());
  const shifted = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** ISO → value for <input type="datetime-local"> in IST. */
export function toInput(iso?: string | null) {
  if (!iso) return "";
  const shifted = new Date(new Date(iso).getTime() + IST_OFFSET_MIN * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value (IST) → ISO string, or null. */
export function fromInput(v: FormDataEntryValue | null | undefined): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  const d = new Date(`${s.length === 16 ? s + ":00" : s}+05:30`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** Start and end (exclusive) of an IST day as ISO strings. */
export function istDayRange(dayKey: string) {
  const start = new Date(`${dayKey}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 24 * 3600_000);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function addMinutes(iso: string, min: number) {
  return new Date(new Date(iso).getTime() + min * 60_000).toISOString();
}

export function minutesUntil(iso: string, now = Date.now()) {
  return Math.round((new Date(iso).getTime() - now) / 60_000);
}

export function relative(iso?: string | null, now = Date.now()) {
  if (!iso) return "";
  const m = minutesUntil(iso, now);
  const abs = Math.abs(m);
  const text = abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.floor(abs / 60)} h ${abs % 60} min` : `${Math.round(abs / 1440)} days`;
  if (abs < 1) return "now";
  return m > 0 ? `in ${text}` : `${text} ago`;
}

export function fmtDuration(min?: number | null) {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}

/**
 * Current time for Server Components. They render once per request, so reading the clock
 * during render is intended here (the React purity lint rule targets client re-renders).
 */
export function nowMs() {
  return Date.now();
}
