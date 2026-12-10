import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { isManager, requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import { Badge, Card, Empty, LinkButton, PageHeader, Table, cx } from "@/components/ui";
import { QuickCheckbox } from "@/components/forms";
import { setManaged } from "./actions";

const scopes = [
  { key: "", label: "Everyone" },
  { key: "team", label: "Team arranges something" },
  { key: "travel", label: "Team: travel" },
  { key: "stay", label: "Team: stay" },
  { key: "self", label: "Fully on their own" },
];

export default async function AttendeesPage({ searchParams }: PageProps<"/attendees">) {
  const me = await requireMember();
  const manager = isManager(me);
  const world = await loadWorld();
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.toLowerCase() : "";
  const scope = typeof sp.scope === "string" ? sp.scope : "";
  const type = typeof sp.type === "string" ? sp.type : "";
  const types = [...new Set(world.dignitaries.map((d) => d.category).filter(Boolean))].sort() as string[];

  const list = world.dignitaries.filter((d) => {
    if (query && ![d.full_name, d.organization, d.designation, d.category].some((x) => x?.toLowerCase().includes(query))) return false;
    if (type && d.category !== type) return false;
    if (scope === "team" && !(d.manage_travel || d.manage_stay)) return false;
    if (scope === "travel" && !d.manage_travel) return false;
    if (scope === "stay" && !d.manage_stay) return false;
    if (scope === "self" && (d.manage_travel || d.manage_stay)) return false;
    return true;
  });
  const link = (p: { scope?: string; type?: string }) => {
    const u = new URLSearchParams();
    const s = p.scope ?? scope, t = p.type ?? type;
    if (s) u.set("scope", s);
    if (t) u.set("type", t);
    if (query) u.set("q", query);
    return `/attendees${u.size ? `?${u}` : ""}`;
  };
  const count = {
    travel: world.dignitaries.filter((d) => d.manage_travel).length,
    stay: world.dignitaries.filter((d) => d.manage_stay).length,
  };

  return (
    <>
      <PageHeader
        title="Attendees"
        pdf="attendees"
        sub={`${world.dignitaries.length} people · team arranges travel for ${count.travel}, stay for ${count.stay}`}
        actions={
          manager && (
            <>
              <LinkButton href="/reports">
                <Upload size={15} /> Import
              </LinkButton>
              <LinkButton href="/attendees/new" variant="primary">
                <Plus size={15} /> Add
              </LinkButton>
            </>
          )
        }
      />
      <form className="mb-3">
        {scope && <input type="hidden" name="scope" value={scope} />}
        {type && <input type="hidden" name="type" value={type} />}
        <input
          name="q"
          defaultValue={query}
          placeholder="Search name, organisation…"
          className="h-9 w-full max-w-sm rounded-md border border-border bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-fg/10"
        />
      </form>
      <div className="mb-2 flex flex-wrap gap-1">
        {scopes.map((s) => (
          <Link key={s.key} href={link({ scope: s.key })} className={cx("rounded-md px-3 py-1.5 text-sm", scope === s.key ? "bg-subtle font-medium" : "text-muted hover:bg-subtle")}>
            {s.label}
          </Link>
        ))}
      </div>
      {types.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1">
          {["", ...types].map((t) => (
            <Link key={t} href={link({ type: t })} className={cx("rounded-md px-2.5 py-1 text-xs", type === t ? "bg-fg text-bg" : "text-muted hover:bg-subtle")}>
              {t || "All types"}
            </Link>
          ))}
        </div>
      )}
      <Card>
        {list.length === 0 ? (
          <Empty>No attendees {query || scope || type ? "match" : "yet"}.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Travel</th>
                <th>Stay</th>
                <th className="hidden md:table-cell">Liaison</th>
                <th className="hidden sm:table-cell">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => {
                const arr = world.flights.find((f) => f.dignitary_id === d.id && f.direction === "arrival");
                const stay = world.stays.find((s) => s.dignitary_id === d.id && s.status !== "cancelled");
                const place = stay?.place_id ? world.byId.place.get(stay.place_id) : null;
                const trips = world.transfers.filter((t) => t.dignitary_id === d.id && t.status !== "cancelled");
                const missing = [
                  d.manage_stay && !stay && "room",
                  d.manage_travel && !arr && "flight",
                  d.manage_travel && trips.length === 0 && "car",
                ].filter(Boolean);
                const self = !d.manage_travel && !d.manage_stay;
                return (
                  <tr key={d.id} className="align-top hover:bg-subtle/60">
                    <td>
                      <Link href={`/attendees/${d.id}`} className="font-medium hover:underline">
                        {d.full_name}
                      </Link>
                      <div className="text-xs text-muted">{[d.designation, d.organization].filter(Boolean).join(", ")}</div>
                      {d.category && <Badge className="mt-1">{d.category}</Badge>}
                    </td>
                    <td>
                      <QuickCheckbox action={setManaged.bind(null, d.id, "manage_travel")} checked={d.manage_travel} label={d.manage_travel ? "Team" : "Own"} disabled={!manager} />
                      {arr && <div className="mt-0.5 text-xs text-muted tabular-nums">{arr.flight_number} · {fmtDateTime(arr.scheduled_arr)}</div>}
                    </td>
                    <td>
                      <QuickCheckbox action={setManaged.bind(null, d.id, "manage_stay")} checked={d.manage_stay} label={d.manage_stay ? "Team" : "Own"} disabled={!manager} />
                      {place && (
                        <div className="mt-0.5 text-xs text-muted">
                          {place.name}
                          {stay?.room_number ? ` · ${stay.room_number}` : ""}
                        </div>
                      )}
                    </td>
                    <td className="hidden md:table-cell">{d.liaison_id ? personName(world.byId.profile.get(d.liaison_id)) : "—"}</td>
                    <td className="hidden sm:table-cell">
                      {self ? <Badge>on their own</Badge> : missing.length ? <Badge tone="amber">needs {missing.join(", ")}</Badge> : <Badge tone="green">all set</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted">Tick = the travel team arranges it. Untick = the attendee arranges it themselves.</p>
    </>
  );
}
