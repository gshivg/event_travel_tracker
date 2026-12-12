import { NextResponse } from "next/server";
import { getMe, getSupabase } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { itineraryFileName, itineraryPdf } from "@/lib/itinerary-pdf";
import { loadLogos } from "@/lib/logos";
import { appendTickets, prepareTickets, type TicketFile } from "@/lib/ticket-attach";

/**
 * A guest's own itinerary (flights, cars, stay, contacts) as a PDF to email them.
 * ?events=id,id picks the events (without it: the ones ticked "for every guest").
 * ?tickets=1 attaches their uploaded flight tickets after the itinerary.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/itinerary/[id]">) {
  const me = await getMe();
  if (!me?.active) return new NextResponse("Not allowed", { status: 403 });
  const { id } = await ctx.params;
  const world = await loadWorld();
  const d = world.byId.dignitary.get(id);
  if (!d) return new NextResponse("Not found", { status: 404 });

  const params = new URL(req.url).searchParams;
  const picked = params.get("events");
  const eventIds = picked == null ? world.events.filter((e) => e.for_all).map((e) => e.id) : picked.split(",").filter(Boolean);
  const logos = loadLogos();
  const now = new Date();

  let body: ArrayBuffer | Uint8Array;
  if (params.get("tickets") === "1") {
    // Arrival first, then departure; one copy of a ticket shared by both flights.
    const flights = world.flights
      .filter((f) => f.dignitary_id === d.id && f.ticket_path)
      .sort((a, b) => (a.direction === b.direction ? 0 : a.direction === "arrival" ? -1 : 1));
    const supabase = await getSupabase();
    const files: TicketFile[] = [];
    const seen = new Map<string, TicketFile>();
    for (const f of flights) {
      const prev = seen.get(f.ticket_path!);
      if (prev) {
        prev.label += `, ${f.flight_number}`;
        continue;
      }
      const { data } = await supabase.storage.from("tickets").download(f.ticket_path!);
      if (!data) continue;
      const file = { label: f.flight_number, bytes: new Uint8Array(await data.arrayBuffer()) };
      seen.set(f.ticket_path!, file);
      files.push(file);
    }
    const { ready } = await prepareTickets(files);
    const itinerary = itineraryPdf(world, d, logos, now, eventIds, ready.map((t) => t.label));
    body = ready.length ? await appendTickets(itinerary, ready) : itinerary;
  } else {
    body = itineraryPdf(world, d, logos, now, eventIds);
  }

  return new NextResponse(body as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${itineraryFileName(d)}"`,
      "Cache-Control": "no-store",
    },
  });
}
