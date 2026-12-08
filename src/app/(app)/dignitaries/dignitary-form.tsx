import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Section, Select, Textarea } from "@/components/ui";
import { personName } from "@/lib/data";
import type { Dignitary, DignitaryContact, Profile } from "@/lib/types";

export const CATEGORIES = ["Chief Guest", "Guest of Honour", "Keynote Speaker", "Speaker", "Panelist", "IEEE Official", "Guest"];

export function DignitaryForm({
  action,
  d,
  contact,
  profiles,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  d?: Dignitary;
  contact?: DignitaryContact | null;
  profiles: Profile[];
}) {
  return (
    <ActionForm action={action} submitLabel={d ? "Save changes" : "Add dignitary"}>
      <Section title="Profile">
        <FormGrid>
          <Field label="Full name">
            <Input name="full_name" required defaultValue={d?.full_name} placeholder="Prof. A. Sharma" />
          </Field>
          <Field label="Category">
            <Input name="category" list="categories" defaultValue={d?.category ?? ""} placeholder="Keynote Speaker" />
            <datalist id="categories">
              {CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Designation">
            <Input name="designation" defaultValue={d?.designation ?? ""} placeholder="Director" />
          </Field>
          <Field label="Organisation">
            <Input name="organization" defaultValue={d?.organization ?? ""} placeholder="IIT Delhi" />
          </Field>
          <Field label="Liaison volunteer" hint="Can see this guest's phone number.">
            <Select name="liaison_id" defaultValue={d?.liaison_id ?? ""}>
              <option value="">None</option>
              {profiles
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {personName(p)}
                  </option>
                ))}
            </Select>
          </Field>
        </FormGrid>
      </Section>
      <Section title="Contact (visible to coordinators, liaison and escorts only)">
        <FormGrid>
          <Field label="Phone">
            <Input name="phone" type="tel" defaultValue={contact?.phone ?? ""} placeholder="+91 98xxxxxxxx" />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" defaultValue={contact?.email ?? ""} />
          </Field>
          <Field label="Assistant / PA name">
            <Input name="alt_contact_name" defaultValue={contact?.alt_contact_name ?? ""} />
          </Field>
          <Field label="Assistant / PA phone">
            <Input name="alt_contact_phone" type="tel" defaultValue={contact?.alt_contact_phone ?? ""} />
          </Field>
        </FormGrid>
      </Section>
      <Section title="Needs">
        <FormGrid>
          <Field label="Diet">
            <Input name="diet" defaultValue={d?.diet ?? ""} placeholder="Vegetarian, Jain, no onion/garlic…" />
          </Field>
          <Field label="Accessibility">
            <Input name="accessibility" defaultValue={d?.accessibility ?? ""} placeholder="Wheelchair, ground floor room…" />
          </Field>
        </FormGrid>
        <Field label="Protocol notes">
          <Textarea name="protocol_notes" defaultValue={d?.protocol_notes ?? ""} placeholder="Receive at aircraft, bouquet, security escort…" />
        </Field>
        <Field label="Other notes">
          <Textarea name="notes" defaultValue={d?.notes ?? ""} />
        </Field>
      </Section>
    </ActionForm>
  );
}
