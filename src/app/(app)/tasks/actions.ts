"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabase, requireManager, requireMember } from "@/lib/auth";
import { dt, friendly, str } from "@/lib/form";
import { sendMail } from "@/lib/mail";
import { fmtDateTime } from "@/lib/time";
import type { FormState } from "@/components/forms";

export async function saveTask(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireManager();
  const supabase = await getSupabase();
  const row = {
    title: str(fd, "title"),
    description: str(fd, "description"),
    category: str(fd, "category") ?? "general",
    status: str(fd, "status") ?? "todo",
    priority: str(fd, "priority") ?? "medium",
    due_at: dt(fd, "due_at"),
    dignitary_id: str(fd, "dignitary_id"),
    assignee_id: str(fd, "assignee_id"),
  };
  if (!row.title) return { error: "Title is required." };
  let prevAssignee: string | null = null;
  if (id) {
    const { data } = await supabase.from("tasks").select("assignee_id").eq("id", id).single();
    prevAssignee = data?.assignee_id ?? null;
  }
  const res = id
    ? await supabase.from("tasks").update(row).eq("id", id).select("id").single()
    : await supabase.from("tasks").insert(row).select("id").single();
  if (res.error) return { error: friendly(res.error) };
  if (row.assignee_id && row.assignee_id !== prevAssignee && row.assignee_id !== me.id) {
    const { data: p } = await supabase.from("profiles").select("email").eq("id", row.assignee_id).single();
    await sendMail(
      p?.email,
      `Task for you: ${row.title}`,
      `${me.full_name ?? me.email} assigned you a task.\n\n${row.title}${row.description ? `\n${row.description}` : ""}${row.due_at ? `\nDue: ${fmtDateTime(row.due_at)}` : ""}`,
      `/tasks/${res.data.id}`,
    );
  }
  revalidatePath("/", "layout");
  if (fd.get("_again") === "1") return { ok: `Created "${row.title}". Add another.` };
  redirect(`/tasks/${res.data.id}`);
}

export async function setTaskStatus(id: string, fd: FormData) {
  await requireMember();
  const supabase = await getSupabase();
  await supabase.from("tasks").update({ status: str(fd, "status") }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function addComment(taskId: string, _: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const supabase = await getSupabase();
  const body = str(fd, "body");
  if (!body) return { error: "Write something first." };
  const { error } = await supabase.from("task_comments").insert({ task_id: taskId, body, author_id: me.id });
  if (error) return { error: friendly(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: "Comment added." };
}

export async function deleteTask(id: string) {
  await requireManager();
  const supabase = await getSupabase();
  await supabase.from("tasks").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/tasks");
}
