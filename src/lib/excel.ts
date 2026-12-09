import "server-only";
import ExcelJS from "exceljs";

export type Row = Record<string, string | Date | null>;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Minimal CSV parser (handles quotes, commas and newlines inside quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

function toRows(matrix: (string | Date | null)[][]): Row[] {
  const [header, ...body] = matrix;
  if (!header) return [];
  const keys = header.map((h) => norm(String(h ?? "")));
  return body
    .map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? null])))
    .filter((r) => Object.values(r).some((v) => v != null && String(v).trim() !== ""));
}

function cellValue(v: ExcelJS.CellValue): string | Date | null {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("hyperlink" in v) return String((v as { text?: string }).text ?? "");
    return null;
  }
  return String(v);
}

/** Read an uploaded .xlsx or .csv into { sheetName(normalised): rows }. CSV → "dignitaries" (attendees). */
export async function readUpload(file: File): Promise<Record<string, Row[]>> {
  const buf = Buffer.from(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith(".csv")) {
    return { dignitaries: toRows(parseCsv(buf.toString("utf8").replace(/^﻿/, ""))) };
  }
  const wb = new ExcelJS.Workbook();
  // @ts-expect-error exceljs types expect the old Node Buffer type
  await wb.xlsx.load(buf);
  const out: Record<string, Row[]> = {};
  wb.eachSheet((ws) => {
    const matrix: (string | Date | null)[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals: (string | Date | null)[] = [];
      for (let c = 1; c <= ws.columnCount; c++) vals.push(cellValue(row.getCell(c).value));
      matrix.push(vals);
    });
    out[norm(ws.name)] = toRows(matrix);
  });
  return out;
}

/** Look up a cell by any of several header spellings. */
export function pick(r: Row, ...names: string[]): string | Date | null {
  for (const n of names) {
    const v = r[norm(n)];
    if (v != null && String(v).trim() !== "") return v instanceof Date ? v : String(v).trim();
  }
  return null;
}
export const pickStr = (r: Row, ...names: string[]) => {
  const v = pick(r, ...names);
  return v == null ? null : v instanceof Date ? v.toISOString() : v;
};

/**
 * Date/time from a sheet, always meaning IST wall-clock time.
 * Excel cells arrive as Dates whose UTC fields are the typed wall-clock values.
 * Text: "2026-12-20 14:30", "20/12/2026 14:30", "20-12-2026 2:30 PM".
 */
export function pickDate(r: Row, ...names: string[]): string | null {
  const v = pick(r, ...names);
  if (v == null) return null;
  if (v instanceof Date) {
    const p = (n: number) => String(n).padStart(2, "0");
    return new Date(
      `${v.getUTCFullYear()}-${p(v.getUTCMonth() + 1)}-${p(v.getUTCDate())}T${p(v.getUTCHours())}:${p(v.getUTCMinutes())}:00+05:30`,
    ).toISOString();
  }
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  let y, mo, d, h, mi, ap;
  if (m) [, y, mo, d, h, mi, ap] = m;
  else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})[ T,]+(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
    if (!m) return null;
    [, d, mo, y, h, mi, ap] = m;
  }
  let hour = Number(h);
  if (ap?.toLowerCase() === "pm" && hour < 12) hour += 12;
  if (ap?.toLowerCase() === "am" && hour === 12) hour = 0;
  const p = (n: string | number) => String(n).padStart(2, "0");
  const dt = new Date(`${y}-${p(mo!)}-${p(d!)}T${p(hour)}:${p(mi!)}:00+05:30`);
  return isNaN(dt.getTime()) ? null : dt.toISOString();
}
