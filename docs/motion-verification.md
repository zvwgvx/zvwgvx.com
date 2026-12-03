# Interactive landing and atmosphere — 2 December 2026

The landing sculpture now uses a zero-dependency Canvas2D renderer with actual XYZ particle rotation, perspective and depth shading. It has slow idle rotation, spring-like pointer inertia across the hero, and moving nodes on projected orbital rings. The desktop particle budget is 1900; compact layouts use 1200. Canvas pixel ratio is capped at 2, with target draw rates of 45 fps desktop and 30 fps compact. These are limits, not measured performance guarantees.

The server-rendered 864-point SVG remains visible without JavaScript, when Canvas cannot initialize, and with reduced motion. A successful Canvas draw is required before hiding it. The animation pauses offscreen and when the document is hidden. Event listeners and observers are cleaned on page lifecycle transitions. Duplicate data-renderer writes were removed, and the frame loop also synchronizes reduced-motion state if an emulated media change is not dispatched immediately.

A separate atmosphere layer adds soft blurred ambient clouds, a fine-pointer glow with eased movement, frosted navigation and selected surfaces, and blur-to-sharp section reveals. Text is never globally blurred. Compact layouts remove pointer glow and most backdrop processing. Reduced motion disables the animated clouds and reveals. Reduced transparency uses opaque fallback surfaces. Print hides atmosphere entirely.

The reference neya.bar was not visually available to the inspecting browser because Cloudflare returned HTTP 403. The delivered blur treatment is an original implementation following the owner's requested direction, not a claim of exact reproduction.

## Verification

- Astro check: 24 files, no errors, warnings or hints.
- Static build: 14 pages.
- Site checker: 14 pages, 233 internal links/assets, 11 preserved honors/distinctions.
- Publisher tests: 19 passing.
- Browser: Canvas pixels change during idle and pointer interaction, frosted navigation computes blur(24px), compact 390px has no horizontal overflow, offscreen animation pauses, light theme works.
- Runtime reduced-motion toggle switches to the static SVG and stops background animation.
- JavaScript-disabled mobile context retains visible fallback art and content.

Source fingerprint for publication: `0d9000dd15b915f024f320632fa179928e089e23351f550005b83a4854e94385`.

The local publishing LaunchAgent was resumed after verification. At approximately 11:05 Vietnam time, the public receipt matched the source fingerprint, and a live production browser test confirmed changing Canvas pixels, active motion, navigation blur(24px), and no JavaScript page errors. The temporary private preview was stopped; the publisher remained alive. No Git commit or push was made.
