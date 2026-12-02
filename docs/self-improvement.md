# Rose improving herself

Rose can notice what she failed at, write a plan, and build it on a **separate git branch**. She does not edit the running install. She does not restart herself. You click **Update** when a release is on the channel.

## What you set up once

1. Create a GitHub repository for this project. Free plan is enough.
2. In Rose Settings, set the GitHub owner, the repo name, and the path to your source checkout.
3. Create a GitHub personal access token with **Contents** permission. Put it in Settings as the GitHub token. It stays in the encrypted file in `%APPDATA%\Rose` and is not sent to a model.
4. Leave "Publish tested improvements" off until you want her to push tags. You can also click **Build in a side branch** on one proposal.
5. The GitHub Action `.github/workflows/release.yml` builds the Windows installer when a `v*` tag is pushed and publishes `latest.yml` plus the setup exe. That is the file the Update button downloads.

## What she is not allowed to change

These files are rejected even if a model asks to write them:

- `shared/blocklist.ts` (messaging apps)
- `shared/policy.ts` (she acts when you ask, and asks when the idea is hers)
- `shared/protect.ts`
- `shared/persona.ts` (her voice; it changes only when you ask for an update)
- `electron/services/updates.ts`
- `electron/services/rollback.ts`
- `electron/services/secrets.ts`
- `electron/services/crypto.ts`
- `electron/services/improve.ts`
- `.github/` workflows

She may only add files under `plugins/` and `skills/`. The version number bump is done by Rose's own updater code, not by the model.

## What happens

1. Failures, errors, missing abilities, and "that's wrong" are logged.
2. Reflect uses a cheap model if quota allows, otherwise a local summary, and writes a proposal on the Self-Improvement page.
3. Build copies the repo with `git worktree`, writes the plugin, runs `npm test`, and commits on `rose/improve-…`.
4. If publishing is on and the token works, she pushes that branch and a version tag. The Action builds the installer.
5. Your notes, keys, and settings stay in `%APPDATA%\Rose`. Before an install, Rose copies them. If the new version does not finish booting, the next launch restores the copy.

## Vehicle

Tesla, CarPlay, and Android Auto are named slots in `shared/vehicle.ts`. Nothing talks to a car yet. A future connector registers itself. CarPlay and Android Auto are meant to go through the phone companion, not through a client video call.
