import Link from "next/link";
import { Mail } from "lucide-react";
import type { World } from "@/lib/data";
import type { CabVendor } from "@/lib/types";
import { busesMissing, carLabel, vendorBusTrips, vendorMessage, vendorTrips } from "@/lib/vendors";
import { nowMs } from "@/lib/time";
import { Contact } from "./contact";
import { Badge, LinkButton } from "./ui";

/** One cab vendor: who to call, and how many of our trips they are carrying. */
export function VendorCard({ c, world, canEdit }: { c: CabVendor; world: World; canEdit: boolean }) {
  const trips = vendorTrips(c, world).filter((t) => t.status !== "completed");
  const noCar = trips.filter((t) => !t.vehicle_id).length;
  const cars = world.vehicles.filter((v) => v.vendor_id === c.id);
  const buses = vendorBusTrips(c, world).filter((g) => g.status !== "done");
  const busGap = buses.filter((g) => g.vendor_id === c.id && busesMissing(g, world) > 0).length;
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href={`/transfers/vendors/${c.id}`} className="font-medium hover:underline">
            {c.name}
          </Link>
          <span className="ml-2 text-xs text-muted">
            {trips.length} open trip{trips.length === 1 ? "" : "s"}
            {buses.length ? ` · ${buses.length} bus trip${buses.length === 1 ? "" : "s"}` : ""}
            {cars.length ? ` · ${cars.length} vehicle${cars.length === 1 ? "" : "s"}` : ""}
          </span>
          {noCar > 0 && (
            <Badge tone="amber" className="ml-2">
              {noCar} need a car and driver
            </Badge>
          )}
          {busGap > 0 && (
            <Badge tone="amber" className="ml-2">
              {busGap} bus trip{busGap === 1 ? "" : "s"} need buses
            </Badge>
          )}
        </div>
        {canEdit && (
          <LinkButton href={`/transfers/vendors/${c.id}#edit`} size="sm">
            Edit
          </LinkButton>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <Contact phone={c.phone} name={c.contact_name ?? c.name} message={vendorMessage(c, world, nowMs())} />
        {c.alt_phone && (
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted">Other:</span>
            <Contact phone={c.alt_phone} name={null} />
          </span>
        )}
        {c.email && (
          <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-muted underline">
            <Mail size={13} /> {c.email}
          </a>
        )}
      </div>
      {cars.length > 0 && <div className="text-xs text-muted">Vehicles: {cars.map((v) => [carLabel(v), v.driver_name].filter(Boolean).join(" ")).join(", ")}</div>}
      {c.notes && <div className="whitespace-pre-line text-xs text-muted">{c.notes}</div>}
    </div>
  );
}
