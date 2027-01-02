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
