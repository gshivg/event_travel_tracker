import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { opts } from "@/components/status";
import { personName, type World } from "@/lib/data";
import { namePhoneLines } from "@/lib/phone";
import { toInput } from "@/lib/time";
import { LABELS, type GroupTrip } from "@/lib/types";
import { carLabel } from "@/lib/vendors";

export function GroupTripForm({ action, g, world }: { action: (s: FormState, fd: FormData) => Promise<FormState>; g?: GroupTrip; world: World }) {
  const kinds = Object.keys(LABELS.placeKind) as (keyof typeof LABELS.placeKind)[];
  const placeSelect = (name: string, value: string | null | undefined) => (
    <Select name={name} defaultValue={value ?? ""}>
      <option value="">Choose…</option>
      {kinds.map((k) => {
        const list = world.places.filter((p) => p.kind === k);
        return list.length ? (
          <optgroup key={k} label={LABELS.placeKind[k]}>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </Select>
  );
  const team = world.profiles.filter((p) => p.active || g?.incharge_ids.includes(p.id));
  const vehicles = [...world.vehicles].sort((a, b) => (b.capacity ?? 0) - (a.capacity ?? 0));
  const box = "flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm has-[:checked]:border-fg has-[:checked]:bg-subtle";

  return (
    <ActionForm action={action} submitLabel={g ? "Save changes" : "Add"}>
      <FormGrid>
        <Field label="What is it">
          <Input name="title" required defaultValue={g?.title} placeholder="Banquet buses" />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={g?.status ?? "planned"}>
            {opts(LABELS.groupTripStatus).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Leaves at">
          <Input name="starts_at" type="datetime-local" defaultValue={toInput(g?.starts_at)} />
        </Field>
        <Field label="Return at (optional)">
          <Input name="return_at" type="datetime-local" defaultValue={toInput(g?.return_at)} />
        </Field>
        <Field label="From">{placeSelect("from_place_id", g?.from_place_id)}</Field>
        <Field label="To" hint={<a className="underline" href="/places/new" target="_blank">Place missing? Add it</a>}>
          {placeSelect("to_place_id", g?.to_place_id)}
        </Field>
        <Field label="Buses needed">
          <Input name="buses_needed" type="number" min={0} defaultValue={g?.buses_needed ?? ""} placeholder="3" />
        </Field>
        <Field label="Seats per bus">
          <Input name="seats_each" type="number" min={1} defaultValue={g?.seats_each ?? ""} placeholder="52" />
        </Field>
        {world.busVendorReady && world.vendors.length > 0 && (
          <Field label="Bus vendor" hint="The trip goes on this vendor's duty sheet, flagged until the buses are added">
            <Select name="vendor_id" defaultValue={g?.vendor_id ?? ""}>
              <option value="">None / not booked yet</option>
              {world.vendors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </FormGrid>
      <Field label="Who travels">
        <Input name="passengers" defaultValue={g?.passengers ?? ""} placeholder="Students attending the banquet" />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-muted">In-charges from the team (each gets a task on the Tasks list)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {team.map((p) => (
            <label key={p.id} className={box}>
              <input type="checkbox" name="incharge_ids" value={p.id} defaultChecked={g?.incharge_ids.includes(p.id)} />
              <span>
                {personName(p)}
                {p.phone && <span className="ml-1 text-xs text-muted">{p.phone}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Other in-charges (not on the team)" hint='One per line: "Name, phone"'>
        <Textarea name="other_incharges" rows={3} defaultValue={namePhoneLines(g?.other_incharges ?? [])} placeholder={"Name, 98xxxxxxxx\nName, 98xxxxxxxx"} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-muted">Buses (add them on the Vehicles page first, with their vendor, once the details are shared)</legend>
        {vehicles.length === 0 ? (
          <p className="text-sm text-muted">No vehicles yet.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {vehicles.map((v) => (
              <label key={v.id} className={box}>
                <input type="checkbox" name="vehicle_ids" value={v.id} defaultChecked={g?.vehicle_ids.includes(v.id)} />
                <span>
                  <span className="tabular-nums">{carLabel(v)}</span>
                  <span className="ml-1 text-xs text-muted">{[v.vehicle_type, v.capacity ? `${v.capacity} seats` : null, v.driver_name, v.vendor_id && world.byId.vendor.get(v.vendor_id)?.name].filter(Boolean).join(" · ")}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={g?.notes ?? ""} placeholder="Boarding point, head-count, return plan…" />
      </Field>
    </ActionForm>
  );
}
