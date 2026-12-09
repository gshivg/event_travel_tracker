import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { loadMyReminders, loadWorld, personName } from "@/lib/data";
import { fmtDateTime, nowMs, relative } from "@/lib/time";
import type { Reminder } from "@/lib/types";
import { Card, CardHeader, Empty, PageHeader, cx } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { AutoRefresh } from "@/components/misc";
import { ReminderForm } from "./reminder-form";
import { saveReminder, setReminderDone, snoozeReminder } from "./actions";

export default async function RemindersPage() {
  const me = await requireMember();
  const [world, { reminders, ready }] = await Promise.all([loadWorld(), loadMyReminders()]);
  const now = nowMs();
  const name = (id: string | null) => (id === me.id ? "you" : personName(id ? world.byId.profile.get(id) : null));
  const people = world.profiles.filter((p) => p.active).map((p) => ({ id: p.id, name: personName(p), phone: p.phone }));

  if (!ready) {
    return (
      <>
        <PageHeader title="Reminders" />
        <Card className="p-4 text-sm">
          Needs a one-time database update: an admin runs <code>supabase/migrations/004_group_trips_reminders.sql</code> in Supabase → SQL Editor.
        </Card>
      </>
    );
  }

  const open = reminders.filter((r) => !r.done_at);
  const due = open.filter((r) => +new Date(r.remind_at) <= now);
  const upcoming = open.filter((r) => +new Date(r.remind_at) > now);
  const done = reminders.filter((r) => r.done_at).sort((a, b) => +new Date(b.done_at!) - +new Date(a.done_at!)).slice(0, 20);

  const item = (r: Reminder, state: "due" | "upcoming" | "done") => (
    <li key={r.id} id={`r-${r.id}`} className={cx("scroll-mt-20 space-y-1.5 px-4 py-3", state === "due" && "bg-amber-500/5", state === "done" && "opacity-60")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className={cx("font-medium", state === "done" && "line-through")}>{r.title}</div>
          <div className="text-xs text-muted">
            {fmtDateTime(r.remind_at)}
            {state !== "done" && <span className={state === "due" ? "font-medium text-warn" : ""}> · {relative(r.remind_at, now)}</span>}
            {" · "}by {name(r.created_by)}
            {r.people.length > 0 && <> · with {r.people.map(name).join(", ")}</>}
            {state === "done" && <> · done by {name(r.done_by)}</>}
          </div>
          {r.notes && <p className="mt-1 text-sm whitespace-pre-line text-muted">{r.notes}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {state === "done" ? (
            <ActionButton action={setReminderDone.bind(null, r.id, false)} variant="ghost">
              Reopen
            </ActionButton>
          ) : (
            <>
              <ActionButton action={setReminderDone.bind(null, r.id, true)} variant={state === "due" ? "primary" : "secondary"}>
                ✓ Done
              </ActionButton>
              {state === "due" && (
                <>
                  <ActionButton action={snoozeReminder.bind(null, r.id, 15)} variant="ghost">
                    +15 min
                  </ActionButton>
                  <ActionButton action={snoozeReminder.bind(null, r.id, 60)} variant="ghost">
                    +1 h
                  </ActionButton>
                </>
              )}
              <Link href={`/reminders/${r.id}`} className="px-1 text-sm underline">
                Edit
              </Link>
            </>
          )}
        </div>
      </div>
    </li>
  );

  return (
    <div className="space-y-6">
      <AutoRefresh seconds={60} />
      <PageHeader title="Reminders" sub="Only you and the people you tag can see a reminder. Due reminders show as alerts in the sidebar." />
      <Card>
        <CardHeader title="New reminder" />
        <div className="p-4">
          <ReminderForm action={saveReminder.bind(null, null)} people={people} meId={me.id} />
        </div>
      </Card>
      <Card>
        <CardHeader title={`Due now${due.length ? ` (${due.length})` : ""}`} />
        {due.length ? <ul className="divide-y divide-border">{due.map((r) => item(r, "due"))}</ul> : <Empty>Nothing due.</Empty>}
      </Card>
      <Card>
        <CardHeader title="Upcoming" />
        {upcoming.length ? <ul className="divide-y divide-border">{upcoming.map((r) => item(r, "upcoming"))}</ul> : <Empty>No upcoming reminders.</Empty>}
      </Card>
      {done.length > 0 && (
        <Card>
          <CardHeader title="Done" />
          <ul className="divide-y divide-border">{done.map((r) => item(r, "done"))}</ul>
        </Card>
      )}
    </div>
  );
}
