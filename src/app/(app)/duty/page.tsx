import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { Card, CardHeader, Empty, LinkButton, PageHeader } from "@/components/ui";
import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { busesMissing, carLabel, vendorBusTrips, vendorTrips } from "@/lib/vendors";

export default async function DutyIndex() {
  const me = await requireMember();
  const world = await loadWorld();
  const tripCount = (pred: (t: (typeof world.transfers)[number]) => boolean) => world.transfers.filter((t) => t.status !== "cancelled" && pred(t)).length;
  return (
    <>
      <PageHeader
        title="Duty sheets"
        sub="Schedules for each driver, cab vendor and volunteer. Download the PDF and share it on WhatsApp."
        actions={<LinkButton href={`/duty/volunteer/${me.id}`} variant="primary">My duty sheet</LinkButton>}
      />
      <div className="mb-6">
        <CalendarSubscribe userId={me.id} />
      </div>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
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
          <CardHeader title="Vendors (cars and buses)" />
          <ul className="divide-y divide-border">
            {world.vendors.length === 0 && <Empty>No cab vendors.</Empty>}
            {world.vendors.map((c) => {
              const trips = vendorTrips(c, world);
              const awaited = trips.filter((t) => !t.vehicle_id).length;
              const buses = vendorBusTrips(c, world);
              const busGap = buses.filter((g) => g.vendor_id === c.id && busesMissing(g, world) > 0).length;
              return (
                <li key={c.id}>
                  <Link href={`/duty/vendor/${c.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-subtle/60">
                    <span className="font-medium">{c.name}</span>
                    <span className="text-muted">
                      {trips.length} trips{buses.length ? ` · ${buses.length} bus` : ""}
                      {awaited ? ` · ${awaited} need a car` : ""}
                      {busGap ? ` · ${busGap} need buses` : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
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
