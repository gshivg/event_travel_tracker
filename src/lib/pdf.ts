import "server-only";
import { jsPDF } from "jspdf";
import { autoTable, type CellInput, type Styles } from "jspdf-autotable";
import { fmtDateTime } from "./time";

type Cell = string | number | null | undefined;

/**
 * The built-in PDF fonts only cover Latin-1, so swap the few other characters the app uses
 * and drop anything else (rather than printing garbage).
 */
export function pdfText(v: Cell): string {
  if (v == null) return "";
  return String(v)
    .replace(/[→⟶]/g, "->")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/•/g, "·")
    .replace(/₹/g, "Rs ")
    .replace(/ | /g, " ")
    .replace(/[^\n\x20-\x7e\xa0-\xff]/g, "")
    .trim();
}

const MARGIN = 32;
/** Cells that flag a gap are printed in red. */
const GAP = /^(NOT ASSIGNED|NO CAR ASSIGNED|NO CAR ARRANGED|no room yet|not entered|missing|no vehicle yet)$|no vehicle yet$|^CAR AWAITED|^NO BUS ASSIGNED$/;
const INK: [number, number, number] = [24, 24, 27];
const MUTED: [number, number, number] = [113, 113, 122];

/** A landscape A4 report: title block, headings, notes and tables; header and page numbers on every page. */
export class PdfReport {
  private doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  private y = MARGIN;
  private readonly width = this.doc.internal.pageSize.getWidth();
  private readonly height = this.doc.internal.pageSize.getHeight();

  constructor(
    private readonly event: string,
    private readonly title: string,
    sub?: string,
    /** Bottom-left line on every page. */
    private readonly footer = "Private: contains phone numbers. Do not forward outside the team.",
  ) {
    this.doc.setProperties({ title: `${event} - ${title}`, creator: "Travel Desk" });
    this.doc.setTextColor(...INK);
    this.doc.setFont("helvetica", "bold").setFontSize(18);
    this.doc.text(pdfText(title), MARGIN, this.y + 14);
    this.doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...MUTED);
    this.doc.text(pdfText(`${event} · as of ${fmtDateTime(new Date().toISOString())} IST${sub ? ` · ${sub}` : ""}`), MARGIN, this.y + 30);
    this.y += 46;
  }

  private room(needed: number) {
    if (this.y + needed > this.height - MARGIN - 20) {
      this.doc.addPage();
      this.y = MARGIN + 14;
    }
  }

  heading(text: string) {
    this.room(60);
    this.y += 8;
    this.doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...INK);
    this.doc.text(pdfText(text), MARGIN, this.y);
    this.y += 8;
  }

  note(text: string) {
    this.room(20);
    this.doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...MUTED);
    const lines = this.doc.splitTextToSize(pdfText(text), this.width - 2 * MARGIN);
    this.y += 4;
    this.doc.text(lines, MARGIN, this.y + 6);
    this.y += lines.length * 11 + 4;
  }

  /** `widths` (points) for columns that need a fixed size; the rest share the space. */
  table(head: string[], rows: Cell[][], widths: Record<number, number> = {}) {
    if (!rows.length) {
      this.note("Nothing here yet.");
      return;
    }
    const columnStyles: Record<number, Partial<Styles>> = {};
    for (const [i, w] of Object.entries(widths)) columnStyles[Number(i)] = { cellWidth: w };
    autoTable(this.doc, {
      head: [head.map(pdfText)],
      body: rows.map((r) => r.map((c) => pdfText(c) as CellInput)),
      startY: this.y + 4,
      margin: { left: MARGIN, right: MARGIN, top: MARGIN + 14, bottom: MARGIN + 10 },
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8, cellPadding: 3, textColor: INK, lineColor: [212, 212, 216], lineWidth: 0.5, overflow: "linebreak", valign: "top" },
      headStyles: { fillColor: [244, 244, 245], textColor: INK, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [250, 250, 250] },
      columnStyles,
      rowPageBreak: "avoid",
      didParseCell: (d) => {
        if (d.section === "body" && GAP.test(String(d.cell.raw ?? ""))) {
          d.cell.styles.textColor = [185, 28, 28];
          d.cell.styles.fontStyle = "bold";
        }
      },
    });
    this.y = (this.doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  }

  /** Running header, footer and page numbers, then the file bytes. */
  finish(): ArrayBuffer {
    const pages = this.doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      this.doc.setPage(i);
      this.doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
      if (i > 1) this.doc.text(pdfText(`${this.event} · ${this.title}`), MARGIN, MARGIN);
      this.doc.text(pdfText(this.footer), MARGIN, this.height - MARGIN + 8);
      this.doc.text(`Page ${i} of ${pages}`, this.width - MARGIN, this.height - MARGIN + 8, { align: "right" });
    }
    return this.doc.output("arraybuffer");
  }
}
