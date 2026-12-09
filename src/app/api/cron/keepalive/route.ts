import { NextResponse, type NextRequest } from "next/server";
import { anonClient } from "@/lib/supabase/anon";

/**
 * Called once a day by Vercel Cron (vercel.json) so the free Supabase project
 * is never paused for inactivity. It reads nothing private.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const supabase = anonClient();
  const { error } = await supabase.from("app_settings").select("id").limit(1);
  return NextResponse.json({ ok: !error, at: new Date().toISOString() });
}
