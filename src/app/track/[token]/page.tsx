import type { Metadata } from "next";
import { anonClient } from "@/lib/supabase/anon";
import { DriverTracker } from "./tracker";

export const metadata: Metadata = { title: "Buggy location sharing", robots: { index: false, follow: false } };

export default async function TrackPage({ params }: PageProps<"/track/[token]">) {
  const { token } = await params;
  const { data } = await anonClient().rpc("buggy_for_token", { p_token: token });
  const buggy = (data as { name: string; driver_name: string | null; status: string }[] | null)?.[0];

  if (!buggy) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="space-y-2">
          <h1 className="text-lg font-semibold">This link is not valid</h1>
          <p className="text-sm text-muted">यह लिंक सही नहीं है। कृपया बग्गी इंचार्ज से नया लिंक लें।</p>
        </div>
      </main>
    );
  }
  return <DriverTracker token={token} buggy={buggy.name} driver={buggy.driver_name} initialStatus={buggy.status} />;
}
