"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { friendly, str } from "@/lib/form";
import type { FormState } from "@/components/forms";

export async function saveVendor(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    name: str(fd, "name"),
    contact_name: str(fd, "contact_name"),
    phone: str(fd, "phone"),
    alt_phone: str(fd, "alt_phone"),
    email: str(fd, "email"),
    notes: str(fd, "notes"),
  };
  if (!row.name) return { error: "Give the vendor's name, e.g. the travel agency." };
  const res = id ? await supabase.from("cab_vendors").update(row).eq("id", id) : await supabase.from("cab_vendors").insert(row);
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/", "layout");
  redirect("/transfers#vendors");
}

export async function deleteVendor(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("cab_vendors").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/transfers#vendors");
}
