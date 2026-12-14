# Starter status — 2026-12-13

For the current 0.5.0 workflow and validation checklist, see [Phase 1](PHASE-1.md). The following notes describe earlier builds.

Desktop version 0.4.0 adds self-contained editable projects, atomic saves, automatic recovery, close protection, bounded undo/redo, PDF layer selection and rotation/crop/custom-unit normalization, lazy PDF composition, and named piece regions. Local output is under `release/0.4.0/`. Format and limitations are in PROJECT-FORMAT.md.

## Checks performed

- 79 automated renderer/core tests: physical geometry, ranges, source selection, grid composition/movement, independent scaling, units, guides/off, assembly-map artwork, sheet exclusions/metadata, blank detection, and exported content.
- Project desktop regression: portable save/load after moving the source, grid undo/redo and grouped edits, destination reuse, named pieces, restored layer selections/pixels, canceled saves, corrupt-file preservation, recovery, close cancellation/save, and normalized PDF dimensions.
- Lint and TypeScript/production build.
- Four native-file tests, including atomic project replacement and failed-write preservation.
- Five release-policy tests: main/new-version gating, duplicate prevention, branch refusal, prereleases, and invalid version rejection.
- Desktop interaction regression passed with actual Chromium pointer dragging/swapping, main-screen grid changes, keyboard fine movement, unit conversion, unlinked dimensions, guide styles/off, and resized PDF export.
- Print-preview regression verifies both artwork shapes in the rendered map, four blank sheets skipped despite guides, manual removal/restoration, saved page counts matching the preview, and no native save dialog before explicit Save.
- Encrypted-document desktop regression: reproduced the reported error with an AES-encrypted 18-page fixture, imported pages 16–18 into a two-column grid with 10 mm overlap, and verified source labels, dimensions, image resolution, exported pixels and instruction exclusion. Opening-password errors were also checked for prompt failure and preservation of the previous workspace.
- A real Electron integration smoke test using production assets: isolated/sandboxed renderer, PDF.js worker, native IPC, single/multipage import, thumbnail rendering, tail/range selection, template navigation, reselect/cancel behavior, separate/grid exports, and absence of instructions from saved output. Native dialog choices are stubbed for unattended execution.
- Windows 0.2.0 portable packaging completed. The packaged archive was checked for its version, desktop entry, relative assets, and new selector. The previous 0.1.0 packaged app was launched and observed through Windows computer use; the update does not close or replace any running older app.
- The desktop development launcher smoke test also passed, including Vite's development CSP and native IPC workflow. The production dependency audit reported zero known vulnerabilities.
- Dependencies locked in package-lock.json. Packaging tools still report moderate transitive advisories; the high-severity tar dependency was patched. See DESKTOP.md.

## Pending

- Broad import compatibility across real user files, including password handling and unsupported PDF errors. Single/multipage import and selection are verified inside Electron with synthetic fixtures.
- Real tiled patterns need their grid, trim, overlap and page positions checked visually against assembly instructions. Automatic object/fragment joining and nonuniform trim are not implemented. Page-level rearrangement is implemented.
- Manual native Save/overwrite interaction and representative end-to-end jobs. The automated integration test covers save/cancellation with dialog responses stubbed.
- Physical printer calibration and assembled-page measurements.
- Representative pattern samples, embroidery machine/formats/hoop, and resize examples.

The starter has no embroidery support or contour-level object editing yet. Named rectangular regions are implemented; automatic outline recognition, cross-page contour joins, and individual scaling remain planned. These and Cricut/native drafting/visualization are specified in FEATURE-PLAN.md with test gates. The Windows build is unsigned. Source is published in [maryorappr/stitchscale](https://github.com/maryorappr/stitchscale). GitHub workflows test PRs/main and publish only new package versions after successful main checks. No redistribution license has been selected.
