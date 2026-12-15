# Seam & Scale

A desktop workspace for Windows and macOS for resizing sewing patterns, planning home printing, and eventually placing and inspecting machine embroidery. Built with Electron, React, and TypeScript.

## Download Seam & Scale

Open [GitHub Releases](https://github.com/maryorappr/stitchscale/releases) and choose the file for your computer under the release's **Assets**.

| Computer                          | Download                                 |
| --------------------------------- | ---------------------------------------- |
| Mac with Apple silicon (M-series) | `SeamAndScale-<version>-macOS-arm64.dmg` |
| Mac with an Intel processor       | `SeamAndScale-<version>-macOS-x64.dmg`   |
| Windows (64-bit)                  | `SeamAndScale-<version>-Windows-x64.exe` |

The Mac builds require macOS 13 Ventura or later. To check which download you need, choose **Apple menu → About This Mac** and look for **Chip** or **Processor**. Open the `.dmg`, drag Seam & Scale into **Applications**, and launch it from there. If macOS blocks a build that has not been notarized, follow [Apple's Open Anyway instructions](https://support.apple.com/en-us/102445) for a download you trust. On Windows, double-click the portable `.exe`.

## Status

**0.6.9** renames the app from StitchScale to Seam & Scale and adds Rename and Delete in Projects and a configurable library folder under **Edit → Preferences**. **0.6.6** placed **Print…** in the **Print** tab alongside the paper settings. You can also print from PDF Preview or press **Ctrl+P**. Choose **Original PDF**, **Letter** or **A4** in the Paper menu. The workspace keeps the pattern visible while you edit in Pattern, Size and Print tabs. Use **Edit → Preferences** or **Ctrl+,** to set defaults and screen colors on Windows. The first assembly map includes a 2-inch test square by default. [Read the Phase 1 walkthrough, limits and printer checks](docs/PHASE-1.md).

Pattern preparation desktop MVP. Source repository: [maryorappr/stitchscale](https://github.com/maryorappr/stitchscale). The application processes files locally; no hosted processing service is required.

Desktop features: standalone application window, native PDF Open/Save dialogs, File/Edit/View/Help menus, Ctrl+O to open, and Ctrl+Shift+S to export. Packaged builds run offline without Node, npm, a browser, or a development server.

Implemented: multipage PDF selection, joined-grid default, main-screen rows/columns, snapped page swaps or free movement, linked/unlinked width/height, mm/cm/in/ft units, live Letter/A4 preview, and small optional print guides. PDF export includes source-page labels, maps, and an optional calibration square (2-inch square by default; inch/centimeter presets and custom sizes). Ordinary PDFs retain vectors; encrypted PDFs that open without a password use high-resolution images. Preview and export share physical geometry.

Version 0.4.0 adds editable project files, undo/redo, automatic desktop recovery, named piece regions, PDF size-layer selection, and physical normalization of rotated/cropped/custom-unit pages. Ordinary supported PDFs retain vectors; normalized pages use high-resolution images. Scans/photos, garment grading, embroidery, and contour editing/individual piece scaling remain planned. Export has a combined 200-tile limit.

## Local build output

Build output: `release/0.6.9/SeamAndScale-0.6.9-Windows-x64.exe`. The unpacked app is `release/0.6.9/win-unpacked/Seam & Scale.exe`. Double-click to open; no installer is required. These are unsigned development builds. Use **Save project** to keep the editable arrangement in a self-contained `.stitchscale` file. The project file keeps the source PDF, selected pages, layout, scale and print settings together. Use **Save PDF** for a printable copy. Existing projects and preferences carry over under the old project extension and data folder.

Version 0.2.1 fixes the encrypted-document error encountered after selecting pages. Selected pages of these PDFs are rendered at up to 300 dpi while retaining exact physical dimensions, then assembled/scaled normally. Large enlargements can soften image-based lines. Documents requiring an opening password still need a copy that opens without one.

## Print at the original size

Select your template pages and leave the scale at 100%. Each selected page exports at its own size. The workspace grid is an arrangement aid. An empty grid cell takes no paper. The app adds no guides, sheet labels, assembly map or calibration page in this mode. The printable PDF may be a different size from the paper in your printer. Check the printer's edge clearance and print at Actual Size.

In **Print → Paper**, leave **Original PDF** selected to preserve the pages. Choose **Letter** or **A4** to print on home printer paper at 100% with margins, guides and an assembly map. You can switch back to **Original PDF** for untrimmed pages with no source overlap on the grid.

Resizing automatically uses your printer paper. Set the preferred paper under **Edit → Preferences → Print defaults**. When you return to 100%, Seam & Scale restores your original pages unless you explicitly chose printer paper at 100% or edited the joins. When an older project switches to whole reduced pages, check the preview again. Previous sheet exclusions for that grid are cleared because the page breaks have changed.

## Shrink a pattern

1. If the same strip of artwork appears on neighboring pages, use **Pattern → Check alignment & margins** before printing. Check the suggested grid and trim, then choose **Apply alignment**. A matching pair can join even if other pages are independent. Nothing is trimmed automatically by default.
2. Enter the percentage under **Size**. When reduced pages fit the printable area, Seam & Scale groups whole grid cells onto sheets. It keeps verified neighbors together when possible, even if this takes another sheet. Oversized, freely positioned or manually overlapped pages still use continuous tiling.
3. Under **Print**, toggle **Print dashed cut lines** and adjust **Guide darkness**. Cut the paper on the dashed page boundaries. Keep a matched pair together when there is no dashed boundary between the pages. These marks follow page edges. They do not trace individual pattern outlines.
4. Use **Preview PDF** at 300% or 400% to inspect fine lines. Print at Actual Size. Reducing the artwork to 20% also reduces a 10-point label to 2 points.

## Align a tiled pattern

1. Choose 2–24 matching template pages in a joined grid. In **Pattern → Check alignment & margins**, review the suggested positions and match scores. Select which adjustments to use, then click **Apply alignment**. Undo restores the preceding layout.
2. Compare the artwork where each pair meets. The detector compares repeated edge artwork, including registration marks. It cannot infer every publisher's layout. Use **Fine-tune a page** for small adjustments. A weak match or an incomplete grid needs manual review.
3. At 100%, trimmed pages that fit the paper automatically get one sheet per occupied grid cell. When scaled pages need more space, the workspace shows the sheet count at your chosen scale. A warning asks you to check placement if pages move off grid or share a cell. **Highlight pages** shows the sheets retained after blank checks and manual exclusions.
4. Preview the PDF and measure the calibration square after printing at Actual Size. For future imports, **Edit → Preferences** offers three independent options under **Automatic alignment** for matching edges, trimming and arranging pages. All three start off.

## Keep your arrangement

Click **Projects** to open the library. The first **Save project** asks for a name and creates its own folder under the app’s Projects folder. The library shows saved projects by last edit. **Open folder** reveals their location in File Explorer. **Rename…** changes a project’s folder name. **Delete…** moves the saved archive to the Recycle Bin or Trash, leaving other files in its folder. Changing the library folder in Preferences does not move the existing projects. Use **Browse project files…** to open a portable project from another location, then **Save current project here…** to add a copy to the library. **Save as…** continues to save portable copies to a location you choose.

- **Save project** (Ctrl+S) stores the PDF source, page positions, sizing/print settings, selected layers, sheet exclusions, and named regions. **Save as…** (Ctrl+Alt+S) makes another file.
- **Projects** (Ctrl+Shift+P) lists your saved projects. **Open project file…** (Ctrl+Shift+O) opens a portable file even if its original PDF has moved.
- **Undo** (Ctrl+Z) and **Redo** (Ctrl+Y or Ctrl+Shift+Z) cover document changes. History is limited to 100 edits and starts fresh after loading.
- Desktop recovery saves after a one-second pause and restores the last completed session on startup. The toolbar reports its status. Save an explicit project file for a portable copy; the most recent unsaved second can be lost in a crash.
- Closing with changes offers Save, Discard, or Cancel. Canceling Save keeps the app open.
- **Size → Resize individual piece** lets you trace a closed outline or add a rectangular region, including pieces that span pages. Apply the piece to include its resize in the full pattern PDF.

Format, validation, performance, and recovery details: [PROJECT-FORMAT.md](docs/PROJECT-FORMAT.md).

## Choose only the templates

1. Open a PDF. Multipage files show a thumbnail selector before import.
2. Click **From here to end** on the first template page, check individual pages, or enter a range such as `8-12, 15` and click **Select range**. Page numbers refer to positions in the original PDF, including instructions.
3. **One pattern joined in a grid** is the default. Use **Separate templates** for independent pages. Grid pages initially follow PDF order and need matching sizes.
4. Click **Use selected pages**. On the main screen, change **Columns/Rows** and click **Apply grid**. Drag pages to move them; **Snap to grid** swaps occupied cells, while turning it off allows fine movement. **Reset positions** restores the grid. Arrow keys move the focused page; Shift gives a larger step in free mode.
5. Save the printable PDF. It contains only selected artwork, plus assembly maps and an optional calibration square. Use **Choose pages / assembly** to revise the selection later.

Under **Size**, choose mm/cm/in/ft and click the width/height link button to enable independent sizing. Height is editable in either mode. Relinking restores the original proportions. All selected templates share the scale settings; object-level scaling is planned separately.

Under **Print**, choose small corners, small crosses, dashed edges, or **Off**. Mark sizes are 1/2/4 mm, displayed in your chosen unit. Sheet labels can be disabled separately. Thin preview paper boundaries and page-editing handles are screen-only; the PDF uses the selected guide/label settings.

Version 0.3.1 adds artwork to the assembly map and **Preview PDF**. The preview shows the actual generated PDF, including maps, calibration, and print tiles. Scroll continuously through pages, enlarge the view, remove individual pattern sheets, or restore excluded sheets, then use **Save this PDF** to save the exact previewed bytes. **Skip blank pattern sheets** checks artwork before adding guides/labels; calibration is retained, tile IDs stay stable, and skipped positions are marked on the map. Detection is conservative, so inspect the preview before removing faint details manually.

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
npm run test:encrypted
npm run test:print-preview
npm run test:project
npm run test:preferences
npm run test:alignment
npm run test:reduction
npm run dist
```

`npm start` launches the existing production build. `npm run dist` builds the Windows portable executable. Run `npm run dist:mac` on macOS to build both disk images. `npm run pack` creates the unpacked Windows application directory. `npm run dev:web` retains an optional browser preview for UI development.

See [desktop development and packaging](docs/DESKTOP.md) for prerequisites, test scope, and limitations.

Print at **100% / Actual Size**. Measure the square on the first assembly map in both directions. **Print → Use a separate page** moves the square to page two. The app cannot control printer-driver scaling. Starting margins are an editable estimate; home printers vary.

## Plan

- [Build options](docs/OPTIONS.md)
- [Phases and acceptance criteria](docs/ROADMAP.md)
- [Detailed future features](docs/FEATURE-PLAN.md)
- [Automated and physical test strategy](docs/TEST-STRATEGY.md)
- [GitHub checks and release policy](docs/RELEASING.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Validation checklist](docs/VALIDATION.md)

## Structure

```text
src/App.tsx          Workspace, import, and preview
src/lib/layout.ts    Units, validation, and tile geometry
src/lib/pattern.ts   Demo pattern and supported PDF import
src/lib/pages.ts     Page-range parsing, selection, and vector grid assembly
src/components/     Thumbnail page selector and assembly controls
src/lib/export.ts    Printable vector PDF generation
src/lib/*.test.ts    Geometry and PDF regression checks
electron/           Desktop window, sandboxed preload, native file handling
scripts/            Desktop development launcher and integration smoke test
docs/                Options, roadmap, architecture, validation
```

The project is marked UNLICENSED; no redistribution license has been selected. Do not commit purchased patterns or personal measurements.

Version 0.3.2 adds calibration-size presets/custom sizing and an optional calibration page, continuous scrollable PDF preview with larger viewing sizes, and grid validation that prevents applying dimensions with too few cells. Invalid grid drafts leave the existing arrangement intact.

Version 0.3.3 adds **Highlight page boundaries** above the live canvas: orange outlines and IDs identify printed sheets; dashed blue outlines identify original PDF pages. These overlays are screen-only. **Guide darkness** under Paper & Print adjusts alignment marks from 10% light gray to 100% black in both the canvas and exported PDF; choose Off to omit guides entirely.
