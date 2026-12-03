# Compact header revision — 3 December 2026

The previous scroll implementation changed a full-width page header into a large capsule at an eight-pixel threshold. It has been replaced with one compact fixed pill that keeps the same geometry throughout scrolling. The desktop cap is620px, height60px. Compact mobile uses a56px pill and an accessible disclosure menu. Its top offset eases continuously from28px at the page top to12px after the first64px of scroll. There is no reveal keyframe, opacity flash, logo resizing, new border frame or threshold-based layout swap.

A fixed header slot preserves the previous hero/content spacing. Scroll updates schedule transform writes only while the small offset is changing. Reduced motion applies the position directly. No-JavaScript mobile keeps all five links visible. Print hides the slot.

## Browser checks

- Widths320,390,768,1440: no horizontal overflow; header dimensions identical before/after scroll; document height and main document offset unchanged.
- Deep scroll keeps header at12px. Returning to top restores28px without a layout swap.
- Mobile Menu supports click/Enter, next-Tab to Work, Escape returning focus, outside click dismissal, navigation and current-page state.
- Hidden mobile links are inert. Resizing to desktop restores navigation access.
- Reduced motion shows no animation; print hides header; no-JavaScript mobile has five usable links.
- Light and dark theme surfaces checked.

Validation: Astro check29files0errors/warnings/hints, static build14pages, site checker289internal links/assets and11unchangedhonors. Final publication evidence is in the public portfolio-build receipt.
