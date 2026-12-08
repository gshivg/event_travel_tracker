import { requireManager } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { VehicleForm } from "../vehicle-form";
import { saveVehicle } from "../actions";

export default async function NewVehicle() {
  await requireManager();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add vehicle" />
      <VehicleForm action={saveVehicle.bind(null, null)} />
    </div>
  );
}
