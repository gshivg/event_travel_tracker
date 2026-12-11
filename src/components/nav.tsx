"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  AlarmClock,
  AlertTriangle,
  BusFront,
  BedDouble,
  Car,
  ClipboardList,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Menu,
  Plane,
  Settings,
  Truck,
  UserRound,
  Users,
  CalendarClock,
  X,
  PartyPopper,
} from "lucide-react";
import { cx } from "./ui";
import type { Role } from "@/lib/types";

type Item = { href: string; label: string; icon: typeof Car; roles?: Role[] };

const groups: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/timeline", label: "Timeline", icon: CalendarClock },
      { href: "/warnings", label: "Warnings", icon: AlertTriangle },
      { href: "/tasks", label: "Tasks", icon: ListChecks },
      { href: "/reminders", label: "Reminders", icon: AlarmClock },
    ],
  },
  {
    title: "Logistics",
    items: [
      { href: "/attendees", label: "Attendees", icon: UserRound },
      { href: "/stays", label: "Accommodation", icon: BedDouble },
      { href: "/flights", label: "Flights", icon: Plane },
      { href: "/transfers", label: "Road transfers", icon: Car },
      { href: "/vehicles", label: "Vehicles & drivers", icon: Truck },
      { href: "/buggies", label: "E-buggies", icon: BusFront },
      { href: "/events", label: "Events", icon: PartyPopper },
      { href: "/places", label: "Places", icon: MapPin },
    ],
  },
  {
    title: "Team",
    items: [
      { href: "/duty", label: "Duty sheets", icon: ClipboardList },
      { href: "/reports", label: "Import / export", icon: FileSpreadsheet },
      { href: "/team", label: "Team", icon: Users },
      { href: "/activity", label: "Activity log", icon: History, roles: ["admin", "coordinator"] },
      { href: "/settings", label: "Settings", icon: Settings, roles: ["admin"] },
    ],
  },
];

const mobileMain = ["/", "/timeline", "/tasks", "/transfers"];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

function NavList({ role, onNavigate, badge }: { role: Role; onNavigate?: () => void; badge: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav className="space-y-5">
      {groups.map((g, i) => (
        <div key={i}>
          {g.title && <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.title}</div>}
          <ul className="space-y-0.5">
            {g.items
              .filter((it) => !it.roles || it.roles.includes(role))
              .map((it) => (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={onNavigate}
                    className={cx(
                      "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm",
                      isActive(path, it.href) ? "bg-subtle font-medium text-fg" : "text-muted hover:bg-subtle hover:text-fg",
                    )}
                  >
                    <it.icon size={16} strokeWidth={1.75} />
                    <span className="flex-1">{it.label}</span>
                    {badge[it.href] ? (
                      <span className="rounded bg-red-500/10 px-1.5 text-xs font-medium text-danger tabular-nums">{badge[it.href]}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ role, badge, top }: { role: Role; badge: Record<string, number>; top?: ReactNode }) {
  return (
    <aside className="no-print sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto border-r border-border px-3 py-5 lg:block">
      {top}
      <NavList role={role} badge={badge} />
    </aside>
  );
}

export function MobileNav({ role, badge }: { role: Role; badge: Record<string, number> }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const all = groups.flatMap((g) => g.items);
  return (
    <>
      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="grid grid-cols-5">
          {mobileMain.map((href) => {
            const it = all.find((i) => i.href === href)!;
            return (
              <Link
                key={href}
                href={href}
                className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px]", isActive(path, href) ? "text-fg" : "text-muted")}
              >
                <it.icon size={19} strokeWidth={1.75} />
                {it.label.split(" ")[0]}
              </Link>
            );
          })}
          <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted">
            <Menu size={19} strokeWidth={1.75} />
            More
          </button>
        </div>
      </div>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 right-0 w-72 overflow-y-auto bg-surface p-4 shadow-xl">
            <div className="mb-4 flex justify-end">
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-md p-1.5 hover:bg-subtle">
                <X size={18} />
              </button>
            </div>
            <NavList role={role} onNavigate={() => setOpen(false)} badge={badge} />
          </div>
        </div>
      )}
    </>
  );
}
