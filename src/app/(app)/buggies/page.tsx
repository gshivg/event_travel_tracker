import Link from "next/link";
import { Plus } from "lucide-react";
import { getSupabase, isManager, requireMember } from "@/lib/auth";
import { loadBuggies, loadWorld, personName } from "@/lib/data";
import { appUrl } from "@/lib/mail";
import { fmtDuration, minutesUntil, nowMs, relative } from "@/lib/time";
import { LABELS } from "@/lib/types";
import { Badge, Card, CardHeader, Empty, LinkButton, PageHeader } from "@/components/ui";
import { QuickSelect } from "@/components/forms";
import { Contact } from "@/components/contact";
import { opts } from "@/components/status";
import { AutoRefresh } from "@/components/misc";
import { CampusMap, type MapBuggy, type MapRoute, type MapStop } from "@/components/campus-map";
import { TrackingLink } from "./tracking-link";
import { setBuggyRoute, setBuggyStatus, setIncharge } from "./actions";

const BUGGY_KMPH = 12; // typical campus e-buggy speed incl. slowing down
const STALE_MIN = 3;

export default async function BuggiesPage() {
  const me = await requireMember();
  const manager = isManager(me);
  const [world, { buggies, routes, missingTables }] = await Promise.all([loadWorld(), loadBuggies()]);

  if (missingTables) {
    return (
      <>
        <PageHeader title="E-buggies" />
        <Card className="p-4 text-sm">
          The buggy tables are not in the database yet. An admin needs to run <code>supabase/migrations/003_buggies.sql</code> once in
          Supabase → SQL Editor.
        </Card>
      </>
    );
  }

  let tokens = new Map<string, string>();
  if (manager) {
    const supabase = await getSupabase();
    const { data } = await supabase.from("buggy_tokens").select("buggy_id, token");
    tokens = new Map((data ?? []).map((t: { buggy_id: string; token: string }) => [t.buggy_id, t.token]));
  }
  const now = nowMs();
  const routeById = new Map(routes.map((r) => [r.id, r]));
  const placeName = (id: string) => world.byId.place.get(id)?.name ?? "?";
  const stopIds = new Set(routes.flatMap((r) => r.stops));
  const campusKinds = new Set(["campus", "hostel", "venue", "guest_house"]);
  const stops: MapStop[] = world.places
    .filter((p) => p.lat != null && p.lng != null && (stopIds.has(p.id) || campusKinds.has(p.kind)))
    .map((p) => ({ id: p.id, name: p.name, lat: p.lat!, lng: p.lng!, kind: p.kind }));
  const mapRoutes: MapRoute[] = routes.map((r) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    line: r.geometry ?? r.stops.map((s) => world.byId.place.get(s)).filter((p) => p?.lat != null).map((p) => [p!.lat!, p!.lng!] as [number, number]),
  }));
  const seenLabel = (iso: string | null) => (iso ? `seen ${relative(iso, now)}` : "never shared location");
  const isStale = (iso: string | null) => !iso || -minutesUntil(iso, now) > STALE_MIN;
  const mapBuggies: MapBuggy[] = buggies
    .filter((b) => b.last_lat != null && b.last_lng != null)
    .map((b) => ({
      id: b.id,
      name: b.name,
      driver: b.driver_name,
      lat: b.last_lat!,
      lng: b.last_lng!,
      color: (b.route_id && routeById.get(b.route_id)?.color) || "#18181b",
      stale: isStale(b.last_seen_at),
      label: `${LABELS.buggyStatus[b.status]} · ${seenLabel(b.last_seen_at)}`,
    }));
  const campus = world.places.find((p) => p.kind === "campus" && p.lat != null);
  const center: [number, number] = campus ? [campus.lat!, campus.lng!] : [29.8649, 77.8966];
  const incharge = world.settings.buggy_incharge_id ? world.byId.profile.get(world.settings.buggy_incharge_id) : null;
  const live = buggies.filter((b) => !isStale(b.last_seen_at)).length;

  return (
    <div className="space-y-6">
      <AutoRefresh seconds={15} />
      <PageHeader
        title="E-buggies"
        pdf="buggies"
        sub={`${buggies.length} buggies · ${live} sharing live location · map updates every 15 s`}
        actions={
          manager && (
            <>
              <LinkButton href="/buggies/routes/new">
                <Plus size={15} /> Route
              </LinkButton>
              <LinkButton href="/buggies/new" variant="primary">
                <Plus size={15} /> Buggy
              </LinkButton>
            </>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="text-sm">
            <span className="text-muted">Buggy in-charge: </span>
            {incharge ? <Contact phone={incharge.phone} name={personName(incharge)} /> : <span className="text-muted">not set</span>}
          </div>
          {manager && (
            <QuickSelect
              action={setIncharge}
              name="incharge"
              value={world.settings.buggy_incharge_id ?? ""}
              options={[{ value: "", label: "Choose in-charge…" }, ...world.profiles.filter((p) => p.active).map((p) => ({ value: p.id, label: personName(p) }))]}
            />
          )}
        </div>
      </Card>

      <CampusMap stops={stops} routes={mapRoutes} buggies={mapBuggies} center={center} />

      <Card>
        <CardHeader title="Buggies" />
        {buggies.length === 0 ? (
          <Empty>No buggies yet.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {buggies.map((b) => {
              const route = b.route_id ? routeById.get(b.route_id) : null;
              const stale = isStale(b.last_seen_at);
              const token = tokens.get(b.id);
              return (
                <li key={b.id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 font-medium">
                        <span className="inline-block h-3 w-3 rounded-full" style={{ background: route?.color ?? "#71717a" }} />
                        {manager ? (
                          <Link href={`/buggies/${b.id}`} className="hover:underline">
                            {b.name}
                          </Link>
                        ) : (
                          b.name
                        )}
                        {b.seats ? <span className="text-xs font-normal text-muted">{b.seats} seats</span> : null}
                      </div>
                      <div className="mt-0.5 text-xs text-muted">
                        <span className={stale ? "" : "font-medium text-ok"}>{stale ? "○" : "●"} {seenLabel(b.last_seen_at)}</span>
                        {b.last_lat != null && (
                          <>
                            {" · "}
                            <a className="underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${b.last_lat},${b.last_lng}`}>
                              open in Maps
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                    {manager ? (
                      <QuickSelect action={setBuggyStatus.bind(null, b.id)} name="status" value={b.status} options={opts(LABELS.buggyStatus)} />
                    ) : (
                      <Badge tone={b.status === "available" ? "green" : b.status === "busy" ? "amber" : "neutral"}>{LABELS.buggyStatus[b.status]}</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                    <Contact phone={b.driver_phone} name={b.driver_name} />
                    {manager ? (
                      <QuickSelect
                        action={setBuggyRoute.bind(null, b.id)}
                        name="route_id"
                        value={b.route_id ?? ""}
                        options={[{ value: "", label: "No fixed route" }, ...routes.map((r) => ({ value: r.id, label: r.name }))]}
                      />
                    ) : (
                      <span className="text-muted">{route ? route.name : "No fixed route"}</span>
                    )}
                    {manager && token && <TrackingLink url={`${appUrl()}/track/${token}`} phone={b.driver_phone} driver={b.driver_name} buggy={b.name} />}
                  </div>
                  {b.notes && <p className="text-xs text-muted">{b.notes}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Routes" sub={`Times assume about ${BUGGY_KMPH} km/h`} />
        {routes.length === 0 ? (
          <Empty>No routes yet. Add the halls and hostels as Places (type Hostel / Hall), then create a route.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {routes.map((r) => {
              const on = buggies.filter((b) => b.route_id === r.id);
              return (
                <li key={r.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium">
                      <span className="inline-block h-3 w-6 rounded" style={{ background: r.color }} />
                      {manager ? (
                        <Link href={`/buggies/routes/${r.id}`} className="hover:underline">
                          {r.name}
                        </Link>
                      ) : (
                        r.name
                      )}
                    </div>
                    <span className="text-xs text-muted">
                      {r.km != null ? `${r.km} km · about ${fmtDuration(Math.max(1, Math.round((r.km / BUGGY_KMPH) * 60)))} end to end` : ""}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-muted">{r.stops.map(placeName).join(" → ")}</div>
                  <div className="mt-1 text-xs text-muted">{on.length ? `Buggies: ${on.map((b) => b.name).join(", ")}` : "No buggy assigned"}</div>
                  {r.notes && <p className="mt-1 text-xs text-muted">{r.notes}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
