import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Textarea } from "@/components/ui";
import type { Vehicle } from "@/lib/types";

export function VehicleForm({ action, v }: { action: (s: FormState, fd: FormData) => Promise<FormState>; v?: Vehicle }) {
  return (
    <ActionForm action={action} submitLabel={v ? "Save changes" : "Add vehicle"}>
      <FormGrid>
        <Field label="Vehicle number">
          <Input name="reg_number" required defaultValue={v?.reg_number} placeholder="UK 08 AB 1234" className="uppercase" />
        </Field>
        <Field label="Type">
          <Input name="vehicle_type" list="vtypes" defaultValue={v?.vehicle_type ?? ""} placeholder="Innova Crysta" />
          <datalist id="vtypes">
            {["Innova Crysta", "Ertiga", "Dzire", "Tempo Traveller", "Bus", "Institute bus", "Fortuner"].map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </Field>
        <Field label="Driver name">
          <Input name="driver_name" defaultValue={v?.driver_name ?? ""} />
        </Field>
        <Field label="Driver phone">
          <Input name="driver_phone" type="tel" defaultValue={v?.driver_phone ?? ""} placeholder="98xxxxxxxx" />
        </Field>
        <Field label="Seats">
          <Input name="capacity" type="number" min={1} defaultValue={v?.capacity ?? ""} />
        </Field>
        <Field label="Vendor / travel agency">
          <Input name="vendor" defaultValue={v?.vendor ?? ""} />
        </Field>
      </FormGrid>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={v?.notes ?? ""} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={v?.active ?? true} /> Available for trips
      </label>
    </ActionForm>
  );
}
