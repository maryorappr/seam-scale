# Phased roadmap

Expanded 2026-12-13 to include the requested object editor, cross-page joining, Cricut export, linked embroidery, hoop limits/component splitting, native drafting, seam allowances, notches/darts, and rough visualization. Detailed workflows, implementation choices, and acceptance criteria are in [FEATURE-PLAN.md](FEATURE-PLAN.md). Every implemented feature must meet [TEST-STRATEGY.md](TEST-STRATEGY.md); release triggers are in [RELEASING.md](RELEASING.md).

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
- [x] Joined-grid default, main-screen rows/columns, snapped page swaps, free positioning and reset.
- [x] Linked/unlinked width/height, mm/cm/in/ft units, and small optional alignment-guide styles.
- [x] Encrypted-PDF fallback with physical-size and exported-pixel regressions.
- [x] Electron desktop window, native PDF Open/Save dialogs, native menus and keyboard shortcuts.
- [x] Verify supported import/export in the production desktop renderer, including PDF.js worker and native IPC round-trips.
- [x] Fit the canvas alongside Pattern, Size and Print tabs. Save local preferences and optional highlight colors.
- [x] Put the true-size calibration square on the first retained map by default, support a dedicated page, and generate two-sheet test patterns.
- [ ] Manually exercise OS file dialogs, menu shortcuts, and packaged distribution on representative user files.
- [ ] Test representative user files and physical prints.

Exit: supported input dimensions are retained, preview/export agree, crossing lines assemble continuously, and measured output meets a tolerance agreed for the user's printer. Proposed starting tolerance: ±0.5 mm over 100 mm, subject to printer capability. The [Phase 1 status and acceptance run](PHASE-1.md) details implemented features, sample PDFs and remaining hands-on checks.

## Phase 2 — Practical pattern MVP

See the [active Phase 2 task list](PHASE-2.md) for development order and acceptance checks.

1. Implemented: multipage thumbnail/range/tail selection, independent template navigation, main-screen rows/columns, snapped swaps/free positions, uniform edge trim, and source overlap. Nonuniform edge trims remain future work.
2. Implemented: reconstruct one continuous grid pattern before scaling; never independently resize old tiles when grid mode is selected. Separate mode is explicitly for independent templates.
3. Implemented in 0.4.0: normalize rotated/cropped/custom-unit PDF pages with physical-dimension regressions; vector normalization remains future work.
4. Add scans/images with two-point calibration and deskew. Photo perspective correction is an additional enhancement.
5. Implemented: mm/cm/in/ft display, independent width/height scaling, preview zoom, and selected-source-page export. Implemented in Phase 2 development: save one printed sheet from the PDF preview, pan the canvas and resize from a two-point measurement.
6. Implemented in 0.4.0: size-layer selection with shared thumbnail/normalized-export visibility and layer-persistence/pixel regressions.
7. Implemented in 0.4.0: self-contained versioned projects, atomic saves, desktop recovery, bounded undo/redo, lazy composition, and stable named piece-region IDs with derived cross-page fragments. Manual polygon tracing across aligned pages and separate piece scaling are available. Editable curves, automatic reconstruction and stable sewing-edge IDs remain Phase 3 work.
8. Test the Windows desktop app with agreed printers and improve keyboard accessibility/error recovery.

Exit: representative patterns complete without Acrobat editing; reopening retains scale; unsupported cases are explicit; physical printing and assembly pass.

## Phase 3 — Reconstruct and resize individual pattern pieces

Extract vector paths or manually/assisted-trace raster references. Select fragments across pages, align registration points without silently stretching, trim duplicates, and join real piece outlines. Validate gaps, holes, self-intersections and dimensions. Add individual-object scale/pivots/rotation/mirror and explicitly linked attachments. Separate sewing lines from cut outlines so native seam allowance can retain its physical width after resizing.

Exit: a known piece split over 2–4 pages becomes one editable, dimensionally verified outline; only selected/linked pieces change when resized. Save/reopen and undo preserve edits. See FEATURE-PLAN sections 1–2.

## Phase 4 — Cricut SVG and size verification

Export clean closed vector contours with explicit physical dimensions, normalized viewBox/transforms, expected-size manifests, machine/mat profiles, and an optional separate calibration shape. Keep cut geometry separate from pen/score markings and paper tabs. Support per-piece files and mat-sized layouts; validate complexity and usable cutting area.

Exit: automated SVG geometry/units tests pass, and named Design Space versions plus measured test cuts confirm dimensions. Do not promise universal importer behavior from CI alone. See FEATURE-PLAN section 3.

## Phase 5 — Embroidery inspection, placement, and disconnected components

1. Select the first format from the user's actual machine.
2. Evaluate pyembroidery and local packaging.
3. Preserve stitch sequence, jumps, trims, stops, color changes, and available thread metadata in a format-aware model.
4. Add profiles for actual usable hoop fields and machine constraints.
5. Add stitch preview/playback, dimensions, hoop-fit checks, and travel visualization.
6. Overlay embroidery on pattern pieces using explicit anchors; print center marks and placement templates.
7. Clearly distinguish coordinate-only resizing from stitch regeneration; do not imply density preservation.
8. Add custom usable hoop fields/margins and geometric maximum-fit calculations, including orientation. Keep hoop-fit limits separate from stitch-quality limits.
9. Detect and manually refine disconnected components such as eyes, keeping underlay and color passes together. Export separate components with shared scale and original-relative placement templates. Connected multi-hoop splitting remains a separate enhancement.
10. Link/unlink embroidery anchors to pattern pieces so supported transformations share the same physical scale.

Exit: dimensions/commands match independent tooling, hoop boundaries are respected, and placement templates align physically. Improved sew-out quality is not yet a claim.

## Phase 6 — Embroidery stitch regeneration (months; gated)

1. Separate editable source objects from finished machine stitch files.
2. Prototype fill, satin, running stitch, underlay, and sequencing regeneration from known objects.
3. Investigate reconstructing shapes/groups from stitch files, with manual correction where inference is uncertain.
4. Expose density, stitch-length limits, minimum details, pull compensation, and design-type constraints.
5. Always derive new sizes from originals, avoiding cumulative resizing errors.
6. Compare original, Embrilliance, and prototype outputs through actual sew-outs on representative fabrics/stabilizers.
7. Record failures in lace, cross-stitch, tiny lettering, and detailed designs. Do not invent a universal safe resize percentage.

Exit: agreed design classes/ranges show acceptable physical results. Otherwise retain established digitizing tools for recalculation and ship the useful inspection/placement workflow.

## Phase 7 — Native pattern drafting

Build a shape/Bezier editor with boolean operations, stable sewing edges, symmetry/fold/grain lines, and seam-pair length checks. Add automatic default/per-edge seam allowances with robust corner/concavity handling. Add paired notches and a distinct dart wizard with intake, apex, fold preview and seam truing. Keep paper assembly tabs separate from fabric notches and allowance.

Exit: known native patterns retain valid topology, seam lengths, allowance widths and notch/dart placement through edits and PDF/SVG export, then pass a small physical sewing sample set. See FEATURE-PLAN section 5.

## Phase 8 — Rough assembled-product preview

Start with a seam-connection diagram, then prototype a low-resolution 3D mesh joined along paired sewing edges. Add simple material/stuffing behavior only as supported. Test stable topology, seam constraints, solver convergence and correspondence with the 2D pattern. This stage depends on reliable native geometry and is optional for shipping the 2D editor.

Exit: understandable approximate previews for a small known object set, with no claim of calibrated fit/drape. See FEATURE-PLAN section 6.

## Phase 9 — Distribution and polish (runs alongside feature phases)

Desktop is selected. Windows x64 portable packaging is the initial distribution format. GitHub Actions runs implemented checks on pull requests and main, then publishes a new package version after successful main checks; existing versions are not republished. Add an installer if needed, code signing, crash recovery, larger-file performance work, and legally redistributable regression fixtures. Select the project license and review engine distribution obligations. macOS/Linux builds and testing remain separate work.

Exit: opening/installing, importing, saving/reopening, exporting, and recovery work on supported platforms.

## Separate scopes

Body-measurement garment grading; fully automatic interpretation of arbitrary photos; universal stitch-file redigitizing regardless of design class; direct machine control; marketplaces; cloud collaboration; calibrated garment fit/drape simulation beyond the planned rough construction preview.
