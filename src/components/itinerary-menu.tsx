"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, FileDown } from "lucide-react";
import { Button, cx } from "./ui";

export interface ItineraryEventOption {
  id: string;
  title: string;
  /** Already formatted, e.g. "Fri 18 Dec, 17:30". */
  when: string;
  /** Ticked when the menu opens. */
  preset: boolean;
  /** The event falls outside this guest's visit. */
  outside: boolean;
}

/**
 * "Itinerary PDF" button: a small menu to tick the events to include and whether to attach
 * the flight tickets, then download. `tickets`: how many of the guest's flights have a ticket uploaded.
 */
export function ItineraryMenu({ dignitaryId, events, ready, tickets = 0 }: { dignitaryId: string; events: ItineraryEventOption[]; ready: boolean; tickets?: number }) {
  const [open, setOpen] = useState(false);
  const [attach, setAttach] = useState(tickets > 0);
  const [picked, setPicked] = useState(() => new Set(events.filter((e) => e.preset).map((e) => e.id)));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // Keep the events' own order so the link is stable.
  const ids = events.filter((e) => picked.has(e.id)).map((e) => e.id);
  const href = `/api/itinerary/${dignitaryId}?events=${ids.join(",")}${attach && tickets ? "&tickets=1" : ""}`;

  return (
    <div ref={box} className="relative">
      <Button type="button" variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" title="Download this guest's itinerary to email them">
        <FileDown size={15} /> Itinerary PDF <ChevronDown size={14} className={cx("transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <div role="dialog" aria-label="Itinerary options" className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-surface p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-sm font-medium">Events to include</div>
            {events.length > 1 && (
              <div className="flex gap-2 text-xs">
                <button type="button" className="text-accent hover:underline" onClick={() => setPicked(new Set(events.map((e) => e.id)))}>
                  All
                </button>
                <button type="button" className="text-accent hover:underline" onClick={() => setPicked(new Set())}>
                  None
                </button>
              </div>
            )}
          </div>
          {!ready ? (
            <p className="mb-3 text-xs text-muted">
              Events need a one-time database update (<code>006_events.sql</code>). The itinerary still works without them.
            </p>
          ) : events.length === 0 ? (
            <p className="mb-3 text-xs text-muted">
              No events yet. Add the Ganga Aarti visit, banquet and so on in{" "}
              <Link href="/events" className="underline">
                Events
              </Link>
              .
            </p>
          ) : (
            <ul className="mb-3 max-h-72 space-y-1 overflow-y-auto">
              {events.map((e) => (
                <li key={e.id}>
                  <label className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 hover:bg-subtle">
                    <input type="checkbox" className="mt-0.5" checked={picked.has(e.id)} onChange={() => toggle(e.id)} />
                    <span className="min-w-0">
                      <span className="block text-sm">{e.title}</span>
                      <span className="block text-xs text-muted">
                        {e.when}
                        {e.outside && <span className="text-warn"> · outside their visit</span>}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="mb-3 border-t border-border pt-3">
            <label className={cx("flex items-start gap-2 rounded-md px-2 py-1.5", tickets ? "cursor-pointer hover:bg-subtle" : "opacity-60")}>
              <input type="checkbox" className="mt-0.5" checked={attach && tickets > 0} disabled={!tickets} onChange={(e) => setAttach(e.target.checked)} />
              <span className="min-w-0">
                <span className="block text-sm">Attach flight tickets</span>
                <span className="block text-xs text-muted">
                  {tickets ? `${tickets} uploaded ticket${tickets > 1 ? "s" : ""}, added after the itinerary pages` : "No tickets uploaded for this guest (add them on their flights)"}
                </span>
              </span>
            </label>
          </div>
          <a
            href={href}
            download
            onClick={() => setOpen(false)}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-fg text-sm font-medium text-bg hover:opacity-90"
          >
            <FileDown size={15} /> Download PDF
            {ids.length ? ` with ${ids.length} event${ids.length > 1 ? "s" : ""}` : ""}
            {attach && tickets ? (ids.length ? " + tickets" : " with tickets") : ""}
          </a>
          <p className="mt-2 text-center text-[11px] text-muted">Flights, cars, stay and contacts are always included.</p>
        </div>
      )}
    </div>
  );
}
