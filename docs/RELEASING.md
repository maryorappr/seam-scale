# Checks and automatic releases

## Normal procedure

1. Develop on a branch and open a pull request.
2. For a release-worthy change, bump package.json and package-lock.json using `npm version <version> --no-git-tag-version`.
3. The pull request runs Windows formatting/lint/unit/native tests, real Electron regressions, and portable packaging.
4. Merge to main. Main runs the same checks again for the exact merged commit.
5. If that package version has no existing release, the workflow creates `v<version>` at the tested commit and publishes the Windows executable with SHA256SUMS.txt and generated release notes.
6. If the version already has a release, checks still run but publication is skipped. Failures prevent publishing. Beta/RC versions are marked as prereleases.

This gives automatic releases after merges without generating a new release for every documentation-only commit. Direct pushes to main use the same checks/version gate. Do not create or move a conflicting version tag: an existing tag pointing at a different commit is rejected. Existing releases/assets are not overwritten.

## Workflows

- `checks.yml`: pull-request/manual checks and reusable Windows build.
- `release.yml`: main push/manual orchestration; publishing job depends on successful checks.

Actions are pinned to verified official commit hashes. Test/build jobs have read-only repository permissions. Only the publish job has contents write permission. Pull-request jobs do not receive release credentials. Artifacts are named for the exact commit; checksums are verified before upload to a release. Electron-builder publishing is disabled so only the release job publishes.

No additional repository secret is needed for same-repository GitHub releases; the workflow uses its scoped GITHUB_TOKEN. Repository/organization Actions policy must allow the configured jobs. If an account plan, policy, or disabled workflow blocks execution, resolve that explicitly rather than weakening tests or publishing manually around a failed check.

## Local commands

```sh
npm ci
npm run format:check
npm run lint
npm test
npm run test:desktop
npm run test:encrypted
npm run test:print-preview
npm run dist -- --publish never
```

The desktop regression briefly focuses its own synthetic test window for real mouse dragging, then closes it. OS file dialog choices are stubbed. Portable output is under release/<version>/; no installer, signing certificate, or auto-updater is configured yet. Releases must describe these as unsigned development builds until signing/distribution work is complete.

## Adding future features

Implement the feature's tests from [TEST-STRATEGY.md](TEST-STRATEGY.md), add any new engine/UI commands to the reusable checks, and record manual machine/profile evidence when needed. A roadmap entry alone is not a passing feature test. Publishing requires the implemented feature's actual gates to pass.
