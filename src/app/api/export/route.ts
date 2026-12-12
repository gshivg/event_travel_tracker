import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getMe, getSupabase } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDate, fmtTime, istDayKey } from "@/lib/time";
import { tripTimes } from "@/lib/schedule";
import { carVendorName, tripVendor, vendorTrips } from "@/lib/vendors";
import { LABELS, type DignitaryContact } from "@/lib/types";

const when = (iso: string | null) => (iso ? `${istDayKey(iso)} ${fmtTime(iso)}` : "");

function addSheet(wb: ExcelJS.Workbook, name: string, columns: string[], rows: (string | number | null | undefined)[][]) {
  const ws = wb.addWorksheet(name);
  ws.addRow(columns).font = { bold: true };
  rows.forEach((r) => ws.addRow(r.map((v) => v ?? "")));
  ws.columns.forEach((c, i) => (c.width = Math.min(40, Math.max(10, columns[i].length + 2, ...rows.map((r) => String(r[i] ?? "").length + 1)))));
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function GET(request: NextRequest) {
  const me = await getMe();
  if (!me?.active) return new NextResponse("Not allowed", { status: 403 });
  const wb = new ExcelJS.Workbook();
  wb.creator = "Travel Desk";

  if (request.nextUrl.searchParams.get("template")) {
    addSheet(
      wb,
      "Attendees",
      ["Name", "Designation", "Organisation", "Type", "Team arranges travel", "Team arranges stay", "Phone", "Email", "Diet", "Accessibility", "Protocol notes", "Notes",
       "Arrival flight", "Arrival from", "Arrival airport", "Arrival time", "Departure flight", "Departure to", "Departure airport", "Departure time",
       "Hotel", "Room", "Check in", "Check out"],
      [
        ["Prof. A. Sharma", "Director", "IIT Delhi", "Keynote Speaker", "yes", "yes", "9876543210", "a.sharma@example.com", "Vegetarian", "", "Receive at gate", "",
         "6E 2134", "BLR", "DED", "2026-12-20 14:30", "6E 2135", "BLR", "DED", "2026-12-22 17:05",
         "Institute Guest House", "12", "2026-12-20 16:30", "2026-12-22 13:00"],
        ["Riya Verma", "PhD scholar", "IIT Bombay", "Student", "no", "yes", "9811111111", "", "", "", "", "Comes by own train",
         "", "", "", "", "", "", "", "",
         "Hostel guest rooms", "", "2026-12-20 10:00", "2026-12-22 12:00"],
      ],
    );
    addSheet(wb, "Vehicles", ["Vehicle number", "Type", "Seats", "Driver name", "Driver phone", "Vendor"], [["UK 08 AB 1234", "Innova Crysta", 6, "Ramesh", "9876500000", "Doon Travels"]]);
  } else {
    const world = await loadWorld();
    const supabase = await getSupabase();
    const { data } = await supabase.from("dignitary_contacts").select("*");
    const contacts = new Map(((data ?? []) as DignitaryContact[]).map((c) => [c.dignitary_id, c]));
    const g = (id: string) => world.byId.dignitary.get(id)?.full_name;
    const pl = (id: string | null) => (id ? world.byId.place.get(id)?.name : "");

    addSheet(
      wb,
      "Attendees",
      ["Name", "Designation", "Organisation", "Type", "Team arranges travel", "Team arranges stay", "Phone", "Email", "PA", "PA phone", "Diet", "Accessibility", "Protocol", "Liaison", "Faculty contact", "Faculty phone", "Notes"],
      world.dignitaries.map((d) => {
        const c = contacts.get(d.id);
        return [d.full_name, d.designation, d.organization, d.category, d.manage_travel ? "yes" : "no", d.manage_stay ? "yes" : "no", c?.phone, c?.email, c?.alt_contact_name, c?.alt_contact_phone, d.diet, d.accessibility, d.protocol_notes, d.liaison_id ? personName(world.byId.profile.get(d.liaison_id)) : "", d.faculty_name, d.faculty_phone, d.notes];
      }),
    );
    addSheet(
      wb,
      "Accommodation",
      ["Guest", "Place", "Room", "Check in", "Check out", "Status", "Sharing with", "Notes"],
      world.stays.map((s) => [g(s.dignitary_id), pl(s.place_id), s.room_number, when(s.check_in), when(s.check_out), LABELS.stayStatus[s.status], s.sharing_with, s.notes]),
    );
    addSheet(
      wb,
      "Flights",
      ["Guest", "Direction", "Flight", "Airline", "From", "To", "Our airport", "Terminal", "Departs", "Lands", "Expected dep", "Expected arr", "Live status", "PNR", "Seat"],
      world.flights.map((f) => [g(f.dignitary_id), LABELS.direction[f.direction], f.flight_number, f.airline, f.origin, f.destination, pl(f.airport_id), f.terminal, when(f.scheduled_dep), when(f.scheduled_arr), when(f.estimated_dep), when(f.estimated_arr), f.live_status, f.pnr, f.seat]),
    );
    addSheet(
      wb,
      "Transfers",
      ["Date", "Pickup", "Drop", "Driver leaves", "Guest", "Guest phone", "Type", "From", "To", "Vehicle", "Driver", "Driver phone", "Cab vendor", "Vendor contact", "Vendor phone", "Escort", "Escort phone", "Drive (min)", "Km", "Status", "Notes"],
      world.transfers.map((t) => {
        const v = t.vehicle_id ? world.byId.vehicle.get(t.vehicle_id) : null;
        const c = tripVendor(t, world);
        const e = t.escort_id ? world.byId.profile.get(t.escort_id) : null;
        const tt = tripTimes(t, world.settings);
        return [fmtDate(tt.main), t.show_pickup ? fmtTime(tt.pickup) : "", t.show_drop ? fmtTime(tt.drop) : "", t.show_dispatch ? fmtTime(tt.dispatch) : "", g(t.dignitary_id), contacts.get(t.dignitary_id)?.phone, LABELS.transferKind[t.kind], pl(t.from_place_id), pl(t.to_place_id), v?.reg_number, v?.driver_name, v?.driver_phone, c?.name, c?.contact_name, c?.phone, e ? personName(e) : "", e?.phone, t.travel_min, t.distance_km, LABELS.transferStatus[t.status], t.notes];
      }),
    );
    addSheet(
      wb,
      "Vehicles",
      ["Vehicle number", "Type", "Seats", "Driver name", "Driver phone", "Vendor", "Active", "Notes"],
      world.vehicles.map((v) => [v.reg_number, v.vehicle_type, v.capacity, v.driver_name, v.driver_phone, carVendorName(v, world), v.active ? "yes" : "no", v.notes]),
    );
    if (world.vendors.length)
      addSheet(
        wb,
        "Cab vendors",
        ["Vendor", "Contact person", "Phone", "Other phone", "Email", "Trips", "Notes"],
        world.vendors.map((c) => [c.name, c.contact_name, c.phone, c.alt_phone, c.email, vendorTrips(c, world).length, c.notes]),
      );
    addSheet(
      wb,
      "Group trips",
      ["What", "Status", "Leaves", "Return", "From", "To", "Buses needed", "Seats each", "Buses (number · driver · phone)", "In-charges", "Who travels", "Notes"],
      world.groupTrips.map((t) => [
        t.title, LABELS.groupTripStatus[t.status], when(t.starts_at), when(t.return_at), pl(t.from_place_id), pl(t.to_place_id), t.buses_needed, t.seats_each,
        t.vehicle_ids.map((id) => world.byId.vehicle.get(id)).filter(Boolean).map((v) => [v!.reg_number, v!.driver_name, v!.driver_phone].filter(Boolean).join(" · ")).join("; "),
        [...t.incharge_ids.map((id) => world.byId.profile.get(id)).filter(Boolean).map((p) => `${personName(p)}${p!.phone ? ` ${p!.phone}` : ""}`), ...t.other_incharges.map((p) => `${p.name}${p.phone ? ` ${p.phone}` : ""}`)].join("; "),
        t.passengers, t.notes,
      ]),
    );
    addSheet(
      wb,
      "Tasks",
      ["Title", "Area", "Status", "Priority", "Assignee", "Due", "Guest", "Details"],
      world.tasks.map((t) => [t.title, LABELS.taskCategory[t.category], LABELS.taskStatus[t.status], LABELS.taskPriority[t.priority], t.assignee_id ? personName(world.byId.profile.get(t.assignee_id)) : "", when(t.due_at), t.dignitary_id ? g(t.dignitary_id) : "", t.description]),
    );
  }

  const buf = await wb.xlsx.writeBuffer();
  const name = request.nextUrl.searchParams.get("template") ? "travel-desk-import-template.xlsx" : `travel-desk-${istDayKey(new Date())}.xlsx`;
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
