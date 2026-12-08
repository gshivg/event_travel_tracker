import { ActionForm, type FormState } from "@/components/forms";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { opts } from "@/components/status";
import type { World } from "@/lib/data";
import { personName } from "@/lib/data";
import { toInput } from "@/lib/time";
import { LABELS, type Task } from "@/lib/types";

export function TaskForm({ action, world, t, defaults = {} }: { action: (s: FormState, fd: FormData) => Promise<FormState>; world: World; t?: Task; defaults?: Partial<Task> }) {
  const v = { ...defaults, ...t };
  const sel = (name: string, rec: Record<string, string>, value: string) => (
    <Select name={name} defaultValue={value}>
      {opts(rec).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
  return (
    <ActionForm action={action} submitLabel={t ? "Save changes" : "Create task"} resetOnOk>
      <Field label="Title">
        <Input name="title" required defaultValue={v.title} placeholder="Confirm room for Prof. Rao at Kasturba Bhawan" />
      </Field>
      <Field label="Details">
        <Textarea name="description" defaultValue={v.description ?? ""} />
      </Field>
      <FormGrid>
        <Field label="Assign to">
          <Select name="assignee_id" defaultValue={v.assignee_id ?? ""}>
            <option value="">Unassigned</option>
            {world.profiles
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {personName(p)}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Due">
          <Input type="datetime-local" name="due_at" defaultValue={toInput(v.due_at)} />
        </Field>
        <Field label="Area">
          {sel("category", LABELS.taskCategory, v.category ?? "general")}
        </Field>
        <Field label="Priority">
          {sel("priority", LABELS.taskPriority, v.priority ?? "medium")}
        </Field>
        <Field label="Status">
          {sel("status", LABELS.taskStatus, v.status ?? "todo")}
        </Field>
        <Field label="Related dignitary">
          <Select name="dignitary_id" defaultValue={v.dignitary_id ?? ""}>
            <option value="">None</option>
            {world.dignitaries.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>
      {!t && (
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="_again" value="1" /> Stay on this page to add another
        </label>
      )}
    </ActionForm>
  );
}
