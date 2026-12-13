# Build options

Decision date: 2026-12-12. Working title: StitchScale; brand/domain availability has not been checked.

## A. Browser pattern-printing app — original alternative

Local-processing React/TypeScript app for measuring, scaling, previewing, and exporting tiled PDFs. Add embroidery viewing and placement after validating printing.

- Advantage: fastest path to the original printing problem; no account, server, or installer.
- Tradeoff: browser memory/file handling limits; printing still uses a viewer/print dialog.
- Scope: uniform scaling, not body-measurement garment grading.
- Estimate: 1–2 weeks for a narrow usable prototype, another 3–6 weeks for a practical pattern MVP.

## B. Desktop sewing and embroidery workspace — selected

Reuse the interface in an Electron desktop shell; add a local Python sidecar if embroidery processing warrants it. The Windows shell, native PDF dialogs, menus, and portable packaging are now implemented. Embroidery remains future work.

- Advantage: filesystem workflows, larger projects, integration with Python embroidery tools.
- Tradeoff: installers, signing, updates, sidecar management, more platform testing.
- Estimate: pattern MVP plus roughly 3–6 weeks of packaging/integration, before advanced embroidery.
- Choose when: real projects expose browser limits or local embroidery engines become central.

## C. Embroidery-first resizing tool

Prioritize stitch inspection, editable digitizing objects, and recalculation. Paper templates become a supporting feature.

- Advantage: directly investigates the current embroidery limitation.
- Tradeoff: highest uncertainty. Finished machine files do not necessarily retain source shapes or stitch-generation settings. Coordinate scaling alone does not preserve density.
- Estimate: 2–4 weeks for a narrow viewer, then months of engine research and physical sew-outs. Broad quality parity with established software cannot be promised.
- Choose when: stitch quality outweighs printing needs and representative files/equipment/testing time are available.

Estimates assume one experienced full-time developer and should be revised after real-file trials; they are not delivery commitments.

## Decision

The user selected B on 2026-12-12. Desktop is now the primary target. Retain the shared millimeter-based layout and optional web preview for development. Gate C behind measured sew-out results.

## Assumptions to validate

1. Immediate need is uniform scaling for craft patterns, templates, or appliqué. Garment grading is a separate scope.
2. Letter/A4 and PDF exports cover initial printing needs.
3. Machine model, actual stitchable hoop dimensions, file formats, resize amounts, fabrics/stabilizers, and Embrilliance failure examples remain unknown.
4. Local desktop processing is required; no account or cloud sync is needed. Initial packaging targets Windows x64, the current development machine.

## References

- [PDF.js](https://mozilla.github.io/pdf.js/) and [pdf-lib](https://pdf-lib.js.org/): preview and vector export foundations.
- [PDFStitcher](https://www.pdfstitcher.org/docs/overview): existing page assembly/layer workflows to compare.
- [Embrilliance resizing](https://www.embrilliance.com/Help/Platform%20Mac%201169/sizeandrotate.htm): recalculation already exists and has design-dependent limits.
- [pyembroidery](https://github.com/EmbroidePy/pyembroidery): candidate format I/O, not a complete regeneration engine.
- [Ink/Stitch import/export](https://inkstitch.org/docs/import-export/): machine files import as manual stitches.

Review dependency licenses before distributing additional engines or a desktop bundle.
