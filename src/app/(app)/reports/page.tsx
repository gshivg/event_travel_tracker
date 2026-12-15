import { Download, FileText, Table2 } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { Card, CardHeader, Field, Input, LinkButton, PageHeader, PdfButton } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { importWorkbook } from "./actions";

export default async function ReportsPage() {
  const me = await requireMember();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Import / export" />
      <Card>
        <CardHeader title="Export" sub="Everything in one Excel file: attendees, accommodation, flights, transfers, vehicles, tasks." />
        <div className="flex flex-wrap gap-2 p-4">
          <a href="/api/export" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-fg px-3.5 text-sm font-medium text-bg hover:opacity-90">
            <Download size={15} /> Download Excel
          </a>
          <PdfButton href="/api/duty/master/all" label="Master sheet (PDF)" />
          <LinkButton href="/reports/print">
            <Table2 size={15} /> View master sheet
          </LinkButton>
          <LinkButton href="/timeline">
            <FileText size={15} /> Day timeline
          </LinkButton>
        </div>
        <p className="px-4 pb-4 text-xs text-muted">
          The Excel file has attendees&apos; phone numbers. Don&apos;t forward it outside the team.
        </p>
      </Card>
      {isManager(me) && (
        <Card>
          <CardHeader title="Import from Excel / CSV" sub="One row per attendee: profile, who arranges travel/stay, contact, flights, hotel and room. A 'Vehicles' sheet adds cars and drivers." />
          <div className="space-y-4 p-4">
            <a href="/api/export?template=1" className="inline-flex items-center gap-1.5 text-sm underline">
              <Download size={14} /> Download the template
            </a>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
              <li>Only &quot;Name&quot; is required. Leave any other column blank.</li>
              <li>&quot;Team arranges travel&quot; / &quot;Team arranges stay&quot;: yes or no. If left blank, they become yes when the row has a flight / hotel.</li>
              <li>Dates and times are IST, e.g. <code>2026-12-20 14:30</code> or <code>20/12/2026 2:30 PM</code>.</li>
              <li>Airports: use the code (DED, DEL) or the place name. Hotels that don&apos;t exist yet are created; add their map location afterwards.</li>
              <li>Importing again updates attendees with the same name instead of duplicating them.</li>
            </ul>
            <ActionForm action={importWorkbook} submitLabel="Import">
              <Field label="File (.xlsx or .csv)">
                <Input type="file" name="file" accept=".xlsx,.csv" required className="h-auto py-1.5" />
              </Field>
            </ActionForm>
          </div>
        </Card>
      )}
    </div>
  );
}
