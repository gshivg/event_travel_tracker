"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { cx } from "@/components/ui";

const SEND_EVERY_MS = 10_000; // at most one update every 10 s while moving
const HEARTBEAT_MS = 30_000; // resend the last position at least every 30 s
const MOVE_M = 15;

const statuses = [
  { v: "available", en: "Available", hi: "खाली / उपलब्ध", cls: "bg-green-600" },
  { v: "busy", en: "Carrying people", hi: "सवारी है", cls: "bg-amber-500" },
  { v: "off", en: "Off duty", hi: "ड्यूटी बंद", cls: "bg-zinc-500" },
];

function metres(a: GeolocationCoordinates, b: GeolocationCoordinates) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad, dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function DriverTracker({ token, buggy, driver, initialStatus }: { token: string; buggy: string; driver: string | null; initialStatus: string }) {
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const watchId = useRef<number | null>(null);
  const lastPos = useRef<GeolocationCoordinates | null>(null);
  const lastSentPos = useRef<GeolocationCoordinates | null>(null);
  const lastSentAt = useRef(0);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const supabase = useRef(createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }));

  const send = async (c: GeolocationCoordinates | null, newStatus?: string) => {
    const { error } = await supabase.current.rpc("report_buggy_location", {
      p_token: token,
      p_lat: c?.latitude ?? null,
      p_lng: c?.longitude ?? null,
      p_accuracy: c?.accuracy ?? null,
      p_status: newStatus ?? null,
    });
    if (error) {
      setError(error.message.includes("INVALID") ? "This link no longer works. Ask the buggy in-charge for a new one." : "Could not send. Check mobile data.");
      return;
    }
    setError(null);
    if (c) {
      lastSentPos.current = c;
      lastSentAt.current = Date.now();
      setLastSent(Date.now());
    }
  };

  const keepAwake = async () => {
    try {
      if ("wakeLock" in navigator && document.visibilityState === "visible") wakeLock.current = await navigator.wakeLock.request("screen");
    } catch {
      /* not supported: screen may turn off */
    }
  };

  const start = () => {
    if (!("geolocation" in navigator)) return setError("This phone/browser can't share location.");
    setSharing(true);
    keepAwake();
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        lastPos.current = pos.coords;
        const due = Date.now() - lastSentAt.current > SEND_EVERY_MS;
        const moved = !lastSentPos.current || metres(lastSentPos.current, pos.coords) > MOVE_M;
        if (due && moved) send(pos.coords);
      },
      (e) =>
        setError(
          e.code === e.PERMISSION_DENIED
            ? "Location permission is off. Allow location for this site in the browser settings, then tap Start again."
            : "Waiting for GPS… go outside / turn on Location.",
        ),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
  };

  const stop = () => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
    setSharing(false);
  };

  useEffect(() => {
    if (!sharing) return;
    const id = setInterval(() => {
      setNow(Date.now());
      if (lastPos.current && Date.now() - lastSentAt.current > HEARTBEAT_MS) send(lastPos.current);
    }, 5_000);
    const onVisible = () => document.visibilityState === "visible" && keepAwake();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharing]);

  useEffect(() => () => stop(), []);

  const ago = lastSent ? Math.max(0, Math.round((now - lastSent) / 1000)) : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 p-5">
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-muted">IEEE ANTS · E-buggy</div>
        <h1 className="text-2xl font-semibold">{buggy}</h1>
        {driver && <p className="text-sm text-muted">{driver}</p>}
      </div>

      {sharing ? (
        <div className="rounded-xl bg-green-600 p-5 text-white">
          <div className="text-lg font-semibold">● Sharing location</div>
          <div className="text-sm opacity-90">लोकेशन भेजी जा रही है</div>
          <div className="mt-2 text-sm">{ago == null ? "Getting GPS… / GPS मिल रहा है…" : `Last sent ${ago}s ago`}</div>
        </div>
      ) : (
        <button onClick={start} className="rounded-xl bg-fg p-6 text-left text-bg">
          <div className="text-2xl font-semibold">▶ Start</div>
          <div className="text-sm opacity-80">ड्यूटी शुरू — लोकेशन भेजना शुरू करें</div>
        </button>
      )}

      {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-danger">{error}</p>}

      <div className="space-y-2">
        <div className="text-sm font-medium">Status / स्थिति</div>
        <div className="grid grid-cols-3 gap-2">
          {statuses.map((s) => (
            <button
              key={s.v}
              onClick={() => {
                setStatus(s.v);
                send(null, s.v);
              }}
              className={cx("rounded-lg border p-3 text-left text-sm", status === s.v ? `${s.cls} border-transparent text-white` : "border-border")}
            >
              <div className="font-medium">{s.en}</div>
              <div className="text-xs opacity-80">{s.hi}</div>
            </button>
          ))}
        </div>
      </div>

      {sharing && (
        <button onClick={stop} className="rounded-lg border border-border p-3 text-sm">
          ■ Stop sharing / बंद करें
        </button>
      )}

      <div className="mt-auto space-y-1 text-xs text-muted">
        <p>Keep this page open and the phone on charge. If the screen turns off or you switch apps, location stops: open this page again and tap Start.</p>
        <p>यह पेज खुला रखें और फ़ोन चार्जिंग पर रखें। स्क्रीन बंद होने पर लोकेशन रुक जाती है — दोबारा खोलकर Start दबाएँ।</p>
      </div>
    </main>
  );
}
