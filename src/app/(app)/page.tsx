import Link from "next/link";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { findWarnings } from "@/lib/clashes";
import { flightTime, tripTimes } from "@/lib/schedule";
import { istDayKey, istDayRange, nowMs } from "@/lib/time";
import { Card, CardHeader, Empty, LinkButton, PageHeader, Stat, cx } from "@/components/ui";
import { TransferCard } from "@/components/transfer-card";
import { FlightRow, TaskRow } from "@/components/rows";
import { AutoRefresh } from "@/components/misc";

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const me = await requireMember();
  const world = await loadWorld();
  const { error } = await searchParams;
  const now = nowMs();
  const today = istDayRange(istDayKey(new Date()));
  const inToday = (iso: string | null) => !!iso && iso >= today.start && iso < today.end;

  const mainTime = (t: (typeof world.transfers)[number]) => tripTimes(t, world.settings).main;
  const upcoming = world.transfers
    .filter((t) => !["completed", "cancelled"].includes(t.status) && mainTime(t))
    .filter((t) => +new Date(mainTime(t)!) < now + 12 * 3600_000)
    .sort((a, b) => +new Date(mainTime(a)!) - +new Date(mainTime(b)!));
  const arrivalsToday = world.flights.filter((f) => f.direction === "arrival" && inToday(flightTime(f, "arr")));
  const departuresToday = world.flights.filter((f) => f.direction === "departure" && inToday(flightTime(f, "dep")));
  const todayFlights = [...arrivalsToday, ...departuresToday].sort(
    (a, b) => +new Date(flightTime(a, a.direction === "arrival" ? "arr" : "dep")!) - +new Date(flightTime(b, b.direction === "arrival" ? "arr" : "dep")!),
  );
  const myTasks = world.tasks.filter((t) => t.assignee_id === me.id && t.status !== "done");
  const unassigned = world.tasks.filter((t) => !t.assignee_id && t.status !== "done");
  const overdue = world.tasks.filter((t) => t.status !== "done" && t.due_at && +new Date(t.due_at) < now);
  const warnings = findWarnings(world, now);
  const critical = warnings.filter((w) => w.level === "critical");
  const myTrips = world.transfers.filter((t) => t.escort_id === me.id && !["completed", "cancelled"].includes(t.status));

  return (
    <>
      <AutoRefresh seconds={60} />
      <PageHeader title="Dashboard" sub="Updates every minute." />
      {error === "forbidden" && <p className="mb-4 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-warn">That page is for coordinators/admins only.</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Attendees (team arranges)" value={`${world.dignitaries.filter((d) => d.manage_travel || d.manage_stay).length} / ${world.dignitaries.length}`} href="/attendees?scope=team" />
        <Stat label="Arriving today" value={arrivalsToday.length} href="/flights" />
        <Stat label="Departing today" value={departuresToday.length} href="/flights" />
        <Stat label="Overdue tasks" value={overdue.length} href="/tasks?view=overdue" tone={overdue.length ? "amber" : undefined} />
        <Stat label="Critical warnings" value={critical.length} href="/warnings" tone={critical.length ? "red" : undefined} />
      </div>

      {critical.length > 0 && (
        <Card className="mb-6 border-red-500/30">
          <CardHeader title="Needs attention" action={<LinkButton href="/warnings" size="sm" variant="ghost">All warnings</LinkButton>} />
          <ul className="divide-y divide-border">
            {critical.slice(0, 5).map((w, i) => (
              <li key={i}>
                <Link href={w.href} className="block px-4 py-2.5 hover:bg-subtle/60">
                  <div className="text-sm font-medium text-danger">{w.title}</div>
                  <div className="text-xs text-muted">{w.detail}</div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          {myTrips.length > 0 && (
            <Card>
              <CardHeader title="Trips you are escorting" />
              <div className="divide-y divide-border">
                {myTrips.map((t) => (
                  <TransferCard key={t.id} t={t} world={world} canEdit />
                ))}
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Dispatch board: next 12 hours" sub="Overdue first. Times include traffic buffers." action={<LinkButton href="/transfers" size="sm" variant="ghost">All transfers</LinkButton>} />
            <div className="divide-y divide-border">
              {upcoming.length ? (
                upcoming.map((t) => <TransferCard key={t.id} t={t} world={world} canEdit={isManager(me) || t.escort_id === me.id} />)
              ) : (
                <Empty>No cars need to leave in the next 12 hours.</Empty>
              )}
            </div>
          </Card>
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Flights today" />
            <div className="divide-y divide-border">
              {todayFlights.length ? todayFlights.map((f) => <FlightRow key={f.id} f={f} world={world} />) : <Empty>No flights today.</Empty>}
            </div>
          </Card>
          <Card>
            <CardHeader title="My tasks" action={<LinkButton href="/tasks?view=mine" size="sm" variant="ghost">All</LinkButton>} />
            <div className="divide-y divide-border">{myTasks.length ? myTasks.slice(0, 8).map((t) => <TaskRow key={t.id} t={t} world={world} />) : <Empty>Nothing assigned to you.</Empty>}</div>
          </Card>
          {isManager(me) && (
            <Card>
              <CardHeader title="Unassigned tasks" sub={`${unassigned.length}`} />
              <div className={cx("divide-y divide-border")}>
                {unassigned.length ? unassigned.slice(0, 8).map((t) => <TaskRow key={t.id} t={t} world={world} />) : <Empty>Every task has an owner.</Empty>}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
