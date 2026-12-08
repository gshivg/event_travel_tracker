import { notFound } from "next/navigation";
import { getSupabase, isManager, requireMember } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { TransferCard } from "@/components/transfer-card";
import { ActionButton, ConfirmButton } from "@/components/forms";
import { Contact } from "@/components/contact";
import { TransferForm } from "../transfer-form";
import { deleteTransfer, recalcTransfer, saveTransfer } from "../actions";
import { bufferedTravel } from "@/lib/schedule";
import { fmtDuration } from "@/lib/time";

export default async function TransferPage({ params }: PageProps<"/transfers/[id]">) {
  const { id } = await params;
  const me = await requireMember();
  const world = await loadWorld();
  const t = world.transfers.find((x) => x.id === id);
  if (!t) notFound();
  const d = world.byId.dignitary.get(t.dignitary_id);
  const supabase = await getSupabase();
  const { data: contact } = await supabase.from("dignitary_contacts").select("*").eq("dignitary_id", t.dignitary_id).maybeSingle();
  const manager = isManager(me);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`${d?.full_name ?? "Guest"}: ${t.kind}`}
        sub={t.travel_min != null ? `Map drive ${fmtDuration(t.travel_min)} → planned with buffers ${fmtDuration(bufferedTravel(t.travel_min, world.settings))}` : "Travel time not known yet"}
        actions={
          manager && (
            <>
              <ActionButton action={recalcTransfer.bind(null, t.id)}>Recalculate times</ActionButton>
              <ConfirmButton action={deleteTransfer.bind(null, t.id)} message="Delete this transfer?" size="sm">
                Delete
              </ConfirmButton>
            </>
          )
        }
      />
      <Card>
        <TransferCard t={t} world={world} canEdit={manager || t.escort_id === me.id} />
        {contact?.phone && (
          <div className="border-t border-border px-4 py-3 text-sm">
            <span className="mr-2 text-muted">Guest:</span>
            <Contact phone={contact.phone} name={d?.full_name} />
          </div>
        )}
      </Card>
      {manager && (
        <Card>
          <CardHeader title="Edit" />
          <div className="p-4">
            <TransferForm action={saveTransfer.bind(null, t.id)} world={world} t={t} />
          </div>
        </Card>
      )}
    </div>
  );
}
