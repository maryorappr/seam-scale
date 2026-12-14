# Phase 1 · Scale a PDF sewing pattern for a home printer

**Status for 0.6.7 — Software workflow implemented. Physical print acceptance pending.**

The goal is to go from a PDF to a correctly sized paper pattern without manually reconstructing a print layout in Acrobat. StitchScale can select the artwork, assemble it, resize it, preview the sheets, and save a print-ready PDF. The remaining decision is whether the packaged app and the actual printer reproduce a known distance and a clean join on paper.

## A worked example

Suppose a pattern has 15 pages of instructions followed by three template pages. The finished pattern should be 75% larger.

1. In **Pattern**, open the PDF and choose **From here to end** on page 16. Check that only 16–18 are selected. If the PDF exposes size layers, keep the desired size and any shared markings.
2. Use **One pattern joined in a grid**. For an L-shaped layout start with two columns and two rows. Check the publisher's alignment marks, trim and repeated edges. Drag to swap pages, or turn off **Snap to grid** to make small adjustments. The fourth cell can stay empty. At 100%, an untouched grid exports only the selected pages at their original dimensions. Choose **Letter** or **A4** under **Print → Paper** to add printer margins and a calibration map without changing size. **Check alignment & margins** can suggest placement, repeated edge depth and trim for 2–24 matching pages. Review the suggested grid before applying it.
3. In **Size**, leave width and height linked and enter **175%**. A 100 mm reference line in the original artwork should now measure 175 mm. The project's target width includes blank space around pieces, so use a known scale factor when the measurement belongs to a specific piece.
4. In **Print**, choose the paper in the printer, its orientation, margins and overlap. Turn on **Highlight pages** to see where new sheets cross the original pages. At 100%, trimmed pages that fit the paper automatically use one sheet per occupied cell. At larger sizes, enable blank skipping to check each output sheet.
5. Open **Preview PDF**. Check the illustrated map, skipped positions, faint lines and any joins. Restore any needed sheet. Save from this window to keep exactly the PDF shown.
6. Print page one at **100% / Actual Size** with Fit and Shrink disabled. The app's 2-inch square must still be 2 inches, even at 175% pattern scale. A square already drawn by the pattern designer is part of the artwork and scales with it. A 2-inch original would now be 3.5 inches.
7. Print and assemble the remaining sheets only after checking the square. Save the editable project separately if the arrangement will be reused.

## What supports that workflow

| Area                  | What was added                                                                                                                                                                                        | What to watch for                                                                                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Import                | Local desktop file dialogs, thumbnails, page ranges, individual checkboxes, tail selection and size-layer visibility                                                                                  | Verify shared cut lines and registration marks remain visible when hiding layers.                                                                                                                                     |
| PDF compatibility     | Ordinary supported PDFs retain their vector artwork. Layered, rotated, cropped, custom-unit and supported encrypted documents use a bounded image conversion that preserves physical page dimensions. | An opening password is unsupported. Raster conversion is capped at 300 dpi, 6,000 pixels on the long side and 24 megapixels. Enlargements can soften lines.                                                           |
| Assembly              | Joined grid by default, editable rows and columns, uniform edge trim, source overlap, snapped swaps, free placement, keyboard movement and reset                                                      | Joined pages need matching dimensions. An invalid grid leaves the last arrangement intact. Source overlap removes duplicated artwork at joins. Print overlap repeats artwork on neighboring output sheets for taping. |
| Independent templates | Separate mode keeps unrelated pages independent, including mixed sizes. The arrows switch templates and disappear when only one is available.                                                         | All templates still use the same scale settings. The arrows do not move through print sheets.                                                                                                                         |
| Sizing                | Scale from 5% to 500%, enter target width or height, link proportions or stretch independently, and display mm, cm, inches or feet                                                                    | The dimensions describe the assembled canvas. Printed seam allowances and all embedded marks scale too. Unequal scaling changes shape. Garment grading requires different adjustments.                                |
| Screen layout         | Pattern, Size and Print tabs scroll beside a fitted canvas. Export actions remain available. Zoom and customizable solid and dashed highlights help distinguish printed sheets from source pages.     | Viewing zoom and highlight colors stay out of the exported PDF. After blank checking, the working canvas and PDF preview show the same retained sheets.                                                               |
| Home printing         | Letter or A4, portrait or landscape, adjustable margins and print overlap, optional corners, crosses, dashed edges, guide darkness, mark sizes and sheet labels                                       | Margins start at 10 mm and must be at least 5 mm. Check the actual printer's printable area. Print through a PDF viewer.                                                                                              |
| Paper savings         | One illustrated assembly map per retained template, optional blank detection before guides, manual removal and restoration in a scrollable preview                                                    | Skips retain sheet IDs. Check faint marks. Changing paper, arrangement or scale clears manual exclusions to avoid hiding different artwork.                                                                           |
| Calibration           | One actual-size square on the first retained map, even if earlier templates are entirely skipped. Choose 1, 2 or 3 inches, 5 or 10 cm, a custom side length, or disable it.                           | **Print → Use a separate page** places it on page two. This also gives a large map more space. Older projects retain their original dedicated-page behavior.                                                          |
| Continuity            | Save and reopen self-contained project files, Save As, recovery after a pause, close protection and 100 undo/redo steps                                                                               | Save a project before closing or sharing. The archive contains the original PDF, including unselected pages. The exported print PDF is a different file. Undo history starts fresh after reopening.                   |
| Preferences           | Choose default units, linked dimensions, paper, guides, calibration, blank handling, snapping, highlighting and colors under **Edit → Preferences**                                                   | Defaults apply to new PDFs. Existing projects preserve their settings unless explicitly updated. Applying units and print defaults to the current document is undoable and retains its scale.                         |
| Edit menu             | Undo and redo reflect available document history. Cut, copy, paste and Select All operate on text. **Named pattern pieces** is available here for existing users.                                     | Named rectangles record notes and original coordinates. They cannot trace, join or resize a piece separately. Replacing the page selection clears those regions in an undoable edit.                                  |

## How scale stays consistent

StitchScale calculates the layout in millimeters and converts to PDF points at 72 points per inch. In grid mode it assembles the original pages first and scales that combined canvas once. For continuous tiling the sheet step equals the printable width or height minus overlap. For each sheet, the exporter converts its coordinates back through the horizontal and vertical scale factors to select the correct original artwork. The live preview and PDF use the same layout.

For a reduced, snapped grid with no remaining source overlap, each page that fits inside the printer margins stays whole. The planner chooses row and column breaks that minimize split matches, then sheet count. A verified shared edge has no cut line while the matched pages are adjacent on one sheet. If they move apart or print on separate sheets, the cut lines return. Partial alignment can suggest a different number of columns in PDF order when every verified pair agrees and no pages have been moved. The user reviews the trim and arrangement unless automatic alignment is enabled. For older projects, sheet removals and restorations reset on grids that switch to this layout.

The preview renders extra pixels for fine detail within a 12-megapixel limit and offers zoom up to 400%. The PDF preserves vector artwork where available and requests smoothing for reduced images without resampling the stored data. The printer and PDF viewer still determine the appearance of very thin lines at small sizes.

The assembly map is a reduced illustration. The exporter reserves a separate area beside or below the illustration and chooses the arrangement that keeps the illustration largest. It draws the calibration square directly in physical PDF units. A 2-inch side is 144 PDF points regardless of print tile count or pattern scale. The PDF preview renders the actual generated bytes, and saving from it keeps those bytes.

Limits include a 25 MB input PDF, 1,000 source pages, 200 selected pages, 400 source grid cells, 200 printable pattern sheets across all templates and a 100 MB saved project. Real-world memory use can limit very large raster files earlier.

## Evidence and remaining checks

The 0.6.7 local suite includes **107 core tests, 10 native and release-policy tests and seven Electron workflows**. The Windows workflow runs the same groups before packaging. Native file and print dialogs are simulated in unattended tests. The print regression checks that the dialog receives exactly the previewed PDF, preserves sheet exclusions, and returns cleanly when canceled.

- The tests examine actual PDF page dimensions, clipping bounds, guide marks, square dimensions under unequal scaling, old-project compatibility and handling of skipped templates.
- The encrypted regression creates an 18-page fixture, selects 16–18 and checks exported pixels. This is a reproduction of the reported scenario using synthetic artwork. The original pattern file still needs a hands-on check.
- The reduction workflow selects five pages, joins one matching pair, checks sheet counts at 20%, 35% and 60%, toggles cut lines, inspects preview resolution and reopens the project.
- The alignment workflow first verifies that three untouched pages produce exactly three pages at the source dimensions, then checks a three-page L-shaped pattern, undo, manual nudging, three printed sheets plus an illustrated map, project reopening and opt-in import defaults.
- The desktop workflows exercise real pointer movement, undo and redo, layer visibility, reopening after moving the source, recovery, compact-window scrolling and settings persistence. The preferences workflow generates a reference print for both supported paper sizes.

### Physical acceptance run

Use either local file generated by `npm run test:preferences` under `release/`, **print-check-Letter.pdf** or **print-check-A4.pdf**. Each is a three-page export made by resizing a 160 × 80 mm frame to 125%.

1. Select the matching paper and print just page one at 100%. Measure both sides of the calibration square from line center to line center. Expect **50.8 × 50.8 mm**. If either side is off, check paper choice and driver scaling before using more sheets.
2. Print pages two and three at the same settings. Trim one overlapping margin and line up A1 and A2 using the 10 mm overlap and guides. The diagonal should cross the join without a step.
3. Measure the assembled frame. Expect **200 × 100 mm** with a 10 mm tick interval. The proposed starting tolerance is ±0.5 mm over a 100 mm span. Record actual measurements before agreeing on a final tolerance.
4. On a real pattern, choose **Print…** from the **Print** tab or PDF Preview, or press **Ctrl+P**. Use the Windows page range to print just the calibration page at Actual Size, then check its dimensions before printing the rest.
5. Try the packaged Windows executable with a real tiled pattern and a single large PDF. Check native dialogs, selected pages, layers, a known design measurement, preview versus paper, and project save/reopen.

| Record                                      | Result  |
| ------------------------------------------- | ------- |
| Printer, driver, paper, scale setting       | Pending |
| Square width and height                     | Pending |
| Frame width, height and diagonal continuity | Pending |
| Representative pattern and project reopen   | Pending |

**Recommendation.** Freeze the Phase 1 feature set while completing these checks. Fix any clipping, scale drift, lost settings or broken joins they uncover. No additional editor feature is required to evaluate the core workflow. Several planned Phase 2 conveniences have already shipped. Scan calibration, deskew, contour reconstruction, Cricut export, embroidery and drafting remain separate work in the [roadmap](ROADMAP.md).
