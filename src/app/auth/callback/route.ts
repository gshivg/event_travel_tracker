import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const errDesc = (searchParams.get("error_description") ?? "").toLowerCase();

  if (errDesc) {
    // The database refuses sign-ups from emails that are not on the invite list.
    const reason = errDesc.includes("saving new user") || errDesc.includes("not_invited") || errDesc.includes("invite") ? "not_invited" : "auth";
    return NextResponse.redirect(`${origin}/login?error=${reason}`);
  }
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
  }
  return NextResponse.redirect(`${origin}/login?error=auth`);
}
