import { getSupabase, requireManager } from "@/lib/auth";
import { fmtDateTime } from "@/lib/time";
import { Card, Empty, PageHeader, Table } from "@/components/ui";
import type { ActivityEntry } from "@/lib/types";

const entityLabel: Record<string, string> = {
  allowed_emails: "Invite",
  places: "Place",
  dignitaries: "Dignitary",
  dignitary_contacts: "Contact details",
  stays: "Stay",
  flights: "Flight",
  vehicles: "Vehicle",
  transfers: "Transfer",
  tasks: "Task",
  app_settings: "Settings",
};

export default async function ActivityPage() {
  await requireManager();
  const supabase = await getSupabase();
  const { data } = await supabase.from("activity_log").select("*").order("created_at", { ascending: false }).limit(300);
  const list = (data ?? []) as ActivityEntry[];
  return (
    <>
      <PageHeader title="Activity log" sub="Who changed what (last 300 changes)." />
      <Card>
        {list.length === 0 ? (
          <Empty>No activity yet.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th className="hidden md:table-cell">Fields</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap tabular-nums text-muted">{fmtDateTime(a.created_at)}</td>
                  <td>{a.actor_name ?? "system"}</td>
                  <td>
                    <span className="text-muted">{a.action === "insert" ? "added" : a.action === "delete" ? "deleted" : "changed"} </span>
                    {entityLabel[a.entity] ?? a.entity}
                    {a.summary ? <span className="font-medium"> {a.summary.replace(/_/g, " ")}</span> : null}
                  </td>
                  <td className="hidden text-xs text-muted md:table-cell">{a.changed?.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
