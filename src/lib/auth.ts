import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Profile } from "./types";

export const getSupabase = cache(createClient);

export const getMe = cache(async (): Promise<Profile | null> => {
  const supabase = await getSupabase();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
  return (profile as Profile) ?? null;
});

export async function requireMember() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (!me.active) redirect("/login?error=inactive");
  return me;
}

export const isManager = (me: Profile | null) => !!me && me.active && (me.role === "admin" || me.role === "coordinator");
export const isAdmin = (me: Profile | null) => !!me && me.active && me.role === "admin";

export async function requireManager() {
  const me = await requireMember();
  if (!isManager(me)) redirect("/?error=forbidden");
  return me;
}

export async function requireAdmin() {
  const me = await requireMember();
  if (!isAdmin(me)) redirect("/?error=forbidden");
  return me;
}
