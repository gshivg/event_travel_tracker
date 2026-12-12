"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager, requireMember } from "@/lib/auth";
import { dt, friendly, str } from "@/lib/form";
import { fetchLiveFlight } from "@/lib/flights";
import { rescheduleForFlight } from "@/lib/transfer-schedule";
import type { FormState } from "@/components/forms";
import type { Flight, Place } from "@/lib/types";
import { flightLooksReversed } from "@/lib/route-check";

const MAX_TICKET = 4 * 1024 * 1024;

export async function saveFlight(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const flight_number = str(fd, "flight_number")?.toUpperCase().replace(/\s+/g, " ") ?? null;
  const row = {
    dignitary_id: str(fd, "dignitary_id"),
    direction: str(fd, "direction") ?? "arrival",
    flight_number,
    airline: str(fd, "airline"),
    origin: str(fd, "origin"),
    destination: str(fd, "destination"),
    airport_id: str(fd, "airport_id"),
    terminal: str(fd, "terminal"),
    scheduled_dep: dt(fd, "scheduled_dep"),
    scheduled_arr: dt(fd, "scheduled_arr"),
    pnr: str(fd, "pnr"),
    notes: str(fd, "notes"),
    // Only after migration 011 does the form send a seat.
    ...(fd.has("seat") ? { seat: str(fd, "seat")?.toUpperCase().replace(/\s+/g, "") ?? null } : {}),
  };
  if (!row.dignitary_id) return { error: "Choose a dignitary." };
  if (!row.flight_number) return { error: "Flight number is required." };
  if (row.direction === "arrival" && !row.scheduled_arr) return { error: "Enter the arrival (landing) time." };
  if (row.direction === "departure" && !row.scheduled_dep) return { error: "Enter the departure time." };

  // An arrival typed as "DED → BLR" (our airport first) is the wrong way round: fix it.
  if (row.airport_id) {
    const { data: airport } = await supabase.from("places").select("*").eq("id", row.airport_id).maybeSingle();
    if (flightLooksReversed(row as Pick<Flight, "direction" | "origin" | "destination">, airport as Place | null))
      [row.origin, row.destination] = [row.destination, row.origin];
  }

  // A changed schedule invalidates old live estimates.
  let reset = {};
  if (id) {
    const { data: prev } = await supabase.from("flights").select("scheduled_dep, scheduled_arr, flight_number").eq("id", id).single();
    if (prev && (prev.scheduled_dep !== row.scheduled_dep || prev.scheduled_arr !== row.scheduled_arr || prev.flight_number !== row.flight_number))
      reset = { estimated_dep: null, estimated_arr: null, live_status: null };
  }
  const res = id
    ? await supabase.from("flights").update({ ...row, ...reset }).eq("id", id).select("id").single()
    : await supabase.from("flights").insert(row).select("id").single();
  if (res.error) return { error: friendly(res.error) };
  const flightId = res.data.id as string;

  const file = fd.get("ticket");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_TICKET) return { error: "Ticket file is larger than 4 MB. The flight was saved without it." };
    const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-80);
    const path = `${flightId}/${Date.now()}-${safe}`;
    const up = await supabase.storage.from("tickets").upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (up.error) return { error: `Flight saved, but the ticket upload failed: ${up.error.message}` };
    await supabase.from("flights").update({ ticket_path: path }).eq("id", flightId);
  }

  if (id) await rescheduleForFlight(supabase, flightId);
  revalidatePath("/", "layout");
  redirect(`/flights/${flightId}`);
}

export async function refreshFlight(id: string): Promise<FormState> {
  await requireMember();
  const supabase = await getSupabase();
  const { data } = await supabase.from("flights").select("*").eq("id", id).single();
  if (!data) return { error: "Flight not found" };
  const live = await fetchLiveFlight(data as Flight);
  if (!live.ok) return { error: live.error };
  const { error } = await supabase.rpc("set_flight_live", {
    p_id: id,
    p_status: live.data.status,
    p_est_dep: live.data.estimated_dep,
    p_est_arr: live.data.estimated_arr,
  });
  if (error) return { error: friendly(error) };
  await rescheduleForFlight(supabase, id);
  revalidatePath("/", "layout");
  return { ok: `Updated: ${live.data.status}` };
}

/** Refresh every flight landing/departing within the next 12 hours (or in the last 2). */
export async function refreshUpcomingFlights(): Promise<FormState> {
  await requireMember();
  const supabase = await getSupabase();
  const from = new Date(Date.now() - 2 * 3600_000).toISOString();
  const to = new Date(Date.now() + 12 * 3600_000).toISOString();
  const { data } = await supabase
    .from("flights")
    .select("id")
    .or(`and(scheduled_arr.gte.${from},scheduled_arr.lte.${to}),and(scheduled_dep.gte.${from},scheduled_dep.lte.${to})`);
  let ok = 0;
  const errors: string[] = [];
  for (const f of data ?? []) {
    const r = await refreshFlight(f.id);
    if (r?.ok) ok++;
    else if (r?.error) errors.push(r.error);
  }
  revalidatePath("/", "layout");
  if (!data?.length) return { ok: "No flights in the next 12 hours." };
  return errors.length && !ok ? { error: errors[0] } : { ok: `Refreshed ${ok} of ${data.length} flights.` };
}

/** Manual override (e.g. from the airline's SMS) — any member. */
export async function setManualEstimate(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireMember();
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_flight_live", {
    p_id: id,
    p_status: str(fd, "live_status") ?? "updated manually",
    p_est_dep: dt(fd, "estimated_dep"),
    p_est_arr: dt(fd, "estimated_arr"),
  });
  if (error) return { error: friendly(error) };
  await rescheduleForFlight(supabase, id);
  revalidatePath("/", "layout");
  return { ok: "Saved. Linked transfers were re-timed." };
}

export async function removeTicket(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  const { data } = await supabase.from("flights").select("ticket_path").eq("id", id).single();
  if (data?.ticket_path) await supabase.storage.from("tickets").remove([data.ticket_path]);
  await supabase.from("flights").update({ ticket_path: null }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteFlight(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  const { data } = await supabase.from("flights").select("ticket_path, dignitary_id").eq("id", id).single();
  if (data?.ticket_path) await supabase.storage.from("tickets").remove([data.ticket_path]);
  await supabase.from("flights").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect(data?.dignitary_id ? `/attendees/${data.dignitary_id}` : "/flights");
}

/** Swap a flight's From/To codes (for one entered the wrong way round). */
export async function swapFlightRoute(id: string): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const { data: f } = await supabase.from("flights").select("origin, destination").eq("id", id).single();
  if (!f) return { error: "Flight not found" };
  const { error } = await supabase.from("flights").update({ origin: f.destination, destination: f.origin }).eq("id", id);
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
}
