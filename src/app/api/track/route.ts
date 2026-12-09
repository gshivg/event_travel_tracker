import { NextResponse, type NextRequest } from "next/server";
import { anonClient } from "@/lib/supabase/anon";

/**
 * Location endpoint for the free "Traccar Client" phone app (keeps sending in the background).
 * In the app set:  Server URL = https://<your-site>/api/track   Device identifier = the buggy's link code.
 * Accepts the OsmAnd format (?id=&lat=&lon=&accuracy=) and the newer JSON format.
 */
async function handle(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  let id = q.get("id") ?? q.get("deviceid");
  let lat = q.get("lat");
  let lon = q.get("lon") ?? q.get("lng");
  let acc = q.get("accuracy");

  if (req.method === "POST" && (!id || !lat)) {
    const type = req.headers.get("content-type") ?? "";
    try {
      if (type.includes("json")) {
        const j = await req.json();
        const c = j?.location?.coords ?? j?.coords ?? j;
        id = id ?? j?.device_id ?? j?.id ?? j?.deviceId ?? null;
        lat = lat ?? String(c?.latitude ?? c?.lat ?? "");
        lon = lon ?? String(c?.longitude ?? c?.lon ?? "");
        acc = acc ?? (c?.accuracy != null ? String(c.accuracy) : null);
      } else {
        const f = new URLSearchParams(await req.text());
        id = id ?? f.get("id");
        lat = lat ?? f.get("lat");
        lon = lon ?? f.get("lon");
        acc = acc ?? f.get("accuracy");
      }
    } catch {
      /* fall through to validation */
    }
  }

  const la = Number(lat), lo = Number(lon);
  if (!id || !lat || !lon || !Number.isFinite(la) || !Number.isFinite(lo)) return new NextResponse("Bad request", { status: 400 });
  const { error } = await anonClient().rpc("report_buggy_location", {
    p_token: id.trim(),
    p_lat: la,
    p_lng: lo,
    p_accuracy: acc && Number.isFinite(Number(acc)) ? Number(acc) : null,
  });
  if (error) return new NextResponse(error.message.includes("INVALID") ? "Unknown device" : "Error", { status: error.message.includes("INVALID") ? 404 : 400 });
  return new NextResponse("OK");
}

export const GET = handle;
export const POST = handle;
