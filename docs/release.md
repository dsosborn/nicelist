# Release flow

Development lands on `integration`. Production is `main`, and `main` moves only through a release.

## Branches

- Feature, fix, and dependency PRs target `integration`.
- A merge to `integration` applies Terraform to the **dev** workspace only. It does not apply the production (`default`) workspace and does not publish `https://nicelist.co`.
- `main` is release-only. A push to `main` applies Terraform to the production (`default`) workspace, publishes the static export, invalidates CloudFront, then runs smoke tests against `https://nicelist.co`. It does not apply the dev workspace.
- Direct pushes to `main` and `integration` are blocked once branch protection is on. Required checks must pass before merge.

CI (tests, AppSync resolver lint, typegen check, and Terraform plan) runs on pull requests to both `integration` and `main`.

A PR into `main` fails the `release-source` check unless its head is `integration` or a `hotfix/*` branch.

## Cut a release

1. Confirm `integration` is the commit you want in production.
2. Open a pull request from `integration` into `main`.
3. Wait for `test`, `plan`, and `release-source` to pass.
4. Merge the release PR. The push to `main` deploys production.

Doug merges release PRs.

## Hotfix

Use this only when production must change before the next release from `integration`.

1. Branch `hotfix/<short-name>` from `main`.
2. Open a pull request from that branch into `main`.
3. After it merges and production deploys, merge the same fix into `integration` so the next release does not undo it.

## Revert a release

Revert the release merge commit on `main`. The resulting push redeploys the previous production state.

Direct pushes to `main` are blocked, so do the revert on a hotfix branch:

```bash
git fetch origin main
git checkout -b hotfix/revert-release origin/main
git revert -m 1 <release-merge-commit>
git push -u origin hotfix/revert-release
```

Open a PR from `hotfix/revert-release` into `main`. After it merges, merge the same revert into `integration`.

`-m 1` keeps the first parent of the merge, which is the previous `main`.

## Production Amazon URL migration

After a release that includes the Amazon URL canonicalization work, rewrite stored gift and shopping URLs with the GitHub Actions workflows. Neither workflow uses human AWS keys. Roles come from Terraform outputs after production apply.

### One-time setup

1. Doug creates the GitHub environment `migration-apply` **before** the release's Terraform apply creates the apply role. Required reviewer is `dsosborn`. Deployment branches are limited to `main` only. GitHub auto-creates a missing environment with no protection on first workflow reference, so this step cannot wait until after apply. QA confirms the environment via the API before that Terraform apply (`GET /repos/dsosborn/nicelist/environments/migration-apply`: required reviewer `dsosborn`, deployment branches limited to `main`). The apply role trust is `repo:dsosborn/nicelist:environment:migration-apply`. The dry-run role trust is `repo:dsosborn/nicelist:ref:refs/heads/main`.
2. After release applies Terraform on `main`, set these repository variables from the matching outputs:
   - `MIGRATION_DRYRUN_ROLE_ARN` from `github_migration_dryrun_role_arn` (read-only Scan/GetItem/Query/DescribeTable on `nicelist-gifts` and `nicelist-shopping`)
   - `MIGRATION_APPLY_ROLE_ARN` from `github_migration_apply_role_arn` (those reads plus `dynamodb:UpdateItem` on the same tables)

### Run

1. From the Actions tab, run **Migration dry-run** on `main`. Download the log artifact. Output lists gift and list ids only.
2. From the Actions tab, run **Migration apply** on `main`. Approve the `migration-apply` environment review when prompted. Download the log artifact.
