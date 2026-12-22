# Phase 2 completion and development handoff

Prepared 2026-12-22. Proposed work only; no implementation task has been dispatched from this document.

## Objective

Finish and validate the existing Phase 2 PDF/scan/tracing workflows before starting advanced outline editing, SVG cutting, or embroidery. Produce small reviewed commits, publish authorized task branches as draft PRs, and let the user test a packaged Windows candidate. Record physical results separately from automated geometry checks.

## Observed branch issue — resolve before implementation

The engineer's `feature/phase-2-pattern-workspace` branch is at `a4edc5018247c2fb73a10b583ce8b8646d4185ef` after SS-3. Its historical base is older than current main. It has the earlier canvas tools but does not contain `src/lib/scan.ts`, `src/lib/piece-composition.ts`, `src/lib/vector-lines.ts`, `src/components/PieceRotationHandle.tsx`, or `src/components/ProjectLibraryPage.tsx`. Those exist in main at `e0f3a120685fc31219b2f4aeb950fef3bf97b8d5` and local Integration at `6c0a2725ae0a8be74d35315fb941bb776d9a88e2`.

Consequently, developing only against the old branch would miss scan calibration, straightening, newer in-pattern piece transforms, vector snapping, project-library and migration behavior. Do not implement duplicate versions there or publish a reverse patch that removes current-main functionality. At task start, confirm the latest main/candidate and preserve SS-3, then agree a current-main-based development baseline through the approved worktree workflow. Do not reset, force-push, rewrite history, alter release refs, or modify another role's checkout. Record the baseline before coding; if the coordinator's initial-SHA assumptions cannot accommodate alignment, report a blocker for the operator instead of silently changing the task baseline.

## Status and limits

`docs/PHASE-2.md` marks individual-sheet save, zoom, sizing from a known distance, manual mark alignment, tracing/separate scaling, scan calibration, and straightening implemented. Its full Windows acceptance workflow remains queued. Code and the current Windows checks already contain `scripts/canvas-tools-smoke.cjs`; test coverage must be extended where missing rather than replaced with duplicate happy-path checks.

The current main document format, `.seamproject` migration, Projects library, source-page mapping, undo/recovery, and Phase 1 physical output must survive all Phase 2 changes. Editable curves, holes, automatic reconstruction, Cricut export and embroidery are separate future work, not unfinished Phase 2 commitments.

## Proposed tasks

Complexity: S = focused change in one area; M = several interacting modules and regressions; L = broad desktop/platform acceptance. These are relative estimates, not calendar promises. Proposed IDs are planning labels, not ledger task IDs.

| Plan ID | Priority | Owner | Objective and scope | Acceptance | Dependencies | Complexity |
| --- | --- | --- | --- | --- | --- | --- |
| P2-A | P0 readiness prerequisite | Phase 2 Engineer with operator baseline support | Establish a current-main-based Phase 2 starting point; preserve SS-3 and all released changes. Branch alignment may affect broad scope and must be resolved before assigning narrow file leases. | Exact clean baseline recorded; scan, composition, snapping, rotation and library modules present; no rollback of main; existing format/lint/test/build gate passes; no history rewrite. | Operator confirms safe task baseline if coordinator initial-SHA constraints require it. | S–M |
| P2-B | P1 | Phase 2 Engineer | Complete scan calibration/straightening reliability. Primary paths: `src/lib/scan.ts`, new `src/lib/scan.test.ts`, `src/lib/project.test.ts`; touch related UI only if a reproduced failure requires it and the assigned scope includes it. | Known reference distances, both endpoint orders, horizontal/vertical/diagonal references, repeated original-derived transforms, invalid inputs, rotated bounds, PNG/JPEG orientation and save/reopen are verified. Fix reproduced failures with regressions. Export has correct physical dimensions. | P2-A; legal synthetic image fixtures. | M |
| P2-C | P1 | Phase 2 Engineer | Complete traced-piece transforms and distance sizing. Paths: `src/lib/measurement.ts`, `src/lib/piece-artwork.ts`, `src/lib/piece-composition.ts`, `src/lib/vector-lines.ts`, `src/lib/canvas-tools.test.ts`, associated tests and UI if required. | Cross-page outline keeps artwork once; invalid outlines are rejected; selected piece alone changes scale/rotation/placement; unselected artwork is preserved; undo/reopen and full/piece PDF match agreed dimensions and position; vector snapping/free Alt placement remain usable. | P2-A; agree whether saved-piece PDF uses local piece axes or workspace rotation before changing that behavior. | M–L |
| P2-D | P1 | Phase 2 Engineer | Finish desktop workflow regressions in `scripts/canvas-tools-smoke.cjs`, related desktop smoke scripts, and docs. Workflow changes require owner-managed publishing per operational policy. | Large/multipage sources, PNG/JPEG, measurement errors, cancellation, compact layout, keyboard interaction, save/reopen and exports exercised on production assets; no fake skips; failures fixed in narrowly scoped follow-ups. | P2-B and P2-C for final acceptance; existing CI wiring retained. | M |
| P2-E | P0 release gate | QA and Review Engineer | Independently review the exact submitted SHA and test scope, persistence, numeric output and UI error paths. | Exact-SHA pass with test commands/results, no unapproved file changes, no Phase 1 scale/data-loss regression, explicit physical/platform blockers. | A submitted development commit and developer evidence. | M |
| P2-F | P0 release gate | Integration Engineer | Apply only QA-approved commits onto a current-main-based candidate; run local gate and target-platform checks. | Candidate SHA recorded; formatting/lint/tests/build pass; Windows native/packaging evidence and all remaining host-only checks identified; clean worktree. | P2-E. | M |
| P2-G | P1 | Engineering Manager via approved publisher; human owner for merge | Keep reviewed work available on GitHub as scoped draft PRs. | Published branch/head and PR URL recorded; scope matches task; CI statuses checked through approved tooling; no automatic merge, tag or public release. | Submitted ledger task and user publication authorization. | S |
| P1-RC | P0 release gate | Phase 1 Engineer plus Windows host operator; QA review | Produce a local Windows candidate and execute Phase 1 acceptance checklist. | Executable, checksum and full source SHA copied into Manager acceptance folder; applicable native/CI gates pass; user completes physical measurement record and approves remaining defects. | Current candidate, Windows host/CI and printer access. | M plus user printing |

P0 readiness/release gates indicate that acceptance cannot be declared yet. They are not claims that a new product bug has been reproduced. No new product bug was confirmed by this planning-only pass.

## Phase 2 thorough acceptance matrix

### Measurement and canvas

- Known horizontal, vertical and diagonal reference lengths produce the expected uniform scale.
- Independent X/Y scales preserve their ratio when distance sizing changes both by one factor.
- Coincident points, nonpositive/nonnumeric target lengths and unsupported scale ranges fail clearly.
- Changing display units does not change underlying geometry or target physical size.
- Zoom, Fit, pan, scrolling and window resize do not change the pattern's physical dimensions.
- Point picking remains accurate at minimum/maximum zoom, after pan and at Windows display scaling.
- Canceling/escaping a tool leaves the committed document intact; undo/redo restores one complete edit.

### Registration and tracing

- Matching marks translate only the intended source page without silently rotating or stretching it.
- Reversed click order, the same page selected twice, invalid/ambiguous pair selection and cancellation are explicit.
- Join at overlap midpoint removes duplicate artwork once on horizontal and vertical joins.
- A known outline crosses two and four source pages; retained pixels and reference marks are continuous.
- Valid concave polygons work; degenerate, zero-area and self-intersecting outlines fail without committing invalid state.
- PDF vector snapping follows transformed linework with screen-based tolerance; Alt allows free placement.
- Raster-normalized sources can be manually traced without pretending vector contour reconstruction exists.
- Source pages with trim, overlap, free offsets and negative-origin normalization map fragments correctly.

### Individual piece changes

- Preview and commit agree for scale, placement and exact/drag rotation.
- Shift rotation snaps to 15 degrees and numeric entry reaches the stated angle.
- Scaling or moving one piece leaves unselected pieces and original source data unchanged.
- Full-pattern PDF, separate-piece PDF and saved project agree with each action's documented coordinate contract.
- Piece artwork is neither duplicated at its old position nor accidentally removed from unrelated regions.
- Moving/scaling a piece changes output bounds only as needed; no valid artwork is clipped.
- Undo/redo, save/reopen and recovery preserve outline, scale, position and angle together.
- Overlapping traced pieces have a defined output policy; a reproduced ambiguity needs an explicit decision.

### Scans

- PNG and JPEG import; EXIF rotated/mirrored JPEG orientation agrees with the rendered image.
- Provisional 96-dpi dimensions are clearly uncalibrated; the reference measurement defines true size.
- Calibration to known distance works at several units, scales and endpoint directions.
- Straightening horizontal/vertical/diagonal references in both endpoint orders gives equivalent results.
- Rotation preserves pixels and expands bounds correctly; a calibrated length remains correct after straightening.
- Repeated calibration/straightening derives artwork from originals without cumulative resampling/geometry drift.
- Invalid references and transformations outside supported physical size bounds are rejected.
- Corrupt, incorrectly named, oversized and excessive-pixel images fail with prior workspace preserved.
- Changing scan geometry after tracing is safely blocked or explicitly reconciled; it cannot silently invalidate pieces.
- Project round-trip retains original image asset, calibration, rotation and visible output.

### End-to-end output and continuity

- Save this sheet exports exactly the selected retained pattern sheet, with the previewed paper/artwork/guides.
- Canceling single-sheet save leaves preview open and full-PDF save available.
- Large PDF, tiled PDF and calibrated scan each complete import -> size -> project save -> reopen -> preview -> export.
- Windows native Open/Save/Print cancellation and write failures leave state recoverable.
- Print preview, saved full PDF and native print job agree on exclusions and current piece transforms.
- Source replacement, tool changes, rapid edits and modal close protection do not leave stale output or busy state.
- Keyboard navigation and compact/high-DPI layout leave core controls reachable.
- User physically prints calibrated scan and cross-page traced piece on Letter/A4 at Actual Size.
- Record proposed +/-0.5 mm over 100 mm against an agreed criterion; document long-span and join error separately.

## Working in parallel

The Phase 1 engineer can prepare candidate packaging and investigate Phase 1 output defects while Phase 2 works on scan/tracing reliability, provided scopes do not overlap. Phase 1 output fixes commonly touch `src/lib/export.ts`, layout/grid, project format or `useWorkspace`; Phase 2 also depends on those. Give overlapping areas one owner at a time and sequence changes through exact-SHA QA and Integration. A `scope: ["*"]` baseline-alignment task reserves the repository and must finish before another overlapping implementation task starts. Only one QA and one Integration job run at a time. Test docs and user physical testing can proceed alongside narrow code work.

## Ready-to-send next request

The Manager instructions require a genuine user message beginning `Dispatch:` before the coordinator may start implementation. A concrete first request is:

> Dispatch: Have Phase 2 finish scan calibration and straightening reliability on a current-main-based baseline, preserving the SS-3 regression and newer project/trace features. Scope ["*"] because the existing engineer branch predates those features and needs baseline alignment first. Confirm a clean safe baseline before coding; report a blocker if operator intervention is needed rather than rewriting history. Add focused synthetic regression tests for reference distances, endpoint order, rotation bounds, invalid inputs, original-derived repeat transforms, and save/reopen. Fix reproduced failures only, run focused and full local checks, obtain exact-SHA QA and integration validation, and report the candidate. Do not add Phase 3 or embroidery features. Publish submitted reviewed work as a draft PR through the approved bridge; do not merge or release.

A broad scope is intentional for the branch mismatch, not a suggestion to rewrite the application. Follow-on tasks should narrow their scope to the modules actually needed.

## What was published now

SS-3 was already completed and independently reviewed. The user authorized GitHub pushes in the current request. The approved publisher successfully pushed `codex/openhands/phase-2/ss-3` and opened draft [PR #6](https://github.com/maryorappr/seam-scale/pull/6), published head `4d24c6d37802f3a6760f85cac425292565ad079f`. It contains the test-only fallback/left-clipping regression; it does not finish new Phase 2 product behavior. CI completion and downloadable build availability have not been observed in this handoff. No merge, public release, or new feature dispatch was performed.
