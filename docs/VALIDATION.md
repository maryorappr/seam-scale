# Validation

## Automated

Check unit conversions, exact coverage boundaries, orientation, multi-tile overlap continuity, input rejection, exported PDF counts/dimensions/content, TypeScript build, and lint.

## Desktop integration smoke test

`npm run test:desktop` builds production assets and launches a real Electron window. It verifies sandbox/preload settings, imports a generated PDF through the native bridge, renders it using the actual PDF.js worker, exports/saves through IPC, inspects the saved PDF dimensions/page count, checks cancellation preserves the source, and rejects invalid save payloads. Native dialog choices are stubbed so the test is unattended; manual OS-dialog interaction is still pending.

The multipage fixture contains a rotated instruction page followed by two templates. The test renders all thumbnails, selects the template tail, navigates between templates, verifies range selection and cancellation, exports independent templates and a joined grid, and checks decoded saved-PDF content contains both templates and no instruction content. Core tests also cover sparse ranges, mixed sizes, unsupported selected geometry, blank pages, and trimmed/overlapped grid dimensions.

## Manual desktop checks

`npm run test:encrypted` generates a genuinely AES-encrypted 18-page PDF that reproduces pdf-lib's encrypted-document error. In a real Electron renderer it selects pages 16–18, joins two columns with 10 mm source overlap, exports, and inspects decoded image pixels, 300 dpi raster sizes, physical dimensions, and original source-page labels. Colored markers establish that all three templates survive and the instruction pages are excluded. A separate opening-password fixture verifies prompt failure and retention of the previous workspace. Native file dialog choices are stubbed.

- Change scale/target width; verify proportional height.
- Change paper/orientation/margins/overlap; compare counts/preview.
- Import supported PDF, export, reopen, inspect content.
- Try multipage, corrupt, rotated/cropped files and invalid/excessive layout values. Verify clear errors and retained original source.
- Resize window, navigate by keyboard, inspect accessible labels/status.
- Verify import/export require no upload service.
- Use File > Open / Export, Ctrl+O / Ctrl+Shift+S, native cancellation, and overwrite confirmation.
- Launch the packaged executable without a Vite server or Node installed.

## Physical printing — pending user's printer

See the [Phase 1 acceptance run](PHASE-1.md#physical-acceptance-run) for reproducible Letter and A4 reference prints.

1. Print the first assembly map (page two for dedicated calibration) at 100% / Actual Size, disabling Fit/Shrink.
2. Measure the selected square horizontally and vertically (default 2 inches / 50.8 mm). Try another preset or custom size and confirm its label matches the measured size.
3. Print adjacent tiles, match overlap guides, and confirm crossing lines are continuous.
4. Assemble enough tiles to measure a known span across page boundaries.
5. Record printer/settings/paper, both directional errors, and assembly observations.

PDF checks do not certify printer-driver behavior. Embroidery quality requires physical sew-outs.
