---
name: seam-phase-1-release
description: Prepare a Seam & Scale Phase 1 release candidate and verify scaling, printing, packaging, and manual acceptance.
---

1. Choose a current candidate with the manager and record its SHA. Use `docs/PHASE-1-ACCEPTANCE-CHECKLIST.md` and `docs/RELEASING.md`. Review whether the candidate includes Phase 2.
2. Run the Windows desktop checks and build a portable candidate with `npm run dist -- --publish never`. Record artifact hash and test the packaged application. Use CI for both macOS architectures.
3. Have the host operator run native dialogs and physical printer cases at Actual Size. Record paper, printer, agreed tolerance, calibration span, and measured dimensions. Leave pending cases open.

Done when P0 cases have evidence, QA verifies the exact candidate, and any unresolved case or pending owner decision is recorded.
