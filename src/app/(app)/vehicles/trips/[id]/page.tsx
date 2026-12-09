import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { GroupTripForm } from "../../trip-form";
import { deleteGroupTrip, saveGroupTrip } from "../../actions";

export default async function GroupTripPage({ params }: PageProps<"/vehicles/trips/[id]">) {
  const { id } = await params;
  await requireManager();
  const world = await loadWorld();
  const g = world.groupTrips.find((x) => x.id === id);
  if (!g) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={g.title}
        actions={
          <ConfirmButton action={deleteGroupTrip.bind(null, g.id)} message={`Delete ${g.title}?`} size="sm">
            Delete
          </ConfirmButton>
        }
      />
      <GroupTripForm action={saveGroupTrip.bind(null, g.id)} g={g} world={world} />
    </div>
  );
}
