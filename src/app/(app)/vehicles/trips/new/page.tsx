import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { GroupTripForm } from "../../trip-form";
import { saveGroupTrip } from "../../actions";

export default async function NewGroupTrip() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add group trip & in-charges" sub="Buses for a group, e.g. students to the banquet, and who is responsible." />
      {world.groupTripsReady ? (
        <GroupTripForm action={saveGroupTrip.bind(null, null)} world={world} />
      ) : (
        <Card className="p-4 text-sm">An admin needs to run <code>supabase/migrations/004_group_trips_reminders.sql</code> once in Supabase → SQL Editor first.</Card>
      )}
    </div>
  );
}
