"use client";

import { useState, useTransition } from "react";
import { ClipboardPaste, ExternalLink, Search } from "lucide-react";
import { ActionForm, type FormState } from "@/components/forms";
import { Button, Field, FormGrid, Input, Select, Textarea } from "@/components/ui";
import { LABELS, type Place } from "@/lib/types";
import type { GeoResult } from "@/lib/routing";
import { isShortMapsLink, looksLikeIndia, parseCoords } from "@/lib/coords";
import { resolveMapsLink, searchPlaces } from "./actions";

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

  // "Paste from Google Maps": coordinates, a full Maps link, or a short share link.
  const [paste, setPaste] = useState("");
  const [pasteMsg, setPasteMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [resolving, startResolve] = useTransition();
  const applyCoords = (c: { lat: number; lng: number }) => {
    setV((cur) => ({ ...cur, lat: c.lat.toFixed(6), lng: c.lng.toFixed(6) }));
    setPasteMsg(
      looksLikeIndia(c)
        ? { ok: `Location set: ${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}` }
        : { error: `Set to ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}, which is outside India. Were latitude and longitude swapped?` },
    );
  };
  const readPaste = (text: string) => {
    const t = text.trim();
    if (!t) return setPasteMsg(null);
    const c = parseCoords(t);
    if (c) return applyCoords(c);
    if (isShortMapsLink(t)) {
      setPasteMsg({ ok: "Opening link…" });
      return startResolve(async () => {
        const r = await resolveMapsLink(t);
        if ("error" in r) setPasteMsg({ error: r.error });
        else applyCoords(r);
      });
    }
    setPasteMsg({ error: "Couldn't find coordinates in that. Paste numbers like 29.8649, 77.8966 or a Google Maps link." });
  };
  const mapCheck = v.lat && v.lng ? `https://www.google.com/maps/search/?api=1&query=${v.lat},${v.lng}` : null;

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
          <p className="text-xs text-muted">Nothing found on OpenStreetMap. Use &quot;Paste from Google Maps&quot; below instead.</p>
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

      <div className="space-y-2 rounded-lg border border-dashed border-border p-4">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          <ClipboardPaste size={15} /> Paste from Google Maps
        </div>
        <Input
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            setTimeout(() => readPaste(text), 0);
          }}
          onBlur={() => readPaste(paste)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              readPaste(paste);
            }
          }}
          placeholder="29.864912, 77.896612  or a Google Maps link"
          disabled={resolving}
        />
        {pasteMsg?.ok && <p className="text-xs text-ok">{pasteMsg.ok}</p>}
        {pasteMsg?.error && <p className="text-xs text-danger">{pasteMsg.error}</p>}
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">How to copy the location</summary>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li><b>Computer:</b> right-click the exact spot in Google Maps → click the numbers at the top of the menu (copies them).</li>
            <li><b>Phone:</b> long-press the spot to drop a pin → the numbers appear in the search bar / at the bottom → tap to copy.</li>
            <li>Or press <b>Share → Copy link</b> on any place and paste the link here.</li>
          </ul>
        </details>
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
            <Input
              name="lat"
              inputMode="decimal"
              value={v.lat}
              onChange={(e) => {
                const c = /[,\s]/.test(e.target.value.trim()) ? parseCoords(e.target.value) : null;
                if (c) applyCoords(c);
                else setV({ ...v, lat: e.target.value });
              }}
              placeholder="29.8649"
            />
          </Field>
          <Field label="Longitude">
            <Input name="lng" inputMode="decimal" value={v.lng} onChange={(e) => setV({ ...v, lng: e.target.value })} placeholder="77.8966" />
          </Field>
        </FormGrid>
        {mapCheck && (
          <a href={mapCheck} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs underline">
            Check this location on Google Maps <ExternalLink size={11} />
          </a>
        )}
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
