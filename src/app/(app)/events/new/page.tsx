import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { EventForm } from "../event-form";
import { saveEvent } from "../actions";

export default async function NewEvent() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add event" sub="An outing or function for guests, e.g. the Ganga Aarti visit or the banquet." />
      {world.eventsReady ? (
        <EventForm action={saveEvent.bind(null, null)} world={world} />
      ) : (
        <Card className="p-4 text-sm">An admin needs to run <code>supabase/migrations/006_events.sql</code> once in Supabase → SQL Editor first.</Card>
      )}
    </div>
  );
}
