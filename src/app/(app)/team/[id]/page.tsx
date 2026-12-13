import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { noLogin, personName } from "@/lib/people";
import { Card, Field, FormGrid, Input, KV, PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { LABELS } from "@/lib/types";
import { updateMember } from "../actions";

export default async function EditMemberPage({ params }: PageProps<"/team/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const world = await loadWorld();
  const p = world.profiles.find((x) => x.id === id);
  if (!p) notFound();
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title={personName(p)} sub="Name and phone appear on duty sheets, trip cards and messages." />
      <Card className="px-4 py-2">
        <dl className="divide-y divide-border">
          <KV k="Email">{noLogin(p.email) ? "none (added by admin, cannot sign in)" : p.email}</KV>
          <KV k="Role">{LABELS.role[p.role]} · change it in the invite list on the Team page</KV>
        </dl>
      </Card>
      <ActionForm action={updateMember.bind(null, p.id)}>
        <FormGrid>
          <Field label="Name">
            <Input name="full_name" defaultValue={p.full_name ?? ""} required />
          </Field>
          <Field label="Phone (WhatsApp)">
            <Input name="phone" type="tel" defaultValue={p.phone ?? ""} placeholder="+91 98xxxxxxxx" />
          </Field>
        </FormGrid>
      </ActionForm>
      <div className="flex gap-4 text-sm">
        <Link href={`/duty/volunteer/${p.id}`} className="underline">
          Duty sheet
        </Link>
        <Link href="/team" className="underline">
          Back to team
        </Link>
      </div>
    </div>
  );
}
