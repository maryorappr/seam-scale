# Phase 2 development

Seam & Scale 0.6.10 includes the Phase 2 PDF tools and the Projects library. Use **Save project** to name a project in the library, then reopen it from **Projects** to check its saved arrangement, traced outlines, and piece scales.

| Order | Task                               | Status                | Acceptance                                                                                                                                                                                                  |
| ----- | ---------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Save an individual printed sheet   | Implemented           | Save the selected pattern sheet from PDF preview. Its paper size, artwork and guides match the preview. Cancellation leaves the preview open and the full PDF remains available.                            |
| 2     | Zoom the pattern canvas            | Implemented           | Use the Zoom slider from 50% to 300% of the fitted view. Fit resets the view to 100%. Zoom keeps the pattern and print dimensions.                                                                          |
| 3     | Resize from a known distance       | Implemented           | Pick two points on the pattern, enter their desired distance in the active unit, and see the resulting scale before applying it. Reject coincident points. Undo restores the previous scale.                |
| 4     | Match page marks and trace a piece | Implemented           | Select the same mark on two pages to align them. Trace one closed outline across the aligned pages and save its artwork as a separately scaled PDF. Project save and reopen preserve the outline and scale. |
| 5     | Import and calibrate scans         | Implemented           | Import PNG or JPEG. Pick two points with a known distance and set the page dimensions from that measurement. Save and reopen the image and its calibration with the project.                                |
| 6     | Straighten scans                   | Implemented           | Use a reference line to correct a tilted scan. Preview the rotation and resulting bounds, preserve physical size, and check the printed result against a ruler.                                             |
| 7     | Test the Windows workflow          | Printer check pending | The Windows regression covers large-format export, multi-page PDFs, keyboard point picking, failed imports, and reopening both scan types. Measure a Letter or A4 print and check the assembled join.       |

Phase 2 is ready when representative PDFs and calibrated scans can be sized, saved, reopened and printed to the agreed tolerance. See the [Pieces instructions](../README.md#edit-pattern-pieces) for automatic reconstruction and manual corrections. Editable curves and holes remain Phase 3 work.

## Importing and calibrating scans

- Use **Pattern → Open pattern** to open a PNG or JPEG.
- Select **Calibrate scan**, click both ends of a known distance and enter its real length. **Apply calibration** sets the scan's original dimensions. Keep pattern sizing at 100% to print that reference at its calibrated length.
- Select **Straighten scan** and click two points along a line that should be horizontal or vertical. Check the preview and dimensions, then choose **Apply straightening**. The rotation expands the bounds as needed to preserve the artwork.
- Use **Save project** to keep the image, calibration and straightening together.

## Printing from Seam & Scale

Choose **Print…** in the **Print** tab or in **Preview PDF**, or use **Ctrl+P**. Select matching paper and keep the printer at Actual Size (100%). In **Preview PDF**, select a pattern sheet and use **Save this sheet** for a one-page PDF or **Save full PDF** for all retained pages.

## Using the new canvas tools

- With a point tool open, tab to **Canvas point picker**. Move the crosshair with the arrows and press **Enter** to place a point. Use **Shift** for 10 mm steps or **Ctrl** for 0.1 mm steps in source coordinates. **Backspace** removes the last point and **Escape** closes the tool.
- Use the **Zoom** slider to adjust the canvas view. Click **Fit** to reset it.
- Choose **Pan** to drag the canvas or focus it and use the arrow keys. Middle-button dragging works while other canvas tools are active.
- In **Size → Resize by distance**, pick two points and enter the distance they should be apart. When axes are unlinked, both scales change by the same factor to preserve the current proportions. This changes the shared scale for all selected templates.
- In **Pattern → Align pages by marks**, click a printed mark on the page to keep fixed, then click its duplicate on the page to move. Confirm the page number and click **Move page**. The tool slides that entire page into alignment with the first mark, keeping its size and angle. **Check alignment & margins** can suggest layout and trim separately.
- Under **Join overlapping pages**, choose the aligned page pair and click **Join at overlap midpoint**. This cuts the repeated source overlap before resizing. For a piece spanning the join, trace a single outline across both pages and apply its piece scale once.
- **Trace piece** snaps picks to nearby PDF vector linework when available. Hold **Alt** to place a point freely.
- Open **Pieces** and review the detected outlines. To add a missing piece, choose **Trace piece** and click or drag around it on the canvas. Close the outline and change **Piece scale** to preview it on the main canvas. Click **Apply piece changes**, then drag the piece to move it and drag its circular arrow to rotate it. Hold **Shift** while rotating to snap to 15° increments, or enter an exact angle in **Rotation (°)** and press Enter. The full pattern PDF and saved project use the new position and angle.

## Printer acceptance

Run `node scripts/phase-2-print-fixtures.mjs` to generate the two test inputs under `release/phase-2-printer-checks/`. Choose Letter or A4 in the app and print at **Actual Size (100%)** in the printer dialog.

1. Open **scan-100-by-60-mm.png**. Calibrate the upper long edge to **100 mm**, using the line centers at the two corners. Straighten using the same edge, save the project and reopen it. Leave pattern scale at 100%. The printed frame should measure **100 × 60 mm** and its long edges should be horizontal.
2. Open **overlap-240-by-80-mm.pdf**. Select both pages in a 2-column, 1-row grid with **20 mm** source overlap. Choose **Join at overlap midpoint** for pages 1 and 2. Trace one outline just outside the entire frame, set **Piece scale** to **75%**, and choose **Apply piece changes**. Use **Save piece PDF** and print it. The printed frame should measure **180 × 60 mm**, with one continuous diagonal across the original source-page join.
3. Undo the piece scaling. With the full joined project at 100%, print and assemble the adjacent pattern sheets using the printer overlap guides. Check the **240 × 80 mm** frame and look for a step where the diagonal crosses either join.
4. Record the printer, driver, paper, scale setting, measurements and continuity. Use the proposed ±0.5 mm per 100 mm as a starting tolerance.
