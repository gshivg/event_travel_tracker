"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager, requireMember } from "@/lib/auth";
import { bool, dt, friendly, str } from "@/lib/form";
import { planTransfer } from "@/lib/transfer-schedule";
import { sendMail } from "@/lib/mail";
import type { FormState } from "@/components/forms";
import type { TransferKind, TransferStatus } from "@/lib/types";
import { fmtDateTime } from "@/lib/time";

export async function saveTransfer(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireManager();
  const supabase = await getSupabase();
  const kind = (str(fd, "kind") ?? "local") as TransferKind;
  const auto = bool(fd, "auto_schedule");
  const base = {
    dignitary_id: str(fd, "dignitary_id"),
    flight_id: kind === "local" ? null : str(fd, "flight_id"),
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
  };
  if (!base.dignitary_id) return { error: "Choose a dignitary." };
  if (!base.from_place_id || !base.to_place_id) return { error: "Choose both the From and To places." };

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
    return { error: "No time could be worked out. Link a flight with times, or enter the pickup time." };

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
