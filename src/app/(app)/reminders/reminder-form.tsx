"use client";

import { useMemo, useState } from "react";
import { ActionForm, type FormState } from "@/components/forms";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { toInput } from "@/lib/time";
import type { Reminder } from "@/lib/types";

type Person = { id: string; name: string; phone: string | null };

/** IST "tomorrow 9:00" as an ISO string. */
function tomorrowNine(now: number) {
  const ist = new Date(now + 5.5 * 3600_000);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, 9, 0) - 5.5 * 3600_000);
  return d.toISOString();
}

export function ReminderForm({
  action,
  r,
  people,
  meId,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  r?: Reminder;
  people: Person[];
  meId: string;
}) {
  const [when, setWhen] = useState(() => toInput(r?.remind_at ?? new Date(Date.now() + 3600_000).toISOString()));
  const [filter, setFilter] = useState("");
  const [tagged, setTagged] = useState<string[]>(r?.people ?? []);
  const others = people.filter((p) => p.id !== meId && p.id !== r?.created_by);
  const shown = useMemo(() => others.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()) || tagged.includes(p.id)), [others, filter, tagged]);
  const quick = (label: string, minutes: number | "tomorrow") => (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => {
        const t = Date.now();
        setWhen(toInput(minutes === "tomorrow" ? tomorrowNine(t) : new Date(t + minutes * 60_000).toISOString()));
      }}
    >
      {label}
    </Button>
  );

  return (
    <ActionForm action={action} submitLabel={r ? "Save changes" : "Add reminder"} resetOnOk={!r}>
      <Field label="Remind about">
        <Input name="title" required defaultValue={r?.title} placeholder="Confirm bus numbers with the vendor" />
      </Field>
      <Field label="When">
        <div className="space-y-2">
          <Input name="remind_at" type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {quick("In 15 min", 15)}
            {quick("In 1 hour", 60)}
            {quick("In 3 hours", 180)}
            {quick("Tomorrow 9 AM", "tomorrow")}
          </div>
        </div>
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-muted">
          Also remind {tagged.length ? `(${tagged.length} tagged)` : "(optional)"}: they get a notification now, and an alert when it&apos;s due
        </legend>
        {others.length > 8 && <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a person…" />}
        <div className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-2">
          {shown.map((p) => (
            <label key={p.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm has-[:checked]:border-fg has-[:checked]:bg-subtle">
              <input
                type="checkbox"
                name="people"
                value={p.id}
                checked={tagged.includes(p.id)}
                onChange={(e) => setTagged(e.target.checked ? [...tagged, p.id] : tagged.filter((x) => x !== p.id))}
              />
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Notes (optional)">
        <Textarea name="notes" rows={2} defaultValue={r?.notes ?? ""} />
      </Field>
    </ActionForm>
  );
}
