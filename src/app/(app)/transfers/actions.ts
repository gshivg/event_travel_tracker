"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager, requireMember } from "@/lib/auth";
import { bool, dt, friendly, str } from "@/lib/form";
import { planTransfer } from "@/lib/transfer-schedule";
import { sendMail } from "@/lib/mail";
import type { FormState } from "@/components/forms";
import type { Flight, Place, TransferKind, TransferStatus } from "@/lib/types";
import { kindForFlight } from "@/lib/schedule";
import { transferLooksReversed } from "@/lib/route-check";
import { fmtDateTime } from "@/lib/time";

export async function saveTransfer(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  let kind = (str(fd, "kind") ?? "local") as TransferKind;
  const auto = bool(fd, "auto_schedule");
  const flightId = kind === "local" ? null : str(fd, "flight_id");
  // A linked flight decides the type: arrival → pickup, departure → drop.
  if (flightId) {
    const { data: f } = await supabase.from("flights").select("direction").eq("id", flightId).maybeSingle();
    if (f) kind = kindForFlight(f as Pick<Flight, "direction">);
  }
  const base = {
    dignitary_id: str(fd, "dignitary_id"),
    flight_id: flightId,
    kind,
    from_place_id: str(fd, "from_place_id"),
    to_place_id: str(fd, "to_place_id"),
    vehicle_id: str(fd, "vehicle_id"),
    escort_id: str(fd, "escort_id"),
    status: (str(fd, "status") ?? "planned") as TransferStatus,
    notes: str(fd, "notes"),
    auto_schedule: auto,
    show_pickup: bool(fd, "show_pickup"),
    show_drop: bool(fd, "show_drop"),
    show_dispatch: bool(fd, "show_dispatch"),
    // Only sent once migration 007 has added the column (the form hides the field before that).
    ...(fd.has("vendor_id") ? { vendor_id: str(fd, "vendor_id") } : {}),
  };
  if (!base.dignitary_id) return { error: "Choose a dignitary." };
  if (!base.from_place_id || !base.to_place_id) return { error: "Choose both the From and To places." };
  if (base.from_place_id === base.to_place_id) return { error: "From and To are the same place." };

  // A pickup entered as "Hostel → Airport" (or a drop as "Airport → Hostel") is the wrong way round: fix it.
  const { data: ends } = await supabase.from("places").select("*").in("id", [base.from_place_id, base.to_place_id]);
  const place = (pid: string) => (ends as Place[] | null)?.find((p) => p.id === pid);
  if (transferLooksReversed(kind, place(base.from_place_id), place(base.to_place_id)))
    [base.from_place_id, base.to_place_id] = [base.to_place_id, base.from_place_id];

  const plan = await planTransfer(supabase, { ...base, pickup_at: dt(fd, "pickup_at") }, { force: bool(fd, "refresh_route") });
  const row = auto
    ? { ...base, ...plan }
    : {
        ...base,
        pickup_at: dt(fd, "pickup_at"),
        dispatch_at: dt(fd, "dispatch_at"),
        reach_by: dt(fd, "reach_by") ?? plan.reach_by,
        travel_min: plan.travel_min,
        distance_km: plan.distance_km,
      };
  if (!row.pickup_at && !row.dispatch_at)
    return {
      error:
        kind === "drop" && base.flight_id && plan.travel_min == null
          ? "The drive time is not known, so the pickup time can't be worked out. Add a map location to both places, or type the pickup time."
          : "No time could be worked out. Link a flight with times, or enter the pickup time.",
    };

  let prevEscort: string | null = null;
  if (id) {
    const { data: prev } = await supabase.from("transfers").select("escort_id").eq("id", id).maybeSingle();
    prevEscort = prev?.escort_id ?? null;
  }
  const res = id
    ? await supabase.from("transfers").update(row).eq("id", id).select("id").single()
    : await supabase.from("transfers").insert(row).select("id").single();
  if (res.error) return { error: friendly(res.error) };

  if (row.escort_id && row.escort_id !== prevEscort) {
    const [{ data: p }, { data: d }] = await Promise.all([
      supabase.from("profiles").select("email").eq("id", row.escort_id).maybeSingle(),
      supabase.from("dignitaries").select("full_name").eq("id", row.dignitary_id!).maybeSingle(),
    ]);
    await sendMail(
      p?.email,
      `You are escorting ${d?.full_name ?? "a guest"}`,
      `You have been assigned as escort for a ${kind} of ${d?.full_name}.\nPickup: ${fmtDateTime(row.pickup_at)}${row.show_dispatch ? `\nDriver leaves: ${fmtDateTime(row.dispatch_at)}` : ""}`,
      `/transfers/${res.data.id}`,
    );
  }
  revalidatePath("/", "layout");
  redirect(`/transfers/${res.data.id}`);
}

export async function setTransferStatus(id: string, fd: FormData) {
  await requireMember();
  const supabase = await getSupabase();
  await supabase.from("transfers").update({ status: str(fd, "status") }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function recalcTransfer(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  const { data: t } = await supabase.from("transfers").select("*").eq("id", id).single();
  if (!t) return;
  const plan = await planTransfer(supabase, t, { force: true });
  const patch = t.auto_schedule ? plan : { travel_min: plan.travel_min, distance_km: plan.distance_km };
  await supabase.from("transfers").update(patch).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteTransfer(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("transfers").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/transfers");
}

/** Swap a transfer's From and To (for one entered the wrong way round). Drive time is the same both ways. */
export async function swapTransferRoute(id: string): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const { data: t } = await supabase.from("transfers").select("from_place_id, to_place_id").eq("id", id).single();
  if (!t) return { error: "Trip not found" };
  const { error } = await supabase.from("transfers").update({ from_place_id: t.to_place_id, to_place_id: t.from_place_id }).eq("id", id);
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
}

/** Make a trip match its linked flight (type, direction of travel) and recalculate its times. */
export async function fixTransferForFlight(id: string): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const { data: t } = await supabase.from("transfers").select("*").eq("id", id).single();
  if (!t?.flight_id) return { error: "Trip not found" };
  const { data: f } = await supabase.from("flights").select("direction").eq("id", t.flight_id).single();
  if (!f) return { error: "Flight not found" };
  const kind = kindForFlight(f as Pick<Flight, "direction">);
  const { data: ends } = await supabase.from("places").select("*").in("id", [t.from_place_id, t.to_place_id].filter(Boolean));
  const place = (pid: string | null) => (ends as Place[] | null)?.find((p) => p.id === pid);
  const swap = transferLooksReversed(kind, place(t.from_place_id), place(t.to_place_id));
  const fixed = { ...t, kind, ...(swap ? { from_place_id: t.to_place_id, to_place_id: t.from_place_id } : {}) };
  const plan = await planTransfer(supabase, fixed);
  const times = t.auto_schedule ? plan : { travel_min: plan.travel_min, distance_km: plan.distance_km };
  const { error } = await supabase
    .from("transfers")
    .update({ kind, from_place_id: fixed.from_place_id, to_place_id: fixed.to_place_id, ...times })
    .eq("id", id);
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
}
