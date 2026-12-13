import { getSupabase, isAdmin, isManager, requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { Badge, Card, CardHeader, Field, FormGrid, Input, PageHeader, Select, Table, Textarea } from "@/components/ui";
import { ActionForm, ConfirmButton, QuickSelect } from "@/components/forms";
import { Contact } from "@/components/contact";
import { opts } from "@/components/status";
import { LABELS, type AllowedEmail } from "@/lib/types";
import { addMember, inviteMember, removeMember, setRole } from "./actions";
import { noLogin } from "@/lib/people";
import Link from "next/link";

export default async function TeamPage() {
  const me = await requireMember();
  const world = await loadWorld();
  const admin = isAdmin(me);
  let invites: AllowedEmail[] = [];
  if (isManager(me)) {
    const supabase = await getSupabase();
    const { data } = await supabase.from("allowed_emails").select("*").order("role").order("email");
    invites = (data ?? []) as AllowedEmail[];
  }
  const joined = new Map(world.profiles.map((p) => [p.email, p]));
  const people = world.profiles.filter((p) => p.active);

  return (
    <div className="space-y-6">
      <PageHeader title="Team" pdf="team" sub="Admins manage the invite list. Coordinators edit data. Volunteers view and update their own tasks and trips." />

      <Card>
        <CardHeader title="People" sub={`${people.length} on the team`} />
        <Table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Contact</th>
              <th className="hidden md:table-cell">Open tasks</th>
              <th className="hidden md:table-cell" />
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="font-medium">{personName(p)}</div>
                  {noLogin(p.email) ? (
                    <Badge className="mt-0.5">added by admin · no login</Badge>
                  ) : (
                    <div className="text-xs text-muted">{p.email}</div>
                  )}
                </td>
                <td>
                  <Badge tone={p.role === "admin" ? "violet" : p.role === "coordinator" ? "blue" : "neutral"}>{LABELS.role[p.role]}</Badge>
                </td>
                <td>
                  <Contact phone={p.phone} compact />
                </td>
                <td className="hidden tabular-nums md:table-cell">{world.tasks.filter((t) => t.assignee_id === p.id && t.status !== "done").length}</td>
                <td className="hidden whitespace-nowrap md:table-cell">
                  <Link href={`/duty/volunteer/${p.id}`} className="text-sm underline">
                    duty sheet
                  </Link>
                  {admin && (
                    <Link href={`/team/${p.id}`} className="ml-3 text-sm underline">
                      edit
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {admin && (
        <Card>
          <CardHeader
            title="Add a team member (no sign-up)"
            sub="For volunteers who won't use the site. They get a duty sheet and can be picked as escort, assignee or in-charge. Add an email only if they may sign in later."
          />
          <div className="p-4">
            <ActionForm action={addMember} submitLabel="Add member" resetOnOk>
              <FormGrid>
                <Field label="Name">
                  <Input name="full_name" required />
                </Field>
                <Field label="Phone (WhatsApp)">
                  <Input name="phone" type="tel" placeholder="+91 98xxxxxxxx" />
                </Field>
                <Field label="Email (optional)">
                  <Input name="email" type="email" />
                </Field>
                <Field label="Role">
                  <Select name="role" defaultValue="volunteer">
                    {opts(LABELS.role).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </FormGrid>
            </ActionForm>
          </div>
        </Card>
      )}

      {admin && (
        <Card>
          <CardHeader title="Invite people" sub="Only invited emails can sign in. They sign in with a code emailed to exactly this address." />
          <div className="p-4">
            <ActionForm action={inviteMember} submitLabel="Invite" resetOnOk>
              <Field label="Email(s)" hint="One or many, separated by commas or new lines.">
                <Textarea name="emails" required placeholder="someone@iitr.ac.in, other@gmail.com" rows={2} />
              </Field>
              <FormGrid>
                <Field label="Role">
                  <Select name="role" defaultValue="volunteer">
                    {opts(LABELS.role).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Name (if inviting one person)">
                  <Input name="full_name" />
                </Field>
              </FormGrid>
            </ActionForm>
          </div>
        </Card>
      )}

      {isManager(me) && (
        <Card>
          <CardHeader title="Invite list" sub={`${invites.length} emails`} />
          <Table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Signed in?</th>
                {admin && <th />}
              </tr>
            </thead>
            <tbody>
              {invites.map((i) => (
                <tr key={i.email}>
                  <td>
                    {noLogin(i.email) ? <span className="text-muted">no email (added by admin)</span> : i.email}
                    {i.full_name && <div className="text-xs text-muted">{i.full_name}</div>}
                  </td>
                  <td>
                    {admin && i.email !== me.email ? (
                      <QuickSelect action={setRole.bind(null, i.email)} name="role" value={i.role} options={opts(LABELS.role)} />
                    ) : (
                      LABELS.role[i.role]
                    )}
                  </td>
                  <td>{noLogin(i.email) ? <Badge>no login</Badge> : joined.get(i.email) ? <Badge tone="green">yes</Badge> : <Badge>not yet</Badge>}</td>
                  {admin && (
                    <td className="text-right">
                      {i.email !== me.email && (
                        <ConfirmButton action={removeMember.bind(null, i.email)} message={`Remove ${noLogin(i.email) ? i.full_name ?? "this person" : i.email}? They lose access immediately.`} size="sm" variant="ghost">
                          Remove
                        </ConfirmButton>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
