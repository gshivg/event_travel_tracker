import { notFound } from "next/navigation";
import { isManager, requireMember } from "@/lib/auth";
import { loadMyReminders, loadWorld, personName } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { ReminderForm } from "../reminder-form";
import { deleteReminder, saveReminder } from "../actions";

export default async function EditReminder({ params }: PageProps<"/reminders/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const [world, { reminders }] = await Promise.all([loadWorld(), loadMyReminders()]);
  const r = reminders.find((x) => x.id === id);
  if (!r) notFound();
  const people = world.profiles.filter((p) => p.active || r.people.includes(p.id)).map((p) => ({ id: p.id, name: personName(p), phone: p.phone }));
  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Edit reminder"
        sub={`Made by ${r.created_by === me.id ? "you" : personName(world.byId.profile.get(r.created_by))}`}
        actions={
          (r.created_by === me.id || isManager(me)) && (
            <ConfirmButton action={deleteReminder.bind(null, r.id)} message="Delete this reminder for everyone?" size="sm">
              Delete
            </ConfirmButton>
          )
        }
      />
      <Card className="p-4">
        <ReminderForm action={saveReminder.bind(null, r.id)} r={r} people={people} meId={me.id} />
      </Card>
    </div>
  );
}
