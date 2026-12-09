"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { AlarmClock, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setReminderDone } from "@/app/(app)/reminders/actions";
import { relative } from "@/lib/time";
import type { Reminder } from "@/lib/types";
import { cx } from "./ui";

const POLL_MS = 60_000;
const noop = () => () => {};

/**
 * Due reminders for the signed-in person, as alerts in the sidebar (or a banner on phones).
 * Checks for new reminders every minute and can show a system pop-up while the site is open.
 */
export function ReminderAlerts({ initial, names, meId, variant }: { initial: Reminder[]; names: Record<string, string>; meId: string; variant: "sidebar" | "banner" }) {
  const router = useRouter();
  // Server data wins whenever the page re-renders; between renders, the minute-by-minute poll fills in.
  const [polled, setPolled] = useState<{ from: Reminder[]; data: Reminder[] } | null>(null);
  const list = polled && polled.from === initial ? polled.data : initial;
  const [now, setNow] = useState(() => Date.now());
  const sysPerm = useSyncExternalStore(
    noop,
    () => ("Notification" in window ? Notification.permission : "unsupported"),
    () => "unsupported" as const,
  );
  const [asked, setAsked] = useState<NotificationPermission | null>(null);
  const perm = asked ?? sysPerm;
  const latest = useRef(initial);
  useEffect(() => {
    latest.current = initial;
  }, [initial]);
  const [pending, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const announced = useRef<Set<string> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.from("reminders").select("*").is("done_at", null).order("remind_at");
      if (data) setPolled({ from: latest.current, data: data as Reminder[] });
    };
    const t1 = setInterval(poll, POLL_MS);
    const t2 = setInterval(() => setNow(Date.now()), 20_000);
    const onVis = () => document.visibilityState === "visible" && (setNow(Date.now()), poll());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const due = list.filter((r) => !r.done_at && +new Date(r.remind_at) <= now);

  // System pop-up for reminders that become due while the site is open (sidebar instance, if visible).
  useEffect(() => {
    if (!announced.current) {
      announced.current = new Set(due.map((r) => r.id)); // already due when the page opened: no pop-up
      return;
    }
    const visible = root.current?.offsetParent != null;
    for (const r of due) {
      if (announced.current.has(r.id)) continue;
      announced.current.add(r.id);
      if (visible && perm === "granted") {
        try {
          new Notification("Reminder", { body: r.title, tag: r.id });
        } catch {
          /* some phones only allow pop-ups from an installed app */
        }
      }
    }
  }, [due, perm]);

  const who = (r: Reminder) => {
    const others = [r.created_by, ...r.people].filter((id) => id !== meId).map((id) => names[id] ?? "someone");
    return others.length ? `with ${others.join(", ")}` : "";
  };
  const done = (id: string) =>
    start(async () => {
      setPolled({ from: initial, data: list.filter((r) => r.id !== id) });
      await setReminderDone(id, true);
      router.refresh();
    });

  if (variant === "banner") {
    if (!due.length) return <div ref={root} className="hidden" />;
    return (
      <div ref={root}>
        <Link href="/reminders" className="no-print mb-5 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm lg:hidden">
          <AlarmClock size={16} className="shrink-0 text-warn" />
          <span className="min-w-0 flex-1 truncate">
            <b>{due.length === 1 ? "Reminder" : `${due.length} reminders`}:</b> {due.map((r) => r.title).join(" · ")}
          </span>
        </Link>
      </div>
    );
  }

  return (
    <div ref={root} className="mb-5 space-y-2">
      {due.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2">
          <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-warn">
            <AlarmClock size={13} /> Alerts · {due.length}
          </div>
          <ul className="space-y-1">
            {due.slice(0, 5).map((r) => (
              <li key={r.id} className="group flex items-start gap-1.5 rounded-md px-1 py-1 hover:bg-amber-500/10">
                <Link href={`/reminders#r-${r.id}`} className="min-w-0 flex-1 text-sm leading-snug">
                  <span className="block font-medium">{r.title}</span>
                  <span className="block text-xs text-muted">
                    {relative(r.remind_at, now)} {who(r)}
                  </span>
                </Link>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => done(r.id)}
                  title="Mark done"
                  aria-label={`Mark done: ${r.title}`}
                  className="mt-0.5 rounded p-1 text-muted hover:bg-surface hover:text-ok"
                >
                  <Check size={14} />
                </button>
              </li>
            ))}
          </ul>
          {due.length > 5 && (
            <Link href="/reminders" className="block px-1 pt-1 text-xs underline">
              {due.length - 5} more…
            </Link>
          )}
        </div>
      )}
      {perm === "default" && (
        <button
          type="button"
          onClick={async () => setAsked(await Notification.requestPermission())}
          className={cx("w-full rounded-md px-2 py-1 text-left text-xs text-muted hover:bg-subtle hover:text-fg")}
        >
          🔔 Pop up reminders on this device
        </button>
      )}
    </div>
  );
}
