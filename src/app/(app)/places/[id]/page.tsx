import { notFound } from "next/navigation";
import { getSupabase, isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { getRoute } from "@/lib/routing";
import { bufferedTravel } from "@/lib/schedule";
import { fmtDuration } from "@/lib/time";
import { directionsHref, mapsHref } from "@/lib/phone";
import { Card, CardHeader, Empty, PageHeader, Table } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { ExtLink } from "@/components/rows";
import { PlaceForm } from "../place-form";
import { deletePlace, savePlace } from "../actions";
import { LABELS } from "@/lib/types";

export default async function PlacePage({ params }: PageProps<"/places/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const world = await loadWorld();
  const p = world.byId.place.get(id);
  if (!p) notFound();
  const supabase = await getSupabase();
  const hubs = world.places.filter((x) => x.id !== p.id && (x.kind === "airport" || x.kind === "station" || x.kind === "campus"));
  const times = p.lat == null ? [] : await Promise.all(hubs.map(async (h) => ({ h, r: await getRoute(supabase, p, h) })));
  const map = mapsHref(p);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={p.name}
        sub={`${LABELS.placeKind[p.kind]}${p.address ? ` · ${p.address}` : ""}`}
        actions={
          isManager(me) && (
            <ConfirmButton action={deletePlace.bind(null, p.id)} message="Delete this place? (Not possible while stays or transfers use it.)" size="sm">
              Delete
            </ConfirmButton>
          )
        }
      />
      <Card>
        <CardHeader
          title="Travel times"
          sub={`Map driving time, and the planned time with your buffers (+${world.settings.traffic_buffer_pct}% + ${world.settings.fixed_buffer_min} min)`}
          action={map ? <ExtLink href={map}>Open in Maps</ExtLink> : null}
        />
        {p.lat == null ? (
          <Empty>Add latitude/longitude to see travel times.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>To</th>
                <th>Distance</th>
                <th>Map time</th>
                <th>Planned</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {times.map(({ h, r }) => (
                <tr key={h.id}>
                  <td>{h.name}</td>
                  <td className="tabular-nums">{r ? `${r.km} km` : "—"}</td>
                  <td className="tabular-nums">{r ? fmtDuration(r.minutes) : h.lat == null ? "no location" : "unavailable"}</td>
                  <td className="font-medium tabular-nums">{r ? fmtDuration(bufferedTravel(r.minutes, world.settings)) : "—"}</td>
                  <td>{directionsHref(p, h) && <ExtLink href={directionsHref(p, h)!}>route</ExtLink>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {isManager(me) && (
        <Card>
          <CardHeader title="Edit" />
          <div className="p-4">
            <PlaceForm action={savePlace.bind(null, p.id)} p={p} />
          </div>
        </Card>
      )}
    </div>
  );
}
