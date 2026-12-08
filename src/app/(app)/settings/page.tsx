import { revalidatePath } from "next/cache";
import { getSupabase, requireAdmin } from "@/lib/auth";
import { loadWorld } from "@/lib/data";
import { friendly, num, str } from "@/lib/form";
import { liveFlightsEnabled } from "@/lib/flights";
import { mailEnabled } from "@/lib/mail";
import { Badge, Card, CardHeader, Field, FormGrid, Input, KV, PageHeader } from "@/components/ui";
import { ActionForm, type FormState } from "@/components/forms";

async function saveSettings(_: FormState, fd: FormData): Promise<FormState> {
  "use server";
  await requireAdmin();
  const supabase = await getSupabase();
  const n = (k: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(num(fd, k) ?? 0)));
  const { error } = await supabase
    .from("app_settings")
    .update({
      event_name: str(fd, "event_name") ?? "IEEE WANTS",
      traffic_buffer_pct: n("traffic_buffer_pct", 0, 300),
      fixed_buffer_min: n("fixed_buffer_min", 0, 240),
      airport_reporting_min: n("airport_reporting_min", 30, 300),
      arrival_exit_min: n("arrival_exit_min", 0, 180),
      driver_lead_min: n("driver_lead_min", 0, 120),
    })
    .eq("id", 1);
  if (error) return { error: friendly(error) };
  revalidatePath("/", "layout");
  return { ok: "Saved. Use “Recalculate times” on a transfer, or edit it, to apply the new buffers." };
}

export default async function SettingsPage() {
  await requireAdmin();
  const { settings: s } = await loadWorld();
  const on = (b: boolean) => (b ? <Badge tone="green">on</Badge> : <Badge>off</Badge>);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" />
      <Card>
        <CardHeader title="Dispatch-time rules" sub="Used to work out when each driver must leave." />
        <div className="p-4">
          <ActionForm action={saveSettings}>
            <Field label="Event name">
              <Input name="event_name" defaultValue={s.event_name} />
            </Field>
            <FormGrid>
              <Field label="Traffic buffer (%)" hint="Added on top of the map driving time. Delhi traffic: 40–60%.">
                <Input name="traffic_buffer_pct" type="number" defaultValue={s.traffic_buffer_pct} />
              </Field>
              <Field label="Fixed buffer (min)" hint="Extra minutes on every trip (fuel, toll, finding the guest).">
                <Input name="fixed_buffer_min" type="number" defaultValue={s.fixed_buffer_min} />
              </Field>
              <Field label="Reach airport before departure (min)" hint="Domestic: 90–120.">
                <Input name="airport_reporting_min" type="number" defaultValue={s.airport_reporting_min} />
              </Field>
              <Field label="Landing → guest at car (min)" hint="Taxiing, baggage, walk out.">
                <Input name="arrival_exit_min" type="number" defaultValue={s.arrival_exit_min} />
              </Field>
              <Field label="Driver reaches hotel early by (min)">
                <Input name="driver_lead_min" type="number" defaultValue={s.driver_lead_min} />
              </Field>
            </FormGrid>
          </ActionForm>
        </div>
      </Card>
      <Card>
        <CardHeader title="Integrations" sub="Turned on with environment variables on Vercel (see the setup guide)." />
        <dl className="divide-y divide-border px-4 py-2">
          <KV k="Live flight status (AIRLABS_API_KEY)">{on(liveFlightsEnabled())}</KV>
          <KV k="Email notifications (SMTP_USER / SMTP_PASS)">{on(mailEnabled())}</KV>
          <KV k="Travel times">OpenStreetMap / OSRM (no key needed)</KV>
        </dl>
      </Card>
    </div>
  );
}
