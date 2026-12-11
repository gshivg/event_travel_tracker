import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { fmtLongDate, istDayKey } from "@/lib/time";
import { Card, CardHeader, Empty, LinkButton, PageHeader, cx } from "@/components/ui";
import { TransferCard } from "@/components/transfer-card";
import { VendorCard } from "@/components/vendor-card";
import { AutoRefresh } from "@/components/misc";

const filters = [
  { key: "active", label: "Active" },
  { key: "mine", label: "Mine" },
  { key: "all", label: "All" },
];

export default async function TransfersPage({ searchParams }: PageProps<"/transfers">) {
  const me = await requireMember();
  const manager = isManager(me);
  const world = await loadWorld();
  const { show = "active" } = await searchParams;
  let list = world.transfers;
  if (show === "active") list = list.filter((t) => t.status !== "completed" && t.status !== "cancelled");
  if (show === "mine") list = list.filter((t) => t.escort_id === me.id);
  list = [...list].sort((a, b) => +new Date(a.dispatch_at ?? a.pickup_at ?? 0) - +new Date(b.dispatch_at ?? b.pickup_at ?? 0));

  const days = new Map<string, typeof list>();
  for (const t of list) {
    const k = t.dispatch_at ?? t.pickup_at ? istDayKey(t.dispatch_at ?? t.pickup_at!) : "unscheduled";
    days.set(k, [...(days.get(k) ?? []), t]);
  }

  return (
    <>
      <AutoRefresh />
      <PageHeader
        title="Road transfers"
        pdf="transfers"
        sub="Airport and station pickups, drops and local trips. Dispatch times follow flight delays."
        actions={
          <>
            <LinkButton href="#vendors">
              <Building2 size={15} /> Cab vendors
            </LinkButton>
            {manager && (
              <LinkButton href="/transfers/new" variant="primary">
                <Plus size={15} /> New transfer
              </LinkButton>
            )}
          </>
        }
      />
      <div className="mb-4 flex gap-1">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={`/transfers?show=${f.key}`}
            className={cx("rounded-md px-3 py-1.5 text-sm", show === f.key ? "bg-subtle font-medium" : "text-muted hover:bg-subtle")}
          >
            {f.label}
          </Link>
        ))}
      </div>
      {list.length === 0 && (
        <Card>
          <Empty>No transfers here yet.</Empty>
        </Card>
      )}
      <div className="space-y-4">
        {[...days].map(([day, items]) => (
          <Card key={day}>
            <CardHeader title={day === "unscheduled" ? "No time yet" : fmtLongDate(`${day}T12:00:00+05:30`)} sub={`${items.length} trip${items.length > 1 ? "s" : ""}`} />
            <div className="divide-y divide-border">
              {items.map((t) => (
                <TransferCard key={t.id} t={t} world={world} canEdit={manager || t.escort_id === me.id} showDate={false} />
              ))}
            </div>
          </Card>
        ))}
      </div>

      <section id="vendors" className="mt-8 scroll-mt-20">
        <Card>
          <CardHeader
            title="Cab vendors"
            sub="The agencies supplying the cars. Call or WhatsApp them their booking list; trips still waiting for a car are counted."
            action={
              manager &&
              world.vendorsReady && (
                <LinkButton href="/transfers/vendors/new" size="sm">
                  <Plus size={14} /> Add vendor
                </LinkButton>
              )
            }
          />
          {!world.vendorsReady ? (
            <div className="p-4 text-sm text-muted">
              Needs a one-time database update: an admin runs <code>supabase/migrations/007_cab_vendors.sql</code> in Supabase → SQL Editor.
            </div>
          ) : world.vendors.length === 0 ? (
            <Empty>No cab vendors yet. Add the travel agency that is supplying the cars.</Empty>
          ) : (
            <div className="divide-y divide-border">
              {world.vendors.map((c) => (
                <VendorCard key={c.id} c={c} world={world} canEdit={manager} />
              ))}
            </div>
          )}
        </Card>
      </section>
    </>
  );
}
