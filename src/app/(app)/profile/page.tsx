import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { revalidatePath } from "next/cache";
import { getSupabase, requireMember } from "@/lib/auth";
import { friendly, str } from "@/lib/form";
import { Card, Field, FormGrid, Input, KV, PageHeader } from "@/components/ui";
import { ActionForm, type FormState } from "@/components/forms";
import { LABELS } from "@/lib/types";

async function saveProfile(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  const me = await requireMember();
  const supabase = await getSupabase();
  const { error } = await supabase.from("profiles").update({ full_name: str(fd, "full_name"), phone: str(fd, "phone") }).eq("id", me.id);
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export default async function ProfilePage() {
  const me = await requireMember();
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="Your profile" sub="Your phone number is shown to the team so drivers and coordinators can call or WhatsApp you." />
      <Card className="px-4 py-2">
        <dl className="divide-y divide-border">
          <KV k="Email">{me.email}</KV>
          <KV k="Role">{LABELS.role[me.role]}</KV>
        </dl>
      </Card>
      <ActionForm action={saveProfile}>
        <FormGrid>
          <Field label="Name">
            <Input name="full_name" defaultValue={me.full_name ?? ""} required />
          </Field>
          <Field label="Phone (WhatsApp)">
            <Input name="phone" type="tel" defaultValue={me.phone ?? ""} placeholder="+91 98xxxxxxxx" />
          </Field>
        </FormGrid>
      </ActionForm>
      <CalendarSubscribe userId={me.id} />
    </div>
  );
}
