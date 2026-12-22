# Seam & Scale

Resize sewing patterns and print them on your home printer.

## Download and open

Get Seam & Scale from [GitHub Releases](https://github.com/maryorappr/seam-scale/releases/latest). Look under **Assets** for your download.

- **Windows (64-bit)**. Double-click the `Windows-x64.exe` download.
- **macOS 13 or later**. Choose `macOS-arm64.dmg` for an Apple silicon Mac or `macOS-x64.dmg` for an Intel Mac. Open the disk image and drag Seam & Scale into **Applications**. If macOS blocks the first launch, follow [Apple’s Open Anyway instructions](https://support.apple.com/en-us/102445).

## Resize and print a pattern

1. Open a pattern PDF. Select only its template pages, then choose **One pattern joined in a grid** for pages that fit together or **Separate templates** for independent pages.
2. For tiled PDFs, arrange the pages on the canvas. Use **Pattern → Check alignment & margins** to review suggested joins before applying them.
3. Open **Size** and set the scale or finished dimensions. To size the pattern from a printed measurement, choose **Resize by distance**, pick two points, and enter the distance they should be apart.
4. In **Print**, choose **Letter** or **A4** to lay the pattern out on home printer paper. At 100%, choose **Original PDF** to keep the original page sizes and breaks when available.
5. Open **Preview PDF** to inspect the layout. Print from the preview, save the full PDF, or select a pattern sheet and choose **Save this sheet**. In your printer dialog, choose **Actual Size (100%)**. Measure the calibration square if it appears in your printout.

### Choose a print layout

In **Print → Print layout**, choose how to use Letter or A4 paper. The choice is saved with the project.

- **Standard** keeps the existing page layout and tiling rules.
- **Reduce whitespace** arranges pieces closer together. Each piece that fits inside the margins stays on one sheet, turning 90° if needed. Larger pieces use the specified print overlap.
- **Optimize for fewer pages** compares portrait and landscape layouts. It tries different arrangements and splits only pieces too large for one sheet.

Both options preserve the requested scale and work on each template independently. Join tiled source pages before arranging pieces. The Print tab shows the arrangement. Use **Preview PDF** to check loose markings, touching outlines and scans with dark backgrounds. These can be read as separate marks or as a single large piece. Return to **Standard** to preserve every original position.

## Work from a scan

Open a PNG or JPEG. Choose **Calibrate scan**, pick two points whose real-world distance you know, enter that distance, and apply it. Use **Straighten scan** with two points on a line that should be horizontal or vertical.

## Edit pattern pieces

1. Select pages that belong together in a grid. Open **Pieces** to find closed outlines. Auto-join matches shared artwork across pages. Amber dots mark where outlines cross page joins. Use **Undo joins** to restore the original page positions. For a manual join, select **Join pages manually**, pick the same mark on both pages, then check **Preview overlay**. Adjust the second page's X and Y offsets in millimetres if needed. **Join and find pieces** applies that placement and updates the outlines. Use **Undo** or **Redo** for a single change. Changes to page positions may require resetting edited pieces. Undo restores the previous arrangement.
2. Click a piece or select it from the list. **Edit outline** lets you drag points, double-click an edge to insert a point, or right-click a point to remove it. Choose **Apply outline** to finish. For a missing piece, use **Trace piece** to click corners or hold and drag freehand. Use **Snap to outline** to follow curves between clicks. The dashed line previews the next segment. Turn it off for free placement or hold Alt to bypass snapping temporarily. Choose **Close outline** when you are done.
3. Enter **Piece scale** and choose **Apply piece changes**. Drag to reposition the piece or use its rotation handle. **Forget outline** keeps the source artwork. **Delete piece** removes that artwork too. Restore it under **Deleted pieces**.

The sidebar lists each piece with a shape preview and its current size. Select the same row again to collapse the editing controls. **Joined** identifies pieces that cross a page boundary. The editor uses original PDF paths when available, even for pages printed as images. Scans use ink contours. Review faint lines, overlapping pieces and uncertain matches manually.

## Export for Cricut

Open the arrow beside **Save PDF** and choose **Save SVG**. Review the detected outlines and joins at the displayed sizes. All outlined pieces start checked. Uncheck unwanted pieces, or clear **Select all** to pick a subset. Use **Back to Pieces** to fix shapes or move overlapping pieces apart. Calibrate scans before exporting.

Use **Check size with a 2 in square** to save a separate reference at the current pattern scale. At 150% with linked dimensions, this square should measure 3 by 3 inches (76.2 by 76.2 mm). Individual piece adjustments do not affect the reference.

**Confirm and save SVG** writes one file in millimetres. The cut shapes have no stroke around their edges. The default includes only cut outlines. Under **SVG layers** you can add dotted seams and markings. Assign those layers to Draw and attach them to the corresponding pieces in Design Space. Check the imported width and height against the preview before cutting, especially for designs larger than your material.

## Resize embroidery

Select a piece in **Pieces** and apply its scale before opening **Embroidery**. Choose **Follow selected piece scale** to use that percentage for the PES design. Uncheck it to adjust the embroidery separately. The PES file stays separate from the saved pattern project.

For designs with multiple passes, review the highlighted motif and adjust which passes belong together before exporting. A selected motif is centered on export. Check the listed offset if you need to reproduce its original placement.

Open **Embroidery** and choose a PES file. Enter your machine’s usable stitch field in millimetres to compare maximum scales at **Original (0°)** and **90° clockwise**. The geometric limits are percentages of the original design size. Use **Orientation** to turn the preview and the exported stitches. Enter a scale directly or choose **Fit to hoop** to apply the geometric limit and adjust it if the regenerated stitches extend past the field.

The dashed rectangle shows the usable field with the stitches centered. Check the fit status and design dimensions before choosing **Save PES copy**. Stitch regeneration is experimental. Review the inferred sections and test on scrap fabric before sewing your project.

## Save your work

Use **New project** at the top right to open a PDF, PNG, JPEG or saved project. Choose **Save project** to keep your source, arrangement and settings editable. Search or sort the library under **Projects**. Choose **Close project** to return to the library. Use **Save as...** for a portable copy.
