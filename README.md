# zvwgvx.com

Personal research and engineering website of Vu Truong Giang (Zang Vu / @zvwgvx).

Astro + TypeScript + MDX, deployed as pre-rendered static assets on **Cloudflare Workers**. No server-side Worker code or Cloudflare Astro adapter is required.

## Development

Read `AGENTS.md` and `docs/development.md` before editing. During the redesign, the owner has selected MacBook save-to-production publishing: watched source changes can be published automatically once the local service is enabled. Pause it before a multi-file refactor. The service must be authenticated and verified before assuming it is active.

Use Node.js 24.

```sh
npm install
npm run dev
```

Production build and local Astro preview:

```sh
npm run build
npm run preview
```

Test against Cloudflare's local runtime:

```sh
npm run preview:cloudflare
```

### Redesign preview

For a private preview on the MacBook, run `npm run dev -- --host 100.96.0.3 --port 4321` and open `http://100.96.0.3:4321` over Tailscale. It is not the public production site and is not kept running after review. Keep it private; never bind an unprotected development server to a public interface.

## Cloudflare Workers deployment

The project uses **Workers Static Assets**, configured in `wrangler.toml`:

- Worker name: `zvwgvx-com`
- Assets: `dist/`
- Static page routing: Astro directory indexes with trailing slashes
- Missing pages: custom `404.html`
- No adapter, backend server or exposed API keys

### Optional alternative: Cloudflare Workers Builds + GitHub

Do not enable this alongside MacBook automatic publishing without first stopping the local publisher. Local uncommitted redesign work and a GitHub production build must not compete for the same Worker.

1. Add `zvwgvx.com` as a Cloudflare DNS zone and ensure the zone becomes **Active**. If registered elsewhere, update its nameservers with your registrar first.
2. In [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), choose **Create application** and connect **GitHub**.
3. Select the `zvwgvx/zvwgvx.com` repository and production branch `main`.
4. Use `zvwgvx-com` as the Worker name, matching `wrangler.toml`.
5. Use these build settings:
   - Root directory: repository root
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Node.js: 24
6. Deploy and test the Cloudflare-provided `*.workers.dev` URL.
7. In the Worker dashboard, go to **Settings → Domains & Routes → Add → Custom Domain** and attach `zvwgvx.com`. Cloudflare handles DNS and TLS for the Worker once the zone is active. If an existing DNS record conflicts with this host, resolve that record before attaching it.

Workers Builds deploys automatically when changes land on `main`. Do not configure a second GitHub Actions deployment workflow unless you deliberately disable Workers Builds to avoid competing deployments.

### Alternative: manual Wrangler deployment

Authenticate on your own computer:

```sh
npx wrangler login
npm run deploy
```

The custom domain is set up separately in the Cloudflare dashboard. Never commit API tokens, account secrets or `.env` files.

### Validation

```sh
npm run check
npm run build
npm run check:cloudflare
```

The GitHub Actions Build workflow validates the same Wrangler configuration without deploying.

## Content

Project descriptions are in `src/data/projects.ts`. Layout, navigation and metadata live in `src/layouts/BaseLayout.astro`. Global design tokens are in `src/styles/global.css`.

## Updating the homepage

The **Latest updates** section is powered by `src/data/updates.ts`.

- Add awards and distinctions to the `honors` array. They automatically appear in the same chronological order in both CV and Updates. Undated rankings, such as Codeforces Expert, appear at the bottom with a `Ranking` label.
- Add other news and project milestones to `announcements` with a date and category.
- All updates are sorted newest first. The homepage displays the first three, and `/updates/` displays the full timeline.
- The default site theme is dark, with an optional light-mode switch and a stored visitor preference.

Example:

```ts
{
  period: "2026-11",
  category: "Research",
  title: "A research milestone",
  summary: "Optional summary",
  url: "/work/aelia/"
}
```

Dates use `YYYY-MM` when the month is known, `YYYY` for year-only records, or an empty period when the year is unconfirmed. The UI never invents a month or year. Supported categories are `Award`, `Selection`, `Distinction`, `Research`, `Engineering`, `Writing`, and `Announcement`.

The Codeforces link uses the distinct username `zvwg.vx`, not the GitHub handle `zvwgvx`. Updates pushed to `main` can automatically deploy through Cloudflare Workers Builds when enabled.

## Editorial policy

The portfolio describes enduring research directions and project scopes, not internal implementation progress. Avoid status badges, completed-feature checklists, release-stage claims, internal architecture inventories, and weekly progress reports. Do not imply that a research objective is a completed capability.

Project descriptions and affiliations are defined in `src/data/projects.ts` and shared by Work and the CV. The updates feed in `src/data/updates.ts` is reserved for awards, distinctions and significant public announcements explicitly approved for publication, not routine development activity.
