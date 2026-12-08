"use server";

import { revalidatePath } from "next/cache";
import { getSupabase, requireAdmin } from "@/lib/auth";
import { friendly, str } from "@/lib/form";
import type { FormState } from "@/components/forms";

export async function inviteMember(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await getSupabase();
  const emails = (str(fd, "emails") ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!emails.length) return { error: "Enter at least one email." };
  const bad = emails.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (bad.length) return { error: `Not valid: ${bad.join(", ")}` };
  const role = str(fd, "role") ?? "volunteer";
  const name = emails.length === 1 ? str(fd, "full_name") : null;
  const { error } = await supabase.from("allowed_emails").upsert(emails.map((email) => ({ email, role, full_name: name })));
  if (error) return { error: friendly(error) };
  revalidatePath("/team");
  return { ok: `Invited ${emails.length}. They can now sign in at the site with an email code.` };
}

export async function setRole(email: string, fd: FormData) {
  await requireAdmin();
  const supabase = await getSupabase();
  await supabase.from("allowed_emails").update({ role: str(fd, "role") }).eq("email", email);
  revalidatePath("/", "layout");
}

export async function removeMember(email: string) {
  await requireAdmin();
  const supabase = await getSupabase();
  await supabase.from("allowed_emails").delete().eq("email", email);
  revalidatePath("/", "layout");
}
