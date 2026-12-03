# Particle deformation

The neural field now deforms each particle before global rotation. A global approximately six-second breathing cycle combines with traveling latitude/longitude waves, a low-amplitude twist and independent phase offsets. Particle distances from the center and from each other vary over time, so this is not a rigidly rotating mesh.

The pointer field repels nearby projected particles within a bounded local radius, weighted by depth. The field position and influence ease toward targets; leaving the artwork lets particles return smoothly to the current organic shape. Touch scrolling is not captured. Existing offscreen/hidden pause and reduced-motion SVG fallback are retained.

The pure geometry lives in `src/scripts/particle-field.ts`, with three unit tests proving non-rigid expansion/contraction, finite bounded output, and local pointer repulsion. All tests including the publisher suite pass: 22. Astro check reports 26 files and no errors/warnings/hints; build14pages; checker233internal links/assets and11preservedhonors.

Browser preview measured the same sample particle radius at0s1.105,1.5s1.150,3s1.119,4.5s0.869. Idle Canvas frames differ, mobile390px has no horizontal overflow, and runtime reduced motion restores the static SVG.

Expected publication source fingerprint: `29e4cd1d70aa26ad6eeff9265e212931a46f06af8b3f5a2692ba964879da6a6c`.
