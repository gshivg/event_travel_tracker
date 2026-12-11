Header logos for the guest itinerary PDF (Attendee page → "Itinerary PDF").

- `ieee-ants.png` — printed top left
- `iitr.png` — printed top right

PNG or JPG only (`.png`, `.jpg`, `.jpeg`); PDFs can't embed SVG, so export an SVG to PNG first.
A wide PNG on a white or transparent background about 600 px wide looks sharp. If a file is
missing, the PDF prints the name as text instead. Colours are set in `BRAND` in
`src/lib/itinerary-pdf.ts`.
