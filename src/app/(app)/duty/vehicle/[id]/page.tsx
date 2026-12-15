import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, PageHeader, PdfButton } from "@/components/ui";
import { byTime, TripTable } from "../../trip-table";
import { GroupTripList } from "../../group-trip-list";
import { carLabel } from "@/lib/vendors";

export default async function VehicleDuty({ params }: PageProps<"/duty/vehicle/[id]">) {
  const { id } = await params;
  await requireMember();
  const world = await loadWorld();
  const v = world.byId.vehicle.get(id);
  if (!v) notFound();
  const trips = world.transfers.filter((t) => t.vehicle_id === id && t.status !== "cancelled").sort(byTime);
  return (
    <>
      <PageHeader
        title={`Driver duty sheet · ${[v.driver_name, carLabel(v)].filter(Boolean).join(" · ")}`}
        sub={[[v.driver_name ?? "Driver", v.driver_phone].filter(Boolean).join(" "), v.vehicle_type, world.settings.event_name].filter(Boolean).join(" · ")}
        actions={<PdfButton href={`/api/duty/vehicle/${v.id}`} label="Download PDF" />}
      />
      <Card className="print-plain p-4">
        <TripTable trips={trips} world={world} show="driver" />
      </Card>
      <div className="mt-6">
        <GroupTripList title="Group trips" trips={world.groupTrips.filter((g) => g.vehicle_ids.includes(id) && g.status !== "cancelled")} world={world} />
      </div>
      <p className="mt-4 text-xs text-muted">All times IST. Please leave at the &quot;Leave by&quot; time and call the guest or the escort if anything changes.</p>
    </>
  );
}
