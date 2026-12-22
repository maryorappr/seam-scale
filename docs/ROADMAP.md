# Phased roadmap

Expanded 2026-12-13 to include the requested object editor, cross-page joining, Cricut export, linked embroidery, hoop limits/component splitting, native drafting, seam allowances, notches/darts, and rough visualization. Detailed workflows, implementation choices, and acceptance criteria are in [FEATURE-PLAN.md](FEATURE-PLAN.md). Every implemented feature must meet [TEST-STRATEGY.md](TEST-STRATEGY.md); release triggers are in [RELEASING.md](RELEASING.md).

## Phase 0 — Establish the workflow

Can run alongside the starter. Confirm garment versus craft patterns, source files, resize ranges, printer/paper, and assembly preferences. Collect user-owned examples: a large single-page PDF, tiled PDF, and scan if relevant. Record machine model, formats, actual embroidery field, fabric/stabilizer, and examples that resize poorly. Compare current workflow time and existing pattern tools.

Exit: a representative file set, expected measurements, and agreed scope.

## Phase 1 — Physical scale and visual printing (complete in 0.6.9)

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
- [x] Print directly through the Windows print dialog, including current sheet exclusions.
- [x] Verify the desktop workflow and package the Windows build.
- [x] Save, reopen, rename and remove editable projects in a configurable project library.

Automated checks cover physical PDF dimensions and preview/export agreement. The [Phase 1 walkthrough](PHASE-1.md) records the separate printer calibration checklist and proposed starting tolerance of ±0.5 mm over 100 mm.

## Phase 2 — Practical pattern MVP (another 3–6 weeks estimate)

See the [Phase 2 walkthrough and acceptance checks](PHASE-2.md).

1. Implemented: multipage thumbnail/range/tail selection, independent template navigation, main-screen rows/columns, snapped swaps/free positions, uniform edge trim, and source overlap. Nonuniform edge trims remain future work.
2. Implemented: reconstruct one continuous grid pattern before scaling; never independently resize old tiles when grid mode is selected. Separate mode is explicitly for independent templates.
3. Implemented in 0.4.0: normalize rotated/cropped/custom-unit PDF pages with physical-dimension regressions; vector normalization remains future work.
4. Implemented: PNG and JPEG import with two-point calibration, reference-line straightening, and portable project persistence. Photo perspective correction is an additional enhancement.
5. Implemented: mm/cm/in/ft display, independent width/height scaling, a preview zoom slider, sizing from a two-point measurement, and export of selected source pages or one printed sheet.
6. Implemented in 0.4.0: size-layer selection with shared thumbnail/normalized-export visibility and layer-persistence/pixel regressions.
7. Implemented: self-contained versioned projects, atomic saves, desktop recovery, bounded undo/redo, lazy composition, manual page registration, and named piece regions with cross-page outlines and separate scaling. Editable curves and stable sewing-edge IDs remain Phase 3 work.
8. Implemented: keyboard point picking, clearer scan import errors, and Windows regressions for large-format export and scan reopen. Physical printer and assembly acceptance is pending.

Exit: representative patterns complete without Acrobat editing; reopening retains scale; unsupported cases are explicit; physical printing and assembly pass.

## Phase 3 — Reconstruct and resize individual pattern pieces

The Pieces tab detects closed PDF outlines and scan contours. It uses shared page geometry for overlap removal, highlights crossings, supports manual and freehand tracing, and lets users correct points, scale, rotate, move, delete and restore pieces. Further work includes explicit holes, editable curves, linked attachments, mirroring and fixed-width seam allowances.

Exit: a known piece split over 2–4 pages becomes one editable, dimensionally verified outline; only selected/linked pieces change when resized. Save/reopen and undo preserve edits. See FEATURE-PLAN sections 1–2.

## Phase 4 — Cricut SVG and size verification

The menu beside Save PDF opens SVG review and includes a separate scaled reference square. It finds pieces, defaults to all cut outlines, previews selected paths and sizes, and offers optional seams and markings. Physical cut checks, expected-size manifests, machine and mat profiles and usable cutting-area validation remain open.

Exit: automated SVG geometry/units tests pass, and named Design Space versions plus measured test cuts confirm dimensions. Do not promise universal importer behavior from CI alone. See FEATURE-PLAN section 3.

## Phase 5 — Embroidery inspection, placement, and disconnected components

1. Select the first format from the user's actual machine.
2. Evaluate pyembroidery and local packaging.
3. Preserve stitch sequence, jumps, trims, stops, color changes, and available thread metadata in a format-aware model.
4. Add profiles for actual usable hoop fields and machine constraints.
5. Implemented: stitch preview, stitched dimensions, and a centered fit check against a rectangular stitch field entered in millimetres. Playback, travel visualization, and machine profiles remain open.
6. Overlay embroidery on pattern pieces using explicit anchors; print center marks and placement templates.
7. Clearly distinguish coordinate-only resizing from stitch regeneration; do not imply density preservation.
8. Implemented: compare geometric maximum scales for original and 90° orientations in a custom usable hoop field, fit regenerated stitches, and export either orientation. Reserved margins can be subtracted from the entered field dimensions.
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
