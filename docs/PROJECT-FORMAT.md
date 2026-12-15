# Editable projects — format version 1

Seam & Scale saves `.seamproject` files. They are ZIP archives containing `project.json` and content-addressed PDF assets under `assets/<sha256>.pdf`. The original source is embedded, so moving or deleting the original PDF does not break a saved project. Keep project files private when the source pattern is private.

## Document boundary

The manifest identifies `format: "seam-and-scale"` and `version: 1`. The package version and document format version are independent. A reader rejects unknown format versions with a compatible-version message; future changes must add explicit migrations before accepting older schemas. Earlier project archives remain readable, and new saves use the current format identifier and extension.

Saved data includes source name/content, original page selection, assembly recipe (columns/rows/trim/source overlap/free offsets), retained prepared pages, scaling/unit/print/guide/calibration settings, layer visibility, manual sheet exclusions/restorations, and named piece regions/notes. Prepared pages preserve the exact selected layer result and expensive raster normalization. Joined PDF content, preview images, PDF workers, modal state, file paths/capability tokens, and undo history are excluded. Previews are regenerated on load. The active preview tab, view zoom, highlight toggle, and page-editing toggles are view state and are not saved.

Assets are deduplicated by SHA-256. For joined patterns, the archive retains individual page assets and the placement recipe rather than another full joined PDF. Importing a project validates its manifest, asset hashes, PDF page dimensions, grid geometry, piece bounds, and printable layout before replacing the workspace. No archive entry is extracted to the filesystem. Unexpected paths, malformed/truncated archives, future versions, missing/damaged assets, oversized entries, and invalid measurements are rejected. Limits: 100 MB archive, 300 MB expanded entries, 2 MB manifest, 200 prepared source-page parts, and existing 200-print-tile/1,000-source-page limits.

## Preferences and compatibility in 0.5.0

The optional version 1 setting `separateCalibration` defaults to false for new documents. When an older archive lacks the setting, the reader supplies true so its dedicated calibration sheet stays in place. The existing `includeCalibration` switch still controls whether a square appears at all.

Local defaults and screen colors are stored in `preferences.json` in the desktop user-data directory. A new PDF starts at 100% and receives the chosen defaults. Loading a project or a recovery copy restores its own settings. Importing a different PDF clears the previous save destination.

## History and performance

The document is an immutable value separate from UI dialogs and workers. Atomic edits replace this value; the last 100 edits use structurally shared snapshots, retaining asset byte identity rather than deep-copying PDFs. Consecutive edits to one field within 800 ms coalesce; leaving the field or invoking undo/redo ends the group. Grid placements and their assembly settings commit together. New edits after undo clear redo. Loading a project starts a fresh history; undo history is intentionally not portable project data. Original source workers remain alive while referenced by current/history documents, and are released when no longer retained.

Dragging uses transient SVG movement until pointer release. Committed grid edits calculate geometry without writing a PDF. Export and artwork-only blank checks call `materializePattern`; a weak cache reuses the composed PDF for an unchanged pattern object, including when undo returns to it. Ordinary PDF assets retain vectors. Layered, cropped, rotated, custom-unit, and encrypted sources use the existing bounded high-resolution image normalization path; this preserves physical dimensions and selected visibility but can soften extreme enlargements.

## Save and recovery

Desktop Save writes a same-directory temporary file, flushes and closes it, then renames it over the destination. A failed write preserves the previous destination. The main process owns destinations and exposes opaque file IDs; renderer code cannot supply arbitrary paths. Save reuses the current destination; Save As asks for a new one. Canceled/failed saves leave the document dirty, and failed loads leave the current document and file ID intact.

Document changes schedule a recovery archive after one second of inactivity in Electron's application-data directory. Writes are serialized; obsolete snapshots are skipped before writing. The last complete recovery archive is restored on startup. Invalid draft measurements may prevent recovery until corrected; the toolbar reports recovery failures. Recovery is a convenience copy, not a replacement for explicit project files or backups. A crash before the first recovery write completes can lose the latest changes. Recovery restores an untitled project and asks for a destination on the next explicit Save.

Closing with unsaved changes offers Save/Discard/Cancel. A canceled or failed Save keeps the window open. Busy operations/modal workflows block closing. Discard waits for queued recovery writes and removes the recovery copy; later writes are blocked while closing. Packaged applications use a single-instance lock to prevent competing recovery writers. The browser development fallback offers project downloads/uploads and in-session history, but automatic recovery and native close protection are desktop features.

## Named pattern pieces

Version 1 pieces have stable IDs, names, notes, a pattern reference, and a rectangular region in original, unscaled assembled-pattern millimeters. `pieceFragments` derives clipped prepared-source-page regions and positions within the piece, including pieces crossing page boundaries. This is metadata above page assembly; it does not infer sewing contours, perform independent scaling, or add seam allowances. Regions remain at their coordinates when pages move. Grid edits that would put existing regions outside the new canvas are rejected. Replacing/reselecting source pages clears old regions as one undoable document edit.

## Branch and validation policy

The project format and history work landed through PRs #2 and #3. See [RELEASING.md](RELEASING.md) for the branch, check and release workflow.

Core tests cover round trips, damage/version/path/measurement rejection, deduplication, bounded history and redo invalidation, lazy composition and cache identity, and cross-page fragments. Native tests exercise atomic replacement and failed-write preservation. The project desktop regression covers save/open without the original source, grid undo/redo, grouped edits, Save destination reuse, restored layer selection and pixels, named pieces, canceled Save/Save As, corrupt-load preservation, recovery after renderer reload, close cancellation/success, and rotation/crop/custom-unit dimensions. Dialog choices are stubbed; physical printing remains a manual acceptance gate.
