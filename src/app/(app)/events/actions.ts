"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { bool, dt, friendly, str } from "@/lib/form";
import type { FormState } from "@/components/forms";

export async function saveEvent(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    title: str(fd, "title"),
    starts_at: dt(fd, "starts_at"),
    ends_at: dt(fd, "ends_at"),
    place_id: str(fd, "place_id"),
    meet_at: dt(fd, "meet_at"),
    meet_place_id: str(fd, "meet_place_id"),
    group_trip_id: str(fd, "group_trip_id"),
    for_all: bool(fd, "for_all"),
    guest_note: str(fd, "guest_note"),
    notes: str(fd, "notes"),
  };
  if (!row.title) return { error: "Give it a name, e.g. Ganga Aarti visit." };
  if (row.starts_at && row.ends_at && row.ends_at < row.starts_at) return { error: "It ends before it starts." };
  if (row.meet_at && row.starts_at && row.meet_at > row.starts_at) return { error: "The meeting time is after the start time." };
  const res = id ? await supabase.from("events").update(row).eq("id", id) : await supabase.from("events").insert(row);
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/", "layout");
  redirect("/events");
}

export async function deleteEvent(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("events").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/events");
}
