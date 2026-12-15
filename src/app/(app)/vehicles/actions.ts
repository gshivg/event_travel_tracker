"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { bool, dt, friendly, num, str } from "@/lib/form";
import { parseNamePhoneLines } from "@/lib/phone";
import type { FormState } from "@/components/forms";

export async function saveVehicle(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    reg_number: str(fd, "reg_number")?.toUpperCase().replace(/\s+/g, " ") ?? null,
    vehicle_type: str(fd, "vehicle_type"),
    capacity: num(fd, "capacity"),
    driver_name: str(fd, "driver_name"),
    driver_phone: str(fd, "driver_phone"),
    notes: str(fd, "notes"),
    active: bool(fd, "active"),
    // After migration 007 the form picks a vendor record; before it, the vendor is typed.
    ...(fd.has("vendor_id") ? { vendor_id: str(fd, "vendor_id"), vendor: null } : { vendor: str(fd, "vendor") }),
  };
  const vendorSet = "vendor_id" in row ? !!row.vendor_id : !!row.vendor;
  if (!row.reg_number && !row.vehicle_type && !row.driver_name && !row.driver_phone && !vendorSet)
    return { error: "Give at least a vehicle number, a type, a driver or a cab vendor." };
  const res = id
    ? await supabase.from("vehicles").update(row).eq("id", id).select("id").single()
    : await supabase.from("vehicles").insert(row).select("id").single();
  // Before migration 010 the number is still required by the database.
  if (res.error?.code === "23502" && !row.reg_number)
    return { error: "Saving a car without a number needs a database update: an admin runs supabase/migrations/010_optional_car_number.sql (Supabase → SQL Editor). Until then, enter the number." };
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/", "layout");
  redirect("/vehicles");
}

export async function deleteVehicle(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("vehicles").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/vehicles");
}

export async function saveGroupTrip(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const ids = (k: string) => fd.getAll(k).map(String).filter(Boolean);
  const row = {
    title: str(fd, "title"),
    status: str(fd, "status") ?? "planned",
    starts_at: dt(fd, "starts_at"),
    return_at: dt(fd, "return_at"),
    from_place_id: str(fd, "from_place_id"),
    to_place_id: str(fd, "to_place_id"),
    buses_needed: num(fd, "buses_needed"),
    seats_each: num(fd, "seats_each"),
    passengers: str(fd, "passengers"),
    vehicle_ids: ids("vehicle_ids"),
    incharge_ids: ids("incharge_ids"),
    other_incharges: parseNamePhoneLines(String(fd.get("other_incharges") ?? "")),
    notes: str(fd, "notes"),
    ...(fd.has("vendor_id") ? { vendor_id: str(fd, "vendor_id") } : {}),
  };
  if (!row.title) return { error: "Give it a name, e.g. Banquet buses." };
  if (row.starts_at && row.return_at && row.return_at < row.starts_at) return { error: "The return time is before the departure time." };
  const res = id ? await supabase.from("group_trips").update(row).eq("id", id) : await supabase.from("group_trips").insert(row);
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/", "layout");
  redirect("/vehicles#incharges");
}

export async function setGroupTripStatus(id: string, fd: FormData) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("group_trips").update({ status: str(fd, "status") }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteGroupTrip(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("group_trips").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/vehicles#incharges");
}
