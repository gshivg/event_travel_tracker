import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { FlightForm } from "../flight-form";
import { saveFlight } from "../actions";

export default async function NewFlight({ searchParams }: PageProps<"/flights/new">) {
  await requireManager();
  const world = await loadWorld();
  const { dignitary } = await searchParams;
  const ded = world.places.find((p) => p.kind === "airport" && p.code === "DED");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add flight" sub="After saving, add a pickup or drop. Its times follow this flight." />
      <FlightForm action={saveFlight.bind(null, null)} world={world} defaults={{ dignitary_id: (dignitary as string) ?? null, airport_id: ded?.id ?? null }} />
    </div>
  );
}
