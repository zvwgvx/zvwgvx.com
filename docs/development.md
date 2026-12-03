# MacBook development and automatic publishing

## Environment

- Checkout: `/Users/zvwgvx/Projects/zvwgvx.com`
- Production: `https://zvwgvx.com`
- Cloudflare Worker: `zvwgvx-com`
- Framework: Astro, TypeScript and MDX; static output
- Node: Astro supports the repository's Node >=22.22.0 range; the automatic publisher requires Node 24+. The current Mac environment uses Node 26.3.0 and passes the baseline check/build

The checkout was restored from GitHub `main` at `1fbbbd2c521238e17110a3ecce21f99463d4ad1f`. The original placeholder lockfile and a pristine initial clone were preserved under `/Users/zvwgvx/Projects/_migration/zvwgvx-com-20261202-0042`.

## Save-to-production mode

The owner selected automatic local builds and publication after source saves, not a publicly exposed dev server. This is a production publishing workflow, not Cloudflare's cache-bypass Development Mode.

The publisher watches `src/`, `public/`, `astro.config.mjs`, `tsconfig.json`, `package.json`, and `package-lock.json`. It waits for a quiet period, builds a separate snapshot, runs Astro checks and a production build, then publishes only on success. Build/deploy failures leave the previous successful deployment serving visitors. Changes made while a build is running are processed in a later pass. Generated outputs, local logs, credentials, Git metadata and watcher scripts are not website inputs.

A successful publication includes `/.well-known/portfolio-build.json` to identify the source fingerprint of the published snapshot. It contains no filesystem paths or credentials.

Mac sleep or network loss stops new updates but does not stop the Cloudflare-hosted website. When the watcher starts again it checks the latest local source. An expired Wrangler session must be renewed by the owner; a failed fingerprint is not retried continuously.

The publisher does not commit or push. Keep source changes backed up through reviewed Git commits separately. Do not run a second publisher or a competing GitHub deployment while editing unpublished local source.

## Authenticate

Run on the Mac in an interactive terminal:

```sh
cd ~/Projects/zvwgvx.com
npx wrangler login
npx wrangler whoami
```

Never paste tokens into chat or commit credentials. The existing local Wrangler login is used by the service.

## Manual commands

```sh
npm install
npm run dev
npm run test:dev-publish
npm run dev:publish:check
npm run dev:publish:once
npm run dev:publish
```

`check:site` verifies generated pages, internal links/assets and the preserved honors list after a build. Watcher tests use temporary local fixtures and never publish.

`dev:publish:check` validates an isolated snapshot without publishing. `dev:publish:once` validates and publishes once. `dev:publish` watches continuously and can update the public production site.

## macOS LaunchAgent

The user LaunchAgent is named `com.zvwgvx.portfolio-dev-publish`. Its definition is `/Users/zvwgvx/Library/LaunchAgents/com.zvwgvx.portfolio-dev-publish.plist`. When loaded, it starts at login and continues independently of an SSH connection.

Status:

```sh
launchctl print gui/$(id -u)/com.zvwgvx.portfolio-dev-publish
```

Stop before a multi-file edit or dependency update:

```sh
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.zvwgvx.portfolio-dev-publish.plist
```

Start after validation or login renewal:

```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.zvwgvx.portfolio-dev-publish.plist
```

Restart a loaded service after changing watcher code:

```sh
launchctl kickstart -k gui/$(id -u)/com.zvwgvx.portfolio-dev-publish
```

Service output is written beneath `/Users/zvwgvx/Library/Logs/zvwgvx-portfolio/`. Private transient build state is under `.portfolio-dev/`, which is ignored by Git.

A service definition on disk does not prove the service is loaded, authenticated or successfully publishing. Confirm its live process, logs and the public build receipt before declaring automatic publishing operational.
