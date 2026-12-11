import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { EventForm } from "../event-form";
import { deleteEvent, saveEvent } from "../actions";

export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const { id } = await params;
  await requireManager();
  const world = await loadWorld();
  const e = world.events.find((x) => x.id === id);
  if (!e) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={e.title}
        actions={
          <ConfirmButton action={deleteEvent.bind(null, e.id)} message={`Delete ${e.title}?`} size="sm">
            Delete
          </ConfirmButton>
        }
      />
      <EventForm action={saveEvent.bind(null, e.id)} e={e} world={world} />
    </div>
  );
}
