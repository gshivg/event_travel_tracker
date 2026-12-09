"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager } from "@/lib/auth";
import { friendly, num, str } from "@/lib/form";
import { campusPath } from "@/lib/routing";
import type { FormState } from "@/components/forms";
import type { BuggyStatus, Place } from "@/lib/types";

const COLORS = ["#2563eb", "#16a34a", "#dc2626", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#4b5563"];

export async function saveBuggy(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    name: str(fd, "name"),
    driver_name: str(fd, "driver_name"),
    driver_phone: str(fd, "driver_phone"),
    seats: num(fd, "seats"),
    status: (str(fd, "status") ?? "available") as BuggyStatus,
    route_id: str(fd, "route_id"),
    notes: str(fd, "notes"),
  };
  if (!row.name) return { error: "Give the buggy a name, e.g. Buggy 1." };
  const res = id ? await supabase.from("buggies").update(row).eq("id", id) : await supabase.from("buggies").insert(row);
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/buggies");
  redirect("/buggies");
}

export async function setBuggyStatus(id: string, fd: FormData) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("buggies").update({ status: str(fd, "status") }).eq("id", id);
  revalidatePath("/buggies");
}

export async function setBuggyRoute(id: string, fd: FormData) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("buggies").update({ route_id: str(fd, "route_id") }).eq("id", id);
  revalidatePath("/buggies");
}

export async function deleteBuggy(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("buggies").delete().eq("id", id);
  revalidatePath("/buggies");
  redirect("/buggies");
}

/** Makes a new tracking link (the old one stops working). */
export async function resetTrackingLink(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("buggy_tokens").delete().eq("buggy_id", id);
  await supabase.from("buggy_tokens").insert({ buggy_id: id });
  revalidatePath("/buggies");
}

export async function saveRoute(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  let stops: string[] = [];
  try {
    stops = (JSON.parse(String(fd.get("stops") ?? "[]")) as string[]).filter(Boolean);
  } catch {
    return { error: "Stops could not be read." };
  }
  const name = str(fd, "name");
  if (!name) return { error: "Give the route a name." };
  if (stops.length < 2) return { error: "A route needs at least two stops." };
  const { data: places } = await supabase.from("places").select("*").in("id", stops);
  const byId = new Map(((places ?? []) as Place[]).map((p) => [p.id, p]));
  const ordered = stops.map((s) => byId.get(s)).filter(Boolean) as Place[];
  const missing = ordered.filter((p) => p.lat == null).map((p) => p.name);
  const path = await campusPath(ordered);
  const row = {
    name,
    color: str(fd, "color") ?? COLORS[0],
    stops,
    geometry: path.line.length >= 2 ? path.line : null,
    km: path.line.length >= 2 ? path.km : null,
    notes: str(fd, "notes"),
  };
  const res = id ? await supabase.from("buggy_routes").update(row).eq("id", id) : await supabase.from("buggy_routes").insert(row);
  if (res.error) return { error: friendly(res.error) };
  revalidatePath("/buggies");
  if (missing.length) return { error: `Saved, but these stops have no map location yet, so they are not on the map line: ${missing.join(", ")}.` };
  redirect("/buggies");
}

export async function deleteRoute(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("buggy_routes").delete().eq("id", id);
  revalidatePath("/buggies");
  redirect("/buggies");
}

export async function setIncharge(fd: FormData) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("app_settings").update({ buggy_incharge_id: str(fd, "incharge") }).eq("id", 1);
  revalidatePath("/buggies");
}
