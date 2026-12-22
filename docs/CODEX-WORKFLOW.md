# Develop Seam & Scale with Codex

## Start and resume

1. Open the `seam-scale-native` project folder in Codex desktop. Review the project files and accept the project trust prompt. Start a **new Local chat** from `codex/native-workflow` until the setup PR lands. After merge, start from updated `main`.
2. Ask the chat to act as the Engineering Manager and read `AGENTS.md` and [the current handoff](DEVELOPMENT-STATUS.md). Verify that the chat can see `phase-1-engineer`, `phase-2-engineer`, `qa-engineer`, and `integration-engineer`. If the app exposes a subagents control, enable it for the new chat. Run a short assignment before handing over a long objective.
3. Type `/goal` followed by the approved outcome. See the example below. Use `/goal` to inspect the current goal, and `/goal pause` or `/goal resume` in that chat. If the slash command is unavailable in the app, use the signed-in Codex CLI from the same project root and enter the command in its interactive composer.
4. To resume in a new chat, open the same manager checkout and ask it to read the handoff, linked issues, current PR heads and CI, then inspect assigned worktrees for edits. Start a new goal using the remaining criteria. The old goal belongs to its original chat.

> /goal Prepare Phase 1 for release and finish existing Phase 2 work as defined by the acceptance checklist and completion brief. Preserve reviewed work, delegate implementation to the named specialists, obtain independent QA at each submitted SHA, and verify integration and required CI. Keep GitHub Issues and draft PRs current. Continue through all unblocked items. End when the checklist has recorded evidence, or the remaining items require a concrete owner decision or physical printer access. Owner approval is required to merge or publish a production release.

The checked project config uses the available primary-chat model for all four roles. Phase engineers use medium reasoning, while QA and Integration use high. The installed CLI supports the project-scoped files and has Goals enabled. Managed permission settings can take precedence over project defaults. The session uses workspace-write and on-request approval. Approve only the specific extra worktree or GitHub operation needed by the assignment. A child inherits the root session's permissions. QA's read-only tracked-file scope is an instruction within that session.

Goals use native thread continuation and session limits. Keep the Windows host available while running local checks. GitHub and the handoff retain progress across interruptions.

## Windows worktrees

Resolve these sibling directories under the parent directory of the manager checkout. Use `git worktree list --porcelain` and verify the exact path, branch or detached state, clean tracked state, and full SHA before every handoff.

| Role                 | Sibling directory               | Initial ref                                                                     |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------------- |
| Engineering Manager  | `seam-scale-native`             | `codex/native-workflow` from `origin/main`                                      |
| Phase 1 Engineer     | `seam-scale-native-phase-1`     | `codex/native-phase-1` from `origin/main`                                       |
| Phase 2 Engineer     | `seam-scale-native-phase-2`     | `codex/native-phase-2` from PR #7 at `f0090d62eaca36d2af7651c184be036e4ab275ab` |
| QA Engineer          | `seam-scale-native-qa`          | Detached at the exact revision assigned for QA                                  |
| Integration Engineer | `seam-scale-native-integration` | `codex/native-integration` from `origin/main`                                   |

Existing OpenHands checkouts point to container paths in Git metadata. Keep them available for recovery. The native clone has a local `recovery` remote for those commits. Keep GitHub `origin` as the development and PR remote. The historical Phase 1, Phase 2, format-fix, and dirty embroidery Windows checkouts also remain available. Their branches and checkout state differ from the task bases above.

The primary chat loads the custom roles from its current checkout. Git worktree isolation must be explicit in each native spawn. Pass the absolute path, task branch, base and review SHA when applicable, and path scope. Direct every command at that checkout. If the app offers Worktree mode, it creates or selects a chat working context. Inspect the resulting branch and give children their own assignments either way. For new tasks use `git worktree add -b <task-branch> <new-path> <verified-base>` when no suitable checkout exists. Use detached QA checkouts at the submitted SHA. Do not change a dirty or assigned checkout to move QA forward.

## GitHub and release gates

Track priorities and dependencies as GitHub Issues. Link scoped branch PRs to the issue and record reviewer verdict and exact SHA in the PR. Use the development and test gates in [AGENTS.md](../AGENTS.md) and [the release guide](RELEASING.md). Check native platform evidence against the checked-out candidate and distinguish a PR merge-ref CI artifact from a deployment artifact.

The existing `main` rules require a PR, resolved review threads, strict passing Windows and both macOS checks, and block branch deletion and force-push. The collaboration rule requires independent Codex QA on the current SHA. An eligible human must supply any required GitHub review. With a single repository collaborator there is no required approving review count enforced by GitHub today. The owner controls merges.

Use the PR artifacts or a local `npm run dist -- --publish never` build for Windows release acceptance. The production workflow was disabled in GitHub during migration. The owner can choose when to enable a gated workflow after it has been merged and reviewed. Treat a publish dispatch as a production release operation.

## OpenHands recovery and shutdown

The documented soft pause stops new automatic turns. The Windows scheduled task `SeamScaleOpenHands-Coordinator` is disabled. Keep the container, `openhands-data` volume, host project mount, five conversations, and all Git worktrees available while validating the replacement.

After accepting the native workflow, verify the legacy ledger has no active work, the Windows scheduled task remains disabled, and the recovery snapshot and Git bundles exist. Export a protected Docker volume backup separately if you need recovery across disk failure. Stop the retained container with `docker stop openhands`. Restart it with `docker start openhands` for recovery. Only re-enable the scheduled task and resume dispatch if there is an explicit decision to return to that workflow. Keep the native worktree assignments separate when recovering older work.
