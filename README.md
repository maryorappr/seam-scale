# StitchScale

A Windows desktop workspace for resizing sewing patterns, planning home printing, and eventually placing and inspecting machine embroidery. Built with Electron, React, and TypeScript.

## Status

Phase 1 desktop starter, local only. No hosted service or GitHub remote has been created.

Desktop features: standalone application window, native PDF Open/Save dialogs, File/Edit/View/Help menus, Ctrl+O to open, and Ctrl+Shift+S to export. Packaged builds run offline without Node, npm, a browser, or a development server.

Implemented: demo pattern, single-page PDF import, uniform percentage/target-width scaling, live Letter/A4 printable-area preview, orientation, margins, overlap, and vector PDF export with tile labels, alignment guides, assembly map, and a 50 mm calibration square. Preview and export use the same physical geometry.

Not implemented: multipage assembly, size-layer selection/preservation, scans/photos, garment grading, embroidery, saved projects, or direct printer integration. Unsupported rotated/cropped PDFs are rejected rather than silently resized. Export has a 200-tile limit.

## Open the Windows app

Build output: `release/StitchScale-0.1.0-Windows-x64.exe`. Double-click the portable executable; no installer is required. This is an unsigned development build. Work stays in memory and is cleared when the app closes; save your exported PDF before exiting.

## Develop

Use Node 22.12+ (Node 24 recommended) and npm.

```sh
npm ci
npm run dev
```

This launches a desktop window with hot reload. Files are processed on your device; there is no upload server.

```sh
npm test
npm run lint
npm run build
npm run test:desktop
npm run dist
```

`npm start` launches the existing production build. `npm run dist` builds the Windows portable executable. `npm run pack` creates the unpacked application directory. `npm run dev:web` retains an optional browser preview for UI development.

See [desktop development and packaging](docs/DESKTOP.md) for prerequisites, test scope, and limitations.

Print at **100% / Actual Size**. Print only the calibration page first and measure its square in both directions. The app cannot control printer-driver scaling. Starting margins are an editable estimate; home printers vary.

## Plan

- [Build options](docs/OPTIONS.md)
- [Phases and acceptance criteria](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Validation checklist](docs/VALIDATION.md)

## Structure

```text
src/App.tsx          Workspace, import, and preview
src/lib/layout.ts    Units, validation, and tile geometry
src/lib/pattern.ts   Demo pattern and supported PDF import
src/lib/export.ts    Printable vector PDF generation
src/lib/*.test.ts    Geometry and PDF regression checks
electron/           Desktop window, sandboxed preload, native file handling
scripts/            Desktop development launcher and integration smoke test
docs/                Options, roadmap, architecture, validation
```

The project is marked UNLICENSED; no redistribution license has been selected. Do not commit purchased patterns or personal measurements.
