import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { Card, CardHeader, Empty, LinkButton, PageHeader } from "@/components/ui";
import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { carLabel } from "@/lib/vendors";

export default async function DutyIndex() {
  const me = await requireMember();
  const world = await loadWorld();
  const tripCount = (pred: (t: (typeof world.transfers)[number]) => boolean) => world.transfers.filter((t) => t.status !== "cancelled" && pred(t)).length;
  return (
    <>
      <PageHeader
        title="Duty sheets"
        sub="Printable schedules for each driver and volunteer. Print, or share as PDF on WhatsApp."
        actions={<LinkButton href={`/duty/volunteer/${me.id}`} variant="primary">My duty sheet</LinkButton>}
      />
      <div className="mb-6">
        <CalendarSubscribe userId={me.id} />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="Drivers" />
          <ul className="divide-y divide-border">
            {world.vehicles.length === 0 && <Empty>No vehicles.</Empty>}
            {world.vehicles.map((v) => (
              <li key={v.id}>
                <Link href={`/duty/vehicle/${v.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-subtle/60">
                  <span>
                    <span className="font-medium tabular-nums">{carLabel(v)}</span> <span className="text-muted">{v.driver_name}</span>
                  </span>
                  <span className="text-muted">{tripCount((t) => t.vehicle_id === v.id)} trips</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Volunteers" />
          <ul className="divide-y divide-border">
            {world.profiles
              .filter((p) => p.active)
              .map((p) => (
                <li key={p.id}>
                  <Link href={`/duty/volunteer/${p.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-subtle/60">
                    <span className="font-medium">{personName(p)}</span>
                    <span className="text-muted">
                      {tripCount((t) => t.escort_id === p.id)} trips · {world.tasks.filter((t) => t.assignee_id === p.id && t.status !== "done").length} tasks
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
