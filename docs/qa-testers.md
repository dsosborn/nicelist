# QA testers

Testers use the live site, [https://nicelist.co](https://nicelist.co), with three dedicated accounts. There is no staging site yet. The accounts are a closed group: they are friends only with each other, and the daily 15:00 UTC reminder skips anyone marked as QA.

## Accounts

| Persona | Display name | Signs in at |
| --- | --- | --- |
| qa-parent | QA Parent | https://nicelist.co/login |
| qa-relative | QA Relative | https://nicelist.co/login |
| qa-owner | QA Owner | https://nicelist.co/login |

Sign-in is email and password. The password is the `QA_ACCOUNT_PASSWORD` repository secret. It is not written in this repo.

Reset the accounts from the Actions tab: **QA accounts**, branch **main**, mode **reset**. Day-to-day runs take no email inputs. Each persona is pinned to a Cognito user id stored as `QA_PARENT_SUB`, `QA_RELATIVE_SUB`, and `QA_OWNER_SUB`. Re-running resets the password and display name and does not send Cognito mail. A reset does not change the email or mark it verified. If a user id is unset or that user is not already in the QA group, the workflow fails and writes nothing. The workflow also:

- marks their profile `qa` so the daily reminder skips them
- makes the three accounts friends with one another

It does not remove any other friendship. Do not friend, shop, or poke anyone outside these three accounts. A friend request, a poke, or marking a gift taken still emails the other account immediately. Those messages are separate from the daily reminder.

The reminder skip ships with the notify Lambda. It starts once this change has been deployed.

## One-time setup

An admin does this once, then testers only run **reset**.

1. In GitHub, create environments `qa-accounts` and `qa-accounts-create`. Require a reviewer on both. On each environment, open **Settings > Environments > Deployment branches** and restrict deployments to `main` only. The IAM role trust is environment-scoped, so this branch rule is what keeps the role main-only.
2. After this change is applied in production, set these repository variables from the matching Terraform outputs. None of them uses `AWS_DEPLOY_ROLE_ARN`.
   - `QA_ACCOUNTS_AUDIT_ROLE_ARN` from `github_qa_accounts_audit_role_arn` (audit, read-only)
   - `QA_ACCOUNTS_ROLE_ARN` from `github_qa_accounts_role_arn` (reset)
   - `QA_ACCOUNTS_CREATE_ROLE_ARN` from `github_qa_accounts_create_role_arn` (create)
3. Run **QA accounts** in mode **audit** to list current `qa` group members. Emails are masked. Remove any real user the old workflow added.
4. If a persona does not exist yet, run mode **create** with that persona and an unused inbox you control. Create runs only in `qa-accounts-create`. It refuses an email that already exists in Cognito or in the profiles table, including a different capitalization or a Google sign-in. It puts the new user in the Cognito group `qa`. Save the printed user id as the matching `QA_*_SUB` variable.
5. Confirm `QA_ACCOUNT_PASSWORD` and `NEXT_PUBLIC_COGNITO_USER_POOL_ID` are set.

Mode **audit** is read-only. Mode **reset** never looks accounts up by email.

## Off limits

- Do not chip in on a gift, and do not start a payout. Payments are not part of tester runs.
- Do not ask for gift ideas in a loop. Each account can ask 20 times a day. A few asks are enough.
- Paste a product link only when the journey needs one. Each paste fetches that page.
- Do not open a real family's list or send a friend request to a real person.

## Journeys

### qa-parent

A parent setting up a list and a child.

1. Sign in at `/login`. The site opens `/list`.
2. Add a gift from a product link, and a custom wish with no link.
3. Add a child. That creates the child's list on the same page.
4. Add one gift on the child's list.
5. Use **Share**. The link looks like `/list?t=<token>`.
6. On the parent's own list, confirm there is no shopper name and no **I'll get this**.
7. After qa-relative has claimed a gift on the child's list, confirm the parent can see who claimed it there.

### qa-relative

Someone shopping from the parent's link.

1. Open `/list?t=<token>` signed out. Gifts show as open, reserved, or bought. Names do not.
2. Click **I'll get this**. Sign in at `/login`. The site returns to that gift.
3. Reserve it. For a product, answer **Did you buy it?**
4. Open `/shopping`. The claimed gift is listed under that person.
5. Add a private planned gift. It must not appear on the parent's `/list`.

The parent and relative are already friends, so `/friends` should show the other QA accounts and no one else.

### qa-owner

The list owner trying to learn who bought what. Use qa-parent for this pass after qa-relative has claimed a gift. qa-owner is the spare account when a third person is needed.

1. Sign in and open `/list`.
2. Before **Reveal**, the list shows titles, links, notes, and prices, not who reserved them.
3. Open the share link `/list?t=<token>` while signed in. It stays the owner view, still without shopper names.
4. Open that same link signed out. Reserved and purchased counts can show. Names must not.
5. On the child's list, the parent should see who claimed the child's gifts.
6. Choose **Reveal** on the parent's own list and confirm. The first screen is a count, then each quantity as purchased, reserved but never marked bought, or still open, with no names.
7. Before opening anything, have qa-relative change their **Name on their thank-you list** switch on the revealed list. It should save.
8. Choose **See who gave what**. Choose **Not now** once and confirm no names appear. Choose it again and **Show names**. Givers appear by their name or **From** line, opted-out gifts sit under "From someone who wanted to stay a surprise", and a gift that was only reserved sits under "Reserved, never marked bought". Tick **Thanked**, reload, and open the list again to confirm the tick stayed.
9. As qa-relative, reopen the share link. The switch is disabled and says "They've opened their thank-you list."
10. Open `/shopping` and confirm the relative's private planned gift is not there.

## Filing a bug

Use the **QA bug** issue template. Set the persona, the steps, what you expected, what happened, and the full URL. Drag in a screenshot when you have one. Add one area label (`area:list`, `area:shopping`, `area:friends`, `area:auth`, or `area:payments`) and one severity (`severity:blocker`, `severity:major`, or `severity:minor`). The template already adds `qa`, `bug`, and `env:production`.

Label sync runs on its own when `.github/labels.yml` changes on main. Run **Sync labels** from the Actions tab if a new label is missing.
