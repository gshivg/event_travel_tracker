import { personName, type World } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import type { GroupTrip } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui";

/** Printable list of group (bus) trips for duty sheets. Renders nothing when empty. */
export function GroupTripList({ title, trips, world }: { title: string; trips: GroupTrip[]; world: World }) {
  if (trips.length === 0) return null;
  const place = (id: string | null) => (id ? world.byId.place.get(id)?.name ?? "?" : "?");
  const sorted = [...trips].sort((a, b) => +new Date(a.starts_at ?? 0) - +new Date(b.starts_at ?? 0));
  return (
    <Card className="print-plain">
      <CardHeader title={title} />
      <ul className="divide-y divide-border">
        {sorted.map((g) => {
          const leads = [
            ...g.incharge_ids.map((id) => world.byId.profile.get(id)).filter((p) => !!p).map((p) => `${personName(p)}${p.phone ? ` ${p.phone}` : ""}`),
            ...g.other_incharges.map((p) => `${p.name}${p.phone ? ` ${p.phone}` : ""}`),
          ];
          const buses = g.vehicle_ids.map((id) => world.byId.vehicle.get(id)).filter((v) => !!v);
          return (
            <li key={g.id} className="space-y-0.5 px-4 py-2.5 text-sm">
              <div className="font-medium">
                {g.title} · {fmtDateTime(g.starts_at)}
                {g.return_at ? ` (return ${fmtDateTime(g.return_at)})` : ""}
              </div>
              <div className="text-muted">
                {place(g.from_place_id)} → {place(g.to_place_id)}
                {g.buses_needed ? ` · ${g.buses_needed} × ${g.seats_each ?? "?"}-seater` : ""}
              </div>
              <div>In-charge: {leads.length ? leads.join("; ") : "none"}</div>
              {buses.length > 0 && <div>Buses: {buses.map((v) => [v.reg_number, v.driver_name, v.driver_phone].filter(Boolean).join(" ")).join("; ")}</div>}
              {g.notes && <div className="text-muted">{g.notes}</div>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
