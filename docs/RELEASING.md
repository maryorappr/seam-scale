# Checks and automatic releases

## Normal procedure

1. Develop on a branch and open a pull request.
2. For a release-worthy change, bump package.json and package-lock.json using `npm version <version> --no-git-tag-version`.
3. The pull request runs formatting, lint, unit tests, native tests, and portable packaging on Windows. Apple silicon and Intel runners exercise the desktop smoke test, build disk images, and check the packaged apps' architectures and signatures.
4. Merge to main. Main runs the same checks again for the exact merged commit.
5. If that package version has no existing release, the workflow creates `v<version>` at the tested commit and publishes the Windows executable and both macOS disk images with `SHA256SUMS.txt` and release notes.
6. If the version already has a release, checks still run but publication is skipped. Failures prevent publishing. Beta/RC versions are marked as prereleases.

This gives automatic releases after merges without generating a new release for every documentation-only commit. Direct pushes to main use the same checks/version gate. Do not create or move a conflicting version tag: an existing tag pointing at a different commit is rejected. Existing releases/assets are not overwritten.

## Workflows

- `checks.yml`: pull-request/manual checks and reusable Windows and macOS builds.
- `release.yml`: main push/manual orchestration; publishing job depends on successful checks.

Actions are pinned to verified official commit hashes. Test/build jobs have read-only repository permissions. Only the publish job has contents write permission. Pull-request jobs do not receive release credentials. Artifacts are named for the exact commit; checksums are verified before upload to a release. Electron-builder publishing is disabled so only the release job publishes.

GitHub publishing uses the scoped `GITHUB_TOKEN`. Repository/organization Actions policy must allow the configured jobs. If an account plan, policy, or disabled workflow blocks execution, resolve that explicitly rather than weakening tests or publishing manually around a failed check.

## macOS signing and notarization

Without Apple credentials, the workflow publishes ad hoc signed macOS builds. Users may need [Apple's Open Anyway steps](https://support.apple.com/en-us/102445) on their first launch. To enable Developer ID signing and notarization on `main`, add these Actions secrets for an Apple Developer account.

| Secret                        | Value                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `MAC_CSC_LINK`                | Base64-encoded `.p12` containing the Developer ID Application certificate and private key |
| `MAC_CSC_KEY_PASSWORD`        | Password for the `.p12`                                                                   |
| `APPLE_ID`                    | Apple Account email address                                                               |
| `APPLE_APP_SPECIFIC_PASSWORD` | App-specific password for the Apple Account                                               |
| `APPLE_TEAM_ID`               | Apple Developer Team ID                                                                   |

When `MAC_CSC_LINK` is set, packaging requires both Developer ID signing and a stapled notarization ticket. Pull request builds use ad hoc signing.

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

Run `npm run dist:mac` on macOS for local ad hoc signed disk images. The desktop regression briefly focuses its own synthetic test window for real mouse dragging, then closes it. OS file dialog choices are stubbed. Packaged output is under `release/<version>/`.

## Adding future features

Implement the feature's tests from [TEST-STRATEGY.md](TEST-STRATEGY.md), add any new engine/UI commands to the reusable checks, and record manual machine/profile evidence when needed. A roadmap entry alone is not a passing feature test. Publishing requires the implemented feature's actual gates to pass.
