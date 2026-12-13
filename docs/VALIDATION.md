# Validation

## Automated

Check unit conversions, exact coverage boundaries, orientation, multi-tile overlap continuity, input rejection, exported PDF counts/dimensions/content, TypeScript build, and lint.

## Browser smoke test

- Change scale/target width; verify proportional height.
- Change paper/orientation/margins/overlap; compare counts/preview.
- Import supported PDF, export, reopen, inspect content.
- Try multipage, corrupt, rotated/cropped files and invalid/excessive layout values. Verify clear errors and retained original source.
- Resize window, navigate by keyboard, inspect accessible labels/status.
- Verify import/export require no upload service.

## Physical printing — pending user's printer

1. Print calibration page at 100% / Actual Size, disabling Fit/Shrink.
2. Measure the 50 mm square horizontally and vertically.
3. Print adjacent tiles, match overlap guides, and confirm crossing lines are continuous.
4. Assemble enough tiles to measure a known span across page boundaries.
5. Record printer/settings/paper, both directional errors, and assembly observations.

PDF checks do not certify printer-driver behavior. Embroidery quality requires physical sew-outs.
