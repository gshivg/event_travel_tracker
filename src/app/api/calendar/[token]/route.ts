import { NextResponse, type NextRequest } from "next/server";
import { anonClient } from "@/lib/supabase/anon";
import { buildIcs } from "@/lib/ics";
import { feedEvents, type Feed } from "@/lib/calendar-feed";
import { appUrl } from "@/lib/mail";

/** Personal calendar feed. Calendar apps aren't logged in: the secret token in the link is the key. */
export async function GET(_: NextRequest, { params }: RouteContext<"/api/calendar/[token]">) {
  const token = (await params).token.replace(/\.ics$/i, "");
  const { data, error } = await anonClient().rpc("calendar_feed", { p_token: token });
  if (error || !data) return new NextResponse("Calendar link not valid. Get a new one from Duty sheets in the Travel Desk.", { status: 404 });
  const feed = data as Feed;
  const body = buildIcs(`${feed.settings?.event_name ?? "Travel Desk"} · ${feed.person}`, feedEvents(feed, appUrl()));
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="duties.ics"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
