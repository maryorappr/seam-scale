---
name: seam-qa
description: Independently review and test a submitted Seam & Scale commit against acceptance criteria and regression risks.
---

1. Use a separate clean QA checkout at the exact submitted SHA. Confirm the base and SHA before inspecting the diff. Keep tracked files and refs read-only during review.
2. Check changed paths, correctness, usability, data loss, export dimensions, persistence, defensive security, and missed edge cases as applicable. Re-run focused checks. Use existing synthetic fixtures.
3. Report severity, file and line, impact, and reproduction for each finding. Return pass, fail, or blocked with test and platform evidence. Send findings to the manager for implementation and review the replacement SHA.

Done when the manager has an independent verdict tied to the tested SHA and can account for each acceptance criterion.
