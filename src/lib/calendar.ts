import "server-only";
import { getSupabase } from "./auth";
import { appUrl } from "./mail";

/** The signed-in person's secret calendar link (made on first use). Null until migration 005 is run. */
export async function myCalendarLinks(userId: string) {
  const supabase = await getSupabase();
  let { data } = await supabase.from("calendar_tokens").select("token").eq("user_id", userId).maybeSingle();
  if (!data) {
    const res = await supabase.from("calendar_tokens").insert({ user_id: userId }).select("token").single();
    if (res.error) return null;
    data = res.data;
  }
  const https = `${appUrl()}/api/calendar/${data.token}.ics`;
  const webcal = https.replace(/^https?:/, "webcal:");
  return {
    https,
    webcal,
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent("Travel Desk duties")}`,
  };
}
