"use server";

import { revalidatePath } from "next/cache";
import { getSupabase, requireMember } from "@/lib/auth";

/** New secret calendar link; the old one stops working. */
export async function resetCalendarLink() {
  const me = await requireMember();
  const supabase = await getSupabase();
  await supabase.from("calendar_tokens").delete().eq("user_id", me.id);
  await supabase.from("calendar_tokens").insert({ user_id: me.id });
  revalidatePath("/duty");
  revalidatePath("/profile");
}
