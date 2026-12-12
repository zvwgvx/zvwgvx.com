# Portfolio working environment

The development checkout is `/Users/zvwgvx/Projects/zvwgvx.com` on the owner's MacBook. The production site is `https://zvwgvx.com`, served by Cloudflare Worker `zvwgvx-com`.

## Publication boundary

The owner requested local save-to-production publishing during the redesign. Once the watcher is enabled, changes to `src/`, `public/`, `astro.config.mjs`, `tsconfig.json`, `package.json`, and `package-lock.json` may become public automatically after checks and a successful build. Treat edits to those paths as production changes. Never place secrets, private documents, internal progress notes, or unapproved personal claims there.

Use the snapshot publisher rather than pointing the public domain at an Astro dev server. Do not change DNS, domain routes, Worker names, Cloudflare accounts, or authentication without an explicit request.

Before a multi-file refactor, stop the watcher to avoid publishing a valid but incomplete intermediate state, then restart it after validation. See `docs/development.md` for the LaunchAgent commands. Changes to watcher scripts require a restart. Package changes require `npm install` before resuming.

## Academic monograph direction & typography

Follow a classic academic research / arXiv archival monograph style: sharp `0px` corners, crisp `1px` rules, warm archival paper (`#fffefa` sheet over `#f2f0ea` gutter) with restrained archival crimson accent (`#901b24`) by default, plus an optional flat matte dark-ink reading toggle. Keep a pure typographic masthead without inserting a header logo image, and never add liquid glass, glow, ambient blur, shadows, rounded pill chrome, orbital rings, or decorative animations. Originals of the `./z` artwork remain preserved under `public/brand/` untouched. Headings use `Georgia` serif paired with self-hosted `Inter` for body copy and archival monospace for indices/metadata.

## Checks

- `npm run test:dev-publish`
- `npm run dev:publish:check`
- `npm run check`
- `npm run build`
- `npm run check:site`

Read `README.md` for content and editorial rules. Do not invent project capabilities, awards, dates, roles, or affiliations. Featured projects are limited to the active tracks (**AELIA** and **Opus Client**). Main positioning is an aspiring Cognitive Researcher (`Giang Truong Vu` / `Zang Vu` / `@zvwgvx`). Awards, education, research, and engineering products are central. Security/CTF (including verified Hack The Box profile) and Minecraft PvP are side interests; Opus AI modules are a future direction, not a shipped capability. Crypto trading and lawful mining are side income, without earnings or return claims. Do not add invented proficiency percentages or rankings.

Never request or print authentication tokens. If the local Wrangler OAuth session expires, ask the owner to run `npx wrangler login` on the Mac and restart the publisher after login. Do not copy credentials from another project.
