import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Section, Select, Textarea } from "@/components/ui";
import { personName } from "@/lib/data";
import type { Dignitary, DignitaryContact, Profile } from "@/lib/types";

export const CATEGORIES = ["Chief Guest", "Guest of Honour", "Keynote Speaker", "Speaker", "Session Chair", "Panelist", "IEEE Official", "Faculty", "Industry", "Student", "Guest"];

export function DignitaryForm({
  action,
  d,
  contact,
  profiles,
  faculty,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  d?: Dignitary;
  contact?: DignitaryContact | null;
  profiles: Profile[];
  /** Faculty names already used (for suggestions); null until migration 009 is run. */
  faculty?: string[] | null;
}) {
  return (
    <ActionForm action={action} submitLabel={d ? "Save changes" : "Add attendee"}>
      <Section title="What does the travel team arrange?">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-2.5 rounded-md border border-border p-3 text-sm">
            <input type="checkbox" name="manage_travel" defaultChecked={d?.manage_travel ?? false} className="mt-0.5" />
            <span>
              <span className="font-medium">We arrange their travel</span>
              <span className="block text-xs text-muted">Flights and cars. Untick if they travel on their own.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-md border border-border p-3 text-sm">
            <input type="checkbox" name="manage_stay" defaultChecked={d?.manage_stay ?? false} className="mt-0.5" />
            <span>
              <span className="font-medium">We arrange their stay</span>
              <span className="block text-xs text-muted">Room booking. Untick if they book their own.</span>
            </span>
          </label>
        </div>
      </Section>
      <Section title="Profile">
        <FormGrid>
          <Field label="Full name">
            <Input name="full_name" required defaultValue={d?.full_name} placeholder="Prof. A. Sharma" />
          </Field>
          <Field label="Type" hint="Pick from the list or type your own.">
            <Input name="category" list="categories" defaultValue={d?.category ?? ""} placeholder="Student, Speaker, Chief Guest…" />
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
          {faculty && (
            <>
              <Field label="Faculty contact" hint="Printed on their itinerary with the liaison.">
                <Input name="faculty_name" list="faculty-names" defaultValue={d?.faculty_name ?? ""} placeholder="Prof. …" />
                <datalist id="faculty-names">
                  {faculty.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </Field>
              <Field label="Faculty contact phone" hint="Left empty for a name used before, their saved number is filled in.">
                <Input name="faculty_phone" type="tel" defaultValue={d?.faculty_phone ?? ""} placeholder="+91 98xxxxxxxx" />
              </Field>
            </>
          )}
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
