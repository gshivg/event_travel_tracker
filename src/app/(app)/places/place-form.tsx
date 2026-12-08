"use client";

import { useState, useTransition } from "react";
import { Search } from "lucide-react";
import { ActionForm, type FormState } from "@/components/forms";
import { Button, Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { LABELS, type Place } from "@/lib/types";
import type { GeoResult } from "@/lib/routing";
import { searchPlaces } from "./actions";

export function PlaceForm({ action, p }: { action: (s: FormState, fd: FormData) => Promise<FormState>; p?: Place }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [pending, start] = useTransition();
  const [v, setV] = useState({
    name: p?.name ?? "",
    address: p?.address ?? "",
    lat: p?.lat?.toString() ?? "",
    lng: p?.lng?.toString() ?? "",
  });
  const search = () => start(async () => setResults(await searchPlaces(q)));

  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-lg border border-dashed border-border p-4">
        <div className="text-sm font-medium">Find on the map (OpenStreetMap)</div>
        <div className="flex gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                search();
              }
            }}
            placeholder="e.g. Hotel Prakash Roorkee, Haridwar bus stand"
          />
          <Button type="button" variant="secondary" onClick={search} disabled={pending}>
            <Search size={15} /> {pending ? "…" : "Search"}
          </Button>
        </div>
        {results && results.length === 0 && (
          <p className="text-xs text-muted">
            Nothing found. Try a shorter name, or open Google Maps, long-press the spot, and copy the two numbers into Latitude/Longitude below.
          </p>
        )}
        {results && results.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border">
            {results.map((r, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-subtle"
                  onClick={() => {
                    setV({ name: v.name || r.name, address: r.address, lat: r.lat.toFixed(6), lng: r.lng.toFixed(6) });
                    setResults(null);
                  }}
                >
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-muted">{r.address}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ActionForm action={action} submitLabel={p ? "Save changes" : "Add place"}>
        <FormGrid>
          <Field label="Name">
            <Input name="name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </Field>
          <Field label="Type">
            <Select name="kind" defaultValue={p?.kind ?? "hotel"}>
              {Object.entries(LABELS.placeKind).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Short code" hint="Optional: DED, DEL, HW…">
            <Input name="code" defaultValue={p?.code ?? ""} className="uppercase" />
          </Field>
          <Field label="Reception / front-desk phone">
            <Input name="contact_phone" type="tel" defaultValue={p?.contact_phone ?? ""} />
          </Field>
          <Field label="Latitude" hint="Needed for travel-time calculation.">
            <Input name="lat" inputMode="decimal" value={v.lat} onChange={(e) => setV({ ...v, lat: e.target.value })} placeholder="29.8649" />
          </Field>
          <Field label="Longitude">
            <Input name="lng" inputMode="decimal" value={v.lng} onChange={(e) => setV({ ...v, lng: e.target.value })} placeholder="77.8966" />
          </Field>
        </FormGrid>
        <Field label="Address">
          <Input name="address" value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} />
        </Field>
        <Field label="Notes">
          <Textarea name="notes" defaultValue={p?.notes ?? ""} placeholder="Which gate cars should use, parking…" />
        </Field>
      </ActionForm>
    </div>
  );
}
