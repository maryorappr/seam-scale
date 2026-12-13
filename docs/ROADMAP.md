# Phased roadmap

## Phase 0 — Establish the workflow

Can run alongside the starter. Confirm garment versus craft patterns, source files, resize ranges, printer/paper, and assembly preferences. Collect user-owned examples: a large single-page PDF, tiled PDF, and scan if relevant. Record machine model, formats, actual embroidery field, fabric/stabilizer, and examples that resize poorly. Compare current workflow time and existing pattern tools.

Exit: a representative file set, expected measurements, and agreed scope.

## Phase 1 — Physical scale and visual printing (1–2 weeks total estimate)

- [x] Initialize local Git repository and React/TypeScript starter.
- [x] Demo and supported single-page PDF import.
- [x] Percentage and target-width uniform scaling.
- [x] Letter/A4, orientation, margins, overlap, numbered paper coverage preview.
- [x] Vector PDF tiles, alignment guides, assembly map, calibration square.
- [x] Automated geometry and PDF export checks.
- [x] Electron desktop window, native PDF Open/Save dialogs, native menus and keyboard shortcuts.
- [x] Verify supported import/export in the production desktop renderer, including PDF.js worker and native IPC round-trips.
- [ ] Manually exercise OS file dialogs, menu shortcuts, and packaged distribution on representative user files.
- [ ] Test representative user files and physical prints.

Exit: supported input dimensions are retained, preview/export agree, crossing lines assemble continuously, and measured output meets a tolerance agreed for the user's printer. Proposed starting tolerance: ±0.5 mm over 100 mm, subject to printer capability. A code starter alone does not complete Phase 1.

## Phase 2 — Practical pattern MVP (another 3–6 weeks estimate)

1. Implemented: multipage thumbnail/range/tail selection, independent template navigation, and grid assembly with columns, uniform edge trim, and source overlap. Custom reordering and nonuniform trims remain future work.
2. Implemented: reconstruct one continuous grid pattern before scaling; never independently resize old tiles when grid mode is selected. Separate mode is explicitly for independent templates.
3. Normalize rotated/cropped PDF pages with physical-dimension regression checks.
4. Add scans/images with two-point calibration and deskew. Photo perspective correction is an additional enhancement.
5. Add two-point target measurement, explicit inch/mm display, pan/zoom, page inspection, and selected-page export.
6. Add size-layer selection and verify identical visibility in preview/export. Flatten selected visibility when required; PDF embedding alone does not guarantee layer semantics.
7. Save/reopen a versioned project containing sources and transforms.
8. Test the Windows desktop app with agreed printers and improve keyboard accessibility/error recovery.

Exit: representative patterns complete without Acrobat editing; reopening retains scale; unsupported cases are explicit; physical printing and assembly pass.

## Phase 3 — Embroidery inspection and placement (another 2–4 weeks estimate)

1. Select the first format from the user's actual machine.
2. Evaluate pyembroidery and local packaging.
3. Preserve stitch sequence, jumps, trims, stops, color changes, and available thread metadata in a format-aware model.
4. Add profiles for actual usable hoop fields and machine constraints.
5. Add stitch preview/playback, dimensions, hoop-fit checks, and travel visualization.
6. Overlay embroidery on pattern pieces using explicit anchors; print center marks and placement templates.
7. Clearly distinguish coordinate-only resizing from stitch regeneration; do not imply density preservation.

Exit: dimensions/commands match independent tooling, hoop boundaries are respected, and placement templates align physically. Improved sew-out quality is not yet a claim.

## Phase 4 — Embroidery resizing research (months; gated)

1. Separate editable source objects from finished machine stitch files.
2. Prototype fill, satin, running stitch, underlay, and sequencing regeneration from known objects.
3. Investigate reconstructing shapes/groups from stitch files, with manual correction where inference is uncertain.
4. Expose density, stitch-length limits, minimum details, pull compensation, and design-type constraints.
5. Always derive new sizes from originals, avoiding cumulative resizing errors.
6. Compare original, Embrilliance, and prototype outputs through actual sew-outs on representative fabrics/stabilizers.
7. Record failures in lace, cross-stitch, tiny lettering, and detailed designs. Do not invent a universal safe resize percentage.

Exit: agreed design classes/ranges show acceptable physical results. Otherwise retain established digitizing tools for recalculation and ship the useful inspection/placement workflow.

## Phase 5 — Distribution and polish

Desktop is selected. Windows x64 portable packaging is the initial distribution format. Add an installer if needed, code signing, crash recovery, project persistence, larger-file performance work, release docs, and legally redistributable regression fixtures. Select the project license and review dependency distribution obligations. Create a hosted remote/release when a destination is selected. macOS/Linux builds and testing remain separate work.

Exit: opening/installing, importing, saving/reopening, exporting, and recovery work on supported platforms.

## Separate scopes

Body-measurement garment grading; fixed-width seam allowance reconstruction; arbitrary-photo tracing; universal stitch-file redigitizing; direct machine control; marketplaces; cloud collaboration.
