"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager, requireMember } from "@/lib/auth";
import { friendly, num, str } from "@/lib/form";
import { geocode, type GeoResult } from "@/lib/routing";
import { isShortMapsLink, parseCoords } from "@/lib/coords";
import type { FormState } from "@/components/forms";

export async function searchPlaces(q: string): Promise<GeoResult[]> {
  await requireMember();
  if (!q || q.trim().length < 3) return [];
  return geocode(q.trim());
}

export async function savePlace(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const row = {
    name: str(fd, "name"),
    kind: str(fd, "kind") ?? "other",
    code: str(fd, "code")?.toUpperCase() ?? null,
    address: str(fd, "address"),
    lat: num(fd, "lat"),
    lng: num(fd, "lng"),
    contact_phone: str(fd, "contact_phone"),
    notes: str(fd, "notes"),
  };
  if (!row.name) return { error: "Name is required." };
  if ((row.lat == null) !== (row.lng == null)) return { error: "Enter both latitude and longitude, or neither." };
  if (row.lat != null && (Math.abs(row.lat) > 90 || Math.abs(row.lng!) > 180)) return { error: "Coordinates look wrong." };
  const res = id
    ? await supabase.from("places").update(row).eq("id", id).select("id").single()
    : await supabase.from("places").insert(row).select("id").single();
  if (res.error) return { error: friendly(res.error) };
  // Coordinates changed: forget cached travel times for this place.
  if (id) await supabase.from("routes").delete().or(`from_place_id.eq.${id},to_place_id.eq.${id}`);
  revalidatePath("/", "layout");
  redirect(`/places/${res.data.id}`);
}

export async function deletePlace(id: string): Promise<void> {
  await requireManager();
  const supabase = await getSupabase();
  const { error } = await supabase.from("places").delete().eq("id", id);
  if (error) throw new Error(friendly(error));
  revalidatePath("/", "layout");
  redirect("/places");
}

/** Expand a maps.app.goo.gl share link and read the coordinates from where it points. */
export async function resolveMapsLink(url: string): Promise<{ lat: number; lng: number } | { error: string }> {
  await requireMember();
  if (!isShortMapsLink(url)) return { error: "Not a Google Maps share link." };
  let current = url.trim();
  try {
    for (let hop = 0; hop < 5; hop++) {
      const found = parseCoords(current);
      if (found) return found;
      const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0" } });
      const next = res.headers.get("location");
      if (!next) break;
      current = new URL(next, current).toString();
    }
    return parseCoords(current) ?? { error: "That link doesn't contain coordinates. In Google Maps, long-press the spot and copy the numbers instead." };
  } catch {
    return { error: "Couldn't open that link. In Google Maps, long-press the spot and copy the numbers instead." };
  }
}
