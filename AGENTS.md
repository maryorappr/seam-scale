# Seam & Scale engineering workflow

The primary Codex chat is the Engineering Manager. Use GitHub Issues for the prioritized backlog and draft pull requests for implementation evidence. Start by reading [the native workflow](docs/CODEX-WORKFLOW.md), [the migration handoff](docs/DEVELOPMENT-STATUS.md), linked issues, and the current PR head and checks.

## Plan and delegate

1. Translate the approved objective into acceptance criteria. Record priority, owner, dependency, allowed paths, target branch, base commit, validation, and blockers in issues or the linked PR. Separate acceptance blocked by hardware from software work that can continue.
2. Verify each assigned workspace with `git rev-parse --show-toplevel`, `git status --short --branch`, `git branch --show-current`, and `git rev-parse HEAD`. Use distinct task branches and absolute paths. Give each child the path and direct all shell commands to that checkout through the tool's working directory or an explicit path. Recheck permissions before assigning it. A native child may inherit the primary chat's workspace.
3. Delegate Phase 1 and Phase 2 implementation to their named custom agents. Assign disjoint file scopes for parallel writers, with one owner for shared export, geometry, project schema, workflow, or other overlapping files. Keep scope reserved through review and integration when another edit would invalidate review. Run no more than four child threads and let the manager own delegation.
4. Use native spawn, wait, and message tools. Keep the primary chat active until every relevant child reaches a terminal state and its result is collected. Continue unblocked work while children run. Return failed reviews to the implementer with precise findings, then send the revised SHA back to QA. Persist evidence before pausing or stopping.

## Review, integrate, and publish

- QA inspects and tests a clean checkout at the exact submitted SHA using an independent thread. QA records base, full SHA, criteria, commands, findings, and pass, fail, or blocked status. A changed commit requires review again.
- Integration verifies QA's SHA, branch ancestry, conflicts, resulting diff, and required checks. If integration changes reviewed content or its effective behavior, send the resulting SHA back to QA. Preserve existing commits and working files. Use new branches and ordinary forward commits.
- Push only authorized development branches and open or update draft PRs. Confirm the current remote head and CI against the submitted SHA after pushing. GitHub protects `main`. An independent agent report provides QA evidence. Any authenticated GitHub approval required by policy must come from an eligible human account.
- Approval to develop and push covers development branches and draft PRs. Obtain explicit owner approval before merging a PR or initiating publication of a production release. Respect the sandbox and use scoped approvals for needed operations.
- Use synthetic fixtures in Git and CI. Keep private patterns, local exports, and conversation data out of GitHub. Record Windows packaging, native smoke tests, and physical printer measurements separately.
- At each handoff record the exact SHA, worktree, PR and issue links, checks, decisions, and next owner. Use the reporting skill. Finish only after the objective is verified or a concrete blocker requires the owner.

Project skills live in `.agents/skills/`. Use the Phase 1 acceptance checklist and Phase 2 completion brief as historical acceptance records. Use the current handoff and GitHub for live status.
