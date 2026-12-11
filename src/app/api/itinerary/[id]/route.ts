import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { itineraryFileName, itineraryPdf } from "@/lib/itinerary-pdf";
import { loadLogos } from "@/lib/logos";

/** A guest's own itinerary (flights, cars, stay, contacts) as a PDF to email them. */
export async function GET(_req: Request, ctx: RouteContext<"/api/itinerary/[id]">) {
  const me = await getMe();
  if (!me?.active) return new NextResponse("Not allowed", { status: 403 });
  const { id } = await ctx.params;
  const world = await loadWorld();
  const d = world.byId.dignitary.get(id);
  if (!d) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(itineraryPdf(world, d, loadLogos()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${itineraryFileName(d)}"`,
      "Cache-Control": "no-store",
    },
  });
}
