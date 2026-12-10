import Link from "next/link";
import { nowMs } from "@/lib/time";
import { Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, CardHeader, Empty, LinkButton, PageHeader, cx } from "@/components/ui";
import { TaskRow } from "@/components/rows";
import { LABELS, type TaskStatus } from "@/lib/types";

const views = [
  { key: "mine", label: "My tasks" },
  { key: "open", label: "All open" },
  { key: "unassigned", label: "Unassigned" },
  { key: "overdue", label: "Overdue" },
  { key: "all", label: "Everything" },
];
const order: TaskStatus[] = ["blocked", "in_progress", "todo", "done"];
const prio = { urgent: 0, high: 1, medium: 2, low: 3 };

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const me = await requireMember();
  const world = await loadWorld();
  const sp = await searchParams;
  const view = (sp.view as string) ?? (isManager(me) ? "open" : "mine");
  const area = (sp.area as string) ?? "";
  const now = nowMs();
  let list = world.tasks;
  if (view === "mine") list = list.filter((t) => t.assignee_id === me.id);
  if (view === "open") list = list.filter((t) => t.status !== "done");
  if (view === "unassigned") list = list.filter((t) => !t.assignee_id && t.status !== "done");
  if (view === "overdue") list = list.filter((t) => t.status !== "done" && t.due_at && +new Date(t.due_at) < now);
  if (area) list = list.filter((t) => t.category === area);
  list = [...list].sort((a, b) => prio[a.priority] - prio[b.priority] || +new Date(a.due_at ?? "2100-01-01") - +new Date(b.due_at ?? "2100-01-01"));

  const done = world.tasks.filter((t) => t.status === "done").length;
  const link = (v: string, a: string) => `/tasks?view=${v}${a ? `&area=${a}` : ""}`;

  return (
    <>
      <PageHeader
        title="Tasks"
        pdf="tasks"
        sub={`${done} of ${world.tasks.length} done`}
        actions={
          isManager(me) && (
            <LinkButton href="/tasks/new" variant="primary">
              <Plus size={15} /> New task
            </LinkButton>
          )
        }
      />
      <div className="mb-2 flex flex-wrap gap-1">
        {views.map((v) => (
          <Link key={v.key} href={link(v.key, area)} className={cx("rounded-md px-3 py-1.5 text-sm", view === v.key ? "bg-subtle font-medium" : "text-muted hover:bg-subtle")}>
            {v.label}
          </Link>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-1">
        {[["", "All areas"], ...Object.entries(LABELS.taskCategory)].map(([k, l]) => (
          <Link key={k} href={link(view, k)} className={cx("rounded-md px-2.5 py-1 text-xs", area === k ? "bg-fg text-bg" : "text-muted hover:bg-subtle")}>
            {l}
          </Link>
        ))}
      </div>
      {world.tasks.length > 0 && (
        <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-subtle">
          <div className="h-full bg-ok" style={{ width: `${(done / world.tasks.length) * 100}%` }} />
        </div>
      )}
      {list.length === 0 ? (
        <Card>
          <Empty>Nothing here.</Empty>
        </Card>
      ) : (
        <div className="space-y-4">
          {order.map((s) => {
            const items = list.filter((t) => t.status === s);
            if (!items.length) return null;
            return (
              <Card key={s}>
                <CardHeader title={LABELS.taskStatus[s]} sub={`${items.length}`} />
                <div className="divide-y divide-border">
                  {items.map((t) => (
                    <TaskRow key={t.id} t={t} world={world} />
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
