import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";

export default async function DignitariesPage({ searchParams }: PageProps<"/dignitaries">) {
  const me = await requireMember();
  const world = await loadWorld();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.toLowerCase() : "";
  const list = world.dignitaries.filter((d) =>
    !query ? true : [d.full_name, d.organization, d.designation, d.category].some((x) => x?.toLowerCase().includes(query)),
  );

  return (
    <>
      <PageHeader
        title="Dignitaries"
        sub={`${world.dignitaries.length} guests`}
        actions={
          isManager(me) && (
            <>
              <LinkButton href="/reports">
                <Upload size={15} /> Import
              </LinkButton>
              <LinkButton href="/dignitaries/new" variant="primary">
                <Plus size={15} /> Add
              </LinkButton>
            </>
          )
        }
      />
      <form className="mb-4">
        <input
          name="q"
          defaultValue={query}
          placeholder="Search name, organisation…"
          className="h-9 w-full max-w-sm rounded-md border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-fg/10"
        />
      </form>
      <Card>
        {list.length === 0 ? (
          <Empty>No dignitaries {query ? "match" : "yet"}.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Name</th>
                <th className="hidden md:table-cell">Arrives</th>
                <th className="hidden md:table-cell">Staying at</th>
                <th className="hidden sm:table-cell">Liaison</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => {
                const arr = world.flights.find((f) => f.dignitary_id === d.id && f.direction === "arrival");
                const stay = world.stays.find((s) => s.dignitary_id === d.id && s.status !== "cancelled");
                const place = stay?.place_id ? world.byId.place.get(stay.place_id) : null;
                const trips = world.transfers.filter((t) => t.dignitary_id === d.id && t.status !== "cancelled");
                const missing = [!stay && "stay", !arr && "flight", trips.length === 0 && "car"].filter(Boolean);
                return (
                  <tr key={d.id} className="hover:bg-subtle/60">
                    <td>
                      <Link href={`/dignitaries/${d.id}`} className="font-medium hover:underline">
                        {d.full_name}
                      </Link>
                      <div className="text-xs text-muted">{[d.designation, d.organization].filter(Boolean).join(", ")}</div>
                      {d.category && <Badge className="mt-1">{d.category}</Badge>}
                    </td>
                    <td className="hidden tabular-nums md:table-cell">{arr ? `${fmtDateTime(arr.scheduled_arr)} · ${arr.flight_number}` : "—"}</td>
                    <td className="hidden md:table-cell">
                      {place?.name ?? "—"}
                      {stay?.room_number ? ` · ${stay.room_number}` : ""}
                    </td>
                    <td className="hidden sm:table-cell">{d.liaison_id ? personName(world.byId.profile.get(d.liaison_id)) : "—"}</td>
                    <td>{missing.length ? <Badge tone="amber">needs {missing.join(", ")}</Badge> : <Badge tone="green">all set</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
