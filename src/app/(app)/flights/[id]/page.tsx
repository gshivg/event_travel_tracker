import { notFound } from "next/navigation";
import { Car, FileText } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { flightTrackerHref, liveFlightsEnabled } from "@/lib/flights";
import { fmtDateTime, relative, toInput } from "@/lib/time";
import { Card, CardHeader, Empty, Field, FormGrid, Input, KV, LinkButton, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, ConfirmButton } from "@/components/forms";
import { FlightStatusBadge } from "@/components/status";
import { ExtLink } from "@/components/rows";
import { TransferCard } from "@/components/transfer-card";
import { FlightForm } from "../flight-form";
import { deleteFlight, refreshFlight, removeTicket, saveFlight, setManualEstimate, swapFlightRoute } from "../actions";
import { flightLooksReversed } from "@/lib/route-check";
import { LABELS } from "@/lib/types";

export default async function FlightPage({ params }: PageProps<"/flights/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const world = await loadWorld();
  const f = world.byId.flight.get(id);
  if (!f) notFound();
  const d = world.byId.dignitary.get(f.dignitary_id);
  const airport = f.airport_id ? world.byId.place.get(f.airport_id) : null;
  const manager = isManager(me);
  const transfers = world.transfers.filter((t) => t.flight_id === f.id);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`${f.flight_number} · ${d?.full_name ?? ""}`}
        sub={`${LABELS.direction[f.direction]} · ${f.origin ?? "?"} → ${f.destination ?? "?"}${airport ? ` · ${airport.name}` : ""}`}
        actions={
          <>
            {liveFlightsEnabled() && <ActionButton action={refreshFlight.bind(null, f.id)}>Refresh live status</ActionButton>}
            {manager && (
              <ConfirmButton action={deleteFlight.bind(null, f.id)} message="Delete this flight?" size="sm">
                Delete
              </ConfirmButton>
            )}
          </>
        }
      />
      {flightLooksReversed(f, airport) && (
        <Card className="flex flex-wrap items-center gap-3 border-warn/40 p-4 text-sm">
          <span className="text-warn">
            {f.direction === "arrival" ? `An arrival should end at ${airport?.code}, but this says ${f.origin} → ${f.destination}.` : `A departure should start at ${airport?.code}, but this says ${f.origin} → ${f.destination}.`}
          </span>
          {manager && <ActionButton action={swapFlightRoute.bind(null, f.id)}>Swap to {f.destination} → {f.origin}</ActionButton>}
        </Card>
      )}
      <Card>
        <CardHeader title="Status" action={<FlightStatusBadge s={f.live_status} />} />
        <dl className="divide-y divide-border px-4 py-2">
          <KV k="Scheduled departure">{fmtDateTime(f.scheduled_dep)}</KV>
          <KV k="Scheduled landing">{fmtDateTime(f.scheduled_arr)}</KV>
          <KV k="Expected departure">{f.estimated_dep ? fmtDateTime(f.estimated_dep) : null}</KV>
          <KV k="Expected landing">{f.estimated_arr ? fmtDateTime(f.estimated_arr) : null}</KV>
          <KV k="Last checked">{f.live_checked_at ? relative(f.live_checked_at) : "never"}</KV>
          <KV k="Terminal">{f.terminal}</KV>
          <KV k="PNR">{f.pnr}</KV>
          {world.seatReady && <KV k="Seat">{f.seat}</KV>}
        </dl>
        <div className="flex flex-wrap items-center gap-4 border-t border-border px-4 py-3">
          <ExtLink href={flightTrackerHref(f.flight_number)}>Track on Flightradar24</ExtLink>
          {f.ticket_path && (
            <a href={`/api/tickets/${f.id}`} target="_blank" className="inline-flex items-center gap-1 text-sm underline">
              <FileText size={13} /> Open ticket
            </a>
          )}
          {f.ticket_path && manager && (
            <ConfirmButton action={removeTicket.bind(null, f.id)} message="Remove the ticket file?" size="sm" variant="ghost">
              Remove ticket
            </ConfirmButton>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Update the expected time by hand" sub="E.g. from the airline's SMS or the airport board. Linked transfers are re-timed." />
        <div className="p-4">
          <ActionForm action={setManualEstimate.bind(null, f.id)} submitLabel="Update">
            <FormGrid>
              <Field label="Expected departure">
                <Input type="datetime-local" name="estimated_dep" defaultValue={toInput(f.estimated_dep)} />
              </Field>
              <Field label="Expected landing">
                <Input type="datetime-local" name="estimated_arr" defaultValue={toInput(f.estimated_arr)} />
              </Field>
              <Field label="Status note">
                <Input name="live_status" defaultValue={f.live_status ?? ""} placeholder="delayed 40 min" />
              </Field>
            </FormGrid>
          </ActionForm>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Linked transfers"
          action={
            manager && (
              <LinkButton href={`/transfers/new?flight=${f.id}`} size="sm" variant="ghost">
                <Car size={14} /> Add {f.direction === "arrival" ? "pickup" : "drop"}
              </LinkButton>
            )
          }
        />
        <div className="divide-y divide-border">
          {transfers.length ? (
            transfers.map((t) => <TransferCard key={t.id} t={t} world={world} canEdit={manager || t.escort_id === me.id} />)
          ) : (
            <Empty>No car arranged for this flight yet.</Empty>
          )}
        </div>
      </Card>

      {manager && (
        <Card>
          <CardHeader title="Edit flight" />
          <div className="p-4">
            <FlightForm action={saveFlight.bind(null, f.id)} world={world} f={f} />
          </div>
        </Card>
      )}
    </div>
  );
}
