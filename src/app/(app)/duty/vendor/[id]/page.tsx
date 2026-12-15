import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, CardHeader, PageHeader, PdfButton } from "@/components/ui";
import { carLabel, vendorTrips } from "@/lib/vendors";
import { TripTable } from "../../trip-table";
import { GroupTripList } from "../../group-trip-list";

export default async function VendorDuty({ params }: PageProps<"/duty/vendor/[id]">) {
  const { id } = await params;
  await requireMember();
  const world = await loadWorld();
  const c = world.byId.vendor.get(id);
  if (!c) notFound();
  const trips = vendorTrips(c, world);
  const cars = world.vehicles.filter((v) => v.vendor_id === c.id && v.active);
  const awaited = trips.filter((t) => !t.vehicle_id).length;
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Cab vendor duty sheet · ${c.name}`}
        sub={[c.contact_name, [c.phone, c.alt_phone].filter(Boolean).join(" / "), world.settings.event_name].filter(Boolean).join(" · ")}
        actions={<PdfButton href={`/api/duty/vendor/${c.id}`} label="Download PDF" />}
      />
      <Card className="print-plain">
        <CardHeader title={`Trips (${trips.length})`} sub={awaited ? `${awaited} still need a car and driver` : undefined} />
        <div className="p-4">
          <TripTable trips={trips} world={world} show="vendor" />
        </div>
      </Card>
      {cars.length > 0 && (
        <Card className="print-plain">
          <CardHeader title="Cars and drivers" />
          <ul className="divide-y divide-border">
            {cars.map((v) => (
              <li key={v.id}>
                <Link href={`/duty/vehicle/${v.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-subtle/60">
                  <span>
                    <span className="font-medium tabular-nums">{carLabel(v)}</span>{" "}
                    <span className="text-muted">
                      {[v.vehicle_type, v.driver_name, v.driver_phone].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="text-muted">{trips.filter((t) => t.vehicle_id === v.id).length} trips</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <GroupTripList
        title="Group trips (bus)"
        trips={world.groupTrips.filter((g) => g.status !== "cancelled" && g.vehicle_ids.some((vid) => cars.some((v) => v.id === vid)))}
        world={world}
      />
      <p className="text-xs text-muted">All times IST. Where it says NO CAR ASSIGNED, the vendor still has to send the car number, driver name and phone.</p>
    </div>
  );
}
