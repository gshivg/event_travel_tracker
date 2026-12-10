import { NextResponse } from "next/server";
import { getMe, getSupabase } from "@/lib/auth";
import { loadBuggies, loadWorld } from "@/lib/data";
import { PDF_SECTIONS, sectionPdf, type PdfSection } from "@/lib/section-pdf";
import { istDayKey } from "@/lib/time";
import type { DignitaryContact } from "@/lib/types";

export async function GET(_req: Request, ctx: RouteContext<"/api/pdf/[section]">) {
  const me = await getMe();
  if (!me?.active) return new NextResponse("Not allowed", { status: 403 });
  const section = (await ctx.params).section.replace(/\.pdf$/, "") as PdfSection;
  if (!Object.hasOwn(PDF_SECTIONS, section)) return new NextResponse("Not found", { status: 404 });

  const supabase = await getSupabase();
  const [world, { data }, buggies] = await Promise.all([
    loadWorld(),
    supabase.from("dignitary_contacts").select("*"),
    section === "buggies" ? loadBuggies() : undefined,
  ]);
  const contacts = new Map(((data ?? []) as DignitaryContact[]).map((c) => [c.dignitary_id, c]));
  const pdf = sectionPdf(section, world, contacts, buggies);

  const file = `${PDF_SECTIONS[section].toLowerCase().replace(/\s+/g, "-")}-${istDayKey(new Date())}.pdf`;
  return new NextResponse(pdf.finish(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
