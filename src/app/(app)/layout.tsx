import Link from "next/link";
import { Bell, LogOut } from "lucide-react";
import { getSupabase, requireMember } from "@/lib/auth";
import { loadMyReminders, loadWorld, personName } from "@/lib/data";
import { ReminderAlerts } from "@/components/reminder-alerts";
import { nowMs } from "@/lib/time";
import { findWarnings } from "@/lib/clashes";
import { MobileNav, Sidebar } from "@/components/nav";
import { ThemeToggle } from "@/components/misc";
import { LABELS } from "@/lib/types";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireMember();
  const supabase = await getSupabase();
  const [world, unread, { reminders }] = await Promise.all([
    loadWorld(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null),
    loadMyReminders(true),
  ]);
  const now = nowMs();
  const dueReminders = reminders.filter((r) => +new Date(r.remind_at) <= now).length;
  const names = Object.fromEntries(world.profiles.map((p) => [p.id, personName(p)]));
  const critical = findWarnings(world).filter((w) => w.level === "critical").length;
  const myOpen = world.tasks.filter((t) => t.assignee_id === me.id && t.status !== "done").length;
  const badge = { "/warnings": critical, "/tasks": myOpen, "/reminders": dueReminders };
  const count = unread.count ?? 0;

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-20 h-14 border-b border-border bg-bg/90 backdrop-blur">
        <div className="flex h-full items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-block h-5 w-5 rounded bg-accent" aria-hidden />
            <span>Travel Desk</span>
            <span className="hidden text-sm font-normal text-muted sm:inline">· {world.settings.event_name}</span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/notifications" className="relative inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-subtle" aria-label="Notifications">
              <Bell size={16} />
              {count > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] leading-4 font-semibold text-white">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <Link href="/profile" className="ml-1 hidden rounded-md px-2 py-1 text-sm hover:bg-subtle sm:block">
              {personName(me)} <span className="text-muted">· {LABELS.role[me.role]}</span>
            </Link>
            <form action="/auth/signout" method="post">
              <button className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-fg" aria-label="Sign out" title="Sign out">
                <LogOut size={16} />
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="flex">
        <Sidebar role={me.role} badge={badge} top={<ReminderAlerts initial={reminders} names={names} meId={me.id} variant="sidebar" />} />
        <main className="mx-auto w-full max-w-6xl min-w-0 px-4 pt-6 pb-28 sm:px-6 lg:pb-12">
          {(!me.full_name || !me.phone) && (
            <Link href="/profile" className="no-print mb-5 block rounded-md border border-border bg-surface px-3 py-2 text-sm hover:bg-subtle">
              👋 Add your {!me.full_name ? "name" : ""}
              {!me.full_name && !me.phone ? " and " : ""}
              {!me.phone ? "phone number" : ""} so the team and drivers can reach you →
            </Link>
          )}
          <ReminderAlerts initial={reminders} names={names} meId={me.id} variant="banner" />
          {children}
        </main>
      </div>
      <MobileNav role={me.role} badge={badge} />
    </div>
  );
}
