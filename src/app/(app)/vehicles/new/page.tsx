import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { VehicleForm } from "../vehicle-form";
import { saveVehicle } from "../actions";

export default async function NewVehicle() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add vehicle" />
      <VehicleForm action={saveVehicle.bind(null, null)} vendors={world.vendorsReady ? world.vendors : null} />
    </div>
  );
}
