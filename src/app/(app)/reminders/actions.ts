"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireMember } from "@/lib/auth";
import { dt, friendly, str } from "@/lib/form";
import type { FormState } from "@/components/forms";

export async function saveReminder(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const supabase = await getSupabase();
  const row = {
    title: str(fd, "title"),
    notes: str(fd, "notes"),
    remind_at: dt(fd, "remind_at"),
    people: fd.getAll("people").map(String).filter((p) => p && p !== me.id),
  };
  if (!row.title) return { error: "What should we remind you about?" };
  if (!row.remind_at) return { error: "Pick when to remind." };
  const res = id ? await supabase.from("reminders").update(row).eq("id", id).select("id") : await supabase.from("reminders").insert(row).select("id");
  if (res.error) return { error: friendly(res.error) };
  if (!res.data?.length) return { error: "You can only change reminders you made or are tagged in." };
  revalidatePath("/", "layout");
  if (id) redirect("/reminders");
  return { ok: `Saved. ${row.people.length ? `${row.people.length} ${row.people.length === 1 ? "person" : "people"} notified.` : ""}` };
}

export async function setReminderDone(id: string, done: boolean) {
  await requireMember();
  const supabase = await getSupabase();
  await supabase.from("reminders").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function snoozeReminder(id: string, minutes: number) {
  await requireMember();
  const supabase = await getSupabase();
  await supabase.from("reminders").update({ remind_at: new Date(Date.now() + minutes * 60_000).toISOString() }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteReminder(id: string) {
  await requireMember();
  const supabase = await getSupabase();
  await supabase.from("reminders").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/reminders");
}
