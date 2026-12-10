import Link from "next/link";
import { Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { fmtDateTime, nowMs } from "@/lib/time";
import { Card, CardHeader, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { QuickSelect } from "@/components/forms";
import { opts, StayStatusBadge } from "@/components/status";
import { Contact } from "@/components/contact";
import { LABELS } from "@/lib/types";
import { setStayStatus } from "./actions";

export default async function StaysPage() {
  const me = await requireMember();
  const world = await loadWorld();
  const manager = isManager(me);
  const byPlace = new Map<string, typeof world.stays>();
  for (const s of world.stays) byPlace.set(s.place_id ?? "none", [...(byPlace.get(s.place_id ?? "none") ?? []), s]);
  const now = nowMs();
  const inHouse = world.stays.filter((s) => s.status === "checked_in").length;

  return (
    <>
      <PageHeader
        title="Accommodation"
        pdf="stays"
        sub={`${world.stays.filter((s) => s.status !== "cancelled").length} stays · ${inHouse} checked in now`}
        actions={
          manager && (
            <LinkButton href="/stays/new" variant="primary">
              <Plus size={15} /> Add stay
            </LinkButton>
          )
        }
      />
      {world.stays.length === 0 && (
        <Card>
          <Empty>No stays yet. Add one from an attendee&apos;s page or with the button above.</Empty>
        </Card>
      )}
      <div className="space-y-4">
        {[...byPlace].map(([pid, stays]) => {
          const place = world.byId.place.get(pid);
          return (
            <Card key={pid}>
              <CardHeader
                title={place?.name ?? "Place not set"}
                sub={`${stays.length} guest${stays.length > 1 ? "s" : ""}${place?.address ? ` · ${place.address}` : ""}`}
                action={place?.contact_phone ? <Contact phone={place.contact_phone} compact /> : null}
              />
              <Table>
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Room</th>
                    <th className="hidden sm:table-cell">Check-in</th>
                    <th className="hidden sm:table-cell">Check-out</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stays.map((s) => {
                    const d = world.byId.dignitary.get(s.dignitary_id);
                    const late = s.status === "booked" && s.check_in && +new Date(s.check_in) < now - 3 * 3600_000;
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link href={manager ? `/stays/${s.id}` : `/attendees/${s.dignitary_id}`} className="font-medium hover:underline">
                            {d?.full_name}
                          </Link>
                          {s.sharing_with && <div className="text-xs text-muted">with {s.sharing_with}</div>}
                          <div className="text-xs text-muted sm:hidden">
                            {fmtDateTime(s.check_in)} → {fmtDateTime(s.check_out)}
                          </div>
                        </td>
                        <td className="tabular-nums">{s.room_number ?? "—"}</td>
                        <td className={`hidden tabular-nums sm:table-cell ${late ? "text-warn" : ""}`}>{fmtDateTime(s.check_in)}</td>
                        <td className="hidden tabular-nums sm:table-cell">{fmtDateTime(s.check_out)}</td>
                        <td>
                          {manager ? (
                            <QuickSelect action={setStayStatus.bind(null, s.id)} name="status" value={s.status} options={opts(LABELS.stayStatus)} />
                          ) : (
                            <StayStatusBadge s={s.status} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card>
          );
        })}
      </div>
    </>
  );
}
