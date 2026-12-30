# Light Glass M0

This note records the M0 revert path and the baseline capture status. Production revert steps stay in [release.md](./release.md).

## What landed

- LG-0.2 tokens and the shared focus ring landed on `integration` in PR #70.
- This M0 follow-up generates CSS variables from the same token JSON, self-hosts the three fonts, applies the type scale, themes Storybook portals, and adds the contrast gate.

LG-0.R1 (`integration` branch and staged CI) is already on `integration`. LG-0.R2 (protected staging) is not in this change: it needs AWS, DNS, and a live staging host.

## Revert

Light Glass work merges to `integration`, not `main`. To undo an M0 merge:

1. Branch from `integration`.
2. Revert the merge commit (`git revert -m 1 <merge-commit>`).
3. Open a PR into `integration` and wait for required checks.

If a release that includes Light Glass has already reached `main`, follow **Revert a release** in [release.md](./release.md), then merge the same revert into `integration`.

Do not push directly to `main` or `integration`.

## Baseline screenshots

LG-0.1 asks for about 28 screenshots of home, auth, owner, child-safe, co-manager, shared guest/shopper, and shopping views in light, dark, desktop, and mobile, taken before the first Light Glass merge. Token work in PR #70 already merged, so a true pre-Light-Glass baseline can only be captured from the commit before #70. Signed-in list views also need the deployed API and QA accounts. This M0 code change does not replace that QA capture.
