import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Textarea } from "@/components/ui";
import type { CabVendor } from "@/lib/types";

export function VendorForm({ action, c }: { action: (s: FormState, fd: FormData) => Promise<FormState>; c?: CabVendor }) {
  return (
    <ActionForm action={action} submitLabel={c ? "Save changes" : "Add vendor"}>
      <FormGrid>
        <Field label="Vendor / travel agency">
          <Input name="name" required defaultValue={c?.name} placeholder="Agency or company name" />
        </Field>
        <Field label="Contact person">
          <Input name="contact_name" defaultValue={c?.contact_name ?? ""} placeholder="Who handles our bookings" />
        </Field>
        <Field label="Phone">
          <Input name="phone" type="tel" defaultValue={c?.phone ?? ""} placeholder="98xxxxxxxx" />
        </Field>
        <Field label="Other phone" hint="Control room or night number">
          <Input name="alt_phone" type="tel" defaultValue={c?.alt_phone ?? ""} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={c?.email ?? ""} />
        </Field>
      </FormGrid>
      <Field label="Notes (team only)">
        <Textarea name="notes" defaultValue={c?.notes ?? ""} placeholder="Rates, billing, number of cars promised…" />
      </Field>
    </ActionForm>
  );
}
