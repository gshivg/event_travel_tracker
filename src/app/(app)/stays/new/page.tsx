import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { StayForm } from "../stay-form";
import { saveStay } from "../actions";

export default async function NewStay({ searchParams }: PageProps<"/stays/new">) {
  await requireManager();
  const world = await loadWorld();
  const { dignitary } = await searchParams;
  const id = typeof dignitary === "string" ? dignitary : undefined;
  const arr = world.flights.find((f) => f.dignitary_id === id && f.direction === "arrival");
  const dep = world.flights.find((f) => f.dignitary_id === id && f.direction === "departure");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add accommodation" />
      <StayForm
        action={saveStay.bind(null, null)}
        world={world}
        defaults={{ dignitary_id: id, check_in: arr?.scheduled_arr ?? null, check_out: dep?.scheduled_dep ?? null }}
      />
    </div>
  );
}
