import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { opts } from "@/components/status";
import { LABELS, type Buggy, type BuggyRoute } from "@/lib/types";

export function BuggyForm({ action, b, routes }: { action: (s: FormState, fd: FormData) => Promise<FormState>; b?: Buggy; routes: BuggyRoute[] }) {
  return (
    <ActionForm action={action} submitLabel={b ? "Save changes" : "Add buggy"}>
      <FormGrid>
        <Field label="Name">
          <Input name="name" required defaultValue={b?.name} placeholder="Buggy 1" />
        </Field>
        <Field label="Seats">
          <Input name="seats" type="number" min={1} defaultValue={b?.seats ?? ""} />
        </Field>
        <Field label="Driver name">
          <Input name="driver_name" defaultValue={b?.driver_name ?? ""} />
        </Field>
        <Field label="Driver phone">
          <Input name="driver_phone" type="tel" defaultValue={b?.driver_phone ?? ""} />
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={b?.status ?? "available"}>
            {opts(LABELS.buggyStatus).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Route">
          <Select name="route_id" defaultValue={b?.route_id ?? ""}>
            <option value="">No fixed route</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={b?.notes ?? ""} placeholder="Shift timings, charging point…" />
      </Field>
    </ActionForm>
  );
}
