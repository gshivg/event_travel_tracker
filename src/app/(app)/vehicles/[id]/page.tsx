import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { LinkButton, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { VehicleForm } from "../vehicle-form";
import { deleteVehicle, saveVehicle } from "../actions";
import { carLabel } from "@/lib/vendors";

export default async function VehiclePage({ params }: PageProps<"/vehicles/[id]">) {
  const { id } = await params;
  await requireManager();
  const world = await loadWorld();
  const v = world.byId.vehicle.get(id);
  if (!v) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={carLabel(v)}
        actions={
          <>
            <LinkButton href={`/duty/vehicle/${v.id}`} size="sm">
              Duty sheet
            </LinkButton>
            <ConfirmButton action={deleteVehicle.bind(null, v.id)} message="Delete this vehicle? Its trips will become unassigned." size="sm">
              Delete
            </ConfirmButton>
          </>
        }
      />
      <VehicleForm action={saveVehicle.bind(null, v.id)} v={v} vendors={world.vendorsReady ? world.vendors : null} />
    </div>
  );
}
