import "server-only";
import { jsPDF } from "jspdf";
import type { World } from "./data";
import type { Logo } from "./logos";
import { pdfText } from "./pdf";
import { personName } from "./people";
import { tripTimes } from "./schedule";
import { fmtDate, fmtDuration, fmtLongDate, fmtTime, istDayKey } from "./time";
import { eventMeet } from "./events";
import { tripVendor } from "./vendors";
import type { Dignitary, EventItem, Flight, Place, Profile, Stay, Transfer } from "./types";
import { airportName } from "./airports";

type RGB = [number, number, number];

/** Brand colours for the itinerary. Change these to restyle the whole PDF. */
export const BRAND = {
  navy: [0, 40, 85] as RGB, // #002855
  blue: [0, 98, 155] as RGB, // #00629B (IEEE blue)
  sky: [0, 134, 190] as RGB, // #0086BE
  tint: [232, 241, 247] as RGB, // #E8F1F7
  ink: [28, 32, 38] as RGB,
  muted: [96, 104, 114] as RGB,
  rule: [205, 220, 232] as RGB,
  white: [255, 255, 255] as RGB,
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 40;
const BOTTOM = PAGE_H - 56;
const TIME_X = M;
const RAIL_X = M + 64;
const BODY_X = RAIL_X + 16;
const BODY_W = PAGE_W - M - BODY_X;

interface Entry {
  sort: number;
  /** Shown in the time column; "" when the time is not known yet. */
  time: string;
  timeLabel: string;
  tag: string;
  title: string;
  lines: string[];
}

const dayMonth = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
/** "17 - 20 Dec" (or "30 Dec - 2 Jan"). */
function dayRange(a: string, b: string) {
  const [x, y] = [dayMonth.format(new Date(a)), dayMonth.format(new Date(b))];
  const [xd, xm] = x.split(" ");
  return xm === y.split(" ")[1] ? `${xd} - ${y}` : `${x} - ${y}`;
}

/**
 * The "be ready by" time we tell a guest: a round time near the planned pickup.
 * The next :00 / :30 if that is at most 10 min later (15:52 -> 16:00), else the
 * previous :00 / :30 if at most 15 min earlier (15:40 -> 15:30), else the quarter hour before.
 */
export function guestReadyTime(iso: string): string {
  const t = +new Date(iso);
  const half = 30 * 60_000;
  const down = Math.floor(t / half) * half;
  const up = down === t ? t : down + half;
  if (up - t <= 10 * 60_000) return new Date(up).toISOString();
  if (t - down <= 15 * 60_000) return new Date(down).toISOString();
  return new Date(Math.floor(t / (15 * 60_000)) * 15 * 60_000).toISOString();
}

const joinDot = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join("  ·  ");
const ms = (iso: string | null | undefined) => (iso ? +new Date(iso) : NaN);
/** "A  to  B", or just the end that is known. Nothing when neither is entered. */
const route = (from?: string | null, to?: string | null) => (from && to ? `${from}  to  ${to}` : from ? `From ${from}` : to ? `To ${to}` : "");

/** "Dehradun (DED)" when a place with that code is known, else the code. */
/** Coordinates typed into an address are no use to a guest. */
const looksLikeCoords = (s: string | null | undefined) => !!s && /^\s*-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+\s*$/.test(s);

function flightEntry(f: Flight, places: Place[]): Entry {
  const arrival = f.direction === "arrival";
  const dep = f.scheduled_dep ?? f.estimated_dep;
  const arr = f.scheduled_arr ?? f.estimated_arr;
  const key = arrival ? arr ?? dep : dep ?? arr;
  const from = airportName(f.origin, places, f);
  const to = airportName(f.destination, places, f);
  const lines = [
    route(from, to),
    joinDot(dep && `Departs ${fmtTime(dep)}`, arr && `Arrives ${fmtTime(arr)}${istDayKey(arr) !== istDayKey(dep ?? arr) ? ` (${fmtDate(arr)})` : ""}`),
    joinDot(f.terminal && `Terminal ${f.terminal}`, f.pnr && `PNR ${f.pnr}`, f.seat && `Seat ${f.seat}`),
  ];
  const est = arrival ? f.estimated_arr : f.estimated_dep;
  const sched = arrival ? f.scheduled_arr : f.scheduled_dep;
  if (est && sched && Math.abs(ms(est) - ms(sched)) >= 5 * 60_000) {
    lines.push(`Latest airline estimate: ${arrival ? "arrives" : "departs"} ${fmtTime(est)}`);
  }
  return {
    sort: ms(key),
    time: key ? fmtTime(key) : "",
    timeLabel: key ? (arrival ? "arrives" : "departs") : "",
    tag: arrival ? "ARRIVAL FLIGHT" : "DEPARTURE FLIGHT",
    title: joinDot(`Flight ${f.flight_number}`, f.airline),
    lines: lines.filter(Boolean),
  };
}

/** `checkOut`: this car takes them away on the day they leave their stay, so the check-out is folded into it. */
function carEntry(t: Transfer, w: World, checkOut = false): Entry {
  const tt = tripTimes(t, w.settings);
  const from = t.from_place_id ? w.byId.place.get(t.from_place_id) : null;
  const to = t.to_place_id ? w.byId.place.get(t.to_place_id) : null;
  const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
  const escort = t.escort_id ? w.byId.profile.get(t.escort_id) : null;
  const f = t.flight_id ? w.byId.flight.get(t.flight_id) : null;
  // Guests are told one simple time. Airport pickup: the car is there when they land (same time as the flight).
  // Drop: a round "be ready by" time near the planned pickup.
  const landing = t.kind === "pickup" && f?.direction === "arrival" ? f.scheduled_arr ?? f.estimated_arr : null;
  const shown = landing ?? (t.kind === "drop" && tt.pickup ? guestReadyTime(tt.pickup) : tt.pickup);
  const lines: string[] = [];
  if (checkOut && shown) lines.push(`Please check out${from ? ` of ${from.name}` : ""} and be ready by ${fmtTime(shown)}.`);
  else if (t.kind === "drop" && shown) lines.push(`Please be ready${from ? ` at ${from.name}` : ""} by ${fmtTime(shown)}.`);
  if (t.kind === "pickup" && from && (from.kind === "airport" || from.kind === "station"))
    lines.push(landing ? `Your car will be waiting at ${from.name} when you land.` : `Your car will be waiting at ${from.name}.`);
  // With a car: car, driver and cab service. With only a vendor booked: just the vendor's name and phone.
  const vendor = tripVendor(t, w);
  if (v) {
    const car = [v.vehicle_type, v.reg_number].filter(Boolean).join(", ");
    const carLine = joinDot(car && `Car: ${car}`, v.driver_name && `Driver: ${v.driver_name}`, v.driver_phone);
    if (carLine) lines.push(carLine);
    if (vendor) lines.push(joinDot(`Cab service: ${vendor.name}`, vendor.contact_name, vendor.phone));
  } else if (vendor) lines.push(joinDot(`Cab service: ${vendor.name}`, vendor.phone));
  if (escort) lines.push(joinDot(`Our volunteer with you: ${personName(escort)}`, escort.phone));
  // A drop told to be ready a little later than planned also arrives that much later.
  const shift = t.kind === "drop" && shown && tt.pickup ? Math.max(0, ms(shown) - ms(tt.pickup)) : 0;
  const reach = t.show_drop && tt.drop && tt.pickup && ms(tt.drop) > ms(tt.pickup) ? tt.drop : null;
  if (reach) {
    // Rounded up to 5 minutes: it is an estimate for the guest, not a schedule.
    const r = new Date(Math.ceil((ms(reach) + shift) / 300_000) * 300_000).toISOString();
    lines.push(to ? `${t.kind === "drop" ? "Reach" : "Arrive at"} ${to.name} by about ${fmtTime(r)}` : `Arrive by about ${fmtTime(r)}`);
  } else if (t.travel_min != null) {
    lines.push(`Drive about ${fmtDuration(Math.max(5, Math.round(t.travel_min / 5) * 5))}`);
  }
  const kindTag = t.kind === "pickup" ? "AIRPORT PICKUP" : t.kind === "drop" ? "AIRPORT DROP" : "CAR";
  return {
    // Just after the flight it meets, when shown at the landing time.
    sort: landing ? ms(landing) + 1 : ms(shown ?? tt.pickup),
    time: shown ? fmtTime(shown) : "",
    timeLabel: shown ? (checkOut ? "check-out" : "pickup") : "",
    tag: checkOut ? `CHECK-OUT & ${kindTag}` : kindTag,
    title: route(from?.name, to?.name) || (t.kind === "pickup" ? "Airport pickup" : t.kind === "drop" ? "Airport drop" : "Car"),
    lines: lines.filter(Boolean),
  };
}

/** The car that takes the guest away from this stay on check-out day (the last one that day), if any. */
function checkOutCar(s: Stay, cars: Transfer[]): Transfer | undefined {
  if (!s.check_out || !s.place_id) return undefined;
  return cars
    .filter((t) => t.from_place_id === s.place_id && t.pickup_at && istDayKey(t.pickup_at) === istDayKey(s.check_out!))
    .sort((a, b) => ms(b.pickup_at) - ms(a.pickup_at))[0];
}

function stayEntries(s: Stay, w: World, cars: Transfer[]): Entry[] {
  const place = s.place_id ? w.byId.place.get(s.place_id) : null;
  const name = place?.name ?? "Your accommodation";
  const out: Entry[] = [];
  // Room numbers are left out on purpose: they are often not final when the itinerary is sent.
  const details = [
    !looksLikeCoords(place?.address) && place?.address,
    place?.contact_phone && `Reception: ${place.contact_phone}`,
  ].filter(Boolean) as string[];
  if (s.check_in) {
    // If our car brings them here later that day, show the check-in after the car ("on arrival").
    const car = cars
      .filter((t) => t.to_place_id === s.place_id && t.pickup_at && istDayKey(t.pickup_at) === istDayKey(s.check_in!))
      .map((t) => tripTimes(t, w.settings))
      .find((tt) => ms(tt.drop ?? tt.pickup) >= ms(s.check_in));
    const after = car ? ms(car.drop ?? car.pickup) + 60_000 : null;
    out.push({
      sort: after ?? ms(s.check_in),
      time: after ? "" : fmtTime(s.check_in),
      timeLabel: after ? "on arrival" : "check-in",
      tag: "CHECK-IN",
      title: name,
      lines: [s.check_out && `Until ${fmtDate(s.check_out)}`, ...details].filter(Boolean) as string[],
    });
  }
  // When a car takes them away that day, the check-out is part of that car's entry instead.
  if (s.check_out && !checkOutCar(s, cars)) {
    out.push({
      sort: ms(s.check_out),
      time: fmtTime(s.check_out),
      timeLabel: "check-out",
      tag: "CHECK-OUT",
      title: name,
      lines: [],
    });
  }
  return out;
}

function eventEntry(e: EventItem, w: World): Entry {
  const meet = eventMeet(e, w.groupTrips);
  const venue = e.place_id ? w.byId.place.get(e.place_id) : null;
  const meetPlace = meet.placeId ? w.byId.place.get(meet.placeId) : null;
  const key = meet.at ?? e.starts_at;
  const lines = [
    venue && joinDot(`Venue: ${venue.name}`, venue.address && !venue.name.includes(venue.address) && venue.address),
    meet.at && e.starts_at && meet.at !== e.starts_at && `Meet ${meetPlace ? `at ${meetPlace.name} ` : ""}by ${fmtTime(meet.at)}`,
    !meet.at && meetPlace && `Meeting point: ${meetPlace.name}`,
    meet.trip && `Transport: bus${meetPlace ? ` from ${meetPlace.name}` : ""}${meet.trip.return_at ? `, returning at about ${fmtTime(meet.trip.return_at)}` : ""}`,
    joinDot(e.starts_at && `Starts ${fmtTime(e.starts_at)}`, e.ends_at && `Ends about ${fmtTime(e.ends_at)}`),
    ...(e.guest_note ?? "").split("\n").map((l) => l.trim()),
  ];
  return {
    sort: ms(key),
    time: key ? fmtTime(key) : "",
    timeLabel: meet.at && meet.at !== e.starts_at ? "meet" : "starts",
    tag: "EVENT",
    title: e.title,
    lines: lines.filter((l): l is string => !!l),
  };
}

/** The guest's own travel plan, to send them: flights, cars and stay in time order, with the people to call. */
/** `tickets`: flight numbers whose tickets are attached after the itinerary (mentioned in "Good to know"). */
export function itineraryPdf(
  w: World,
  d: Dignitary,
  logos: { left?: Logo; right?: Logo } = {},
  now = new Date(),
  eventIds: string[] = [],
  tickets: string[] = [],
): ArrayBuffer {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const event = w.settings.event_name || "IEEE ANTS";
  doc.setProperties({ title: `${event} - Travel itinerary - ${pdfText(d.full_name)}`, creator: `${event} Travel Desk` });

  const flights = w.flights.filter((f) => f.dignitary_id === d.id);
  const cars = w.transfers.filter((t) => t.dignitary_id === d.id && t.status !== "cancelled");
  const stays = w.stays.filter((s) => s.dignitary_id === d.id && s.status !== "cancelled");
  const entries = [
    ...flights.map((f) => flightEntry(f, w.places)),
    ...cars.map((t) => carEntry(t, w, stays.some((s) => checkOutCar(s, cars)?.id === t.id))),
    ...stays.flatMap((s) => stayEntries(s, w, cars)),
    ...w.events.filter((e) => eventIds.includes(e.id)).map((e) => eventEntry(e, w)),
  ];

  const fill = (c: RGB) => doc.setFillColor(...c);
  const color = (c: RGB) => doc.setTextColor(...c);
  const font = (style: "normal" | "bold", size: number) => doc.setFont("helvetica", style).setFontSize(size);
  const text = (s: string, x: number, y: number, opts?: Parameters<jsPDF["text"]>[3]) => doc.text(pdfText(s), x, y, opts);

  // ---- Header ----
  const drawLogo = (logo: Logo | undefined, align: "left" | "right", fallback: string[]) => {
    const boxW = 150;
    const boxH = 46;
    const top = 26;
    if (logo) {
      const p = doc.getImageProperties(logo.data);
      const scale = Math.min(boxW / p.width, boxH / p.height);
      const iw = p.width * scale;
      const ih = p.height * scale;
      const x = align === "left" ? M : PAGE_W - M - iw;
      doc.addImage(logo.data, logo.format, x, top + (boxH - ih) / 2, iw, ih);
    } else {
      const x = align === "left" ? M : PAGE_W - M;
      color(BRAND.navy);
      font("bold", 17);
      text(fallback[0], x, top + 24, { align });
      color(BRAND.blue);
      font("bold", 7.5);
      text(fallback[1], x, top + 36, { align, charSpace: 0.4 });
    }
  };
  drawLogo(logos.left, "left", ["IEEE ANTS", "ADVANCED NETWORKS AND TELECOMMUNICATIONS SYSTEMS"]);
  drawLogo(logos.right, "right", ["IIT ROORKEE", "INDIAN INSTITUTE OF TECHNOLOGY"]);

  fill(BRAND.navy);
  doc.rect(0, 88, PAGE_W, 40, "F");
  fill(BRAND.sky);
  doc.rect(0, 128, PAGE_W, 3, "F");
  color(BRAND.white);
  font("bold", 16);
  text("TRAVEL ITINERARY", M, 113, { charSpace: 1.5 });
  font("normal", 8.5);
  text(event, PAGE_W - M, 106, { align: "right" });
  text(`Issued ${fmtDate(now.toISOString())} ${now.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" })}`, PAGE_W - M, 118, { align: "right" });

  // ---- Guest ----
  let y = 160;
  color(BRAND.blue);
  font("bold", 7.5);
  text("PREPARED FOR", M, y, { charSpace: 1 });
  y += 22;
  color(BRAND.navy);
  font("bold", 21);
  text(d.full_name, M, y);
  const role = [d.designation, d.organization].filter(Boolean).join(", ");
  if (role) {
    y += 15;
    color(BRAND.muted);
    font("normal", 10);
    text(role, M, y);
  }
  y += 22;

  // ---- Summary tiles ----
  const firstArr = flights
    .filter((f) => f.direction === "arrival")
    .sort((a, b) => ms(a.scheduled_arr ?? a.estimated_arr) - ms(b.scheduled_arr ?? b.estimated_arr))[0];
  const lastDep = flights
    .filter((f) => f.direction === "departure")
    .sort((a, b) => ms(b.scheduled_dep ?? b.estimated_dep) - ms(a.scheduled_dep ?? a.estimated_dep))[0];
  const stay = [...stays].sort((a, b) => ms(a.check_in) - ms(b.check_in))[0];
  const stayPlace = stay?.place_id ? w.byId.place.get(stay.place_id) : null;
  // Only what is entered: a tile with nothing known is left out, and so is a missing time or airport.
  const flightTile = (label: string, f: Flight | undefined, iso: string | null | undefined, code: string | null): [string, string, string] | null => {
    if (!f) return null;
    const airport = airportName(code, w.places, f);
    return iso ? [label, `${fmtDate(iso)}, ${fmtTime(iso)}`, joinDot(f.flight_number, airport)] : [label, f.flight_number, airport];
  };
  const stayDates = stay?.check_in && stay.check_out ? dayRange(stay.check_in, stay.check_out) : "";
  const tiles = [
    flightTile("ARRIVAL", firstArr, firstArr?.scheduled_arr ?? firstArr?.estimated_arr, firstArr?.destination ?? null),
    stayPlace ? (["STAY", stayPlace.name, stayDates] as [string, string, string]) : stayDates ? (["STAY", stayDates, ""] as [string, string, string]) : null,
    flightTile("DEPARTURE", lastDep, lastDep?.scheduled_dep ?? lastDep?.estimated_dep, lastDep?.origin ?? null),
  ].filter((t): t is [string, string, string] => !!t && !!t[1]);
  const gap = 10;
  const tileW = (PAGE_W - 2 * M - (Math.max(tiles.length, 1) - 1) * gap) / Math.max(tiles.length, 1);
  const tileH = 66;
  tiles.forEach(([label, main, sub], i) => {
    const x = M + i * (tileW + gap);
    fill(BRAND.tint);
    doc.roundedRect(x, y, tileW, tileH, 5, 5, "F");
    fill(BRAND.blue);
    doc.rect(x, y + 8, 3, tileH - 16, "F");
    color(BRAND.blue);
    font("bold", 7);
    text(label, x + 13, y + 16, { charSpace: 1 });
    color(BRAND.navy);
    font("bold", 11);
    text(doc.splitTextToSize(pdfText(main), tileW - 22)[0], x + 13, y + 33);
    color(BRAND.muted);
    font("normal", 8.5);
    doc.text(doc.splitTextToSize(pdfText(sub), tileW - 22).slice(0, 2), x + 13, y + 47);
  });
  if (tiles.length) y += tileH + 30;

  // ---- Page furniture for later pages ----
  const contHeader = () => {
    fill(BRAND.navy);
    doc.rect(0, 0, PAGE_W, 30, "F");
    color(BRAND.white);
    font("bold", 9);
    text("TRAVEL ITINERARY", M, 19, { charSpace: 1 });
    font("normal", 8.5);
    text(`${d.full_name}  ·  ${event}`, PAGE_W - M, 19, { align: "right" });
    y = 60;
  };
  const ensure = (h: number) => {
    if (y + h <= BOTTOM) return false;
    doc.addPage();
    contHeader();
    return true;
  };
  const sectionTitle = (s: string) => {
    ensure(50);
    color(BRAND.navy);
    font("bold", 12);
    text(s, M, y, { charSpace: 0.8 });
    fill(BRAND.sky);
    doc.rect(M, y + 6, 36, 2.5, "F");
    y += 26;
  };

  // ---- Journey ----
  if (entries.length) sectionTitle("YOUR JOURNEY");
  const days = new Map<string, Entry[]>();
  for (const e of entries.sort((a, b) => (Number.isNaN(a.sort) ? Infinity : a.sort) - (Number.isNaN(b.sort) ? Infinity : b.sort))) {
    const key = Number.isNaN(e.sort) ? "zzzz" : istDayKey(new Date(e.sort));
    if (!days.has(key)) days.set(key, []);
    days.get(key)!.push(e);
  }
  for (const [key, list] of days) {
    const measured = list.map((e) => {
      font("bold", 10.5);
      const title: string[] = doc.splitTextToSize(pdfText(e.title), BODY_W);
      font("normal", 9);
      const lines: string[] = e.lines.flatMap((l) => doc.splitTextToSize(pdfText(l), BODY_W) as string[]);
      return { e, title, lines, h: 12 + title.length * 13 + lines.length * 12 + 14 };
    });
    const dayLabel = key === "zzzz" ? "Also planned" : fmtLongDate(new Date(list[0].sort).toISOString());
    const dayBar = (label: string) => {
      fill(BRAND.tint);
      doc.rect(M, y - 13, PAGE_W - 2 * M, 20, "F");
      color(BRAND.navy);
      font("bold", 10);
      text(label, M + 8, y + 1);
      y += 24;
    };
    ensure(26 + measured[0].h);
    dayBar(dayLabel);
    measured.forEach(({ e, title, lines, h }, i) => {
      if (ensure(h)) dayBar(`${dayLabel} (continued)`);
      const top = y;
      // Rail and dot
      if (i < measured.length - 1) {
        doc.setDrawColor(...BRAND.rule).setLineWidth(1.2);
        doc.line(RAIL_X, top + 2, RAIL_X, top + h);
      }
      fill(BRAND.white);
      doc.setDrawColor(...BRAND.blue).setLineWidth(1.6);
      doc.circle(RAIL_X, top - 1, 4.2, "FD");
      fill(BRAND.blue);
      doc.circle(RAIL_X, top - 1, 1.8, "F");
      // Time column
      if (e.time) {
        color(BRAND.navy);
        font("bold", 12);
        text(e.time, TIME_X, top + 3);
        color(BRAND.muted);
        font("normal", 7.5);
        text(e.timeLabel, TIME_X, top + 13);
      } else {
        color(BRAND.navy);
        font("bold", 8.5);
        doc.text(doc.splitTextToSize(pdfText(e.timeLabel), RAIL_X - TIME_X - 10), TIME_X, top + 2);
      }
      // Body
      color(BRAND.blue);
      font("bold", 6.8);
      text(e.tag, BODY_X, top - 1, { charSpace: 0.9 });
      color(BRAND.ink);
      font("bold", 10.5);
      doc.text(title, BODY_X, top + 12);
      color(BRAND.muted);
      font("normal", 9);
      doc.text(lines, BODY_X, top + 12 + title.length * 13);
      y = top + h;
    });
    y += 6;
  }

  // ---- Contacts ----
  type Card = { role: string; name: string; phone: string };
  const contacts: Card[] = [];
  const seen = new Set<string>();
  const addPerson = (role: string, p?: Profile | null) => {
    if (!p || seen.has(p.id)) return;
    seen.add(p.id);
    contacts.push({ role, name: personName(p), phone: p.phone ?? "" });
  };
  // The same number twice (e.g. their faculty contact is also the event's faculty coordinator) is shown once.
  const phoneKey = (ph: string) => ph.replace(/\D/g, "").slice(-10);
  const addTyped = (role: string, name?: string | null, phone?: string | null) => {
    const [n, ph] = [name?.trim() ?? "", phone?.trim() ?? ""];
    if (!n && !ph) return;
    const key = ph ? `ph${phoneKey(ph)}` : `n${n.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    contacts.push({ role, name: n, phone: ph });
  };
  // This guest's own people first: their student liaison and their faculty contact.
  const liaison = d.liaison_id ? w.byId.profile.get(d.liaison_id) : null;
  addPerson("YOUR LIAISON (STUDENT VOLUNTEER)", liaison);
  if (liaison?.phone) seen.add(`ph${phoneKey(liaison.phone)}`);
  addTyped("YOUR FACULTY CONTACT", d.faculty_name, d.faculty_phone);
  // Then the contacts set in Settings, on every itinerary (e.g. student volunteer, faculty coordinator).
  for (const c of w.settings.itinerary_contacts ?? []) addTyped((c.role?.trim() || "Contact").toUpperCase(), c.name, c.phone);
  for (const t of cars) addPerson("VOLUNTEER WITH YOU", t.escort_id ? w.byId.profile.get(t.escort_id) : null);
  for (const t of cars) {
    const v = t.vehicle_id ? w.byId.vehicle.get(t.vehicle_id) : null;
    if (v?.driver_name && !seen.has(`v${v.id}`)) {
      seen.add(`v${v.id}`);
      contacts.push({ role: "DRIVER", name: `${v.driver_name}${v.reg_number ? ` (${v.reg_number})` : ""}`, phone: v.driver_phone ?? "" });
    }
  }
  for (const t of cars) {
    const c = t.vehicle_id ? tripVendor(t, w) : null; // only for a trip whose car is assigned
    if (c && !seen.has(`c${c.id}`)) {
      seen.add(`c${c.id}`);
      contacts.push({ role: "CAB SERVICE", name: `${c.name}${c.contact_name ? ` (${c.contact_name})` : ""}`, phone: [c.phone, c.alt_phone].filter(Boolean).join(" / ") });
    }
  }
  for (const s of stays) {
    const p = s.place_id ? w.byId.place.get(s.place_id) : null;
    if (p?.contact_phone && !seen.has(`p${p.id}`)) {
      seen.add(`p${p.id}`);
      contacts.push({ role: "RECEPTION", name: p.name, phone: p.contact_phone });
    }
  }
  if (contacts.length) {
    y += 8;
    sectionTitle("CONTACTS DURING YOUR VISIT");
    const cw = (PAGE_W - 2 * M - gap) / 2;
    const ch = 46;
    contacts.forEach((c, i) => {
      if (i % 2 === 0) ensure(ch + gap);
      const x = M + (i % 2) * (cw + gap);
      doc.setDrawColor(...BRAND.rule).setLineWidth(0.8);
      fill(BRAND.white);
      doc.roundedRect(x, y, cw, ch, 4, 4, "FD");
      color(BRAND.blue);
      font("bold", 6.8);
      text(c.role, x + 12, y + 14, { charSpace: 0.9 });
      color(BRAND.ink);
      font("bold", 10);
      if (c.name) text(doc.splitTextToSize(pdfText(c.name), cw - 24)[0], x + 12, y + 28);
      color(BRAND.navy);
      font(c.name ? "normal" : "bold", c.name ? 9.5 : 10);
      if (c.phone) text(c.phone, x + 12, c.name ? y + 40 : y + 28);
      if (i % 2 === 1 || i === contacts.length - 1) y += ch + gap;
    });
  }

  // ---- Good to know ----
  const notes = [
    "All times are Indian Standard Time (IST).",
    "If your plans or flights change, please let your liaison know so we can update your car and room.",
    ...(d.diet ? [`Dietary preference noted: ${d.diet}.`] : []),
    ...(tickets.length ? [`Your flight ticket${tickets.length > 1 ? "s are" : " is"} attached after this itinerary (${tickets.join(", ")}).`] : []),
  ];
  font("normal", 9);
  const noteLines = notes.map((n) => doc.splitTextToSize(pdfText(n), PAGE_W - 2 * M - 40) as string[]);
  const boxH = 30 + noteLines.reduce((a, l) => a + l.length * 12 + 3, 0);
  y += 10;
  ensure(boxH + 10);
  fill(BRAND.tint);
  doc.roundedRect(M, y, PAGE_W - 2 * M, boxH, 5, 5, "F");
  color(BRAND.navy);
  font("bold", 9.5);
  text("Good to know", M + 14, y + 18);
  let ny = y + 33;
  for (const lines of noteLines) {
    fill(BRAND.blue);
    doc.circle(M + 18, ny - 3, 1.6, "F");
    color(BRAND.ink);
    font("normal", 9);
    doc.text(lines, M + 26, ny);
    ny += lines.length * 12 + 3;
  }

  // ---- Footer on every page ----
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BRAND.rule).setLineWidth(0.8);
    doc.line(M, PAGE_H - 38, PAGE_W - M, PAGE_H - 38);
    color(BRAND.muted);
    font("normal", 7.5);
    text(`${event}  ·  Travel Desk, IIT Roorkee`, M, PAGE_H - 25);
    text(`Page ${i} of ${pages}`, PAGE_W - M, PAGE_H - 25, { align: "right" });
  }
  return doc.output("arraybuffer");
}

export function itineraryFileName(d: Dignitary) {
  const slug = pdfText(d.full_name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `itinerary-${slug || "guest"}.pdf`;
}
