"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { dt, friendly, str } from "@/lib/form";
import type { FormState } from "@/components/forms";

export async function saveStay(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    dignitary_id: str(fd, "dignitary_id"),
    place_id: str(fd, "place_id"),
    room_number: str(fd, "room_number"),
    check_in: dt(fd, "check_in"),
    check_out: dt(fd, "check_out"),
    status: str(fd, "status") ?? "planned",
    sharing_with: str(fd, "sharing_with"),
    notes: str(fd, "notes"),
  };
  if (!row.dignitary_id) return { error: "Choose a dignitary." };
  if (!row.place_id) return { error: "Choose where they are staying." };
  if (row.check_in && row.check_out && row.check_out <= row.check_in) return { error: "Check-out must be after check-in." };
  const res = id
    ? await supabase.from("stays").update(row).eq("id", id).select("id").single()
    : await supabase.from("stays").insert(row).select("id").single();
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/", "layout");
  redirect(`/dignitaries/${row.dignitary_id}`);
}

export async function setStayStatus(id: string, fd: FormData) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("stays").update({ status: str(fd, "status") }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteStay(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("stays").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/stays");
}
