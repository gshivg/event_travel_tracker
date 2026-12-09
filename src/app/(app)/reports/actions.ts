"use server";

import { revalidatePath } from "next/cache";
import { getSupabase, requireManager } from "@/lib/auth";
import { pickDate, pickStr, readUpload } from "@/lib/excel";
import { friendly } from "@/lib/form";
import type { FormState } from "@/components/forms";
import type { Dignitary, Place } from "@/lib/types";

export async function importWorkbook(_: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .xlsx or .csv file." };
  if (file.size > 4 * 1024 * 1024) return { error: "File is larger than 4 MB." };

  let sheets;
  try {
    sheets = await readUpload(file);
  } catch {
    return { error: "Could not read that file. Save it as .xlsx or .csv and try again." };
  }
  const guests = sheets.attendees ?? sheets.dignitaries ?? sheets.guests ?? Object.values(sheets)[0] ?? [];
  const vehicles = sheets.vehicles ?? [];

  const [{ data: existing }, { data: placesData }] = await Promise.all([
    supabase.from("dignitaries").select("*"),
    supabase.from("places").select("*"),
  ]);
  const byName = new Map(((existing ?? []) as Dignitary[]).map((d) => [d.full_name.trim().toLowerCase(), d]));
  const places = (placesData ?? []) as Place[];
  const created = { guests: 0, updated: 0, flights: 0, stays: 0, vehicles: 0, places: 0 };
  const problems: string[] = [];

  const findPlace = async (label: string | null, kind: "airport" | "hotel") => {
    if (!label) return null;
    const l = label.toLowerCase();
    const hit =
      places.find((p) => p.code?.toLowerCase() === l) ??
      places.find((p) => p.name.toLowerCase() === l) ??
      places.find((p) => (kind === "airport" ? p.kind === "airport" : true) && p.name.toLowerCase().includes(l));
    if (hit) return hit.id;
    if (kind === "airport") {
      problems.push(`Airport "${label}" not found: add it on the Places page.`);
      return null;
    }
    const { data, error } = await supabase.from("places").insert({ name: label, kind: "hotel" }).select("*").single();
    if (error) return null;
    places.push(data as Place);
    created.places++;
    return data.id as string;
  };

  for (const [i, r] of guests.entries()) {
    const name = pickStr(r, "name", "full name", "attendee", "dignitary", "guest");
    if (!name) {
      problems.push(`Row ${i + 2}: no name, skipped.`);
      continue;
    }
    const fields = {
      full_name: name,
      designation: pickStr(r, "designation", "title"),
      organization: pickStr(r, "organisation", "organization", "institute", "affiliation"),
      category: pickStr(r, "category", "type", "role"),
      diet: pickStr(r, "diet", "food"),
      accessibility: pickStr(r, "accessibility", "special needs"),
      protocol_notes: pickStr(r, "protocol", "protocol notes"),
      notes: pickStr(r, "notes", "remarks"),
    };
    // "Team arranges travel/stay": yes/no columns if present; otherwise ticked when the row has flight/hotel details.
    const yesNo = (v: string | null) => (v == null ? null : /^(y|yes|true|1|team|✓|✔)$/i.test(v.trim()));
    const hasFlight = !!(pickStr(r, "arrival flight", "arr flight") || pickStr(r, "departure flight", "dep flight"));
    const hasHotel = !!pickStr(r, "hotel", "stay", "accommodation", "guest house");
    const travelFlag = yesNo(pickStr(r, "team arranges travel", "we arrange travel", "managed travel", "travel by team"));
    const stayFlag = yesNo(pickStr(r, "team arranges stay", "we arrange stay", "managed stay", "stay by team"));
    const flags = {
      manage_travel: travelFlag ?? (hasFlight ? true : null),
      manage_stay: stayFlag ?? (hasHotel ? true : null),
    };
    const clean = Object.fromEntries(Object.entries({ ...fields, ...flags }).filter(([, v]) => v != null));
    const prev = byName.get(name.toLowerCase());
    let id: string;
    if (prev) {
      const { error } = await supabase.from("dignitaries").update(clean).eq("id", prev.id);
      if (error) {
        problems.push(`${name}: ${friendly(error)}`);
        continue;
      }
      id = prev.id;
      created.updated++;
    } else {
      const { data, error } = await supabase.from("dignitaries").insert(clean).select("*").single();
      if (error) {
        problems.push(`${name}: ${friendly(error)}`);
        continue;
      }
      id = data.id;
      byName.set(name.toLowerCase(), data as Dignitary);
      created.guests++;
    }

    const contact = {
      phone: pickStr(r, "phone", "mobile", "contact"),
      email: pickStr(r, "email", "e-mail"),
      alt_contact_name: pickStr(r, "pa name", "assistant", "assistant name"),
      alt_contact_phone: pickStr(r, "pa phone", "assistant phone"),
    };
    if (Object.values(contact).some(Boolean))
      await supabase.from("dignitary_contacts").upsert({ dignitary_id: id, ...Object.fromEntries(Object.entries(contact).filter(([, v]) => v)) });

    for (const dir of ["arrival", "departure"] as const) {
      const num = pickStr(r, `${dir} flight`, dir === "arrival" ? "arr flight" : "dep flight");
      if (!num) continue;
      const flight_number = num.toUpperCase().replace(/\s+/g, " ");
      const when = pickDate(r, `${dir} time`, `${dir} date time`, `${dir} datetime`, dir === "arrival" ? "lands" : "departs");
      const airport_id = await findPlace(pickStr(r, `${dir} airport`), "airport");
      const row = {
        dignitary_id: id,
        direction: dir,
        flight_number,
        airport_id,
        origin: dir === "arrival" ? pickStr(r, "arrival from", "from") : null,
        destination: dir === "departure" ? pickStr(r, "departure to", "to") : null,
        scheduled_arr: dir === "arrival" ? when : null,
        scheduled_dep: dir === "departure" ? when : null,
        pnr: pickStr(r, `${dir} pnr`),
      };
      const { data: same } = await supabase.from("flights").select("id").eq("dignitary_id", id).eq("direction", dir).maybeSingle();
      const res = same
        ? await supabase.from("flights").update(Object.fromEntries(Object.entries(row).filter(([, v]) => v != null))).eq("id", same.id)
        : await supabase.from("flights").insert(row);
      if (res.error) problems.push(`${name} ${dir} flight: ${friendly(res.error)}`);
      else if (!same) created.flights++;
    }

    const hotel = pickStr(r, "hotel", "stay", "accommodation", "guest house");
    if (hotel) {
      const place_id = await findPlace(hotel, "hotel");
      const row = {
        dignitary_id: id,
        place_id,
        room_number: pickStr(r, "room", "room number"),
        check_in: pickDate(r, "check in", "checkin"),
        check_out: pickDate(r, "check out", "checkout"),
      };
      const { data: same } = await supabase.from("stays").select("id").eq("dignitary_id", id).neq("status", "cancelled").limit(1).maybeSingle();
      const res = same
        ? await supabase.from("stays").update(Object.fromEntries(Object.entries(row).filter(([, v]) => v != null))).eq("id", same.id)
        : await supabase.from("stays").insert(row);
      if (res.error) problems.push(`${name} stay: ${friendly(res.error)}`);
      else if (!same) created.stays++;
    }
  }

  for (const r of vehicles) {
    const reg = pickStr(r, "vehicle number", "vehicle", "number", "reg number", "registration");
    if (!reg) continue;
    const row = {
      reg_number: reg.toUpperCase().replace(/\s+/g, " "),
      vehicle_type: pickStr(r, "type", "vehicle type", "model"),
      capacity: Number(pickStr(r, "seats", "capacity")) || null,
      driver_name: pickStr(r, "driver", "driver name"),
      driver_phone: pickStr(r, "driver phone", "phone", "mobile"),
      vendor: pickStr(r, "vendor", "agency"),
    };
    const { error } = await supabase.from("vehicles").upsert(row, { onConflict: "reg_number" });
    if (error) problems.push(`${reg}: ${friendly(error)}`);
    else created.vehicles++;
  }

  revalidatePath("/", "layout");
  const summary = `Imported: ${created.guests} new attendees, ${created.updated} updated, ${created.flights} flights, ${created.stays} stays, ${created.vehicles} vehicles, ${created.places} new places.`;
  if (problems.length) return { error: `${summary}\n\nProblems:\n• ${problems.slice(0, 15).join("\n• ")}${problems.length > 15 ? `\n…and ${problems.length - 15} more` : ""}` };
  return { ok: summary };
}
