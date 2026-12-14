# Starter status — 2026-12-13

Desktop version 0.3.3 includes the 0.3.0 workspace changes plus illustrated assembly maps, optional blank-sheet removal, and an exact PDF preview with individual sheet exclusion/restoration. Version 0.3.2 adds continuous scrolling, enlarged views, configurable/optional calibration (2 in default), and grid-draft capacity errors. Local output is under `release/0.3.3/`. Versioned output preserves older running builds. Version 0.3.3 adds screen-only print/source page highlighting and shared preview/export guide-darkness controls. Expanded future features and CI/release policy are documented separately.

## Checks performed

- 66 automated renderer/core tests: physical geometry, ranges, source selection, grid composition/movement, independent scaling, units, guides/off, assembly-map artwork, sheet exclusions/metadata, blank detection, and exported content.
- Lint and TypeScript/production build.
- Two additional native-file validation tests.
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

The starter has no embroidery support, object-level editing or project persistence yet. These and Cricut/native drafting/visualization are specified in FEATURE-PLAN.md with test gates. The Windows build is unsigned. Source is published in [maryorappr/stitchscale](https://github.com/maryorappr/stitchscale). GitHub workflows test PRs/main and publish only new package versions after successful main checks. No redistribution license has been selected.
