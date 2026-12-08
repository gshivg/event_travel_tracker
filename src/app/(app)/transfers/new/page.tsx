import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { TransferForm } from "../transfer-form";
import { saveTransfer } from "../actions";
import type { TransferKind } from "@/lib/types";

export default async function NewTransfer({ searchParams }: PageProps<"/transfers/new">) {
  await requireManager();
  const world = await loadWorld();
  const q = await searchParams;
  const flight = world.flights.find((f) => f.id === q.flight);
  const dignitaryId = (q.dignitary as string) ?? flight?.dignitary_id;
  const stay = world.stays.find((s) => s.dignitary_id === dignitaryId && s.status !== "cancelled");
  const campus = world.places.find((p) => p.kind === "campus");
  const kind: TransferKind = flight ? (flight.direction === "arrival" ? "pickup" : "drop") : ((q.kind as TransferKind) ?? "pickup");
  const stayPlace = stay?.place_id ?? campus?.id ?? null;
  const defaults = {
    dignitary_id: dignitaryId ?? null,
    flight_id: flight?.id ?? null,
    kind,
    from_place_id: kind === "pickup" ? flight?.airport_id ?? null : stayPlace,
    to_place_id: kind === "drop" ? flight?.airport_id ?? null : kind === "pickup" ? stayPlace : null,
    auto_schedule: true,
  };
  return (
    <div className="max-w-3xl">
      <PageHeader title="New road transfer" sub="Times are worked out from the flight and the map; you can override them." />
      <TransferForm action={saveTransfer.bind(null, null)} world={world} defaults={defaults} />
    </div>
  );
}
