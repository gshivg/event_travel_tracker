import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { VendorForm } from "../vendor-form";
import { saveVendor } from "../actions";

export default async function NewVendor() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add cab vendor" sub="The travel agency or taxi company supplying cars. Link trips and cars to it afterwards." />
      {world.vendorsReady ? (
        <VendorForm action={saveVendor.bind(null, null)} />
      ) : (
        <Card className="p-4 text-sm">
          An admin needs to run <code>supabase/migrations/007_cab_vendors.sql</code> once in Supabase → SQL Editor first.
        </Card>
      )}
    </div>
  );
}
