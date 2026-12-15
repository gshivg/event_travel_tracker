import { notFound } from "next/navigation";
import { getSupabase, requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import { GroupTripList } from "../../group-trip-list";
import { Card, CardHeader, PageHeader, PdfButton } from "@/components/ui";
import { byTime, TripTable } from "../../trip-table";
import { LABELS, type DignitaryContact } from "@/lib/types";

export default async function VolunteerDuty({ params }: PageProps<"/duty/volunteer/[id]">) {
  const { id } = await params;
  await requireMember();
  const world = await loadWorld();
  const p = world.byId.profile.get(id);
  if (!p) notFound();
  const trips = world.transfers.filter((t) => t.escort_id === id && t.status !== "cancelled").sort(byTime);
  const tasks = world.tasks.filter((t) => t.assignee_id === id && t.status !== "done");
  const guests = world.dignitaries.filter((d) => d.liaison_id === id);
  const supabase = await getSupabase();
  const { data } = guests.length
    ? await supabase.from("dignitary_contacts").select("*").in("dignitary_id", guests.map((g) => g.id))
    : { data: [] };
  const contacts = new Map(((data ?? []) as DignitaryContact[]).map((c) => [c.dignitary_id, c]));

  return (
    <div className="space-y-6">
      <PageHeader title={`Duty sheet · ${personName(p)}`} sub={[p.phone, LABELS.role[p.role], world.settings.event_name].filter(Boolean).join(" · ")} actions={<PdfButton href={`/api/duty/volunteer/${p.id}`} label="Download PDF" />} />
      <GroupTripList title="Group trips you are in charge of" trips={world.groupTrips.filter((g) => g.incharge_ids.includes(id) && g.status !== "cancelled")} world={world} />
      <Card className="print-plain">
        <CardHeader title="Trips to escort" />
        <div className="p-4">
          <TripTable trips={trips} world={world} show="escort" />
        </div>
      </Card>
      {guests.length > 0 && (
        <Card className="print-plain">
          <CardHeader title="Attendees you are liaison for" />
          <ul className="divide-y divide-border">
            {guests.map((g) => {
              const stay = world.stays.find((s) => s.dignitary_id === g.id && s.status !== "cancelled");
              const c = contacts.get(g.id);
              return (
                <li key={g.id} className="px-4 py-2.5 text-sm">
                  <span className="font-medium">{g.full_name}</span>
                  {c?.phone && <span className="ml-2 tabular-nums">{c.phone}</span>}
                  <span className="text-muted">
                    {" "}· {stay?.place_id ? world.byId.place.get(stay.place_id)?.name : "no stay"}
                    {stay?.room_number ? `, room ${stay.room_number}` : ""}
                    {g.diet ? ` · diet: ${g.diet}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Card className="print-plain">
        <CardHeader title="Open tasks" />
        <ul className="divide-y divide-border">
          {tasks.length === 0 && <li className="px-4 py-3 text-sm text-muted">None.</li>}
          {tasks.map((t) => (
            <li key={t.id} className="px-4 py-2.5 text-sm">
              ☐ <span className="font-medium">{t.title}</span>
              {t.due_at && <span className="text-muted"> · due {fmtDateTime(t.due_at)}</span>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
