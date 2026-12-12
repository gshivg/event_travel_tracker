import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface TicketFile {
  /** Flight number, shown above an image ticket and listed in the itinerary. */
  label: string;
  bytes: Uint8Array;
}

/** Vercel refuses responses over 4.5 MB: tickets that would push the PDF past this are left out. */
const MAX_TOTAL = 4_200_000;

const isPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;

type Ready = { label: string; kind: "pdf"; doc: PDFDocument; size: number } | { label: string; kind: "png" | "jpg"; bytes: Uint8Array; size: number };

/**
 * Checks which tickets can be attached (PDF, PNG or JPEG that opens, within the size limit), so the
 * itinerary can name them before it is drawn. Other files (e.g. HEIC photos) are skipped.
 */
export async function prepareTickets(files: TicketFile[], itineraryBytes = 200_000): Promise<{ ready: Ready[]; skipped: string[] }> {
  const ready: Ready[] = [];
  const skipped: string[] = [];
  let total = itineraryBytes;
  for (const f of files) {
    if (total + f.bytes.length > MAX_TOTAL) {
      skipped.push(f.label);
      continue;
    }
    try {
      if (isPdf(f.bytes)) ready.push({ label: f.label, kind: "pdf", doc: await PDFDocument.load(f.bytes, { ignoreEncryption: true }), size: f.bytes.length });
      else if (isPng(f.bytes)) ready.push({ label: f.label, kind: "png", bytes: f.bytes, size: f.bytes.length });
      else if (isJpg(f.bytes)) ready.push({ label: f.label, kind: "jpg", bytes: f.bytes, size: f.bytes.length });
      else {
        skipped.push(f.label);
        continue;
      }
      total += f.bytes.length;
    } catch {
      skipped.push(f.label);
    }
  }
  return { ready, skipped };
}

/** The itinerary followed by the tickets: PDF tickets page by page, image tickets one per A4 page. */
export async function appendTickets(itinerary: ArrayBuffer, tickets: Ready[]): Promise<Uint8Array> {
  const out = await PDFDocument.load(itinerary);
  const font = await out.embedFont(StandardFonts.HelveticaBold);
  for (const t of tickets) {
    if (t.kind === "pdf") {
      const pages = await out.copyPages(t.doc, t.doc.getPageIndices());
      pages.forEach((p) => out.addPage(p));
      continue;
    }
    const img = t.kind === "png" ? await out.embedPng(t.bytes) : await out.embedJpg(t.bytes);
    const page = out.addPage([595.28, 841.89]);
    const m = 36;
    page.drawText(`Flight ticket: ${t.label}`.replace(/[^\x20-\x7e]/g, ""), { x: m, y: 841.89 - m - 4, size: 11, font, color: rgb(0, 40 / 255, 85 / 255) });
    const box = { w: 595.28 - 2 * m, h: 841.89 - 2 * m - 26 };
    const scale = Math.min(box.w / img.width, box.h / img.height, 1.5);
    const w = img.width * scale;
    const h = img.height * scale;
    page.drawImage(img, { x: (595.28 - w) / 2, y: m + box.h - h, width: w, height: h });
  }
  return out.save();
}
