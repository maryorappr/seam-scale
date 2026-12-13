# Architecture

Electron desktop application with a Vite/React/TypeScript renderer. PDF.js renders import previews; pdf-lib embeds original page content into exports. Exports do not use preview screenshots. Original bytes stay immutable in renderer memory. No server, uploads, telemetry, or project persistence.

## Desktop boundary

- Main process owns the window, native menus, and file dialogs. It reads only the PDF selected in Open and writes only the destination selected in Save.
- A sandboxed, isolated preload exposes `openPdf`, `savePdf`, and a bounded menu-command subscription. Renderer Node integration is disabled; no generic IPC or filesystem/path API is exposed.
- File IPC validates the calling window/main frame and its exact application URL. Input files are limited to 25 MB; output payloads to 100 MB, with PDF-header validation.
- Production loads bundled assets using relative paths from the application archive. Development uses a loopback Vite server launched and closed with Electron.
- CSP restricts scripts/workers/assets to application sources; inline style attributes support the existing React layout. New windows, renderer navigation, webviews, and permission requests are blocked.
- The web preview uses the browser file input/download fallback; desktop uses the native bridge.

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

A format library is an adapter, not a digitizing engine. The desktop shell is implemented; a Python sidecar remains a separate future integration if embroidery processing requires it.
