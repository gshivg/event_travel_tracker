import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Section, Select, Textarea } from "@/components/ui";
import type { World } from "@/lib/data";
import { toInput } from "@/lib/time";
import type { Flight } from "@/lib/types";

export function FlightForm({ action, world, f, defaults = {} }: { action: (s: FormState, fd: FormData) => Promise<FormState>; world: World; f?: Flight; defaults?: Partial<Flight> }) {
  const v = { ...defaults, ...f };
  const airports = world.places.filter((p) => p.kind === "airport");
  return (
    <ActionForm action={action} submitLabel={f ? "Save changes" : "Add flight"}>
      <Section title="Flight">
        <FormGrid>
          <Field label="Attendee">
            <Select name="dignitary_id" defaultValue={v.dignitary_id ?? ""} required>
              <option value="">Choose…</option>
              {world.dignitaries.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Direction">
            <Select name="direction" defaultValue={v.direction ?? "arrival"}>
              <option value="arrival">Arrival (coming to the event)</option>
              <option value="departure">Departure (going back)</option>
            </Select>
          </Field>
          <Field label="Flight number" hint="IATA code as on the ticket, e.g. 6E 2134, AI 435, UK 707.">
            <Input name="flight_number" required defaultValue={v.flight_number ?? ""} placeholder="6E 2134" className="uppercase" />
          </Field>
          <Field label="Airline">
            <Input name="airline" defaultValue={v.airline ?? ""} placeholder="IndiGo" />
          </Field>
          <Field label="Flying from (city / airport)" hint="Arrival: their home city. Departure: our airport.">
            <Input name="origin" defaultValue={v.origin ?? ""} placeholder="BLR" />
          </Field>
          <Field label="Flying to (city / airport)" hint="Arrival: our airport (e.g. DED). Departure: their home city.">
            <Input name="destination" defaultValue={v.destination ?? ""} placeholder="DED" />
          </Field>
          <Field label="Our airport (where the car goes)">
            <Select name="airport_id" defaultValue={v.airport_id ?? ""}>
              <option value="">Choose…</option>
              {airports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Terminal">
            <Input name="terminal" defaultValue={v.terminal ?? ""} placeholder="3" />
          </Field>
        </FormGrid>
      </Section>
      <Section title="Schedule (IST)">
        <FormGrid>
          <Field label="Departs">
            <Input type="datetime-local" name="scheduled_dep" defaultValue={toInput(v.scheduled_dep)} />
          </Field>
          <Field label="Lands">
            <Input type="datetime-local" name="scheduled_arr" defaultValue={toInput(v.scheduled_arr)} />
          </Field>
        </FormGrid>
      </Section>
      <Section title="Booking">
        <FormGrid>
          <Field label="PNR">
            <Input name="pnr" defaultValue={v.pnr ?? ""} className="uppercase" />
          </Field>
          {world.seatReady && (
            <Field label="Seat number">
              <Input name="seat" defaultValue={v.seat ?? ""} placeholder="12A" className="uppercase" />
            </Field>
          )}
          <Field label={f?.ticket_path ? "Replace ticket (PDF/image, max 4 MB)" : "Ticket (PDF/image, max 4 MB)"}>
            <Input type="file" name="ticket" accept="application/pdf,image/*" className="h-auto py-1.5" />
          </Field>
        </FormGrid>
        <Field label="Notes">
          <Textarea name="notes" defaultValue={v.notes ?? ""} placeholder="Baggage, meal, wheelchair requested…" />
        </Field>
      </Section>
    </ActionForm>
  );
}
