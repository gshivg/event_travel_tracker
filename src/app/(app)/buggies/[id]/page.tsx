import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { loadBuggies } from "@/lib/data";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { BuggyForm } from "../buggy-form";
import { deleteBuggy, resetTrackingLink, saveBuggy } from "../actions";

export default async function BuggyPage({ params }: PageProps<"/buggies/[id]">) {
  const { id } = await params;
  await requireManager();
  const { buggies, routes } = await loadBuggies();
  const b = buggies.find((x) => x.id === id);
  if (!b) notFound();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={b.name}
        actions={
          <ConfirmButton action={deleteBuggy.bind(null, b.id)} message={`Delete ${b.name}?`} size="sm">
            Delete
          </ConfirmButton>
        }
      />
      <BuggyForm action={saveBuggy.bind(null, b.id)} b={b} routes={routes} />
      <Card>
        <CardHeader title="Tracking link" sub="If a link was shared with the wrong person, make a new one. The old link stops working immediately." />
        <div className="p-4">
          <ConfirmButton action={resetTrackingLink.bind(null, b.id)} message="Make a new tracking link? The driver will need the new one." variant="secondary" size="sm">
            Make a new link
          </ConfirmButton>
        </div>
      </Card>
    </div>
  );
}
