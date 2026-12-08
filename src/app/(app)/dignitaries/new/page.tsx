import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { DignitaryForm } from "../dignitary-form";
import { saveDignitary } from "../actions";

export default async function NewDignitary() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add dignitary" sub="Add their stay, flights and transfers next, from their page." />
      <DignitaryForm action={saveDignitary.bind(null, null)} profiles={world.profiles} />
    </div>
  );
}
