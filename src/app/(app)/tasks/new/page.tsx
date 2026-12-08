import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { TaskForm } from "../task-form";
import { saveTask } from "../actions";

export default async function NewTask({ searchParams }: PageProps<"/tasks/new">) {
  await requireManager();
  const world = await loadWorld();
  const { dignitary } = await searchParams;
  return (
    <div className="max-w-3xl">
      <PageHeader title="New task" sub="The person you assign gets a notification (and an email, if email is set up)." />
      <TaskForm action={saveTask.bind(null, null)} world={world} defaults={{ dignitary_id: (dignitary as string) ?? null }} />
    </div>
  );
}
