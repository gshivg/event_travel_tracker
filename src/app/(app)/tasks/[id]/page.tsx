import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabase, isManager, requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDateTime, relative } from "@/lib/time";
import { Card, CardHeader, Empty, KV, PageHeader, Textarea } from "@/components/ui";
import { ActionForm, ConfirmButton, QuickSelect } from "@/components/forms";
import { opts, PriorityBadge, TaskStatusBadge } from "@/components/status";
import { Contact } from "@/components/contact";
import { TaskForm } from "../task-form";
import { addComment, deleteTask, saveTask, setTaskStatus } from "../actions";
import { LABELS, type TaskComment } from "@/lib/types";

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const world = await loadWorld();
  const t = world.tasks.find((x) => x.id === id);
  if (!t) notFound();
  const supabase = await getSupabase();
  const { data } = await supabase.from("task_comments").select("*").eq("task_id", id).order("created_at");
  const comments = (data ?? []) as TaskComment[];
  const manager = isManager(me);
  const canStatus = manager || t.assignee_id === me.id;
  const assignee = t.assignee_id ? world.byId.profile.get(t.assignee_id) : null;
  const d = t.dignitary_id ? world.byId.dignitary.get(t.dignitary_id) : null;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={t.title}
        sub={
          <span className="inline-flex items-center gap-2">
            <TaskStatusBadge s={t.status} /> <PriorityBadge p={t.priority} /> {LABELS.taskCategory[t.category]}
          </span>
        }
        actions={
          <>
            {canStatus && <QuickSelect action={setTaskStatus.bind(null, t.id)} name="status" value={t.status} options={opts(LABELS.taskStatus)} />}
            {manager && (
              <ConfirmButton action={deleteTask.bind(null, t.id)} message="Delete this task?" size="sm">
                Delete
              </ConfirmButton>
            )}
          </>
        }
      />
      <Card>
        <dl className="divide-y divide-border px-4 py-2">
          <KV k="Assigned to">{assignee ? <Contact phone={assignee.phone} name={personName(assignee)} /> : "Unassigned"}</KV>
          <KV k="Due">{t.due_at ? `${fmtDateTime(t.due_at)} (${relative(t.due_at)})` : null}</KV>
          <KV k="Dignitary">{d ? <Link href={`/dignitaries/${d.id}`} className="underline">{d.full_name}</Link> : null}</KV>
          <KV k="Created by">{t.created_by ? personName(world.byId.profile.get(t.created_by)) : null}</KV>
          <KV k="Completed">{t.completed_at ? fmtDateTime(t.completed_at) : null}</KV>
        </dl>
        {t.description && <p className="border-t border-border px-4 py-3 text-sm whitespace-pre-wrap">{t.description}</p>}
      </Card>

      <Card>
        <CardHeader title="Updates" sub="Comments notify the assignee and the creator." />
        <div className="divide-y divide-border">
          {comments.length === 0 && <Empty>No updates yet.</Empty>}
          {comments.map((c) => (
            <div key={c.id} className="px-4 py-3">
              <div className="text-xs text-muted">
                <span className="font-medium text-fg">{personName(c.author_id ? world.byId.profile.get(c.author_id) : null)}</span> · {fmtDateTime(c.created_at)}
              </div>
              <p className="mt-1 text-sm whitespace-pre-wrap">{c.body}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-border p-4">
          <ActionForm action={addComment.bind(null, t.id)} submitLabel="Post update" resetOnOk>
            <Textarea name="body" placeholder="Booked room 204, confirmation sent…" required />
          </ActionForm>
        </div>
      </Card>

      {manager && (
        <Card>
          <CardHeader title="Edit task" />
          <div className="p-4">
            <TaskForm action={saveTask.bind(null, t.id)} world={world} t={t} />
          </div>
        </Card>
      )}
    </div>
  );
}
