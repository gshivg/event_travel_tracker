import Link from "next/link";
import { Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { fmtDateTime, nowMs } from "@/lib/time";
import { tripTimes } from "@/lib/schedule";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { carLabel, carVendorName } from "@/lib/vendors";
import { Contact } from "@/components/contact";
import { GroupTrips } from "./group-trips";

export default async function VehiclesPage() {
  const me = await requireMember();
  const world = await loadWorld();
  const manager = isManager(me);
  const now = nowMs();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Vehicles & drivers"
        pdf="vehicles"
        sub={`${world.vehicles.filter((v) => v.active).length} available`}
        actions={
          manager && (
            <>
            <LinkButton href="/vehicles/trips/new">
              <Plus size={15} /> In-charge / group trip
            </LinkButton>
            <LinkButton href="/vehicles/new" variant="primary">
              <Plus size={15} /> Add vehicle
            </LinkButton>
            </>
          )
        }
      />
      <Card>
        {world.vehicles.length === 0 ? (
          <Empty>No vehicles yet.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Driver</th>
                <th className="hidden md:table-cell">Next trip</th>
                <th className="hidden sm:table-cell" />
              </tr>
            </thead>
            <tbody>
              {world.vehicles.map((v) => {
                const main = (t: (typeof world.transfers)[number]) => tripTimes(t, world.settings).main;
                const next = world.transfers
                  .filter((t) => t.vehicle_id === v.id && t.status !== "completed" && t.status !== "cancelled" && main(t) && +new Date(main(t)!) > now - 3 * 3600_000)
                  .sort((a, b) => +new Date(main(a)!) - +new Date(main(b)!))[0];
                const trips = world.transfers.filter((t) => t.vehicle_id === v.id && t.status !== "cancelled").length;
                return (
                  <tr key={v.id} className={v.active ? "" : "opacity-50"}>
                    <td>
                      {manager ? (
                        <Link href={`/vehicles/${v.id}`} className="font-medium tabular-nums hover:underline">
                          {carLabel(v)}
                        </Link>
                      ) : (
                        <span className="font-medium tabular-nums">{carLabel(v)}</span>
                      )}
                      <div className="text-xs text-muted">
                        {[v.vehicle_type, v.capacity ? `${v.capacity} seats` : null, carVendorName(v, world)].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td>
                      <Contact phone={v.driver_phone} name={v.driver_name} />
                    </td>
                    <td className="hidden md:table-cell">
                      {next ? (
                        <Link href={`/transfers/${next.id}`} className="hover:underline">
                          {next.show_dispatch ? "leaves" : "pickup"} {fmtDateTime(main(next))} · {world.byId.dignitary.get(next.dignitary_id)?.full_name}
                        </Link>
                      ) : (
                        <span className="text-muted">free</span>
                      )}
                    </td>
                    <td className="hidden text-right sm:table-cell">
                      <Badge>{trips} trips</Badge>{" "}
                      <Link href={`/duty/vehicle/${v.id}`} className="ml-2 text-sm underline">
                        duty sheet
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <GroupTrips world={world} manager={manager} />
    </div>
  );
}
