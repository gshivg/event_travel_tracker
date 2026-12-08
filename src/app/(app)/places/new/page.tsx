import { requireManager } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { PlaceForm } from "../place-form";
import { savePlace } from "../actions";

export default async function NewPlace() {
  await requireManager();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add place" sub="Hotels, guest houses, airports, stations: anywhere a car goes." />
      <PlaceForm action={savePlace.bind(null, null)} />
    </div>
  );
}
