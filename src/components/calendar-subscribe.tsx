import { CalendarPlus } from "lucide-react";
import { myCalendarLinks } from "@/lib/calendar";
import { resetCalendarLink } from "@/app/(app)/duty/actions";
import { Card, CardHeader } from "./ui";
import { ConfirmButton } from "./forms";
import { CopyButton } from "./misc";

const btn = "inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium hover:bg-subtle";

/** One-click "add my duties to my calendar" for Google, Apple and Outlook. */
export async function CalendarSubscribe({ userId }: { userId: string }) {
  const links = await myCalendarLinks(userId);
  if (!links) {
    return (
      <Card className="p-4 text-sm text-muted">
        Calendar links need a one-time database update: an admin runs <code>supabase/migrations/005_times_tasks_calendar.sql</code>.
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <CalendarPlus size={16} /> Add my duties to my calendar
          </span>
        }
        sub="Your tasks, trips you escort, bus trips you're in charge of and your reminders. It keeps itself up to date."
      />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <a className={btn} href={links.google} target="_blank" rel="noreferrer">
            Google Calendar
          </a>
          <a className={btn} href={links.webcal}>
            Apple Calendar (iPhone / Mac)
          </a>
          <a className={btn} href={links.outlook} target="_blank" rel="noreferrer">
            Outlook
          </a>
          <CopyButton text={links.https} label="Copy link" />
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
          <li>
            <b>Google:</b> click, then <b>Add</b>. On a phone, do it once on a computer (or in a browser signed in to Google); it then shows in the Google Calendar app. Google refreshes subscribed calendars every few hours, so very recent changes can lag.
          </li>
          <li>
            <b>iPhone / Mac:</b> tap, then <b>Subscribe</b>. Updates about every hour, with alerts before each trip.
          </li>
          <li>This link is private to you. If you shared it by mistake, make a new one below.</li>
        </ul>
        <ConfirmButton action={resetCalendarLink} message="Make a new calendar link? Calendars using the old link stop updating; add the new one again." variant="ghost" size="sm">
          Make a new link
        </ConfirmButton>
      </div>
    </Card>
  );
}
