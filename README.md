# StitchScale

A visual workspace for resizing sewing patterns, planning home printing, and eventually placing and inspecting machine embroidery.

## Status

Phase 1 starter, local only. No hosted service or GitHub remote has been created.

Implemented: demo pattern, single-page PDF import, uniform percentage/target-width scaling, live Letter/A4 printable-area preview, orientation, margins, overlap, and vector PDF export with tile labels, alignment guides, assembly map, and a 50 mm calibration square. Preview and export use the same physical geometry.

Not implemented: multipage assembly, size-layer selection/preservation, scans/photos, garment grading, embroidery, saved projects, or direct printer integration. Unsupported rotated/cropped PDFs are rejected rather than silently resized. Export has a 200-tile limit.

## Run

Use Node 22.12+ (Node 24 recommended) and npm.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Files stay in your browser; there is no upload server. Refreshing clears the current work.

```sh
npm test
npm run lint
npm run build
```

Print at **100% / Actual Size**. Print only the calibration page first and measure its square in both directions. The app cannot control printer-driver scaling. Starting margins are an editable estimate; home printers vary.

## Plan

- [Build options](docs/OPTIONS.md)
- [Phases and acceptance criteria](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Validation checklist](docs/VALIDATION.md)

## Structure

```text
src/App.tsx          Workspace, import, and preview
src/lib/layout.ts    Units, validation, and tile geometry
src/lib/pattern.ts   Demo pattern and supported PDF import
src/lib/export.ts    Printable vector PDF generation
src/lib/*.test.ts    Geometry and PDF regression checks
docs/                Options, roadmap, architecture, validation
```

No redistribution license has been selected. Do not commit purchased patterns or personal measurements.
