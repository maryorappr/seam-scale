# Automated and physical validation strategy

## What runs now in GitHub Actions

Pull requests run the Windows checks workflow. Pushes/merges to main run the same reusable checks through the release workflow. Jobs install the locked dependencies on Node 24, check formatting/lint/types, run core/native/release-policy tests, build production assets, run both Electron integration tests, and package a Windows portable application. A successful build uploads the executable and SHA-256 checksum. Failure diagnostics contain only generated test screenshots.

Current checks cover:

- Paper geometry, overlaps, exact tile boundaries, clipping, and vector PDF dimensions.
- Page ranges, unsupported unselected instructions, mixed sizes, blank pages, and selected-artwork-only exports.
- Default joined grid, explicit rows/columns, empty cells, snapped swaps, free offsets, negative-position normalization, reset, and composed PDF size/content.
- Width/height unlinking, separate X/Y scale factors, unit conversion without geometry changes, and independent-height PDF clipping.
- Small corners/crosses, matching overlap marks, dashed guides, and absence of printed marks/text when disabled.
- Illustrated assembly map, conservative artwork-only blank detection, stable tile IDs when omitted, exact exported-PDF preview, individual sheet removal/restoration, and preview/save page-count agreement.
- Real Electron pointer dragging, keyboard nudging, row/column controls, page selector/navigation, native file IPC, save/cancel, units, and resized export.
- A genuinely encrypted 18-page fixture: select 16–18, assemble/export, preserve size/source IDs, inspect decoded template pixels, exclude instructions, and fail promptly on an opening password.
- Release policy: new versions only on main, no duplicate publication, prerelease classification, invalid versions refused. Failed checks cannot reach the release publishing job.

`vitest run src` discovers new feature tests under src automatically. Native/sidecar/UI tests must be added to the workflow when those implementations exist. Planned functionality below is not represented by fake passing tests or empty skips.

## Future feature gates

| Feature                  | Automated fixtures and invariants                                                                                                                                                    | Additional acceptance                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Editable project model   | Save/reopen exact geometry, schema migrations, stable IDs, undo/redo, missing-source recovery                                                                                        | Reopen representative real projects                                             |
| Fragment joining         | Known piece split across multiple pages; rotated/trimmed fragments; exact endpoint/curve continuity; reject mismatched anchors; no duplicate edges                                   | Review alignment and measure reference spans                                    |
| Tracing                  | Synthetic known contours with measured boundary error; holes; noise; text exclusion; manual correction round-trip                                                                    | Inspect representative scans and raster-fallback PDFs                           |
| Individual sizing        | Only selected/linked objects change; anchors/pivots; mirror/rotation; independent dimensions; labels/notches stay attached                                                           | Print/cut scaled examples                                                       |
| SVG/Cricut export        | Parse width/height/viewBox; mm/cm/in and 72/96-coordinate cases; bounds match manifest; closed paths/holes; no raster cut geometry; unsupported effects resolved; path-count profile | Import in named Design Space version; compare displayed sizes and measured cuts |
| Mat splitting            | No missing/duplicated cut geometry; every section fits usable field; numbered joins/tabs; correct reconstruction                                                                     | Assemble a cut paper template                                                   |
| Hoop fitting             | Actual usable rectangle/polygon; margins; rotation; geometric ceiling never exceeds field; unit round-trip                                                                           | Verify profiles against machine                                                 |
| Embroidery splitting     | Two eyes with jumps, real stitched bridges, multiple color passes and underlay; no missing/duplicated required stitches; preserved original-relative anchors                         | Sew components and confirm placement                                            |
| Stitch regeneration      | Density/spacing and length bounds; satin width rules; tie-offs/underlay; original-derived repeatability; supported-format command round-trip                                         | Compare physical sew-outs, including fabrics/stabilizers and detail limits      |
| Pattern/embroidery links | Shared transforms/anchors, unlinking, component placement, unsupported nonuniform transformations handled explicitly                                                                 | Align sewn embroidery with printed/cut pattern                                  |
| Shape editor             | Boolean topology, holes, curve continuity, stable edge IDs, seam walking, undo                                                                                                       | Construct and sew a verified sample set                                         |
| Seam allowances          | Known analytic offsets; variable edge widths; winding; concave corners; self-intersection cleanup; constant physical widths after resize                                             | Measure printed allowances and sewn corners                                     |
| Notches/darts            | Arc-length anchors and pairing; notch depth inside allowance; dart intake/depth; folded-seam truing; regenerated cut line                                                            | Fold/mark/sew physical examples                                                 |
| Visualizer               | Deterministic meshes, seam constraints, manifold topology, collision/convergence limits, 2D/3D correspondence                                                                        | Compare rough previews to known sewn objects                                    |

## Fixture policy

Generate synthetic PDFs/SVGs/embroidery data whenever possible. Redistribute real fixtures only with permission. Keep purchased patterns, personal measurements, account data, and machine-specific private files out of Git and public artifacts. Regressions should retain the smallest representative geometry/commands that reproduce a failure.

## Physical tests are release evidence, not pretend CI

GitHub Actions can validate numeric geometry, commands, previews, and packaged behavior. It cannot operate the user's printer/cutter/embroidery machine or guarantee a future Design Space version. Record application/machine/profile versions, material/stabilizer, settings, expected/measured sizes, and pass/fail observations in a validation report. Require those reports before labeling a new export/engine profile as physically verified.

Initial printing tolerance is proposed at ±0.5 mm over 100 mm, subject to printer capability. Join/tracing/cutting/embroidery tolerances must be selected for their actual use rather than copied indiscriminately from this value.

Project persistence is covered by format/archive/history/fragment tests, native atomic-save tests, and `scripts/project-smoke.cjs` in GitHub Actions. Desktop tests use isolated application/session data directories, removed by the launcher after Electron exits; fixtures never read or overwrite user recovery data. See PROJECT-FORMAT.md for test cases and limits.
