import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { DignitaryForm } from "../attendee-form";
import { saveDignitary } from "../actions";

export default async function NewDignitary() {
  await requireManager();
  const world = await loadWorld();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Add attendee" sub="If the team arranges their travel or stay, add the flights, room and cars next, from their page." />
      <DignitaryForm action={saveDignitary.bind(null, null)} profiles={world.profiles} faculty={world.facultyReady ? [...new Set(world.dignitaries.map((x) => x.faculty_name?.trim()).filter((n): n is string => !!n))].sort() : null} />
    </div>
  );
}
