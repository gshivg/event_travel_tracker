import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { findWarnings } from "@/lib/clashes";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { AutoRefresh } from "@/components/misc";

const tone = { critical: "red", warning: "amber", info: "neutral" } as const;

export default async function WarningsPage() {
  await requireMember();
  const world = await loadWorld();
  const warnings = findWarnings(world);
  return (
    <>
      <AutoRefresh />
      <PageHeader
        title="Warnings"
        sub="Double-booked cars, rooms and escorts; flights with no car; missing details; overdue dispatches and tasks."
      />
      <Card>
        {warnings.length === 0 ? (
          <Empty>All clear. No clashes or gaps found.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {warnings.map((w, i) => (
              <li key={i}>
                <Link href={w.href} className="flex items-start gap-3 px-4 py-3 hover:bg-subtle/60">
                  <Badge tone={tone[w.level]} className="mt-0.5 w-16 justify-center">
                    {w.level}
                  </Badge>
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{w.title}</div>
                    <div className="text-xs text-muted">{w.detail}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
