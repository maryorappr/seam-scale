# Checks and owner-approved releases

## Normal procedure

1. Develop on a branch and open a draft pull request. Record the independent QA verdict and the full reviewed commit in the PR.
2. For a release-worthy change, bump `package.json` and `package-lock.json` using `npm version <version> --no-git-tag-version`.
3. The pull request runs formatting, lint, unit tests, native tests, and portable packaging on Windows. Apple silicon and Intel runners exercise the desktop smoke test, build disk images, and check the packaged apps' architectures and signatures.
4. After owner-approved merge, an enabled main workflow runs checks and packages the exact main commit. Record Windows native and physical printer acceptance in the [Phase 1 checklist](PHASE-1-ACCEPTANCE-CHECKLIST.md) before release.
5. After the owner approves publication, select **Actions → Main checks and release → Run workflow**, branch **main**, and enable **Publish the verified desktop builds to GitHub Releases**. Confirm the intended version and SHA. If the workflow is disabled, the owner can enable it after the gated workflow is on main.
6. The manual run must pass its checks before publishing `v<version>` with the Windows executable, both macOS disk images, and `SHA256SUMS.txt`. An existing release is skipped. Beta and RC versions become prereleases. Keep conflicting tags intact and resolve the version issue before publication.

## Workflows

- `checks.yml` runs PR/manual checks and reusable Windows and macOS builds.
- `release.yml` checks main pushes and manual runs. Its publishing job requires an explicit publish input on an exact main dispatch and successful checks.

Actions are pinned to official commit hashes. Build jobs have read-only repository permissions. The publish job alone has contents write permission. Artifacts are named for the workflow SHA. The publish job uses the scoped `GITHUB_TOKEN` and verifies checksums before upload. Electron-builder runs with publishing disabled. If a repository policy or disabled workflow blocks execution, record the blocker and resolve it before publication.

## macOS signing and notarization

Without Apple credentials, the workflow builds ad hoc signed macOS disk images. Users may need [Apple's Open Anyway steps](https://support.apple.com/en-us/102445) on their first launch. To enable Developer ID signing and notarization on `main`, add these Actions secrets for an Apple Developer account.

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
