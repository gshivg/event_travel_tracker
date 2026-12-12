import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Section, Select, Textarea } from "@/components/ui";
import { opts } from "@/components/status";
import type { World } from "@/lib/data";
import { personName } from "@/lib/data";
import { fmtDateTime, toInput } from "@/lib/time";
import { LABELS, type Transfer } from "@/lib/types";
import { tripTimes } from "@/lib/schedule";
import { carLabel } from "@/lib/vendors";

function timeField(name: string, flag: string, label: string, hint: string, value: string | null | undefined, shown: boolean) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" name={flag} defaultChecked={shown} /> Relevant
        </label>
      </div>
      <Input type="datetime-local" name={name} defaultValue={toInput(value)} />
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}

export function TransferForm({
  action,
  world,
  t,
  defaults = {},
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  world: World;
  t?: Transfer;
  defaults?: Partial<Transfer>;
}) {
  const v = { ...defaults, ...t };
  const flightsByGuest = world.dignitaries
    .map((d) => ({ d, flights: world.flights.filter((f) => f.dignitary_id === d.id) }))
    .filter((x) => x.flights.length);
  const placeOptions = (["airport", "station", "hotel", "guest_house", "campus", "hostel", "venue", "other"] as const).map((k) => ({
    k,
    places: world.places.filter((p) => p.kind === k),
  }));
  const placeSelect = (name: string, value?: string | null) => (
    <Select name={name} defaultValue={value ?? ""} required>
      <option value="">Choose…</option>
      {placeOptions
        .filter((g) => g.places.length)
        .map((g) => (
          <optgroup key={g.k} label={LABELS.placeKind[g.k]}>
            {g.places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.lat == null ? " (no map location)" : ""}
              </option>
            ))}
          </optgroup>
        ))}
    </Select>
  );

  return (
    <ActionForm action={action} submitLabel={t ? "Save changes" : "Create transfer"}>
      <Section title="Who and what">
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
          <Field label="Type" hint="With a linked flight this is set for you: arrival = pickup, departure = drop.">
            <Select name="kind" defaultValue={v.kind ?? "pickup"}>
              {opts(LABELS.transferKind).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Linked flight" hint="Pickup/drop times are calculated from this flight (and follow delays).">
            <Select name="flight_id" defaultValue={v.flight_id ?? ""}>
              <option value="">No flight</option>
              {flightsByGuest.map(({ d, flights }) => (
                <optgroup key={d.id} label={d.full_name}>
                  {flights.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.flight_number} · {f.direction === "arrival" ? `lands ${fmtDateTime(f.scheduled_arr)}` : `departs ${fmtDateTime(f.scheduled_dep)}`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select name="status" defaultValue={v.status ?? "planned"}>
              {opts(LABELS.transferStatus).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
      </Section>

      <Section title="Route">
        <FormGrid>
          <Field label="From" hint="Pickup: the airport / station. Drop: where they stay.">
            {placeSelect("from_place_id", v.from_place_id)}
          </Field>
          <Field label="To" hint="Pickup: where they stay. Drop: the airport / station.">
            {placeSelect("to_place_id", v.to_place_id)}
          </Field>
        </FormGrid>
        <p className="text-xs text-muted">
          Missing a hotel or station? <a className="underline" href="/places/new" target="_blank">Add a place</a> (opens in a new tab), then reload this page.
        </p>
      </Section>

      <Section title="Timing">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="auto_schedule" defaultChecked={v.auto_schedule ?? true} className="mt-0.5" />
          <span>
            Calculate times automatically
            <span className="block text-xs text-muted">
              From the flight and the map travel time + buffers in Settings. Turn off to type all times yourself.
            </span>
          </span>
        </label>
        <p className="text-xs text-muted">Tick the times that matter for this trip. Unticked times are hidden on the trip, timeline, duty sheets and driver message.</p>
        <FormGrid>
          {timeField("pickup_at", "show_pickup", "Pickup time", "Guest gets into the car. Needed for local trips or when there is no flight.", v.pickup_at, v.show_pickup ?? true)}
          {timeField("reach_by", "show_drop", "Drop time", "Guest reaches the destination. Calculated from the drive unless typed in manual mode.", t ? tripTimes(t, world.settings).drop : v.reach_by, v.show_drop ?? true)}
          {timeField("dispatch_at", "show_dispatch", "Driver leaves by", "Typed only in manual mode.", v.dispatch_at, v.show_dispatch ?? false)}
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="refresh_route" /> Re-check travel time on the map
          </label>
        </FormGrid>
      </Section>

      <Section title="Car and people">
        <FormGrid>
          <Field label="Vehicle / driver">
            <Select name="vehicle_id" defaultValue={v.vehicle_id ?? ""}>
              <option value="">Not assigned yet</option>
              {world.vehicles
                .filter((x) => x.active || x.id === v.vehicle_id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {carLabel(x)} · {x.vehicle_type ?? "car"} · {x.driver_name ?? "driver ?"}
                  </option>
                ))}
            </Select>
          </Field>
          {world.vendorsReady && (
            <Field label="Cab vendor" hint="Who the trip is booked with. Left empty, the car's vendor is used.">
              <Select name="vendor_id" defaultValue={v.vendor_id ?? ""}>
                <option value="">{world.vendors.length ? "Same as the car / none" : "No vendors yet (add them on Road transfers)"}</option>
                {world.vendors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.contact_name ? ` · ${c.contact_name}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Escort volunteer">
            <Select name="escort_id" defaultValue={v.escort_id ?? ""}>
              <option value="">None</option>
              {world.profiles
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {personName(p)}
                  </option>
                ))}
            </Select>
          </Field>
        </FormGrid>
        <Field label="Notes">
          <Textarea name="notes" defaultValue={v.notes ?? ""} placeholder="Placard name, luggage, gate number…" />
        </Field>
      </Section>
    </ActionForm>
  );
}
