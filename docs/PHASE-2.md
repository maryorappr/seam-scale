# Phase 2 development

The Seam & Scale 0.6.10 beta includes the Phase 2 PDF tools and the Projects library. Use **Save project** to name a project in the library, then reopen it from **Projects** to check its saved arrangement, traced outlines, and piece scales.

| Order | Task                               | Status      | Acceptance                                                                                                                                                                                                   |
| ----- | ---------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Save an individual printed sheet   | Implemented | Save the selected pattern sheet from PDF preview. Its paper size, artwork and guides match the preview. Cancellation leaves the preview open and the full PDF remains available.                             |
| 2     | Zoom the pattern canvas            | Implemented | Use the Zoom slider from 50% to 300% of the fitted view. Fit resets the view to 100%. Zoom keeps the pattern and print dimensions.                                                                           |
| 3     | Resize from a known distance       | Implemented | Pick two points on the pattern, enter their desired distance in the active unit, and see the resulting scale before applying it. Reject coincident points. Undo restores the previous scale.                 |
| 4     | Match page marks and trace a piece | Implemented | Select the same mark on two pages to align them. Trace one closed outline across the aligned pages and save its artwork as a separately scaled PDF. Project save and reopen preserve the outline and scale.  |
| 5     | Import and calibrate scans         | Queued      | Import PNG or JPEG. Pick two points with a known distance and set the page dimensions from that measurement. Save and reopen the image and its calibration with the project.                                 |
| 6     | Straighten scans                   | Queued      | Use a reference line to correct a tilted scan. Preview the rotation and resulting bounds, preserve physical size, and check the printed result against a ruler.                                              |
| 7     | Test the full Windows workflow     | Queued      | Cover large PDFs, multi-page PDFs and scans. Check keyboard navigation, clear error messages, save and reopen, and physical printing on Letter or A4. Add regressions to the existing GitHub Actions checks. |

Start with the print and canvas tools, then reuse point selection for scan calibration. Phase 2 is ready when representative PDFs and calibrated scans can be sized, saved, reopened and printed to the agreed tolerance. Manual outlines and separate piece scaling are available now. Editable curves, holes, and automatic outline reconstruction remain Phase 3 work. Cricut export follows in Phase 4.

## Printing from Seam & Scale

Choose **Print…** in the **Print** tab or in **Preview PDF**, or use **Ctrl+P**. Select matching paper and keep the printer at Actual Size (100%). In **Preview PDF**, select a pattern sheet and use **Save this sheet** for a one-page PDF or **Save full PDF** for all retained pages.

## Using the new canvas tools

- Use the **Zoom** slider to adjust the canvas view. Click **Fit** to reset it.
- In **Size → Resize by distance**, pick two points and enter the distance they should be apart. When axes are unlinked, both scales change by the same factor to preserve the current proportions. This changes the shared scale for all selected templates.
- In **Pattern → Align pages by marks**, click a printed mark on the page to keep fixed, then click its duplicate on the page to move. Confirm the page number and click **Move page**. The tool slides that entire page into alignment with the first mark, keeping its size and angle. **Check alignment & margins** can suggest layout and trim separately.
- Open **Size → Resize individual piece**, choose **Trace piece**, and click around the piece on the canvas. Close the outline and change **Piece scale** to preview it on the main canvas. Click **Apply piece changes**, then drag the piece to move it and drag its circular arrow to rotate it. Hold **Shift** while rotating to snap to 15° increments, or enter an exact angle in **Rotation (°)** and press Enter. The full pattern PDF and saved project use the new position and angle.
