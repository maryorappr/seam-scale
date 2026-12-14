# Phase 2 development

Phase 2 builds on the PDF import, sizing, printing and project workflows in 0.6.4. Phase 1 printer acceptance can proceed in parallel.

| Order | Task                             | Status      | Acceptance                                                                                                                                                                                                   |
| ----- | -------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Save an individual printed sheet | Implemented | Save the selected pattern sheet from PDF preview. Its paper size, artwork and guides match the preview. Cancellation leaves the preview open and the full PDF remains available.                             |
| 2     | Pan the pattern canvas           | Queued      | Pan at high zoom with a mouse and keyboard. Page drag still moves source pages when arranging a grid. Panning affects only the view.                                                                         |
| 3     | Resize from a known distance     | Queued      | Pick two points on the pattern, enter their desired distance in the active unit, and see the resulting scale before applying it. Reject coincident points. Undo restores the previous scale.                 |
| 4     | Import and calibrate scans       | Queued      | Import PNG or JPEG. Pick two points with a known distance and set the page dimensions from that measurement. Save and reopen the image and its calibration with the project.                                 |
| 5     | Straighten scans                 | Queued      | Use a reference line to correct a tilted scan. Preview the rotation and resulting bounds, preserve physical size, and check the printed result against a ruler.                                              |
| 6     | Test the full Windows workflow   | Queued      | Cover large PDFs, multi-page PDFs and scans. Check keyboard navigation, clear error messages, save and reopen, and physical printing on Letter or A4. Add regressions to the existing GitHub Actions checks. |

Start with the print and canvas tools, then reuse point selection for scan calibration. Phase 2 is ready when representative PDFs and calibrated scans can be sized, saved, reopened and printed to the agreed tolerance. Individual contour editing and resizing start in Phase 3. Cricut export follows in Phase 4.
