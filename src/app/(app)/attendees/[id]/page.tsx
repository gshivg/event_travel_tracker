import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { getSupabase, isManager, requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { Badge, Card, CardHeader, Empty, KV, LinkButton, PageHeader } from "@/components/ui";
import { ItineraryMenu } from "@/components/itinerary-menu";
import { duringVisit, eventTime } from "@/lib/events";
import { flightTime } from "@/lib/schedule";
import { fmtDateTime } from "@/lib/time";
import { ConfirmButton } from "@/components/forms";
import { Contact } from "@/components/contact";
import { FlightRow, StayRow, TaskRow } from "@/components/rows";
import { TransferCard } from "@/components/transfer-card";
import { DignitaryForm } from "../attendee-form";
import { deleteDignitary, saveDignitary } from "../actions";
import type { DignitaryContact } from "@/lib/types";

export default async function AttendeePage({ params }: PageProps<"/attendees/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const world = await loadWorld();
  const d = world.byId.dignitary.get(id);
  if (!d) notFound();
  const supabase = await getSupabase();
  const { data } = await supabase.from("dignitary_contacts").select("*").eq("dignitary_id", id).maybeSingle();
  const contact = data as DignitaryContact | null;
  const manager = isManager(me);
  const stays = world.stays.filter((s) => s.dignitary_id === id);
  const flights = world.flights.filter((f) => f.dignitary_id === id);
  const transfers = world.transfers.filter((t) => t.dignitary_id === id);
  const tasks = world.tasks.filter((t) => t.dignitary_id === id);
  // Their visit, from the first arrival (or check-in) to the last departure (or check-out).
  const times = (xs: (string | null)[]) => xs.filter((x): x is string => !!x).sort();
  const visitFrom = times([...flights.filter((f) => f.direction === "arrival").map((f) => flightTime(f, "arr")), ...stays.map((s) => s.check_in)])[0];
  const visitTo = times([...flights.filter((f) => f.direction === "departure").map((f) => flightTime(f, "dep")), ...stays.map((s) => s.check_out)]).at(-1);
  const eventOptions = [...world.events]
    .map((e) => ({ e, at: eventTime(e, world.groupTrips) }))
    .sort((a, b) => (a.at ?? "9999").localeCompare(b.at ?? "9999"))
    .map(({ e, at }) => {
      const inside = duringVisit(at, visitFrom, visitTo);
      return { id: e.id, title: e.title, when: at ? fmtDateTime(at) : "No date yet", preset: e.for_all && inside, outside: !inside };
    });
  const add = (href: string) =>
    manager ? (
      <LinkButton href={href} size="sm" variant="ghost">
        <Plus size={14} /> Add
      </LinkButton>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={d.full_name}
        sub={[d.designation, d.organization].filter(Boolean).join(", ")}
        actions={
          <>
            <ItineraryMenu dignitaryId={d.id} events={eventOptions} ready={world.eventsReady} tickets={new Set(world.flights.filter((f) => f.dignitary_id === d.id && f.ticket_path).map((f) => f.ticket_path)).size} />
            {manager && (
              <ConfirmButton action={deleteDignitary.bind(null, d.id)} message={`Delete ${d.full_name} and all their stays, flights and transfers?`} size="sm">
                Delete
              </ConfirmButton>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Details" />
          <dl className="divide-y divide-border px-4 py-2">
            <KV k="Type">{d.category ? <Badge>{d.category}</Badge> : null}</KV>
            <KV k="Travel">{d.manage_travel ? <Badge tone="blue">team arranges</Badge> : <Badge>on their own</Badge>}</KV>
            <KV k="Stay">{d.manage_stay ? <Badge tone="blue">team arranges</Badge> : <Badge>on their own</Badge>}</KV>
            <KV k="Liaison">{d.liaison_id ? personName(world.byId.profile.get(d.liaison_id)) : null}</KV>
            {world.facultyReady && <KV k="Faculty contact">{d.faculty_name || d.faculty_phone ? <Contact phone={d.faculty_phone} name={d.faculty_name} /> : null}</KV>}
            <KV k="Diet">{d.diet}</KV>
            <KV k="Accessibility">{d.accessibility}</KV>
            <KV k="Protocol">{d.protocol_notes}</KV>
            <KV k="Notes">{d.notes}</KV>
          </dl>
          <div className="space-y-2 border-t border-border px-4 py-3">
            {contact ? (
              <>
                <Contact phone={contact.phone} name="Guest" />
                {contact.alt_contact_phone && <Contact phone={contact.alt_contact_phone} name={contact.alt_contact_name ?? "PA"} />}
                {contact.email && <div className="text-sm text-muted">{contact.email}</div>}
              </>
            ) : (
              <p className="text-xs text-muted">Contact details are visible to coordinators, the liaison and escorts.</p>
            )}
          </div>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Accommodation" action={add(`/stays/new?dignitary=${id}`)} />
            <div className="divide-y divide-border">
              {stays.length ? stays.map((s) => <StayRow key={s.id} s={s} world={world} showGuest={false} />) : <Empty>{d.manage_stay ? "No stay yet." : "They arrange their own stay (add it here if you know it)."}</Empty>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Flights" action={add(`/flights/new?dignitary=${id}`)} />
            <div className="divide-y divide-border">
              {flights.length ? flights.map((f) => <FlightRow key={f.id} f={f} world={world} showGuest={false} />) : <Empty>{d.manage_travel ? "No flights yet." : "They arrange their own travel (add flights here if you know them)."}</Empty>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Road transfers" action={add(`/transfers/new?dignitary=${id}`)} />
            <div className="divide-y divide-border">
              {transfers.length ? (
                transfers.map((t) => <TransferCard key={t.id} t={t} world={world} canEdit={manager || t.escort_id === me.id} />)
              ) : (
                <Empty>No transfers yet.</Empty>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Tasks" action={add(`/tasks/new?dignitary=${id}`)} />
            <div className="divide-y divide-border">
              {tasks.length ? tasks.map((t) => <TaskRow key={t.id} t={t} world={world} />) : <Empty>No tasks.</Empty>}
            </div>
          </Card>
        </div>
      </div>
      {manager && (
        <Card>
          <CardHeader title="Edit details" />
          <div className="p-4">
            <DignitaryForm action={saveDignitary.bind(null, d.id)} d={d} contact={contact} profiles={world.profiles} faculty={world.facultyReady ? [...new Set(world.dignitaries.map((x) => x.faculty_name?.trim()).filter((n): n is string => !!n))].sort() : null} />
          </div>
        </Card>
      )}
    </div>
  );
}
