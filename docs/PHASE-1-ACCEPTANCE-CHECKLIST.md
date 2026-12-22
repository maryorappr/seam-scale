# Phase 1 acceptance checklist and test record

Prepared 2026-12-22. This is a test plan, not a passing report.

## Candidate and scope

- Historical Phase 1 baseline: `de4b522a8c6c854279020c95545de55003d174d5` (0.6.9).
- Recommended current candidate for Phase 1 regression testing: `6c0a2725ae0a8be74d35315fb941bb776d9a88e2` on `codex/openhands-integration` (0.6.10 plus the SS-3 test). It also contains implemented Phase 2 functionality. Do not label this a Phase-1-only binary.
- Manager documentation checkout: `e0f3a120685fc31219b2f4aeb950fef3bf97b8d5`.
- SS-3 public draft source: `4d24c6d37802f3a6760f85cac425292565ad079f`, [PR #6](https://github.com/maryorappr/seam-scale/pull/6). Its host-published SHA differs from the local source and integration commits. Record which SHA any downloaded CI artifact actually contains.
- No Windows executable has been built or copied into this acceptance pack. Windows packaging and native checks require the host/CI path in the team runbook. A web build alone is not the desktop release.
- All cases below start NOT RUN. Existing historical unit-test passes do not check off this manual record.

## How to run

Use a copy of your pattern files and a dedicated test output folder. Do not overwrite the only copy of a project. Use synthetic fixtures for failure, corruption, size-limit and security tests. Those harness-only tests are for QA; the user need not manually construct hostile files. Use only authorized local documents; never upload purchased patterns into public diagnostics.

For each case, set `Status` to PASS, FAIL, BLOCKED or N/A and record the artifact/measurement or error. N/A needs a reason and approval if the case belongs to a claimed supported platform. P0 cases gate release acceptance. P1 usability failures require triage; inaccessible core actions or data loss elevate to P0. No open defect may be hidden by changing its planned priority. Cases not run remain open.

Suggested order: startup -> single-page import -> scaling -> preview/save -> projects -> physical calibration -> multipage assembly -> remaining negative/limit cases -> final repeat on the exact candidate. Stop printing after a wrong calibration measurement until paper/driver scaling is understood.

## Automated and native gate

On the supported Windows host/CI, from a clean checkout of the recorded candidate:

```text
npm ci
npm run format:check
npm run lint
npm test
npm run build
node scripts/electron.mjs scripts/desktop-smoke.cjs
node scripts/electron.mjs scripts/print-preview-smoke.cjs
node scripts/electron.mjs scripts/project-smoke.cjs
node scripts/electron.mjs scripts/preferences-smoke.cjs
node scripts/electron.mjs scripts/alignment-smoke.cjs
node scripts/electron.mjs scripts/reduction-smoke.cjs
node scripts/electron.mjs scripts/project-library-smoke.cjs
node scripts/electron.mjs scripts/canvas-tools-smoke.cjs
npm run dist -- --publish never
```

Run every applicable desktop workflow configured for that candidate, not just the npm script aliases. `project-library-smoke.cjs` and some canvas behavior are newer than 0.6.9. Keep encryption compatibility checking within the existing authorized supported-open-document workflow; opening-password access is outside this checklist. Do not attempt to defeat document protections.

Record command output and exit codes. Hash the completed executable. Run packaged-app checks separately: the smoke harness loads production assets but does not substitute for launching the packaged executable. CI dialog stubs do not establish real native dialog or physical printer correctness. Platform builds cannot be marked passing from this Linux Manager environment.

## Fixture set

Use: a single vector page with known 100 mm spans; a large sheet; a three-page L-grid; a sparse grid; instruction-plus-template PDF; independent mixed-size pages; a layer-enabled PDF; selected rotated/cropped/custom-unit pages; faint edge marks and blank tiles; valid current and legacy projects; synthetic damaged/limit fixtures; and two representative user-owned patterns. Keep expected source-page IDs, widths, heights and marks beside each fixture. Select legally usable fixtures and keep real private files out of Git.

## Cases

### 1. Package and startup

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-01-01 | P0 | Launch the packaged Windows x64 executable without Node or Vite running. | The application opens its bundled UI; no developer server is required. | NOT RUN |
| P1-01-02 | P0 | Check the displayed version, candidate SHA record, executable name and SHA-256 checksum. | All identify the same tested candidate; record any signature/SmartScreen notice. | NOT RUN |
| P1-01-03 | P0 | Launch from a folder whose name contains spaces and non-ASCII characters. | Startup and local file actions work without path errors. | NOT RUN |
| P1-01-04 | P0 | Launch while offline, then open and export a local pattern. | The core workflow works without network access. | NOT RUN |
| P1-01-05 | P0 | Close and relaunch the packaged application. | Preferences survive; valid recovery is offered/restored as documented. | NOT RUN |
| P1-01-06 | P0 | Start a second packaged instance while the first has an open document. | There are no competing recovery writers or duplicate destructive actions. | NOT RUN |
| P1-01-07 | P0 | Minimize, maximize and restore the application. | Canvas, sidebar, dialogs and export actions remain usable. | NOT RUN |
| P1-01-08 | P0 | Repeat the core workflow under a normal non-administrator Windows account. | Reading user-selected files and writing a permitted destination work. | NOT RUN |

### 2. PDF open and selection

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-02-01 | P0 | Open a single-page vector PDF with a measured reference frame. | Artwork and original physical dimensions are correct. | NOT RUN |
| P1-02-02 | P0 | Open a tiled PDF with instruction pages followed by template pages. | Thumbnails appear and original page numbers are retained. | NOT RUN |
| P1-02-03 | P0 | Select pages with a range, individual checkboxes and From here to end. | Only the requested source pages enter the workspace. | NOT RUN |
| P1-02-04 | P0 | Select a sparse set such as pages 2, 5 and 8. | Selected pages remain in the intended order with original page identities. | NOT RUN |
| P1-02-05 | P0 | Cancel native Open and cancel the page selector after choosing a PDF. | The previous document, settings and unsaved edits remain intact. | NOT RUN |
| P1-02-06 | P0 | Deselect all pages and try to continue. | Empty selection cannot replace the existing document. | NOT RUN |
| P1-02-07 | P0 | Use a PDF with rotated/cropped instruction pages that are not selected. | Unselected instruction geometry does not block supported template pages. | NOT RUN |
| P1-02-08 | P0 | Import selected rotated, cropped and custom-unit template pages. | Normalized output preserves physical size and visible artwork. | NOT RUN |
| P1-02-09 | P0 | Open a layer-enabled PDF, hide one size and retain shared marks. | Thumbnail, canvas and exported PDF use the same visibility choices. | NOT RUN |
| P1-02-10 | P0 | Import independent templates of different physical sizes. | Separate mode preserves each size; joined mode gives a clear incompatibility message. | NOT RUN |
| P1-02-11 | P0 | Open a malformed, truncated, empty or incorrectly renamed PDF. | An actionable error appears and the prior workspace survives. | NOT RUN |
| P1-02-12 | P0 | Try supported limits and just-over-limit PDF size, source-page count and selection count. | 25 MB, 1000 source-page and 200 selected-page limits are enforced without hanging. | NOT RUN |

### 3. Page assembly and alignment

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-03-01 | P0 | Join three marked template pages in a two-by-two L-shaped grid. | The empty cell stays empty; artwork positions and dimensions are correct. | NOT RUN |
| P1-03-02 | P0 | Change grid rows and columns while keeping sufficient capacity. | Order and geometry update consistently; no selected page disappears. | NOT RUN |
| P1-03-03 | P0 | Try zero, negative, fractional, excessive and insufficient grid dimensions. | Invalid drafts are rejected and the last valid arrangement remains. | NOT RUN |
| P1-03-04 | P0 | Drag with Snap to grid enabled onto an occupied cell. | Pages swap predictably without duplication or loss. | NOT RUN |
| P1-03-05 | P0 | Disable snapping and move a page freely; use keyboard nudges. | Offsets are preserved and exported placement matches the canvas. | NOT RUN |
| P1-03-06 | P0 | Move a page left/up beyond the original origin. | Canvas normalization preserves relative placement and all artwork. | NOT RUN |
| P1-03-07 | P0 | Reset page arrangement, undo it and redo it. | Each operation restores the expected placement and dimensions. | NOT RUN |
| P1-03-08 | P0 | Apply uniform trim and source overlap to marked adjacent pages. | Repeated source artwork is removed once; relevant marks remain. | NOT RUN |
| P1-03-09 | P0 | Run Check alignment & margins on matching pages and review before applying. | Suggestions do not silently move pages before confirmation. | NOT RUN |
| P1-03-10 | P0 | Run alignment on unrelated, faint or partially matching pages. | Ambiguous results are explicit and manual arrangement remains available. | NOT RUN |
| P1-03-11 | P0 | Reduce a snapped joined pattern to 20%, 35% and 60%. | Whole source pages are retained when they fit; verified joins and sheet counts remain correct. | NOT RUN |
| P1-03-12 | P0 | Move verified neighboring pages apart or onto separate print sheets. | Necessary cut guides return; no false continuous join remains. | NOT RUN |
| P1-03-13 | P0 | Save and reopen a free-positioned and trimmed sparse grid. | Placement, trim, overlap and dimensions survive exactly. | NOT RUN |

### 4. Scale, dimensions and units

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-04-01 | P0 | Scale a known 100 mm line to 175%. | Exported artwork measures 175 mm; assembled-grid scale is applied once. | NOT RUN |
| P1-04-02 | P0 | Check 100% import before any re-tiling or alignment changes. | Original selected sheet dimensions and page count are retained where original-paper mode applies. | NOT RUN |
| P1-04-03 | P0 | Set target width, then target height with proportions linked. | The other dimension updates consistently without cumulative drift. | NOT RUN |
| P1-04-04 | P0 | Unlink axes and apply different horizontal and vertical scales. | Canvas, PDF clipping and exported dimensions match both independent scales. | NOT RUN |
| P1-04-05 | P0 | Switch mm, cm, inches and feet repeatedly. | Only displayed units change; stored geometry and export size remain constant. | NOT RUN |
| P1-04-06 | P0 | Try exact 5% and 500% endpoints. | Supported boundary values work without rounding outside the allowed range. | NOT RUN |
| P1-04-07 | P0 | Try blank, zero, negative, nonnumeric, non-finite and out-of-range scale/size entries. | No invalid export is produced; errors are clear and valid state can be recovered. | NOT RUN |
| P1-04-08 | P0 | Scale down and back to the original target dimensions. | The original source remains unchanged and dimensions return within numeric tolerance. | NOT RUN |
| P1-04-09 | P0 | Change view zoom and highlight colors at a fixed pattern scale. | Physical dimensions, output page count and PDF artwork do not change. | NOT RUN |
| P1-04-10 | P0 | Switch between independent templates after changing the shared scale. | All templates use the documented shared scale while retaining their own original sizes. | NOT RUN |
| P1-04-11 | P0 | Compare printed source marks with the app calibration square at unequal scales. | Source marks scale with artwork; the app calibration square stays physically square. | NOT RUN |

### 5. Paper, tiling and coverage

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-05-01 | P0 | Select Letter portrait, Letter landscape, A4 portrait and A4 landscape. | PDF page dimensions and preview orientation match the selected paper. | NOT RUN |
| P1-05-02 | P0 | Change the default 10 mm margin and test the minimum 5 mm margin. | Printable spans and artwork clipping agree with the chosen margin. | NOT RUN |
| P1-05-03 | P0 | Try margins below 5 mm or margins that consume the paper. | Invalid settings are rejected without losing the previous valid layout. | NOT RUN |
| P1-05-04 | P0 | Set zero and positive print overlap and inspect adjacent marked tiles. | Repeated artwork spans match the requested overlap exactly. | NOT RUN |
| P1-05-05 | P0 | Try negative overlap or overlap at/above the printable span. | Invalid sheet steps are rejected; no runaway page count occurs. | NOT RUN |
| P1-05-06 | P0 | Use a frame exactly at a tile boundary, just below it and just above it. | No spurious extra row/column appears at the exact boundary. | NOT RUN |
| P1-05-07 | P0 | Enlarge a sparse grid with blank cells. | Coverage and tile identities correctly distinguish artwork from empty canvas. | NOT RUN |
| P1-05-08 | P0 | Combine several independent templates. | The combined pattern-sheet limit is enforced across all templates. | NOT RUN |
| P1-05-09 | P0 | Try a layout that would exceed 200 printable pattern sheets. | The user receives a bounded-limit error before large allocations. | NOT RUN |
| P1-05-10 | P0 | Compare original-paper output with explicit Letter/A4 re-tiling. | Paper choice changes sheet layout without changing pattern dimensions. | NOT RUN |
| P1-05-11 | P0 | Inspect every outer edge and a diagonal crossing horizontal and vertical joins. | No artwork bleeds into margins or is clipped at a valid coverage boundary. | NOT RUN |

### 6. Guides, labels and maps

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-06-01 | P0 | Export with corners, crosses, dashed edges and guides off. | Each mode matches preview and has no unintended residual marks. | NOT RUN |
| P1-06-02 | P0 | Change guide darkness and mark size. | Physical guide sizes remain independent of pattern scale. | NOT RUN |
| P1-06-03 | P0 | Disable labels and inspect PDF text/content. | Generated sheet labels are absent; source artwork is unaffected. | NOT RUN |
| P1-06-04 | P0 | Export an illustrated assembly map for each retained template. | The map contains the actual pattern and correct numbered sheet positions. | NOT RUN |
| P1-06-05 | P0 | Exclude some tiles and inspect map numbering. | Stable tile IDs remain; skipped positions are identifiable. | NOT RUN |
| P1-06-06 | P0 | Export a large map with calibration on the map and on a separate page. | Map, instructions and square do not overlap or become clipped. | NOT RUN |
| P1-06-07 | P0 | Toggle renderer-only page boundaries and paper highlights. | Editing overlays and preference colors do not leak into exported output. | NOT RUN |
| P1-06-08 | P0 | Print two neighboring sheets with a verified reduced-page join. | Shared-edge cut lines follow actual adjacency and output sheet membership. | NOT RUN |

### 7. Blank sheets and exclusions

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-07-01 | P0 | Run blank detection on clearly blank and clearly marked tiles. | Blank artwork-only tiles can be skipped; marked tiles remain. | NOT RUN |
| P1-07-02 | P0 | Place a faint line or isolated dark pixel near each tile edge. | Conservative detection retains faint or tiny visible artwork. | NOT RUN |
| P1-07-03 | P0 | Run blank detection with guides and labels enabled. | Generated guides/labels do not make blank source artwork appear nonblank. | NOT RUN |
| P1-07-04 | P0 | Manually remove a sheet and restore it from PDF preview. | Canvas, map, retained count and exported PDF agree. | NOT RUN |
| P1-07-05 | P0 | Exclude every sheet of an earlier independent template. | The first remaining template receives calibration as documented. | NOT RUN |
| P1-07-06 | P0 | Exclude all pattern sheets. | A clear valid state or actionable error occurs; no misleading empty export is silently saved. | NOT RUN |
| P1-07-07 | P0 | Change scale, paper or arrangement after excluding sheets. | Stale exclusions are cleared when their physical meaning changes. | NOT RUN |
| P1-07-08 | P0 | Save and reopen a project with manual exclusions and restorations. | Applicable sheet overrides survive; documented legacy-layout resets remain explicit. | NOT RUN |
| P1-07-09 | P0 | Cancel or fail blank checking while a valid layout is open. | Busy state clears and the prior valid layout remains usable. | NOT RUN |

### 8. Actual-size calibration

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-08-01 | P0 | Export the default 2-inch square with 50%, 100% and 175% pattern scale. | Every square is 50.8 by 50.8 mm, equivalent to 144 by 144 PDF points. | NOT RUN |
| P1-08-02 | P0 | Choose 1, 2 and 3 inches; 5 and 10 cm; then a custom side length. | Labels and numeric PDF geometry match the selected physical side. | NOT RUN |
| P1-08-03 | P0 | Turn calibration off. | No calibration square or unexpected dedicated calibration sheet is produced. | NOT RUN |
| P1-08-04 | P0 | Enable Use a separate page. | One dedicated calibration sheet appears at the documented position. | NOT RUN |
| P1-08-05 | P0 | Open an older project lacking the separateCalibration option. | Its previous dedicated-sheet behavior is preserved. | NOT RUN |
| P1-08-06 | P0 | Set a custom square too large to fit below its instructions. | Validation rejects the layout before export. | NOT RUN |
| P1-08-07 | P0 | Exclude the first template or its first sheets. | Calibration appears once on the first retained map or its following dedicated page. | NOT RUN |
| P1-08-08 | P0 | Apply unequal X/Y artwork scaling. | The generated calibration remains an actual-size square. | NOT RUN |

### 9. PDF preview and save

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-09-01 | P0 | Open Preview PDF without saving. | The generated PDF is displayed; no save dialog or file write occurs. | NOT RUN |
| P1-09-02 | P0 | Scroll a multi-page preview and zoom to fine detail. | Nearby pages render correctly; offscreen canvases are released. | NOT RUN |
| P1-09-03 | P0 | Inspect reduced vector lines at high preview zoom. | Preview detail is usable within its canvas memory cap; output remains vector where supported. | NOT RUN |
| P1-09-04 | P0 | Save the full PDF from the preview. | The saved bytes are exactly those displayed for that preview snapshot. | NOT RUN |
| P1-09-05 | P0 | Cancel the preview Save dialog, then save again. | Preview and all inclusion choices remain intact. | NOT RUN |
| P1-09-06 | P0 | Change preview sheet inclusion, then save. | Cached PDF and saved output agree with the new inclusion choices. | NOT RUN |
| P1-09-07 | P0 | Open the saved PDF in an independent PDF viewer. | Page sizes, retained page count, artwork, guides and labels match the app. | NOT RUN |
| P1-09-08 | P0 | Save to a permitted folder with a Unicode filename. | Native save succeeds with the intended extension and complete PDF. | NOT RUN |
| P1-09-09 | P0 | Try a read-only destination or simulated full/unavailable disk. | Write failure is reported; an existing destination is not silently corrupted. | NOT RUN |
| P1-09-10 | P0 | Attempt repeated export/save actions while busy. | Actions are serialized or disabled; no mixed document snapshot is saved. | NOT RUN |

### 10. Native printing

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-10-01 | P0 | Print from the Print tab, PDF Preview and Ctrl+P. | Each route opens the native Windows print flow with the intended PDF. | NOT RUN |
| P1-10-02 | P0 | Remove a sheet before printing. | The print job contains the exact retained preview PDF, including exclusions. | NOT RUN |
| P1-10-03 | P0 | Cancel native printing and print again. | The workspace and preview remain usable; busy state clears. | NOT RUN |
| P1-10-04 | P0 | Choose matching Letter/A4 paper and Actual Size at 100%. | Printer settings do not silently introduce Fit/Shrink into accepted results. | NOT RUN |
| P1-10-05 | P0 | Print only the calibration page using the native page range. | The selected page is printed without reordering or changing pattern content. | NOT RUN |
| P1-10-06 | P0 | Use no installed printer or an unavailable printer. | The error is actionable and no document settings are lost. | NOT RUN |
| P1-10-07 | P0 | Try the packaged app on the actual target Windows/driver combination. | Dialogs work outside the development harness and the same output can be printed. | NOT RUN |

### 11. Project save, open and library

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-11-01 | P0 | Save a new editable project, close and reopen it. | Source, selections, layout, scale, layers, exclusions and notes are restored. | NOT RUN |
| P1-11-02 | P0 | Move or rename the original PDF before reopening the project. | The self-contained archive still opens without the external source. | NOT RUN |
| P1-11-03 | P0 | Save again, then use Save As to a new destination. | Save reuses its destination; Save As changes destination only after success. | NOT RUN |
| P1-11-04 | P0 | Cancel Save and Save As. | Unsaved state and the previous destination remain correct. | NOT RUN |
| P1-11-05 | P0 | Open a corrupt/truncated archive or one with an unknown version. | An actionable error appears and the open project/destination survive. | NOT RUN |
| P1-11-06 | P0 | Open fixtures with missing assets, invalid hashes, unsafe entry paths or invalid dimensions. | Validation rejects them without writing extracted entries to disk. | NOT RUN |
| P1-11-07 | P0 | Try archive, expanded-content, manifest and prepared-page limits. | Documented resource limits are enforced with a bounded failure. | NOT RUN |
| P1-11-08 | P0 | Reopen a supported legacy project identifier/extension. | Migration preserves geometry; new saves use the current format and extension. | NOT RUN |
| P1-11-09 | P0 | Create two similar project names and reopen each. | Library actions identify the intended project without overwriting another. | NOT RUN |
| P1-11-10 | P0 | Rename a library project, reopen it and remove only that project. | List and on-disk actions agree; unrelated project files remain intact. | NOT RUN |
| P1-11-11 | P0 | Choose a different library folder and restart. | Folder preference and project listing remain consistent. | NOT RUN |
| P1-11-12 | P0 | Cancel folder selection or choose an inaccessible library folder. | The previous library remains available with a clear error if needed. | NOT RUN |
| P1-11-13 | P0 | Check the saved archive with private source artwork. | Document that the original PDF including unselected pages is embedded; share only with permission. | NOT RUN |

### 12. Undo, recovery and close protection

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-12-01 | P0 | Undo and redo scale, assembly, units, print settings and named-region edits. | Each atomic edit restores a coherent document and layout. | NOT RUN |
| P1-12-02 | P0 | Type repeatedly in one dimension field, leave it and undo. | Grouped edits coalesce as documented without swallowing unrelated changes. | NOT RUN |
| P1-12-03 | P0 | Undo, then make a different edit. | Redo history is cleared. | NOT RUN |
| P1-12-04 | P0 | Make more than 100 edits with sizeable source assets. | History is bounded and retained assets are shared rather than deep-copied per edit. | NOT RUN |
| P1-12-05 | P0 | Save/reopen a project, then inspect Undo. | The reopened project starts fresh history as documented. | NOT RUN |
| P1-12-06 | P0 | Edit, wait longer than the recovery debounce, then reload/restart. | The last complete valid recovery snapshot restores the expected document. | NOT RUN |
| P1-12-07 | P0 | Make rapid edits while recovery is writing. | Obsolete writes do not overwrite a newer completed snapshot. | NOT RUN |
| P1-12-08 | P0 | Test corrupt recovery or a recovery-write failure in an isolated test profile. | Failure is reported without destroying a valid explicitly saved project. | NOT RUN |
| P1-12-09 | P0 | Close a dirty project and choose Cancel, Discard and Save in separate runs. | Cancel stays open; Discard clears recovery; successful Save permits close. | NOT RUN |
| P1-12-10 | P0 | Cancel or fail the Save invoked from close protection. | The window remains open and the document stays dirty. | NOT RUN |
| P1-12-11 | P0 | Try closing while a modal or document operation is active. | Close is safely blocked until the operation is resolved. | NOT RUN |
| P1-12-12 | P0 | Discard after rapid edits, then restart. | Queued recovery cannot resurrect a discarded document. | NOT RUN |
| P1-12-13 | P0 | Import a different PDF after saving a project. | The old Save destination is cleared so the previous project is not overwritten. | NOT RUN |

### 13. Preferences and usable UI

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-13-01 | P1 | Open Edit > Preferences; change values and cancel. | No preference changes are persisted. | NOT RUN |
| P1-13-02 | P1 | Save preferences and restart. | Valid default units, printing, snapping and display choices survive. | NOT RUN |
| P1-13-03 | P1 | Apply units/print defaults explicitly to an existing project. | Its scale stays unchanged and the apply action can be undone. | NOT RUN |
| P1-13-04 | P1 | Open a new PDF after saving defaults. | New-document defaults apply; saved projects retain their own settings. | NOT RUN |
| P1-13-05 | P1 | Switch Pattern, Size and Print tabs with an unfinished grid draft. | Tabs retain drafts and active controls remain accessible. | NOT RUN |
| P1-13-06 | P1 | Test a compact window and 125%, 150% and 200% Windows display scaling. | Labels, controls, dialogs and export actions remain reachable by scrolling. | NOT RUN |
| P1-13-07 | P1 | Navigate by keyboard through tabs, inputs, selectors and dialogs. | Focus is visible, labels are meaningful and modal focus can be exited safely. | NOT RUN |
| P1-13-08 | P1 | Use Undo/Redo menu items and shortcuts when available/unavailable. | Enabled states agree with history; text editing retains standard shortcuts. | NOT RUN |
| P1-13-09 | P1 | Trigger an invalid setting and then correct it. | The error identifies the problem and the user can resume without reloading. | NOT RUN |
| P1-13-10 | P1 | Check source-template navigation with one and multiple templates. | Arrows reflect template count and do not pretend to navigate print sheets. | NOT RUN |

### 14. Limits, stability and desktop boundary

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-14-01 | P0 | Open representative large vector and raster-normalized PDFs within supported limits. | No freeze, runaway canvas allocation or unexplained loss of artwork occurs; record timing and memory. | NOT RUN |
| P1-14-02 | P0 | Repeat open, cancel, replace, preview and close operations in one session. | Workers/canvas allocations do not accumulate indefinitely; no stale source is exported. | NOT RUN |
| P1-14-03 | P0 | Exercise source and output byte limits through native IPC in the smoke harness. | Oversized/invalid payloads are rejected without writing unintended files. | NOT RUN |
| P1-14-04 | P0 | Exercise wrong-frame, wrong-origin and generic-path IPC attempts in the harness. | Only the trusted application window and explicit bounded bridge operations are accepted. | NOT RUN |
| P1-14-05 | P0 | Verify renderer sandbox, context isolation, disabled Node integration and blocked navigation. | The packaged renderer retains its documented desktop security boundary. | NOT RUN |
| P1-14-06 | P0 | Open malformed inputs while watching safe diagnostics. | Errors contain useful context without source content or secrets in public logs. | NOT RUN |
| P1-14-07 | P0 | Inspect test artifacts before sharing. | Only synthetic/licensed fixtures and safe diagnostic images are included. | NOT RUN |
| P1-14-08 | P0 | Run the same candidate through independent QA and Integration. | Exact source SHA, tests, candidate SHA and any platform limitations are recorded. | NOT RUN |

### 15. Physical printer sign-off

| ID | Priority | Action | Expected result | Status |
| --- | --- | --- | --- | --- |
| P1-15-01 | P0 | Record executable checksum, candidate SHA, Windows version, printer model and driver. | The physical result is traceable to one exact build and environment. | NOT RUN |
| P1-15-02 | P0 | Generate Letter and A4 print-check fixtures from the preferences smoke workflow on Windows. | Each reference export contains a 160 by 80 mm frame scaled to 125%, producing 200 by 100 mm. | NOT RUN |
| P1-15-03 | P0 | Print calibration page at Actual Size; disable Fit/Shrink. | Measure both directions of the 50.8 mm square from line center to line center. | NOT RUN |
| P1-15-04 | P0 | Print the adjacent frame sheets with 10 mm overlap and assemble them. | A1/A2 guides and diagonal meet continuously without a step or duplicated segment. | NOT RUN |
| P1-15-05 | P0 | Measure horizontal and vertical reference spans and tick spacing. | Frame is 200 by 100 mm with 10 mm ticks; record actual errors, not only pass/fail. | NOT RUN |
| P1-15-06 | P0 | Repeat at 100%, 125%, 175% and one useful reduction. | Artwork scaling agrees with expected dimensions; the app square is unchanged. | NOT RUN |
| P1-15-07 | P0 | Test at least one user-owned tiled pattern and one large single-page pattern. | Selection, layer visibility, sizing, paper joins and project reopening work on real examples. | NOT RUN |
| P1-15-08 | P0 | Repeat on each paper size/printer combination claimed as supported. | Unsupported or untested combinations are listed explicitly; do not claim them from numeric PDF tests. | NOT RUN |
| P1-15-09 | P0 | Agree the physical tolerance before signing off. | Use proposed +/-0.5 mm over a 100 mm reference only if accepted; record square and long-span criteria separately. | NOT RUN |
| P1-15-10 | P0 | Retest every scale, clipping, missing-artwork or broken-join failure after a fix. | The exact final candidate has passing evidence and no unresolved release blocker. | NOT RUN |

## Measurement record

| Build SHA/checksum | Paper/orientation | Printer/driver | Viewer and scaling | Expected width/height (mm) | Actual width/height (mm) | Join continuity | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pending | Pending | Pending | Actual Size, 100%; Fit/Shrink off | Square: 50.8 / 50.8 | Pending | N/A | NOT RUN |
| Pending | Pending | Pending | Same settings | Frame: 200 / 100 | Pending | Pending | NOT RUN |
| Pending | Pending | Pending | Same settings | 100 mm reference in both axes | Pending | Pending | NOT RUN |

## Defect report template

Case ID; build version and full SHA; executable checksum; Windows/printer/driver; fixture identifier (no private file attachment unless authorized); exact steps; expected/actual result; safe screenshot or measured values; whether reproducible after restart; data-loss/scale/clipping impact; severity; owner; fix SHA; retest result. Avoid changing paper, scaling and fixture at the same time while reproducing a fault.

## Completion decision

Phase 1 can be marked accepted for the recorded platform only when the exact packaged candidate passes the applicable automated/native gates and P0 scenarios, the user records passing physical calibration and assembly measurements against an agreed tolerance, representative patterns save/reopen correctly, and all remaining defects have an explicit disposition. QA records an independent verdict and Integration records its candidate SHA. The human records approval. Passing synthetic tests or shipping a ZIP of this checklist does not establish physical acceptance.

## Sources

- [Phase 1 workflow and calibration](PHASE-1.md)
- [Desktop and physical validation](VALIDATION.md)
- [Test strategy and fixture privacy](TEST-STRATEGY.md)
- [Architecture and resource limits](ARCHITECTURE.md)
- [Project format, recovery and compatibility](PROJECT-FORMAT.md)
- Team operational policy: `/projects/seam-scale-team/README.md` and `OPERATIONS.md`; these are newer than some repository release documentation.
