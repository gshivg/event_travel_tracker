"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { bool, friendly, str } from "@/lib/form";
import type { FormState } from "@/components/forms";

export async function saveDignitary(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    full_name: str(fd, "full_name"),
    designation: str(fd, "designation"),
    organization: str(fd, "organization"),
    category: str(fd, "category"),
    diet: str(fd, "diet"),
    accessibility: str(fd, "accessibility"),
    protocol_notes: str(fd, "protocol_notes"),
    notes: str(fd, "notes"),
    liaison_id: str(fd, "liaison_id"),
    // Sent only once migration 009 has added the columns (the form hides the fields before that).
    ...(fd.has("faculty_name") ? { faculty_name: str(fd, "faculty_name"), faculty_phone: str(fd, "faculty_phone") } : {}),
    manage_travel: bool(fd, "manage_travel"),
    manage_stay: bool(fd, "manage_stay"),
  };
  if (!row.full_name) return { error: "Name is required." };
  // Same faculty as another guest and no phone typed: reuse the number saved there.
  if ("faculty_name" in row && row.faculty_name && !row.faculty_phone) {
    const { data: same } = await supabase
      .from("dignitaries")
      .select("faculty_phone")
      .ilike("faculty_name", row.faculty_name.replace(/[%_\\]/g, "\\$&"))
      .not("faculty_phone", "is", null)
      .limit(1)
      .maybeSingle();
    if (same?.faculty_phone) row.faculty_phone = same.faculty_phone;
  }
  const res = id
    ? await supabase.from("dignitaries").update(row).eq("id", id).select("id").single()
    : await supabase.from("dignitaries").insert(row).select("id").single();
  if (res.error) return { error: friendly(res.error) };
  const contact = {
    dignitary_id: res.data.id,
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    alt_contact_name: str(fd, "alt_contact_name"),
    alt_contact_phone: str(fd, "alt_contact_phone"),
  };
  const c = await supabase.from("dignitary_contacts").upsert(contact);
  if (c.error) return { error: friendly(c.error) };
  revalidatePath("/", "layout");
  redirect(`/attendees/${res.data.id}`);
}

/** Tick/untick "we arrange travel/stay" straight from the list. */
export async function setManaged(id: string, field: "manage_travel" | "manage_stay", value: boolean) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("dignitaries").update({ [field]: value }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteDignitary(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("dignitaries").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/attendees");
}
