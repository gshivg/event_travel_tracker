import { requireMember } from "@/lib/auth";
import { loadWorld, personName } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import { tripTimes } from "@/lib/schedule";
import { PageHeader, PdfButton } from "@/components/ui";
import { carLabel } from "@/lib/vendors";

export default async function MasterSheet() {
  await requireMember();
  const world = await loadWorld();
  const pl = (id: string | null) => (id ? world.byId.place.get(id)?.name ?? "" : "");
  return (
    <>
      <PageHeader title={`${world.settings.event_name}: attendee master sheet`} sub={`Generated ${fmtDateTime(new Date().toISOString())} IST`} actions={<PdfButton href="/api/duty/master/all" label="Download PDF" />} />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs [&_td]:border [&_td]:border-border [&_td]:p-1.5 [&_td]:align-top [&_th]:border [&_th]:border-border [&_th]:bg-subtle [&_th]:p-1.5 [&_th]:text-left">
          <thead>
            <tr>
              <th>#</th>
              <th>Attendee</th>
              <th>Team arranges</th>
              <th>Arrival</th>
              <th>Stay</th>
              <th>Departure</th>
              <th>Cars</th>
              <th>Liaison</th>
              <th>Needs</th>
            </tr>
          </thead>
          <tbody>
            {world.dignitaries.map((d, i) => {
              const arr = world.flights.filter((f) => f.dignitary_id === d.id && f.direction === "arrival");
              const dep = world.flights.filter((f) => f.dignitary_id === d.id && f.direction === "departure");
              const stays = world.stays.filter((s) => s.dignitary_id === d.id && s.status !== "cancelled");
              const trips = world.transfers.filter((t) => t.dignitary_id === d.id && t.status !== "cancelled");
              return (
                <tr key={d.id} className="break-inside-avoid">
                  <td>{i + 1}</td>
                  <td>
                    <b>{d.full_name}</b>
                    {world.guestPhone.get(d.id) && <div className="tabular-nums">{world.guestPhone.get(d.id)}</div>}
                    <div>{[d.designation, d.organization].filter(Boolean).join(", ")}</div>
                    {d.category && <div className="text-muted">{d.category}</div>}
                  </td>
                  <td>{[d.manage_travel && "travel", d.manage_stay && "stay"].filter(Boolean).join(" + ") || "own"}</td>
                  <td>
                    {arr.map((f) => (
                      <div key={f.id}>
                        {f.flight_number} {f.origin ? `from ${f.origin}` : ""} · {fmtDateTime(f.estimated_arr ?? f.scheduled_arr)} · {pl(f.airport_id)}
                      </div>
                    ))}
                  </td>
                  <td>
                    {stays.map((s) => (
                      <div key={s.id}>
                        {pl(s.place_id)}
                        {s.room_number ? `, ${s.room_number}` : ""} · {fmtDateTime(s.check_in)} → {fmtDateTime(s.check_out)}
                      </div>
                    ))}
                  </td>
                  <td>
                    {dep.map((f) => (
                      <div key={f.id}>
                        {f.flight_number} · {fmtDateTime(f.estimated_dep ?? f.scheduled_dep)} · {pl(f.airport_id)}
                      </div>
                    ))}
                  </td>
                  <td>
                    {trips.map((t) => {
                      const v = t.vehicle_id ? world.byId.vehicle.get(t.vehicle_id) : null;
                      const tt = tripTimes(t, world.settings);
                      const times = [
                        t.show_pickup && `pickup ${fmtDateTime(tt.pickup)}`,
                        t.show_drop && tt.drop && `drop ${fmtDateTime(tt.drop)}`,
                        t.show_dispatch && `driver leaves ${fmtDateTime(tt.dispatch)}`,
                      ].filter(Boolean).join(", ");
                      return (
                        <div key={t.id}>
                          {t.kind}: {times} · {v ? `${carLabel(v)} ${v.driver_name ?? ""} ${v.driver_phone ?? ""}` : "no car"}
                        </div>
                      );
                    })}
                  </td>
                  <td>{d.liaison_id ? personName(world.byId.profile.get(d.liaison_id)) : ""}</td>
                  <td>{[d.diet, d.accessibility, d.protocol_notes].filter(Boolean).join("; ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
