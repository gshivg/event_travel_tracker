import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import type { World } from "@/lib/data";
import { fmtDateTime, toInput } from "@/lib/time";
import { LABELS, type EventItem } from "@/lib/types";

export function EventForm({ action, e, world }: { action: (s: FormState, fd: FormData) => Promise<FormState>; e?: EventItem; world: World }) {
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
  const trips = world.groupTrips.filter((g) => g.status !== "cancelled" || g.id === e?.group_trip_id);

  return (
    <ActionForm action={action} submitLabel={e ? "Save changes" : "Add event"}>
      <FormGrid>
        <Field label="Event">
          <Input name="title" required defaultValue={e?.title} placeholder="Ganga Aarti visit, Har Ki Pauri" />
        </Field>
        <Field label="Venue" hint={<a className="underline" href="/places/new" target="_blank">Place missing? Add it</a>}>
          {placeSelect("place_id", e?.place_id)}
        </Field>
        <Field label="Starts">
          <Input name="starts_at" type="datetime-local" defaultValue={toInput(e?.starts_at)} />
        </Field>
        <Field label="Ends (optional)">
          <Input name="ends_at" type="datetime-local" defaultValue={toInput(e?.ends_at)} />
        </Field>
        <Field label="Guests meet at (optional)" hint="When they gather or the bus leaves">
          <Input name="meet_at" type="datetime-local" defaultValue={toInput(e?.meet_at)} />
        </Field>
        <Field label="Meeting point (optional)">{placeSelect("meet_place_id", e?.meet_place_id)}</Field>
        <Field label="Buses (optional)" hint="A group trip from Vehicles → In-charges">
          <Select name="group_trip_id" defaultValue={e?.group_trip_id ?? ""}>
            <option value="">None</option>
            {trips.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
                {g.starts_at ? ` · ${fmtDateTime(g.starts_at)}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="In itineraries">
          <label className="flex h-9 items-center gap-2 text-sm">
            <input type="checkbox" name="for_all" defaultChecked={e?.for_all ?? true} />
            Ticked by default for every guest
          </label>
        </Field>
      </FormGrid>
      <Field label="Note for guests (printed on their itinerary)">
        <Textarea name="guest_note" rows={3} defaultValue={e?.guest_note ?? ""} placeholder={"Dress code: formal\nPlease carry a shawl; it gets cold by the river."} />
      </Field>
      <Field label="Team notes (never printed for guests)">
        <Textarea name="notes" rows={3} defaultValue={e?.notes ?? ""} placeholder="Head-count, passes, who to call at the venue…" />
      </Field>
    </ActionForm>
  );
}
