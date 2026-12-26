# How work gets done here

This is the working process for Thimble & Thorn. Agents and people both follow it.

## Who does what

- The orchestrator plans, assigns and reviews work. It doesn't write feature code.
- Pick Codex or Claude for each helper based on token availability and the effort the task needs. Routine development, QA and judging default to Codex. Claude is for heavy visual, art or design judgement, or work Codex is struggling with. Opus is kept for complex work and orchestration decisions. Risky changes get cross-model review, meaning the developer and the reviewer use different models.
- Each helper is temporary: one task, a narrow brief, one branch. It is removed when the task is accepted.

## Branches

- `main` holds releases only. `develop` is where work comes together.
- Every change except a release goes on a branch from `develop`, with a pull request back into `develop`.
- A release goes `develop` → `release/x.y.z` → `main`, merged with a merge commit, and only after the owner gives the go-ahead. Tags are unsigned and created through the GitHub release. Afterwards `main` is merged back into `develop`.
- Never delete `develop`. Never force-push to `develop` or `main`. Dead feature branches and stale worktrees may be deleted.
- Merged branches are deleted automatically (the repository setting is on), and stale branches are removed, but never `main`, `develop`, an active release branch, a branch with an open pull request, or a branch that issues or pull requests still link to (such as the `review/*` evidence branches).

## Every pull request

Update README.md wherever a change affects what players or developers notice, including rules, areas, quoted numbers, commands, setup or process. Reviewers check the README for needed updates.

1. **Developer** (Codex) builds the change, runs the checks below and opens the PR against `develop`.
2. **QA** (a separate Codex helper) checks out the PR head, runs the tests and tries to break the change, using mutants or fault injection where that matters. The first QA review is complete: it lists every blocking finding at once.
3. **Judge** (Codex) decides whether the PR is ready.
4. **Design review** for any UI or art change; attach review screenshots to the pull request.

A PR merges into `develop` only when CI is green and every approval was given on the exact head commit.

- **Blocking** means data loss (saves included), a security issue, or a wrong result on a path players use. Everything else becomes a follow-up issue.
- Later review rounds only check earlier findings and look for regressions.
- Keep PRs to about 400 changed lines. Split anything bigger into stacked PRs.
- Stop after 3 review rounds or 2 rejections of the same kind, and take a choice to the owner: simplify, shelve or continue. After round 2, simplify the design rather than patching each case.
- Fix the whole class of bug, not one instance. For stateful code (fights, runs, saves), write down the invariant first and test that it holds at every step.

## Checks

The pre-push check runs the commands below except `npm ci`, which it skips for speed. CI runs the same checks, with the browser tests split across shards:

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:fit
npm audit --audit-level=high
```

Never skip or bypass a check. If one fails, find out why.

The required `check` job accepts only a successful unit job and successful browser shards. Typecheck, build and audit run inside the unit job. Before uploading a failed browser report, CI checks both its files and its decoded embedded ZIP data; malformed or unreadable reports fail the shard and are not uploaded. Reports keep commit metadata and omit source diffs, which remain available on the PR and may contain guard-test literals.

Unit and browser jobs time out after 15 minutes; the aggregate `check` job times out after 5 minutes.

The rendered fit check requires Chromium: install it with `npx playwright install chromium` before the pre-push check. CI installs Chromium and its system dependencies.

## Before asking the owner to playtest

Before any build goes to the owner for a playtest, run a readiness check:

1. **Scripted full run:** play one whole run, from the title to victory or defeat, with Playwright, capturing screenshots at desktop sizes from a small laptop (1280x600) to a large monitor (2956x1644). v1 is desktop only, so there are no phone sizes.
2. **First-time player:** a helper with no prior knowledge (no README, code or docs) plays through the UI only and writes down every point of confusion.
3. **Design review:** review the full-run screenshots and attach them to the pull request.

Fix what they find first. Then send the owner ONE stable file or address, with about 5 lines on what to try. Don't send piecemeal builds that aren't yet understandable or playable.

## Branch protection

The main and develop branches are protected on GitHub. See [Actions hardening](actions-hardening.md) for the current settings.
