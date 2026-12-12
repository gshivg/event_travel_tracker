import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { World } from "@/lib/data";
import { personName } from "@/lib/data";
import { fmtDateTime, nowMs } from "@/lib/time";
import { LABELS, type Flight, type Stay, type Task } from "@/lib/types";
import { FlightStatusBadge, PriorityBadge, StayStatusBadge, TaskStatusBadge } from "./status";
import { Badge, cx } from "./ui";

export function StayRow({ s, world, showGuest = true }: { s: Stay; world: World; showGuest?: boolean }) {
  const place = s.place_id ? world.byId.place.get(s.place_id) : null;
  const d = world.byId.dignitary.get(s.dignitary_id);
  return (
    <Link href={`/stays/${s.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-subtle/60">
      <div className="min-w-0">
        <div className="font-medium">{showGuest ? d?.full_name : place?.name ?? "Place not set"}</div>
        <div className="text-sm text-muted">
          {showGuest && <>{place?.name ?? "Place not set"} · </>}
          {s.room_number ? `Room ${s.room_number}` : "room not set"}
          {s.sharing_with ? ` · sharing with ${s.sharing_with}` : ""}
        </div>
        <div className="text-xs text-muted tabular-nums">
          {fmtDateTime(s.check_in)} → {fmtDateTime(s.check_out)}
        </div>
      </div>
      <StayStatusBadge s={s.status} />
    </Link>
  );
}

export function FlightRow({ f, world, showGuest = true }: { f: Flight; world: World; showGuest?: boolean }) {
  const d = world.byId.dignitary.get(f.dignitary_id);
  const airport = f.airport_id ? world.byId.place.get(f.airport_id) : null;
  const ourTime = f.direction === "arrival" ? f.estimated_arr ?? f.scheduled_arr : f.estimated_dep ?? f.scheduled_dep;
  const sched = f.direction === "arrival" ? f.scheduled_arr : f.scheduled_dep;
  const changed = ourTime && sched && ourTime !== sched;
  return (
    <Link href={`/flights/${f.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-subtle/60">
      <div className="min-w-0">
        <div className="font-medium">
          {showGuest && <>{d?.full_name} · </>}
          <span className="tabular-nums">{f.flight_number}</span>
          <span className="ml-2 text-xs font-normal text-muted">{LABELS.direction[f.direction]}</span>
        </div>
        <div className="text-sm text-muted">
          {f.origin ?? "?"} → {f.destination ?? "?"}
          {airport ? ` · ${airport.code ?? airport.name}` : ""}
          {f.terminal ? ` T${f.terminal}` : ""}
          {f.seat ? ` · Seat ${f.seat}` : ""}
        </div>
        <div className="text-xs tabular-nums text-muted">
          {f.direction === "arrival" ? "Lands " : "Departs "}
          <span className={cx(changed && "line-through")}>{fmtDateTime(sched)}</span>
          {changed && <span className="ml-1 font-medium text-warn">{fmtDateTime(ourTime)}</span>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <FlightStatusBadge s={f.live_status} />
        {f.ticket_path && <Badge>ticket</Badge>}
      </div>
    </Link>
  );
}

export function TaskRow({ t, world }: { t: Task; world: World }) {
  const overdue = t.status !== "done" && t.due_at && +new Date(t.due_at) < nowMs();
  const d = t.dignitary_id ? world.byId.dignitary.get(t.dignitary_id) : null;
  return (
    <Link href={`/tasks/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-subtle/60">
      <div className="min-w-0">
        <div className={cx("text-sm font-medium", t.status === "done" && "text-muted line-through")}>{t.title}</div>
        <div className="text-xs text-muted">
          {LABELS.taskCategory[t.category]}
          {d ? ` · ${d.full_name}` : ""} · {t.assignee_id ? personName(world.byId.profile.get(t.assignee_id)) : "unassigned"}
          {t.due_at && <span className={cx(overdue && "font-medium text-danger")}> · due {fmtDateTime(t.due_at)}</span>}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <PriorityBadge p={t.priority} />
        <TaskStatusBadge s={t.status} />
      </div>
    </Link>
  );
}

export function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm underline">
      {children} <ExternalLink size={12} />
    </a>
  );
}
