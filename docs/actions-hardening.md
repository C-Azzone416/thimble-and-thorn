# Actions hardening: current settings and how to verify them

As of 2026-12-22, the repository is public. The values below were read from the API on that date. The commands include reference settings for an owner to apply if needed. GitHub's [Actions permissions API](https://docs.github.com/en/rest/actions/permissions) and [environment API](https://docs.github.com/en/rest/deployments/environments) describe these fields. Set `R=repos/OWNER/REPO` to the repository path in your shell first.

## Policies

- **Fork approval:** Current: `all_external_contributors`, including outside collaborators.
  - Read/verify: `gh api "$R/actions/permissions/fork-pr-contributor-approval"`
  - Set: `gh api -X PUT "$R/actions/permissions/fork-pr-contributor-approval" -f approval_policy=all_external_contributors`
- **Workflow token:** Current: `read`, PR creation/approval disabled.
  - Read/verify: `gh api "$R/actions/permissions/workflow"`
  - Set: `gh api -X PUT "$R/actions/permissions/workflow" -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false`
- **Fork secrets and variables:** Current: zero repository secrets and variables. GitHub withholds secrets other than `GITHUB_TOKEN` from fork PR workflows. Do not put sensitive values in variables. The private-repository setting below is not applicable to this public repository; its read returns 422.
  - Read/verify private: `gh api "$R/actions/permissions/fork-pr-workflows-private-repos"`
  - Set private (example with fork workflows disabled): `gh api -X PUT "$R/actions/permissions/fork-pr-workflows-private-repos" -F run_workflows_from_fork_pull_requests=false -F send_write_tokens_to_workflows=false -F send_secrets_and_variables=false -F require_approval_for_fork_pr_workflows=false`
  - Inventory: `gh api "$R/actions/secrets"` and `gh api "$R/actions/variables"`. These do not include organization or environment inventories.
- **Runners:** Current: zero repository self-hosted runners. Public PR code could persist on a self-hosted machine or access its network and credentials. Read/verify: `gh api "$R/actions/runners"`. There is no setting to enforce zero runners; do not register any. Also check any organization-level runners separately.
- **Allowed actions and pinning:** Current: `selected`, GitHub-owned only, verified creators off, no patterns, and pinning true. Repository-local actions remain allowed under GitHub's selected policy.
  - Read/verify: `gh api "$R/actions/permissions"` and `gh api "$R/actions/permissions/selected-actions"`.
  - Reference step 1, if setting up from `all`: `gh api -X PUT "$R/actions/permissions" -F enabled=true -f allowed_actions=selected -F sha_pinning_required=false` then `gh api -X PUT "$R/actions/permissions/selected-actions" --input - <<<'{"github_owned_allowed":true,"verified_allowed":false}'`. The omitted `patterns_allowed` field applies to public repositories only. Roll back if needed: `gh api -X PUT "$R/actions/permissions" -F enabled=true -f allowed_actions=all -F sha_pinning_required=false`.
  - Reference step 2, after workflows on develop and open PR branches have picked up pinned lines: `gh api -X PUT "$R/actions/permissions" -F enabled=true -f allowed_actions=selected -F sha_pinning_required=true`. Unpinned branches would otherwise have their CI rejected.
- **Retention:** Current: 90 days for artifacts and logs, maximum 90 days.
  - Read/verify: `gh api "$R/actions/permissions/artifact-and-log-retention"`
  - Set: `gh api -X PUT "$R/actions/permissions/artifact-and-log-retention" -F days=90`
- **Future deployments:** Current: zero environments. Target: use an environment with required reviewer and explicit branch limits for each deploy/release job. Feature availability depends on plan and visibility; confirm before use. Example after choosing a reviewer ID and environment name, using `main` as an example branch (not a branch protection change):
  - Read/verify inventory: `gh api "$R/environments"`; after creation: `gh api "$R/environments/production"` and `gh api "$R/environments/production/deployment-branch-policies"`.
  - Set (replace `123` with an authorized reviewer user ID): `gh api -X PUT "$R/environments/production" --input - <<<'{"reviewers":[{"type":"User","id":123}],"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'` then `gh api -X POST "$R/environments/production/deployment-branch-policies" -f name=main -f type=branch`. Verify the workflow actually references that environment. Do not create it until a deploy is planned.

## Before any private-to-public change (stop gate)

When the repository becomes public, its whole history becomes public: every branch and tag, closed and unmerged pull requests and their `refs/pull/*` refs, PR and issue titles, descriptions and comments, and existing Actions runs, logs and artifacts. Pull request refs remain after branch deletion; the owner cannot delete them. Contact GitHub Support or publish from a clean repository if they must be removed.

Before the flip, inventory and review workflow runs, logs and unexpired artifacts and delete anything that must not be public; review all branches, tags and pull request refs; review PR and issue text; run a full-history secret scan; and obtain owner sign-off. Do not flip until every item is clear.

Tested inventory reads: `gh api "$R/actions/runs" --jq .total_count`, `gh api "$R/actions/artifacts" --paginate --jq '.artifacts[] | select(.expired|not) | [.id,.name,.expires_at] | @tsv'`, and `git ls-remote origin 'refs/pull/*'`.

Untested deletion examples for the owner: `gh api -X DELETE "$R/actions/artifacts/<id>"`, `gh api -X DELETE "$R/actions/runs/<id>/logs"`, `gh api -X DELETE "$R/actions/runs/<id>"`.

## Branch protection

- `main`: PR required, `check` required with strict updates, admins included, force-pushes and deletions disabled, conversations must be resolved, zero required approvals. With one account, the owner records an exact-head approval in a PR comment and uses the merge guard; this is a process, not an API-enforced approval.
- `develop`: `check` required without strict updates, admins included, force-pushes and deletions disabled; the API reports no PR review requirement, and conversation resolution is not required.
- Read/verify: `gh api "$R/branches/main/protection"` and `gh api "$R/branches/develop/protection"`.

## Security features

- Secret scanning and push protection: both enabled. Read/verify: `gh api "$R" --jq '.security_and_analysis | {secret_scanning,secret_scanning_push_protection}'`.
- Dependabot alerts: enabled. Read/verify: `gh api -i "$R/vulnerability-alerts"` (204 means enabled). This is separate from Dependabot security updates, which the repository API reports disabled.
- Private vulnerability reporting: enabled. Read/verify: `gh api "$R/private-vulnerability-reporting"` (`enabled: true`).

Before any deploy or release job, create and verify its protected environment and branch restrictions. Recheck these settings periodically.
