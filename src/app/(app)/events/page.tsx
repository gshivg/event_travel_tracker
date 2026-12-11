import Link from "next/link";
import { Bus, MapPin, PartyPopper, Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { eventMeet, eventTime } from "@/lib/events";
import { fmtLongDate, fmtTime, istDayKey } from "@/lib/time";
import { Badge, Card, Empty, LinkButton, PageHeader } from "@/components/ui";

export default async function EventsPage() {
  const me = await requireMember();
  const manager = isManager(me);
  const world = await loadWorld();
  const place = (id: string | null) => (id ? world.byId.place.get(id)?.name ?? null : null);
  const list = [...world.events].sort((a, b) => +new Date(eventTime(a, world.groupTrips) ?? "9999") - +new Date(eventTime(b, world.groupTrips) ?? "9999"));
  const days = new Map<string, typeof list>();
  for (const e of list) {
    const at = eventTime(e, world.groupTrips);
    const key = at ? istDayKey(at) : "zzzz";
    days.set(key, [...(days.get(key) ?? []), e]);
  }

  return (
    <>
      <PageHeader
        title="Events"
        pdf="events"
        sub="Outings and functions for guests (Ganga Aarti visit, banquet…). Tick them into a guest's itinerary PDF from their page."
        actions={
          manager &&
          world.eventsReady && (
            <LinkButton href="/events/new" variant="primary">
              <Plus size={15} /> Add event
            </LinkButton>
          )
        }
      />
      {!world.eventsReady ? (
        <Card className="p-4 text-sm text-muted">
          Needs a one-time database update: an admin runs <code>supabase/migrations/006_events.sql</code> in Supabase → SQL Editor.
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <Empty>
            <PartyPopper className="mx-auto mb-2 text-muted" size={20} />
            No events yet. Add the Ganga Aarti visit, the banquet, and so on.
          </Empty>
        </Card>
      ) : (
        <div className="space-y-6">
          {[...days].map(([key, items]) => (
            <section key={key}>
              <h2 className="mb-2 text-sm font-medium text-muted">{key === "zzzz" ? "No date yet" : fmtLongDate(`${key}T12:00:00+05:30`)}</h2>
              <Card>
                <ul className="divide-y divide-border">
                  {items.map((e) => {
                    const meet = eventMeet(e, world.groupTrips);
                    const venue = place(e.place_id);
                    const meetPlace = place(meet.placeId);
                    return (
                      <li key={e.id} className="space-y-1.5 px-4 py-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="font-medium">
                            {manager ? (
                              <Link href={`/events/${e.id}`} className="hover:underline">
                                {e.title}
                              </Link>
                            ) : (
                              e.title
                            )}
                          </div>
                          {e.for_all ? <Badge tone="blue">all itineraries</Badge> : <Badge>pick per guest</Badge>}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                          {(e.starts_at || e.ends_at) && (
                            <span className="tabular-nums">
                              {e.starts_at ? fmtTime(e.starts_at) : "?"}
                              {e.ends_at && `–${fmtTime(e.ends_at)}`}
                            </span>
                          )}
                          {venue && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={13} /> {venue}
                            </span>
                          )}
                          {(meet.at || meetPlace) && (
                            <span>
                              Meet {meetPlace && `at ${meetPlace}`} {meet.at && <span className="tabular-nums">{fmtTime(meet.at)}</span>}
                            </span>
                          )}
                          {meet.trip && (
                            <Link href={`/vehicles#trip-${meet.trip.id}`} className="inline-flex items-center gap-1 hover:underline">
                              <Bus size={13} /> {meet.trip.title}
                            </Link>
                          )}
                        </div>
                        {e.guest_note && <p className="whitespace-pre-line text-sm">{e.guest_note}</p>}
                        {e.notes && <p className="whitespace-pre-line text-xs text-muted">Team: {e.notes}</p>}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
