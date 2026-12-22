---
name: seam-integrate
description: Verify QA-approved Seam & Scale changes on a development branch and publish authorized branches or draft pull requests.
---

1. Fetch current GitHub refs. Verify a clean integration workspace, expected target, QA-approved SHA, and branch ancestry. Apply approved commits only when necessary. Have QA review content changes introduced by conflict resolution.
2. Run the relevant checks and verify the resulting tree against the reviewed scope. For runtime changes use format, lint, tests, build, and applicable desktop checks. Record the candidate SHA.
3. With authorization, push a scoped development branch and create or update a draft PR using the repository template. Read back the PR head SHA and check statuses. Record pending, failed, and passing checks separately. Owner approval gates merge and production publication.

Done when the candidate, PR head, review, CI status, and remaining gates are recorded and any different integrated content has independent review.
