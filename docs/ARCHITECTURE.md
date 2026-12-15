# Architecture

Electron desktop application with a Vite/React/TypeScript renderer. PDF.js renders import previews; pdf-lib embeds original page content into exports. Exports do not use preview screenshots. Original bytes stay immutable in renderer memory. No server, uploads, or telemetry. Versioned editable project archives and desktop recovery are described in [PROJECT-FORMAT.md](PROJECT-FORMAT.md).

## Desktop boundary

- Main process owns the window, native menus, and file dialogs. It reads PDFs/projects selected in Open, writes project/PDF destinations selected in Save, and owns the application-data recovery file.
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

PDFs up to 25 MB / 1,000 pages can be inspected. Multipage files show thumbnails rendered lazily through a serial queue. Selection uses original PDF page positions and supports ranges, sparse checkboxes, or a tail selection. At most 200 source pages may be selected, with a combined 200-tile output limit.

Only selected pages are checked for supported physical geometry. Rotated/cropped instruction pages that are not selected are allowed. Selected custom-unit, rotated, and cropped pages are normalized through PDF.js at bounded print resolution. Layer checkboxes feed the same optional-content visibility configuration to thumbnails and normalized assets. Selected layered artwork is flattened before composition so exported visibility is deterministic.

PDF.js permissions identify encrypted PDFs that can be opened without an opening password. For these sources, the importer serially renders only selected pages to PNG at a target 300 dpi, capped at 6,000 pixels on an axis and 24 million pixels per page. A fresh PDF embeds those images at the original PDF.js viewport dimensions, preserving physical size and normalizing page transforms. Grid composition and printing then use the ordinary path. Source page numbers are mapped back to the original document after selection. No original file is modified. This fallback is explicitly image-based, so large enlargements can soften lines. It does not merely set pdf-lib's `ignoreEncryption` flag, which cannot decrypt encrypted content streams.

Thumbnail and print-resolution rendering share a queue, avoiding overlapping PDF.js page cleanup/render operations. Opening-password requests reject promptly with an actionable message while preserving the previous workspace.

`preparePages` copies selected pages into independent documents or prepares cropped single-page assets for a joined grid. `composeGrid` creates the actual export document from these retained assets. `gridGeometry` computes explicit rows/columns, per-page offsets, canvas expansion/normalization and placements shared by the renderer and composition. Snapped movement swaps occupied cells; free movement keeps physical offsets. Retaining page assets means main-screen rearrangement does not need to re-render encrypted source pages at print resolution.

The initial grid follows PDF order and its selected pages must share dimensions. Composition happens before printing scale. Independent templates may differ in size but share X/Y scale settings. Settings retain the existing `scale` as X scale and optional `scaleY` for independent height. Source clipping divides each axis by its own scale, then draws into the physical tile rectangle. Display-unit conversion never changes stored millimeters.

`tileGuides` supplies identical line geometry to preview and PDF output for corners/crosses/dashed/off, with small physical mark sizes independent of source scale. Print labels are optional. Page-editing outlines and faint paper footprints are renderer-only.

Assembly maps embed the actual composed pattern before overlaying the numbered paper grid. `exportDocument` returns both bytes and per-page metadata. Exclusions use stable pattern/tile keys without renumbering the underlying grid; wholly excluded patterns are omitted and one optional physical calibration square appears on the first retained map or on its own sheet immediately after that map.

Optional blank detection renders original artwork only, clipped to each physical output tile with independent X/Y scale, at 150 dpi. It ignores subsequently generated guides and labels and conservatively retains even a single visible dark pixel. The PDF preview uses a frozen pattern/layout snapshot; changes to included sheets regenerate its cached PDF, and Save writes those exact cached bytes. Opening the preview does not open a save dialog or write an output file.

The renderer retains a preview per prepared template and navigation uses original page numbers. Export combines each template's map/tiles with at most one calibration square; tile IDs include a source-page prefix. Selection and import failures or cancellation preserve the previous workspace. Source PDF worker lifetimes are explicitly closed on replacement, canceled new imports, and window teardown.

## Future module boundaries

1. Source adapters: PDF, calibrated images, embroidery formats.
2. Project model: immutable sources, transforms, piece positions, unit metadata, versioned persistence.
3. Pattern assembly: trims, ordering, joins before scaling.
4. Layout: paper constraints, overlap, grid positions, selected sheets.
5. Output adapters: vector PDF, placement templates, machine files.
6. Embroidery engine: command-aware I/O, digitizing objects, regeneration, quality diagnostics.

A format library is an adapter, not a digitizing engine. The desktop shell is implemented; a Python sidecar remains a separate future integration if embroidery processing requires it.

Calibration is stored in physical millimeters independently of display units and pattern scaling. Its optional export page defaults to 50.8 mm (2 in), with inch/centimeter presets and custom sizes; layout validation rejects squares that cannot fit below the instructions. Grid drafts reject fractional, nonpositive, excessive, and insufficient dimensions before composition; failed print-layout validation leaves the prior arrangement intact. The PDF preview scrolls a continuous stack, renders nearby pages on demand, and releases offscreen canvas pixels.

`App.tsx` composes panels. `useWorkspace` coordinates import, placement and print-preview workflows; `useProjectDocument` owns document state/history, and `useProjectFiles` owns portable files and recovery. Source assets are immutable and retained while reachable from history. Grid edits change placement data; `materializePattern` composes and weakly caches PDF content only for export/blank checking. Named piece regions derive source-page fragments separately from print tiles.

## Workspace and preferences in 0.5.0

The window holds a tabbed sidebar and a separate scrollable canvas. Each tab stays mounted so a draft grid survives navigation. Size container units fit the SVG to both available dimensions. Preferences and the Print tab share PrintFields with different state targets and distinct form IDs. The Preferences dialog edits a draft until Save validates it. Only an explicit apply operation adds units and print settings to project history. Display colors flow to PatternCanvas and the legend, outside the PDF generation pipeline.
