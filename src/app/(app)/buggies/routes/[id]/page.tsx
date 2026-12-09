import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { loadBuggies, loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { RouteForm } from "../../route-form";
import { deleteRoute, saveRoute } from "../../actions";

export default async function RoutePage({ params }: PageProps<"/buggies/routes/[id]">) {
  const { id } = await params;
  await requireManager();
  const [world, { routes }] = await Promise.all([loadWorld(), loadBuggies()]);
  const r = routes.find((x) => x.id === id);
  if (!r) notFound();
  return (
    <div className="max-w-2xl">
      <PageHeader
        title={r.name}
        actions={
          <ConfirmButton action={deleteRoute.bind(null, r.id)} message={`Delete route ${r.name}?`} size="sm">
            Delete
          </ConfirmButton>
        }
      />
      <RouteForm action={saveRoute.bind(null, r.id)} r={r} places={world.places} />
    </div>
  );
}
