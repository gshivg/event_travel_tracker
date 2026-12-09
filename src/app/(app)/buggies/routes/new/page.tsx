import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { RouteForm } from "../../route-form";
import { saveRoute } from "../../actions";

export default async function NewRoute() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-2xl">
      <PageHeader title="New buggy route" sub="The line on the map follows campus paths from OpenStreetMap where it can, otherwise straight lines." />
      <RouteForm action={saveRoute.bind(null, null)} places={world.places} />
    </div>
  );
}
