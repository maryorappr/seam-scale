# Architecture

Browser-only Vite/React/TypeScript. PDF.js renders import previews; pdf-lib embeds original page content into exports. Exports do not use preview screenshots. Original bytes stay immutable in memory. No server, uploads, telemetry, or persistence.

## Physical geometry

- Scene: millimeters, top-left origin, y down.
- PDF: points, bottom-left origin, y up; points = mm × 72 / 25.4.
- Screen pixels only affect display, never physical size.
- Printable span = paper span minus two margins.
- Tile step = printable span minus overlap.
- Axis count = max(1, ceil((pattern span − overlap) / step)), with numeric tolerance at exact boundaries.
- Shared layout produces tile origins and clipped pattern intersections for preview/export.
- Last tiles may include unused space. Embedded PDF bounding boxes clip artwork so it cannot bleed into margins.
- Preview rectangles represent printable footprints, not physical sheet edges. Dashed inset guides identify shared overlap bands.

## Supported import contract

Phase 1 accepts a single-page PDF at its declared physical dimensions. Multipage, encrypted, rotated, and nonstandard crop/origin pages are rejected explicitly. Invalid imports retain the prior pattern. Optional-content/size-layer PDFs should be flattened first until visibility parity is validated. Size-layer selection/preservation is not yet supported.

## Future module boundaries

1. Source adapters: PDF, calibrated images, embroidery formats.
2. Project model: immutable sources, transforms, piece positions, unit metadata, versioned persistence.
3. Pattern assembly: trims, ordering, joins before scaling.
4. Layout: paper constraints, overlap, grid positions, selected sheets.
5. Output adapters: vector PDF, placement templates, machine files.
6. Embroidery engine: command-aware I/O, digitizing objects, regeneration, quality diagnostics.

A format library is an adapter, not a digitizing engine. Desktop/Python integration stays optional until real needs justify installers and sidecars.
