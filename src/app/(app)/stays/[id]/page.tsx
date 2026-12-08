import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/forms";
import { StayForm } from "../stay-form";
import { deleteStay, saveStay } from "../actions";

export default async function StayPage({ params }: PageProps<"/stays/[id]">) {
  const { id } = await params;
  await requireManager();
  const world = await loadWorld();
  const s = world.stays.find((x) => x.id === id);
  if (!s) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={`Stay: ${world.byId.dignitary.get(s.dignitary_id)?.full_name ?? ""}`}
        actions={
          <ConfirmButton action={deleteStay.bind(null, s.id)} message="Delete this stay?" size="sm">
            Delete
          </ConfirmButton>
        }
      />
      <StayForm action={saveStay.bind(null, s.id)} world={world} s={s} />
    </div>
  );
}
