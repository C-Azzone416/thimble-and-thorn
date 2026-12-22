# Actions hardening at public visibility

These commands target `C-Azzone416/thimble-and-thorn`. Reads below were tested while private on 2026-12-22 except future environment-specific reads, which require an environment. Writes are examples for the owner and were not run. GitHub's [Actions permissions API](https://docs.github.com/en/rest/actions/permissions) and [environment API](https://docs.github.com/en/rest/deployments/environments) describe these fields. Set `R=repos/C-Azzone416/thimble-and-thorn` in your shell first.

## Policies

- **Fork approval:** Current: read returns 422 while private. Target: all external contributors, including outside collaborators. Only applicable after public visibility.
  - Read/verify: `gh api "$R/actions/permissions/fork-pr-contributor-approval"`
  - Set: `gh api -X PUT "$R/actions/permissions/fork-pr-contributor-approval" -f approval_policy=all_external_contributors`
- **Workflow token:** Current and target: `read`, PR creation/approval disabled. Applicable while private.
  - Read/verify: `gh api "$R/actions/permissions/workflow"`
  - Set: `gh api -X PUT "$R/actions/permissions/workflow" -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false`
- **Fork secrets and variables:** Current private setting: sending disabled, fork workflows disabled; repository has zero secrets and variables. Target: never send to public fork PRs; GitHub withholds secrets and variables from public fork PR workflows. The setting below applies only while private; it is not a public-repo setting.
  - Read/verify private: `gh api "$R/actions/permissions/fork-pr-workflows-private-repos"`
  - Set private (preserves current disabled fork workflows): `gh api -X PUT "$R/actions/permissions/fork-pr-workflows-private-repos" -F run_workflows_from_fork_pull_requests=false -F send_write_tokens_to_workflows=false -F send_secrets_and_variables=false -F require_approval_for_fork_pr_workflows=false`
  - Inventory: `gh api "$R/actions/secrets"` and `gh api "$R/actions/variables"`. These do not include organization or environment inventories.
- **Runners:** Current and target: zero repository self-hosted runners. Public PR code could persist on a self-hosted machine or access its network and credentials. Applicable while private. Read/verify: `gh api "$R/actions/runners"`. There is no setting to enforce zero runners; do not register any. Also check any organization-level runners separately.
- **Allowed actions and pinning:** Current: `all`, pinning false. Target: `selected`, GitHub-owned only, pinning true. Applicable while private. Repository-local actions remain allowed under GitHub's selected policy.
  - Read/verify: `gh api "$R/actions/permissions"` and, once selected is enabled, `gh api "$R/actions/permissions/selected-actions"` (the latter cannot be confirmed while policy is `all`).
  - Step 1, safe now: `gh api -X PUT "$R/actions/permissions" -F enabled=true -f allowed_actions=selected -F sha_pinning_required=false` then `gh api -X PUT "$R/actions/permissions/selected-actions" --input - <<<'{"github_owned_allowed":true,"verified_allowed":false}'`. The omitted `patterns_allowed` field applies to public repositories only. Roll back if needed: `gh api -X PUT "$R/actions/permissions" -F enabled=true -f allowed_actions=all -F sha_pinning_required=false`.
  - Step 2, only after this workflow lands on develop and every open PR branch has picked up the pinned lines: `gh api -X PUT "$R/actions/permissions" -F enabled=true -f allowed_actions=selected -F sha_pinning_required=true`. Unpinned branches would otherwise have their CI rejected.
- **Retention:** Current: 90 days, maximum 400 while private. Target: 90 days for artifacts and logs; verify the public maximum at flip time. Applicable while private.
  - Read/verify: `gh api "$R/actions/permissions/artifact-and-log-retention"`
  - Set: `gh api -X PUT "$R/actions/permissions/artifact-and-log-retention" -F days=90`
- **Future deployments:** Current: zero environments. Target: use an environment with required reviewer and explicit branch limits for each deploy/release job. Feature availability depends on plan and visibility; confirm before use. Example after choosing a reviewer ID and environment name, using `main` as an example branch (not a branch protection change):
  - Read/verify inventory: `gh api "$R/environments"`; after creation: `gh api "$R/environments/production"` and `gh api "$R/environments/production/deployment-branch-policies"`.
  - Set (replace `123` with an authorized reviewer user ID): `gh api -X PUT "$R/environments/production" --input - <<<'{"reviewers":[{"type":"User","id":123}],"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'` then `gh api -X POST "$R/environments/production/deployment-branch-policies" -f name=main -f type=branch`. Verify the workflow actually references that environment. Do not create it until a deploy is planned.

## Before the visibility change (stop gate)

When the repository becomes public, its whole history becomes public: every branch and tag, closed and unmerged pull requests and their `refs/pull/*` refs, PR and issue titles, descriptions and comments, and existing Actions runs, logs and artifacts. Pull request refs remain after branch deletion; the owner cannot delete them. Contact GitHub Support or publish from a clean repository if they must be removed.

Before the flip, inventory and review workflow runs, logs and unexpired artifacts and delete anything that must not be public; review all branches, tags and pull request refs; review PR and issue text; run a full-history secret scan; and obtain owner sign-off. Do not flip until every item is clear.

Tested inventory reads: `gh api "$R/actions/runs" --jq .total_count`, `gh api "$R/actions/artifacts" --paginate --jq '.artifacts[] | select(.expired|not) | [.id,.name,.expires_at] | @tsv'`, and `git ls-remote origin 'refs/pull/*'`.

Untested deletion examples for the owner: `gh api -X DELETE "$R/actions/artifacts/<id>"`, `gh api -X DELETE "$R/actions/runs/<id>/logs"`, `gh api -X DELETE "$R/actions/runs/<id>"`.

## At flip time

0. Complete the stop gate above and obtain owner sign-off.
1. Review and land the pinned workflow through the normal process; check any other workflows before enforcing pinning.
2. While private, verify the inventories and configure the private-applicable policies above. Confirm no organization runners or inherited secrets/variables expose additional risk.
3. After the separately authorized visibility change, immediately set all-external fork approval; turn on secret scanning with push protection, Dependabot alerts, and private vulnerability reporting (confirm commands in GitHub docs). Then repeat the public-applicable reads above. Confirm selected-actions permits only GitHub-owned actions, pinning is true, token settings are read/false, runners remain absent, and retention is 90 days.
4. Before any deploy or release job, create and verify its protected environment and branch restrictions. Recheck these policies periodically.
