import Link from "next/link";
import { revalidatePath } from "next/cache";
import { getSupabase, requireMember } from "@/lib/auth";
import { fmtDateTime } from "@/lib/time";
import { Card, Empty, PageHeader, cx } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import type { Notification } from "@/lib/types";

async function markAllRead() {
  "use server";
  const me = await requireMember();
  const supabase = await getSupabase();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  revalidatePath("/", "layout");
}

export default async function NotificationsPage() {
  const me = await requireMember();
  const supabase = await getSupabase();
  const { data } = await supabase.from("notifications").select("*").eq("user_id", me.id).order("created_at", { ascending: false }).limit(100);
  const list = (data ?? []) as Notification[];
  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications" actions={list.some((n) => !n.read_at) && <ActionButton action={markAllRead}>Mark all read</ActionButton>} />
      <Card>
        {list.length === 0 ? (
          <Empty>No notifications yet.</Empty>
        ) : (
          <ul className="divide-y divide-border">
            {list.map((n) => (
              <li key={n.id}>
                <Link href={n.link ?? "#"} className={cx("flex gap-3 px-4 py-3 hover:bg-subtle/60", n.read_at && "opacity-60")}>
                  <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-accent")} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{n.title}</div>
                    {n.body && <div className="text-sm text-muted">{n.body}</div>}
                    <div className="text-xs text-muted">{fmtDateTime(n.created_at)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
