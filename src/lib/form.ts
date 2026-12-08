import { fromInput } from "./time";

/** Trimmed string or null. */
export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
};
export const num = (fd: FormData, k: string) => {
  const s = str(fd, k);
  if (s == null) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
export const dt = (fd: FormData, k: string) => fromInput(fd.get(k));
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

/** Turn a Supabase/Postgres error into something a volunteer can read. */
export function friendly(e: { message?: string; code?: string } | null | undefined) {
  if (!e) return "Something went wrong";
  if (e.code === "42501" || /row-level security/i.test(e.message ?? "")) return "You don't have permission to do that.";
  if (e.code === "23505") return "That already exists (duplicate).";
  if (e.code === "23503") return "This is still used elsewhere (e.g. a place used by a stay or transfer).";
  return e.message ?? "Something went wrong";
}
