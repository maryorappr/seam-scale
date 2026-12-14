# Starter status — 2026-12-13

Desktop version 0.2.1 fixes encrypted-document import failures using a selected-page, high-resolution rendering fallback. Windows x64 portable executable: `release/0.2.1/StitchScale-0.2.1-Windows-x64.exe`. Versioned output preserves older builds that may still be running.

## Checks performed

- 36 automated renderer/core tests: physical geometry, range parsing, selected-page copying, skipping unsupported instruction pages, grid composition with trim/overlap, mixed-size handling, blank pages, and exported content excluding instructions.
- Lint and TypeScript/production build.
- Two additional native-file validation tests.
- Encrypted-document desktop regression: reproduced the reported error with an AES-encrypted 18-page fixture, imported pages 16–18 into a two-column grid with 10 mm overlap, and verified source labels, dimensions, image resolution, exported pixels and instruction exclusion. Opening-password errors were also checked for prompt failure and preservation of the previous workspace.
- A real Electron integration smoke test using production assets: isolated/sandboxed renderer, PDF.js worker, native IPC, single/multipage import, thumbnail rendering, tail/range selection, template navigation, reselect/cancel behavior, separate/grid exports, and absence of instructions from saved output. Native dialog choices are stubbed for unattended execution.
- Windows 0.2.0 portable packaging completed. The packaged archive was checked for its version, desktop entry, relative assets, and new selector. The previous 0.1.0 packaged app was launched and observed through Windows computer use; the update does not close or replace any running older app.
- The desktop development launcher smoke test also passed, including Vite's development CSP and native IPC workflow. The production dependency audit reported zero known vulnerabilities.
- Dependencies locked in package-lock.json. Packaging tools still report moderate transitive advisories; the high-severity tar dependency was patched. See DESKTOP.md.

## Pending

- Broad import compatibility across real user files, including password handling and unsupported PDF errors. Single/multipage import and selection are verified inside Electron with synthetic fixtures.
- Real tiled patterns need their grid columns, source trim and source overlap checked visually against the PDF's assembly instructions. Automatic join detection, custom page reordering, and nonuniform trim are not implemented.
- Manual native Save/overwrite interaction and representative end-to-end jobs. The automated integration test covers save/cancellation with dialog responses stubbed.
- Physical printer calibration and assembled-page measurements.
- Representative pattern samples, embroidery machine/formats/hoop, and resize examples.

The starter is not a completed pattern MVP. It has no embroidery support or project persistence yet. The Windows build is unsigned. Source is published in the public [maryorappr/stitchscale](https://github.com/maryorappr/stitchscale) repository. No hosted binary release or redistribution license has been created.
