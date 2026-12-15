import { notFound } from "next/navigation";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, CardHeader, Empty, LinkButton, PageHeader, PdfButton } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { TransferCard } from "@/components/transfer-card";
import { VendorCard } from "@/components/vendor-card";
import { vendorTrips } from "@/lib/vendors";
import { VendorForm } from "../vendor-form";
import { deleteVendor, saveVendor } from "../actions";

export default async function VendorPage({ params }: PageProps<"/transfers/vendors/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const manager = isManager(me);
  const world = await loadWorld();
  const c = world.byId.vendor.get(id);
  if (!c) notFound();
  const trips = vendorTrips(c, world);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={c.name}
        sub="Cab vendor"
        actions={
          <>
            <LinkButton href={`/duty/vendor/${c.id}`}>Duty sheet</LinkButton>
            <PdfButton href={`/api/duty/vendor/${c.id}`} label="Download PDF" />
            {manager && (
              <ConfirmButton action={deleteVendor.bind(null, c.id)} message={`Delete ${c.name}? Its trips and cars stay, without a vendor.`} size="sm">
                Delete
              </ConfirmButton>
            )}
          </>
        }
      />
      <Card>
        <VendorCard c={c} world={world} canEdit={false} />
      </Card>
      <Card>
        <CardHeader title="Trips booked with this vendor" sub={`${trips.length} trip${trips.length === 1 ? "" : "s"}`} />
        {trips.length ? (
          <div className="divide-y divide-border">
            {trips.map((t) => (
              <TransferCard key={t.id} t={t} world={world} canEdit={manager || t.escort_id === me.id} />
            ))}
          </div>
        ) : (
          <Empty>No trips yet. Choose this vendor on a trip, or on a car.</Empty>
        )}
      </Card>
      {manager && (
        <Card id="edit">
          <CardHeader title="Edit" />
          <div className="p-4">
            <VendorForm action={saveVendor.bind(null, c.id)} c={c} />
          </div>
        </Card>
      )}
    </div>
  );
}
