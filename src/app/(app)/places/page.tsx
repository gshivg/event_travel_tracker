import Link from "next/link";
import { Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { LABELS } from "@/lib/types";

export default async function PlacesPage() {
  const me = await requireMember();
  const world = await loadWorld();
  return (
    <>
      <PageHeader
        title="Places"
        pdf="places"
        sub="Airports, stations, hotels and guest houses. Open one to see travel times."
        actions={
          isManager(me) && (
            <LinkButton href="/places/new" variant="primary">
              <Plus size={15} /> Add place
            </LinkButton>
          )
        }
      />
      <Card>
        {world.places.length === 0 ? (
          <Empty>No places yet.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th className="hidden sm:table-cell">Guests staying</th>
                <th className="hidden sm:table-cell">Map</th>
              </tr>
            </thead>
            <tbody>
              {world.places.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/places/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    {p.code && <span className="ml-2 text-xs text-muted">{p.code}</span>}
                  </td>
                  <td>{LABELS.placeKind[p.kind]}</td>
                  <td className="hidden tabular-nums sm:table-cell">{world.stays.filter((s) => s.place_id === p.id && s.status !== "cancelled").length || "—"}</td>
                  <td className="hidden sm:table-cell">{p.lat == null ? <Badge tone="amber">no location</Badge> : <Badge tone="green">ok</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
