import { requireManager } from "@/lib/auth";
import { loadBuggies } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { BuggyForm } from "../buggy-form";
import { saveBuggy } from "../actions";

export default async function NewBuggy() {
  await requireManager();
  const { routes } = await loadBuggies();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add e-buggy" sub="A personal tracking link for the driver is created automatically." />
      <BuggyForm action={saveBuggy.bind(null, null)} routes={routes} />
    </div>
  );
}
