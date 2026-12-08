import { NextResponse, type NextRequest } from "next/server";
import { getMe, getSupabase } from "@/lib/auth";

/** Opens a ticket through a short-lived signed link (the bucket is private). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/tickets/[id]">) {
  const me = await getMe();
  if (!me?.active) return new NextResponse("Not allowed", { status: 403 });
  const { id } = await ctx.params;
  const supabase = await getSupabase();
  const { data } = await supabase.from("flights").select("ticket_path").eq("id", id).maybeSingle();
  if (!data?.ticket_path) return new NextResponse("No ticket", { status: 404 });
  const { data: signed, error } = await supabase.storage.from("tickets").createSignedUrl(data.ticket_path, 120);
  if (error || !signed) return new NextResponse("Could not open ticket", { status: 500 });
  return NextResponse.redirect(signed.signedUrl);
}
