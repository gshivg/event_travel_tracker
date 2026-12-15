import { NextResponse } from "next/server";
import { getMe, getSupabase } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { driverDutyPdf, masterSheetPdf, timelinePdf, vendorDutyPdf, volunteerDutyPdf } from "@/lib/duty-pdf";
import { personName } from "@/lib/people";
import { istDayKey } from "@/lib/time";
import type { DignitaryContact } from "@/lib/types";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "sheet";

/** Duty sheets (vehicle = driver, volunteer, vendor), a day's timeline and the master sheet, as a direct PDF download. */
export async function GET(_req: Request, ctx: RouteContext<"/api/duty/[kind]/[id]">) {
  const me = await getMe();
  if (!me?.active) return new NextResponse("Not allowed", { status: 403 });
  const { kind, id: raw } = await ctx.params;
  const id = raw.replace(/\.pdf$/, "");
  const w = await loadWorld();

  let pdf = null;
  let name = "";
  if (kind === "vehicle") {
    pdf = driverDutyPdf(w, id);
    const v = w.byId.vehicle.get(id);
    name = `driver-${slug([v?.driver_name, v?.reg_number].filter(Boolean).join(" "))}`;
  } else if (kind === "vendor") {
    pdf = vendorDutyPdf(w, id);
    name = `vendor-${slug(w.byId.vendor.get(id)?.name ?? "")}`;
  } else if (kind === "volunteer") {
    const guests = w.dignitaries.filter((d) => d.liaison_id === id).map((d) => d.id);
    const { data } = guests.length ? await (await getSupabase()).from("dignitary_contacts").select("*").in("dignitary_id", guests) : { data: [] };
    pdf = volunteerDutyPdf(w, id, new Map(((data ?? []) as DignitaryContact[]).map((c) => [c.dignitary_id, c])));
    name = `duty-${slug(personName(w.byId.profile.get(id)))}`;
  } else if (kind === "timeline" && /^\d{4}-\d{2}-\d{2}$/.test(id)) {
    pdf = timelinePdf(w, id);
    name = `timeline-${id}`;
  } else if (kind === "master") {
    pdf = masterSheetPdf(w);
    name = "attendee-master-sheet";
  }
  if (!pdf) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(pdf.finish(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}-${istDayKey(new Date())}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
