import { Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { liveFlightsEnabled } from "@/lib/flights";
import { flightTime } from "@/lib/schedule";
import { fmtLongDate, istDayKey } from "@/lib/time";
import { Card, CardHeader, Empty, LinkButton, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { FlightRow } from "@/components/rows";
import { refreshUpcomingFlights } from "./actions";

export default async function FlightsPage() {
  const me = await requireMember();
  const world = await loadWorld();
  const key = (f: (typeof world.flights)[number]) => flightTime(f, f.direction === "arrival" ? "arr" : "dep");
  const sorted = [...world.flights].sort((a, b) => +new Date(key(a) ?? 0) - +new Date(key(b) ?? 0));
  const days = new Map<string, typeof sorted>();
  for (const f of sorted) {
    const k = key(f) ? istDayKey(key(f)!) : "unscheduled";
    days.set(k, [...(days.get(k) ?? []), f]);
  }

  return (
    <>
      <PageHeader
        title="Flights"
        pdf="flights"
        sub={`${world.flights.filter((f) => f.direction === "arrival").length} arrivals · ${world.flights.filter((f) => f.direction === "departure").length} departures`}
        actions={
          <>
            {liveFlightsEnabled() && (
              <ActionButton action={refreshUpcomingFlights} size="md">
                Refresh next 12 h
              </ActionButton>
            )}
            {isManager(me) && (
              <LinkButton href="/flights/new" variant="primary">
                <Plus size={15} /> Add flight
              </LinkButton>
            )}
          </>
        }
      />
      {!liveFlightsEnabled() && (
        <p className="mb-4 text-sm text-muted">
          Live flight status is off (no AirLabs key). You can still update expected times by hand on each flight.
        </p>
      )}
      {world.flights.length === 0 && (
        <Card>
          <Empty>No flights yet.</Empty>
        </Card>
      )}
      <div className="space-y-4">
        {[...days].map(([day, list]) => (
          <Card key={day}>
            <CardHeader title={day === "unscheduled" ? "No time yet" : fmtLongDate(`${day}T12:00:00+05:30`)} />
            <div className="divide-y divide-border">
              {list.map((f) => (
                <FlightRow key={f.id} f={f} world={world} />
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
