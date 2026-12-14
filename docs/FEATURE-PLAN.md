# Product expansion plan

Requested 2026-12-13. These are planned capabilities, not features the current app already implements. The current release focuses on whole-page pattern assembly, dimensions, and printing. Each stage below has its own acceptance and test gates.

## Foundation: editable projects and real pattern pieces

Before object editing, introduce a versioned project format and undo/redo. Store original sources, physical units, source-page transforms, piece IDs, sewing edges, cut outlines, grainlines, labels, notches, seam allowances, embroidery attachments, and export profiles separately. Geometry uses millimeters; display units never change it. Preserve original assets and derive edits non-destructively. Save/reopen must retain the exact scene and scale. Include migrations and recovery tests before extending the schema.

Current page movement must not be mistaken for object movement: a page can contain several independent pieces, annotations, and fragments of a larger piece. Extract or trace actual piece geometry before offering object-level edits. The raster fallback used for encrypted PDFs contains images, so those sources require tracing or manual digitizing before becoming editable cutting paths.

## 1. Reconstruct pieces split across pages

### Workflow

1. Select source pages and arrange them using the existing grid/free-position workspace.
2. Enter a piece-editing mode; select the strokes or regions belonging to one piece while excluding text, rulers, grain arrows, and neighboring pieces.
3. Pick matching registration points on fragments. Two points propose translation and rotation; additional points can refine the alignment and report residual error. A distance mismatch must be shown rather than silently stretching a fragment.
4. Preview overlap with adjustable opacity, endpoint snapping, and seam continuation highlights. Offer trim/keep choices for duplicate overlap strokes.
5. Join fragments into a closed outline; distinguish joining a cut outline across paper boundaries from sewing two different fabric pieces together.
6. Validate gaps, duplicate segments, holes, winding, self-intersections, and curve continuity. Require an editable correction when a join is ambiguous.

### Implementation

- Vector PDF/SVG import: normalize transforms, clipping, rotations, and units into an editable path graph with provenance back to source pages.
- Image-based input: manual Bezier tracing first, then optional assisted contour tracing with a visible accuracy overlay. Keep images as references; never label a bitmap embedded in SVG as a cut-ready vector.
- Separate paths into semantic cut outlines, sewing lines, construction marks, and labels. PDF paths do not inherently identify a sewing pattern piece.
- Join endpoints and boolean-union genuine overlapping regions as separate operations. Do not indiscriminately weld all selected strokes.
- Store fragment-to-piece mappings and constraints so later changes remain reversible.

Exit: a known outline split across 2–4 pages can be reconstructed with no missing/duplicate segments, conserved reference dimensions, and user-reviewable join errors. Test both vector and traced-image sources, rotation, mixed units, and deliberately incorrect matches.

## 2. Scale individual objects

Select one or several reconstructed pieces, choose a pivot/anchor, and set a percentage or target dimensions. Support linked/unlinked dimensions, move/rotate/mirror, duplicate, grouping, and lock states. Other pieces retain their transforms unless explicitly linked.

Keep annotations attached by stable IDs and edge positions. For native pieces whose sewing line is known, offer constant physical seam allowance: scale the sewing line, then regenerate the allowance. Existing PDF outlines without semantic sewing lines cannot automatically keep their original allowance width. Show whether a piece represents a cut line or sewing line and make that choice editable.

Exit: resizing one piece changes only that piece and its explicitly linked attachments. Undo/save/reopen/export preserve dimensions, grainline direction, notch anchors, and hole topology. Independent width/height scaling is available, with its distortion visible.

## 3. Cricut-compatible SVG with verified physical size

### Export contract

- Export clean cut contours with explicit root width/height in physical units, a consistent viewBox, and baked transforms. Use the SVG standard 96 px/in conversion when pixels appear; keep the project geometry in millimeters.
- Tighten bounds to intended artwork; eliminate hidden outliers and leftover page-sized boxes that change apparent dimensions.
- Resolve clipping and unsupported effects into plain paths. Avoid gradients, pattern fills, linked raster images, and accidental double outlines. Preserve holes and closed contours.
- Provide cut-only output by default. Put pen/score/construction marks in a separate optional file or clearly named groups with instructions for assigning operations in Design Space. Cricut documents that SVG vectors import as cut lines; grouping alone does not assign a pen or score operation.
- Export one piece per SVG or a mat-sized arrangement. Record expected dimensions, units, piece IDs, and profile version in a companion manifest and size-bearing filenames.
- Offer a separate known-size calibration shape for checking the import. A bounding/registration shape in the cut file is opt-in and visibly marked, because it can otherwise be cut or inflate bounds.

### Preserve size in practice

Cricut's documentation says SVG retains its original size, but that is an external importer guarantee we cannot enforce across all versions and files. Acceptance must include importing into the user's Design Space version, comparing displayed width/height to the manifest, and measuring a test cut. Provide exact expected dimensions and a one-step sizing instruction if a version changes the import size. Never silently compensate by inventing a universal DPI multiplier.

Use the actual machine/material usable cutting area, not nominal mat dimensions. Flag oversize objects and excessive path complexity. Cricut currently documents errors for vector images over 5,000 paths; keep this as a versioned compatibility profile, not an eternal hard-coded rule. For large paper templates, optionally divide into numbered cutting sections with alignment tabs. Do not add paper assembly tabs to fabric cutting outlines automatically.

Exit: known rectangles, curves, mirrored pieces, holes, and inch/mm examples round-trip through exported SVG with the expected geometry. Manual Design Space import and measured cuts pass before claiming verified compatibility. CI can validate SVG geometry and rendering, but cannot certify an untested proprietary app or physical cutter.

Primary references checked 2026-12-13: [Cricut upload guide](https://help.cricut.com/hc/en-us/articles/360009556313-How-to-upload-images-into-Design-Space), [unsupported SVG items](https://help.cricut.com/hc/en-us/articles/360009553213-Image-uploads-unsupported-items), [mat/material sizing](https://help.cricut.com/hc/en-us/articles/360009504333-How-to-change-the-mat-or-material-size-in-Design-Space).

## 4. Embroidery linked to pattern scaling

### Import, placement, and hoop limits

Start with the user's machine format and preserve stitch sequence, jumps, trims, color changes, underlay associations, and available thread metadata. Attach a design to a pattern piece with an explicit position/rotation anchor and a link/unlink control. Keep original embroidery and regenerate each new size from it rather than repeatedly scaling already resized output.

Add machine profiles and custom **usable stitch fields** in mm/cm/in. Outer hoop dimensions are not necessarily the machine's stitchable area. Show an actual-size hoop overlay, design bounds, margins, and fit status. For a rectangular field and fixed rotation, the geometric uniform scale ceiling is the smaller of usable-width/design-width and usable-height/design-height. Account for reserved margins and optional 90° rotation. Irregular hoops require field-polygon containment, not just a rectangular bounding box.

Display two separate limits: **fits the hoop** and **supported by the stitch engine/design**. The largest geometric fit is not automatically a good sew-out. Nonuniform pattern scaling must either regenerate supported embroidery objects with the same transform or explain that the selected stitch-file workflow cannot safely perform that change.

### Stitch recalculation

Editable digitizing objects retain fill regions, satin columns, stitch angles, spacing, underlay, and compensation. Regenerate stitches after resizing; evaluate stitch length limits, density, satin width, tiny details, and sequencing. Finished machine files may not retain those objects. Treat their reconstruction as a separate research effort with manual correction, not a capability supplied merely by pyembroidery format I/O.

Evaluate existing engines, packaging, performance, and redistribution licenses before choosing an implementation. Support simple running stitches/fills first, then satin/underlay, then more demanding classes. Freestanding lace, tiny lettering, cross-stitch, and highly detailed designs have their own acceptance gates. Machine constraints and design intent can limit resizing even when density is recalculated.

### Split disconnected components, such as eyes

- Detect candidate components from geometry and actual stitch/travel commands. A jump between two eyes differs from a real stitched bridge. Color changes alone do not define independent objects.
- Group related fill, underlay, outlines, and color passes spatially; let the user refine the split when geometry/routing is ambiguous.
- Highlight which commands belong to each proposed component and show original-relative placement.
- Export separate components with correct start/end handling, trims/tie-offs, colors, and machine-compatible commands. Preserve relevant original order; do not blindly reorder stitches by color.
- Calculate hoop-fit limits per component. Two separate eye files may each be enlarged beyond the combined pair's fit limit, while retaining a shared scale and printable placement marks for reassembly on fabric.
- Distinguish splitting an already separate component from dividing connected embroidery across multiple hoopings. Connected multi-hoop embroidery needs its own alignment/sequencing workflow and is later work.

Exit: linked pattern/embroidery anchors retain physical placement through resize, component exports retain all required passes, hoop limits match the machine field, and actual sew-outs pass on representative fabrics/stabilizers. CI checks command/geometry invariants; stitch quality requires physical trials.

References: [pyembroidery format I/O](https://github.com/EmbroidePy/pyembroidery), [Ink/Stitch import/export](https://inkstitch.org/docs/import-export/), [Embrilliance resizing limits](https://www.embrilliance.com/Help/Platform%20Mac%201169/sizeandrotate.htm).

## 5. Create patterns from shapes

### Shape and edge editor

Add rectangles, circles/ellipses, polygons, and editable Bezier curves; move/rotate/mirror, boolean union/subtract/intersect, and join selected endpoints. Preserve sewing edges as editable paths rather than flattening every operation into one opaque shape. Add symmetry/fold lines, grainlines, labels, and pairable seam edges. Walk paired seam lengths and display mismatches/ease.

### Automatic seam allowance

Choose the canonical sewing line, a default allowance width, and optional per-edge widths. Offset curves outward, preserving holes, with configurable round/bevel/miter corners and a miter limit. Detect/correct self-intersections and tight concave regions. Regenerate after geometry edits and scaling. Native pattern allowance can remain a fixed physical width; imported cut-only paths need explicit sewing-line assignment or manual reconstruction first.

### Notches and darts are different tools

- **Notches:** small triangular or line marks that help align fabric edges. Anchor them by seam arc length, propagate paired notches, support single/double styles, and keep cut notches within the allowance so they do not cross the sewing line. Choose cut versus printed marking explicitly.
- **Darts:** folded wedges that introduce volume. A wizard selects the base seam, apex, intake/width, depth, and direction. Preview the folded result, true the seam across the closed dart, and regenerate allowance/markings. Do not represent a dart simply as a triangle removed from the cut outline.
- **Paper tabs:** optional glue/tape alignment tabs for tiled or Cricut-cut paper templates; separate from fabric seam allowance and notches.

Exit: native pieces can be constructed from shapes, modified reversibly, exported as scaled PDF/SVG, and sewn from a small verified sample set. Seam lengths, allowance widths, notch pairing, and closed-dart seam truing pass geometric tests and physical examples.

## 6. Rough assembled-product visualizer — research stage

First show a seam-connection diagram with paired edges, directions, missing joins, mismatched lengths, darts, and fold lines. Then prototype a low-resolution 3D mesh for pieces sewn along those edges. Retain correspondence between 2D pattern coordinates and 3D positions so selection/highlights remain understandable.

Start with simple plush shapes and simple woven fabric presets. Add approximate stretch/thickness/stuffing and gravity only as the solver supports them. Test seam constraints, topology, collision behavior, convergence, and deterministic fixtures. Present it as a rough construction preview; accurate fit/drape requires a much larger calibrated material/cloth simulation project.

Exit: a small set of known sewn objects has understandable, stable approximate previews without exploding meshes or false precision. This stage depends on native piece geometry and seam pairing, and is not required to ship the 2D editor.

## Delivery order

1. Finish current whole-page workspace and automated Windows releases.
2. Editable project persistence/undo and semantic piece model.
3. Fragment alignment/joining and individual-object sizing.
4. Cricut SVG profiles, import-size checks, and physical validation.
5. Embroidery viewing, hoop fields, anchors, and disconnected-component splitting; prototype regeneration in parallel, gated by sew-outs.
6. Native 2D shape drafting, seam allowances, notches, and darts.
7. Rough assembled visualization after seam semantics are reliable.

Each stage ships independently. See [test strategy](TEST-STRATEGY.md) for feature-specific gates and [release policy](RELEASING.md) for merge-to-main delivery.
