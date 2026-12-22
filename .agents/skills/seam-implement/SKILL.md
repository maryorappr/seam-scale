---
name: seam-implement
description: Implement a scoped Seam & Scale development task in its assigned Windows Git worktree and prepare an exact-SHA QA handoff.
---

1. Verify repository root, branch, starting SHA, worktree status, and allowed files. Report any unexpected tracked edit before writing. Read the applicable Phase 1 or Phase 2 acceptance material.
2. Reproduce the failure or establish a baseline. Make a scoped change and add focused regression coverage when existing tests miss the case. Use synthetic inputs.
3. Run focused tests and applicable `npm run format:check`, `npm run lint`, `npm test`, `npm run build`, and production Electron smokes. Name any platform checks still pending. Inspect the committed diff against the agreed base.

Done when the scoped development commit, full SHA, affected paths, commands, results, and known gaps are available to independent QA.
