# SS-5 Phase 2 workflow validation

## Baseline and scope

Development uses `/projects/seam-scale-team/worktrees/phase-2` on
`feature/phase-2-pattern-workspace`. The operator aligned the branch before
dispatch at `80425413124fa1100c4f3d153b65d42db6215f37`, also the ledger's
`initial_sha`. This clean merge contains main
`e0f3a120685fc31219b2f4aeb950fef3bf97b8d5` and SS-3
`a4edc5018247c2fb73a10b583ce8b8646d4185ef`. The diff from main contains only
the SS-3 test. Scan, piece composition, vector snapping, rotation, project
library and migration modules are present. No further branch alignment or
history changes are needed.

Baseline checks: `npm run format:check`, `npm run lint`, `npm test` (114
Vitest tests and 12 Node tests), and `npm run build` passed. Vite reported
the existing large-chunk warning.

## Implementation plan

Follow the Manager's `PHASE-2-COMPLETION-BRIEF.md`, keeping existing UI and
coordinate contracts. Use synthetic assets only, in this worktree.

- [x] Scan reliability: add reference-distance, endpoint-order, invalid-input,
      rotated-bounds and original-derived repeat-transform tests in
      `src/lib/scan.test.ts`. Reproduce numeric validation failures before
      fixing `src/lib/scan.ts`. Verify archive round-trip with original assets.
- [x] Piece workflows: extend measurement and outline tests, and add placement,
      rotation and persistence checks for `piece-composition`. Keep separate
      piece PDF output in its existing local axes; full-pattern output uses
      workspace position and rotation. Retain existing snapping and join tests.
- [x] Desktop recovery coverage: extend `scripts/canvas-tools-smoke.cjs` with cancellation,
      invalid inputs, keyboard interaction, undo/redo, save failure/retry and
      selected-sheet save checks. Run available desktop workflows and record
      unsupported checks explicitly. Runtime acceptance remains pending below.
- [x] Run focused tests, formatting, lint, full tests and production build.
      Inspect scoped commits and clean status; submit exact HEAD to QA.

## Compatibility and output contracts

No Phase 3, cutting or embroidery work. Preserve project version 1, legacy
archive decoding and migration, Projects library behavior, source-page mapping,
and Phase 1 physical output. Scans remain normalized PDFs with an original asset
and absolute transform metadata; transformations must derive from that original.
Traced piece regions/outlines stay in unscaled source coordinates. Individual
piece PDF extraction retains its local axes; full-pattern PDFs apply workspace
placement and rotation. Printing and native dialogs require host acceptance.

## Results and remaining acceptance

The new numeric tests reproduced 10 failures before fixes: nonfinite measurement
inputs could produce unusable scale strings, incomplete/nonfinite scan picks
gave wrong errors or were accepted, and negative scan factors/out-of-range angles
were accepted. Finite positive geometry and canonical scan angles are now checked
before transformation. The focused scan/measurement set passed all 46 cases after
the fixes. No piece composition or export defect was reproduced by the new tests.
Four-page clipping initially needed a floating-point tolerance for PDF unit
conversion; this was a test assertion adjustment, not a product fix.

New tests also verify horizontal/vertical/diagonal reference sizing in both
endpoint orders and all units, scale limits, scan rotation bounds, original-derived
repeat transforms and reopen, piece rotation/placement bounds, atomic undo/redo,
unchanged unselected piece data and source bytes, four-page fragments, concave and
invalid outlines, negative-origin overlap cuts on both axes, and selected retained
sheet export with matching A4 page/content and exclusions. The focused command
`npx vitest run src/lib/export.test.ts src/lib/piece-composition.test.ts src/lib/canvas-tools.test.ts src/lib/scan.test.ts src/lib/measurement.test.ts`
passed 64 tests.

Final local gate: `npm run format:check`, `npm run lint`, `npm test` (172
Vitest tests across 16 files and 12 Node tests), `npm run build`, and
`git diff --check` passed. Lint has no warnings; the production build retains
the pre-existing Vite chunk-size warning. No package/version/lockfile, Phase 1
export implementation, project schema, library or migration code was changed.

The existing desktop script now checks native Open cancellation, bad image input
with prior workspace retained, page-selection cancellation, invalid measurements
and Escape, Alt free tracing, Shift-arrow rotation with undo, selected-sheet Save
cancellation, a real failed write into a nonexistent directory and successful
retry, and mirrored/rotated EXIF JPEG dimensions and colored marks. Existing
canvas and PDF pixel checks for moved artwork and the untouched green reference,
PNG/JPEG calibration/straightening, project reopen and snapping remain in place.
`node --check scripts/canvas-tools-smoke.cjs` passes. These new runtime assertions
have **not** been executed successfully here.

Desktop execution was attempted using
`node scripts/electron.mjs scripts/canvas-tools-smoke.cjs`. The initial attempt
installed the missing Electron binary. The second exited 1 before application
startup: `The SUID sandbox helper binary was found, but is not configured
correctly`; Electron requires a correctly owned/mode-4755 `chrome-sandbox` helper.
The container's namespace restrictions also prevent ordinary sandboxed shell
execution. No sandbox configuration or application security setting was changed.
Other desktop scripts share the unavailable runtime and were not repeatedly run.

Pending host/CI acceptance:

- Run the full Windows workflow in `.github/workflows/checks.yml`, especially
  `canvas-tools-smoke.cjs`, `print-preview-smoke.cjs`, `project-smoke.cjs`,
  `project-library-smoke.cjs`, preferences, alignment and reduction checks.
- Confirm native Open/Save/Print cancellation and write recovery, EXIF rendering,
  compact/high-DPI keyboard/pointer interaction, large multipage input and rapid
  edits on production assets. Native printing and packaging were unavailable here.
- Run macOS desktop/package checks on the supported runners.
- Physically print a calibrated scan and cross-page traced piece on Letter/A4 at
  Actual Size. Record the agreed 100 mm tolerance, long-span and join error.

These are acceptance gaps, not passes. Automated geometry tests do not establish
physical print accuracy, and this submission does not claim full Phase 2 acceptance.
QA owns independent exact-SHA review; Integration owns the candidate and local
validation gate. Return SS-5 to the Manager for the already-authorized draft
publication through the approved publisher after those reviews.
