# Phase 2 development

Phase 2 builds on the PDF import, sizing, printing and project workflows in 0.6.4. Phase 1 printer acceptance can proceed in parallel.

| Order | Task                               | Status      | Acceptance                                                                                                                                                                                                   |
| ----- | ---------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Save an individual printed sheet   | Implemented | Save the selected pattern sheet from PDF preview. Its paper size, artwork and guides match the preview. Cancellation leaves the preview open and the full PDF remains available.                             |
| 2     | Pan the pattern canvas             | Implemented | Pan at high zoom with a mouse and keyboard. Page drag still moves source pages when arranging a grid. Panning affects only the view.                                                                         |
| 3     | Resize from a known distance       | Implemented | Pick two points on the pattern, enter their desired distance in the active unit, and see the resulting scale before applying it. Reject coincident points. Undo restores the previous scale.                 |
| 4     | Match page marks and trace a piece | Implemented | Select the same mark on two pages to align them. Trace one closed outline across the aligned pages and save its artwork as a separately scaled PDF. Project save and reopen preserve the outline and scale.  |
| 5     | Import and calibrate scans         | Queued      | Import PNG or JPEG. Pick two points with a known distance and set the page dimensions from that measurement. Save and reopen the image and its calibration with the project.                                 |
| 6     | Straighten scans                   | Queued      | Use a reference line to correct a tilted scan. Preview the rotation and resulting bounds, preserve physical size, and check the printed result against a ruler.                                              |
| 7     | Test the full Windows workflow     | Queued      | Cover large PDFs, multi-page PDFs and scans. Check keyboard navigation, clear error messages, save and reopen, and physical printing on Letter or A4. Add regressions to the existing GitHub Actions checks. |

Start with the print and canvas tools, then reuse point selection for scan calibration. Phase 2 is ready when representative PDFs and calibrated scans can be sized, saved, reopened and printed to the agreed tolerance. Manual outlines and separate piece scaling are available now. Editable curves, holes, and automatic outline reconstruction remain Phase 3 work. Cricut export follows in Phase 4.

## Printing from StitchScale

Choose **Print…** in the workspace or in **Preview PDF**, or use **Ctrl+P**. The system dialog opens with the finished pattern, including the current sheet exclusions. Select matching paper and keep the printer at Actual Size (100%). Use the dialog’s page range to print only the calibration page or selected sheets. If an original PDF has mixed page sizes, check the output paper for each size.

## Using the new canvas tools

- **Pan** switches the canvas to drag-to-scroll mode. Use the arrow keys after focusing the canvas or use middle-button drag without switching tools.
- **Resize by distance** takes two points and a target measurement. When axes are unlinked, both scales change by the same factor to preserve the current proportions. The operation uses the project's shared scale, so it applies to every selected template.
- **Match page marks** moves the second page to put two copies of the same registration mark at one position. Use **Check alignment & margins** for automatic suggestions and to trim verified repeated edges when available. Check the join before tracing.
- Open **Edit → Named pattern pieces**, choose **Trace piece** above the canvas, and click around the piece. Close the outline, enter the **Piece scale**, then choose **Save piece PDF** for separate printing. **Apply piece** records the scale in the project. Curved edges can be outlined with more points. The PDF clips existing artwork to that polygon and preserves its original lines and text.
