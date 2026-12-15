import Link from "next/link";
import { BedDouble, Bus, Car, PartyPopper, Plane, PlaneLanding, PlaneTakeoff } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { fmtLongDate, fmtTime, istDayKey, nowMs } from "@/lib/time";
import { Card, Empty, PageHeader, PdfButton, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/misc";
import { timelineDay, timelineItems, type TimelineKind } from "@/lib/timeline";

const ICON: Record<TimelineKind, typeof Car> = { land: PlaneLanding, takeoff: PlaneTakeoff, car: Car, stay: BedDouble, bus: Bus, event: PartyPopper };

export default async function TimelinePage({ searchParams }: PageProps<"/timeline">) {
  await requireMember();
  const world = await loadWorld();
  const events = timelineItems(world);
  const sp = await searchParams;
  const { days, day } = timelineDay(events, sp.day as string | undefined);
  const todayKey = istDayKey(new Date());
  const list = events.filter((e) => istDayKey(e.at) === day).map((e) => ({ ...e, icon: ICON[e.kind] }));
  const now = nowMs();
  const nextIdx = list.findIndex((e) => +new Date(e.at) >= now);

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Timeline" sub="Every flight, car and check-in by the hour (IST)." actions={day && <PdfButton href={`/api/duty/timeline/${day}`} label="Download PDF" title="Download this day's timeline as a PDF" />} />
      <div className="no-print mb-4 flex gap-1 overflow-x-auto pb-1">
        {days.map((d) => (
          <Link
            key={d}
            href={`/timeline?day=${d}`}
            className={cx("shrink-0 rounded-md px-3 py-1.5 text-sm", d === day ? "bg-fg text-bg" : "text-muted hover:bg-subtle", d === todayKey && d !== day && "font-medium text-fg")}
          >
            {fmtLongDate(`${d}T12:00:00+05:30`).split(",").slice(0, 2).join(",")}
          </Link>
        ))}
      </div>
      <h2 className="mb-3 hidden text-lg font-semibold print:block">{day && fmtLongDate(`${day}T12:00:00+05:30`)}</h2>
      <Card className="print-plain">
        {list.length === 0 ? (
          <Empty>
            <Plane className="mx-auto mb-2 text-muted" size={20} />
            Nothing scheduled.
          </Empty>
        ) : (
          <ol className="relative">
            {list.map((e, i) => (
              <li key={i} className={cx("flex gap-3 px-4 py-2.5", i > 0 && "border-t border-border", i === nextIdx && day === todayKey && "bg-accent/5")}>
                <div className={cx("w-12 shrink-0 pt-0.5 text-sm font-medium tabular-nums", +new Date(e.at) < now && "text-muted")}>{fmtTime(e.at)}</div>
                <e.icon size={16} className={cx("mt-1 shrink-0", e.tone === "danger" ? "text-danger" : e.tone === "warn" ? "text-warn" : "text-muted")} />
                <Link href={e.href} className="min-w-0 flex-1 hover:underline">
                  <div className={cx("text-sm", e.tone === "danger" && "text-danger", e.tone === "muted" ? "text-muted" : "font-medium")}>{e.title}</div>
                  <div className="text-xs text-muted">{e.detail}</div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
