import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { opts } from "@/components/status";
import type { World } from "@/lib/data";
import { toInput } from "@/lib/time";
import { LABELS, type Stay } from "@/lib/types";

export function StayForm({ action, world, s, defaults = {} }: { action: (s: FormState, fd: FormData) => Promise<FormState>; world: World; s?: Stay; defaults?: Partial<Stay> }) {
  const v = { ...defaults, ...s };
  const lodging = world.places.filter((p) => ["hotel", "guest_house", "campus", "hostel", "other"].includes(p.kind));
  return (
    <ActionForm action={action} submitLabel={s ? "Save changes" : "Add stay"}>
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
        <Field label="Hotel / guest house" hint={<a className="underline" href="/places/new" target="_blank">Add a new place</a>}>
          <Select name="place_id" defaultValue={v.place_id ?? ""} required>
            <option value="">Choose…</option>
            {lodging.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Room number">
          <Input name="room_number" defaultValue={v.room_number ?? ""} placeholder="204" />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={v.status ?? "planned"}>
            {opts(LABELS.stayStatus).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Check-in">
          <Input type="datetime-local" name="check_in" defaultValue={toInput(v.check_in)} />
        </Field>
        <Field label="Check-out">
          <Input type="datetime-local" name="check_out" defaultValue={toInput(v.check_out)} />
        </Field>
        <Field label="Sharing with">
          <Input name="sharing_with" defaultValue={v.sharing_with ?? ""} placeholder="Spouse, colleague…" />
        </Field>
      </FormGrid>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={v.notes ?? ""} placeholder="Booking ref, special requests…" />
      </Field>
    </ActionForm>
  );
}
