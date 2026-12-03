# Redesign verification — 2 December 2026

## Delivered

The owner selected the MacBook as the development environment and authorized automatic publication of successfully validated local source saves to the production domain. The visual direction uses original near-black/white editorial typography, restrained lavender, pill navigation, and a generated neural point sculpture inspired by the provided references, not copied branding or imagery.

Content now places the long-term cognitive research goal first. It includes AELIA, Opus Client and the verified ICPC team notebook, education, technical practice, long-term questions, all existing honors, and the owner's stated side interests. Opus AI modules are described as a future direction. No proficiency percentages, earnings or additional awards were invented.

## Verification performed

- `npm run check`: 22 source files, 0 errors, warnings or hints.
- `npm run build`: 14 static pages.
- `npm run check:site`: 14 pages, 232 internal links/assets; all 11 honors/distinctions present in CV and Updates in the same order.
- `npm run test:dev-publish`: 19 passing tests.
- Wrangler dry run succeeded.
- Original `src/data/updates.ts` is unchanged against Git HEAD.
- Browser review: 1440px desktop, 390px mobile, narrow 320px hero/navigation fit, dark/light themes, reduced motion and white-background print CV.
- Public routes and OG PNG return 200; a nonexistent route returns the custom 404.
- Save-to-production tested by editing robots.txt to reference the sitemap, then a narrow-mobile CSS correction. Both triggered automatic builds and deployments without a manual deploy command.

## Publication evidence

The first checked redesign fingerprint was `323ba32d0c12c6f1c1c4741986d245509da96b79a7ff0cb3e32cc140e8ed90a7`. The follow-up Writing identity/content alignment has source fingerprint `586e69210ccc13b4bdf1762ed5389f7cf9483b55f5b3b890f2bd8ad69171aaff`. The first fingerprint matched the receipt at `https://zvwgvx.com/.well-known/portfolio-build.json` after the final deployment. This fingerprint identifies local source, including uncommitted changes. The receipt's Git commit is only the checkout base, not proof that redesign changes were committed.

The macOS user LaunchAgent `com.zvwgvx.portfolio-dev-publish` was loaded and its Node process verified alive after publication. It is the persistent production watcher. The temporary private preview was stopped after review.

## Boundaries and remaining considerations

No Git commit or push was made; the redesign and publishing tools currently exist as local changes on the MacBook. A separate source working-tree archive and complete Git bundle were saved under `/Users/zvwgvx/Projects/_migration/zvwgvx-com-redesign-20261202-1020`; archive integrity and bundle history were verified. Follow-up verification at approximately 10:19 Vietnam time confirmed that the public receipt matched `586e69210ccc13b4bdf1762ed5389f7cf9483b55f5b3b890f2bd8ad69171aaff`, Writing used the updated title, and the resumed watcher remained alive. Back up ongoing changes with reviewed commits when appropriate.

The existing GitHub Actions jobs only check/build. The connected Cloudflare MCP token could not list Workers Builds triggers because it lacks Workers CI Read; no claim is made that a separate dashboard-configured build trigger was disabled. Avoid adding a competing publisher while the local save-to-production service is active.

Mac sleep and lost connectivity delay updates but do not take the static production website offline. OAuth expiry requires an interactive `wrangler login` and service restart. Check/build failure prevents a publish; a network failure during deploy can have an uncertain remote outcome and requires checking the public receipt before retrying.
