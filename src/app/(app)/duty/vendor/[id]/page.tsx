import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import { LABELS } from "@/lib/types";
import { Card, CardHeader, PageHeader, PdfButton } from "@/components/ui";
import { busesMissing, carLabel, vendorBuses, vendorBusTrips, vendorTrips } from "@/lib/vendors";
import { TripTable } from "../../trip-table";

export default async function VendorDuty({ params }: PageProps<"/duty/vendor/[id]">) {
  const { id } = await params;
  await requireMember();
  const world = await loadWorld();
  const c = world.byId.vendor.get(id);
  if (!c) notFound();
  const trips = vendorTrips(c, world);
  const buses = vendorBusTrips(c, world);
  const cars = world.vehicles.filter((v) => v.vendor_id === c.id && v.active);
  const awaited = trips.filter((t) => !t.vehicle_id).length;
  const place = (pid: string | null) => (pid ? world.byId.place.get(pid)?.name ?? "" : "");
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Vendor duty sheet · ${c.name}`}
        sub={[c.contact_name, [c.phone, c.alt_phone].filter(Boolean).join(" / "), world.settings.event_name].filter(Boolean).join(" · ")}
        actions={<PdfButton href={`/api/duty/vendor/${c.id}`} label="Download PDF" />}
      />
      {(trips.length > 0 || buses.length === 0) && (
        <Card className="print-plain">
          <CardHeader title={`Car trips (${trips.length})`} sub={awaited ? `${awaited} still need a car and driver` : undefined} />
          <div className="p-4">
            <TripTable trips={trips} world={world} show="vendor" />
          </div>
        </Card>
      )}
      {buses.length > 0 && (
        <Card className="print-plain">
          <CardHeader title={`Bus trips (${buses.length})`} />
          <ul className="divide-y divide-border">
            {buses.map((g) => {
              const mine = vendorBuses(g, c, world);
              const missing = g.vendor_id === c.id ? busesMissing(g, world) : 0;
              const leads = [
                ...g.incharge_ids.map((pid) => world.byId.profile.get(pid)).filter((p) => !!p).map((p) => [personName(p), p.phone].filter(Boolean).join(" ")),
                ...g.other_incharges.map((p) => [p.name, p.phone].filter(Boolean).join(" ")),
              ];
              return (
                <li key={g.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-2">
                  <div className="space-y-0.5">
                    <div className="font-medium">
                      {g.title} <span className="text-xs font-normal text-muted">{LABELS.groupTripStatus[g.status]}</span>
                    </div>
                    <div>
                      {g.starts_at ? fmtDateTime(g.starts_at) : ""}
                      {g.return_at ? ` · return ${fmtDateTime(g.return_at)}` : ""}
                    </div>
                    <div className="text-muted">
                      {place(g.from_place_id)} → {place(g.to_place_id)}
                      {g.buses_needed ? ` · ${g.buses_needed} bus${g.buses_needed > 1 ? "es" : ""}${g.seats_each ? `, ${g.seats_each} seats each` : ""}` : ""}
                    </div>
                    {leads.length > 0 && <div className="text-xs">In-charge: {leads.join("; ")}</div>}
                  </div>
                  <div>
                    {mine.length === 0 ? (
                      <span className="font-bold text-danger">NO BUS ASSIGNED</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {mine.map((v) => (
                          <li key={v.id}>
                            <span className="font-medium tabular-nums">{carLabel(v)}</span>
                            <span className="text-muted">{[v.reg_number && v.vehicle_type, v.capacity ? `${v.capacity} seats` : null].filter(Boolean).map((x) => ` · ${x}`).join("")}</span>
                            <div className="text-xs">
                              {v.driver_name} <span className="tabular-nums">{v.driver_phone}</span>
                            </div>
                          </li>
                        ))}
                        {missing > 0 && <li className="font-bold text-warn">{missing} MORE NEEDED</li>}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {cars.length > 0 && (
        <Card className="print-plain">
          <CardHeader title="Vehicles and drivers" />
          <ul className="divide-y divide-border">
            {cars.map((v) => (
              <li key={v.id}>
                <Link href={`/duty/vehicle/${v.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-subtle/60">
                  <span>
                    <span className="font-medium tabular-nums">{carLabel(v)}</span>{" "}
                    <span className="text-muted">{[v.vehicle_type, v.driver_name, v.driver_phone].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="text-muted">{trips.filter((t) => t.vehicle_id === v.id).length + buses.filter((g) => g.vehicle_ids.includes(v.id)).length} trips</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted">All times IST. Where it says NO CAR ASSIGNED or NO BUS ASSIGNED, the vendor still has to send the vehicle number, driver name and phone.</p>
    </div>
  );
}
