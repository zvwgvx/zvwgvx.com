# Portfolio working environment

The development checkout is `/Users/zvwgvx/Projects/zvwgvx.com` on the owner's MacBook. The production site is `https://zvwgvx.com`, served by Cloudflare Worker `zvwgvx-com`.

## Publication boundary

The owner requested local save-to-production publishing during the redesign. Once the watcher is enabled, changes to `src/`, `public/`, `astro.config.mjs`, `tsconfig.json`, `package.json`, and `package-lock.json` may become public automatically after checks and a successful build. Treat edits to those paths as production changes. Never place secrets, private documents, internal progress notes, or unapproved personal claims there.

Use the snapshot publisher rather than pointing the public domain at an Astro dev server. Do not change DNS, domain routes, Worker names, Cloudflare accounts, or authentication without an explicit request.

Before a multi-file refactor, stop the watcher to avoid publishing a valid but incomplete intermediate state, then restart it after validation. See `docs/development.md` for the LaunchAgent commands. Changes to watcher scripts require a restart. Package changes require `npm install` before resuming.

## Logo source of truth

Use the owner's original PNG artwork from `/Users/zvwgvx/Desktop/zvwgvxlogo/_z.png` (white) and `_z_blacktext.png` (black). Do not recreate the logo with text, SVG paths, or a substituted font. The originals are preserved byte-for-byte in `public/brand/*-original.png`; the web PNGs only crop whitespace, remove the flat background and resize without changing the artwork. Dark theme uses the white logo, light theme the black logo. Keep all logo strokes monochrome, including the slash. Manrope remains the heading family.

## Visual motion direction

The owner explicitly rejected exterior orbital rings, satellite dots and a rigid particle sphere. Do not reintroduce them. The landing artwork should be an original flowing, deforming volumetric particle field, with layered depth, restrained monochrome/lavender shading and local pointer response. Keep reduced-motion and no-JavaScript static fallbacks. Prefer coherent structure over random jitter, glowing neon, graph edges or extra decoration.

## Header and control styling

Use a compact centered pill header, capped around 620px, with one original logo and no adjacent username label. Do not turn the whole page-width header into a capsule on scroll. Scroll motion should be a small continuous translation only, with fixed dimensions and a reserved layout slot. On narrow mobile layouts use the keyboard-accessible disclosure menu. Preserve neutral near-black translucent controls with thin gray borders. No ambient glow, cursor glow, colored halo or specular shimmer; keep reduced-motion and reduced-transparency fallbacks.

## Checks

- `npm run test:dev-publish`
- `npm run dev:publish:check`
- `npm run check`
- `npm run build`

Read `README.md` for content and editorial rules. Do not invent project capabilities, awards, dates, roles, or affiliations. The owner approved a near-black, white, restrained-accent visual direction inspired by noiz.bio, neya.bar and felina.lat, with an original composition rather than copied branding. Main positioning is an aspiring Cognitive Researcher. Awards, education, research, engineering products and future directions are central. Security/CTF and Minecraft PvP are side interests; Opus AI modules are a future direction, not a shipped capability. Crypto trading and lawful mining are side income, without earnings or return claims. Do not add invented proficiency percentages or rankings.

Never request or print authentication tokens. If the local Wrangler OAuth session expires, ask the owner to run `npx wrangler login` on the Mac and restart the publisher after login. Do not copy credentials from another project.
