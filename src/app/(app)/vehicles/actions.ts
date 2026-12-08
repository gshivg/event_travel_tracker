"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { bool, friendly, num, str } from "@/lib/form";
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
    vendor: str(fd, "vendor"),
    notes: str(fd, "notes"),
    active: bool(fd, "active"),
  };
  if (!row.reg_number) return { error: "Vehicle number is required." };
  const res = id
    ? await supabase.from("vehicles").update(row).eq("id", id).select("id").single()
    : await supabase.from("vehicles").insert(row).select("id").single();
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
