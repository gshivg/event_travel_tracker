"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { ActionForm, type FormState } from "@/components/forms";
import { Button, Field, Input, Select, Textarea, cx } from "@/components/ui";
import type { BuggyRoute, Place } from "@/lib/types";
import { LABELS } from "@/lib/types";

const COLORS = ["#2563eb", "#16a34a", "#dc2626", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#4b5563"];

export function RouteForm({ action, r, places }: { action: (s: FormState, fd: FormData) => Promise<FormState>; r?: BuggyRoute; places: Place[] }) {
  const [stops, setStops] = useState<string[]>(r?.stops.length ? r.stops : ["", ""]);
  const [color, setColor] = useState(r?.color ?? COLORS[0]);
  const order = ["hostel", "venue", "campus", "guest_house", "hotel", "station", "other", "airport"] as const;
  const grouped = order.map((k) => ({ k, list: places.filter((p) => p.kind === k) })).filter((g) => g.list.length);
  const move = (i: number, d: number) => {
    const next = [...stops];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setStops(next);
  };

  return (
    <ActionForm action={action} submitLabel={r ? "Save route" : "Create route"}>
      <Field label="Route name">
        <Input name="name" required defaultValue={r?.name} placeholder="Hostels ↔ LHC loop" />
      </Field>
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted">Colour on the map</span>
        <div className="flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              onClick={() => setColor(c)}
              className={cx("h-7 w-7 rounded-full border-2", color === c ? "border-fg" : "border-transparent")}
              style={{ background: c }}
            />
          ))}
        </div>
        <input type="hidden" name="color" value={color} />
      </div>
      <div className="space-y-2">
        <span className="text-xs font-medium text-muted">Stops, in order</span>
        {stops.map((s, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="w-5 text-right text-xs text-muted tabular-nums">{i + 1}</span>
            <Select value={s} onChange={(e) => setStops(stops.map((x, j) => (j === i ? e.target.value : x)))}>
              <option value="">Choose a place…</option>
              {grouped.map((g) => (
                <optgroup key={g.k} label={LABELS.placeKind[g.k]}>
                  {g.list.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.lat == null ? " (no map location)" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
            <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp size={14} />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Move down" disabled={i === stops.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown size={14} />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Remove" disabled={stops.length <= 2} onClick={() => setStops(stops.filter((_, j) => j !== i))}>
              <X size={14} />
            </Button>
          </div>
        ))}
        <Button type="button" variant="secondary" size="sm" onClick={() => setStops([...stops, ""])}>
          <Plus size={14} /> Add stop
        </Button>
        <p className="text-xs text-muted">
          For a loop, add the first stop again at the end. Missing a hostel or hall? <a className="underline" href="/places/new" target="_blank">Add a place</a> (type Hostel / Hall), then reload.
        </p>
        <input type="hidden" name="stops" value={JSON.stringify(stops.filter(Boolean))} />
      </div>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={r?.notes ?? ""} placeholder="Timings, frequency (every 15 min), which gate…" />
      </Field>
    </ActionForm>
  );
}
