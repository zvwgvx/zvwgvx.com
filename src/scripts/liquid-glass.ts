const glassSurfaces = document.querySelectorAll<HTMLElement>('.site-navigation, .primary-button, .secondary-button, .contact-button, .theme-toggle, .circle-link');
const glassFinePointer = matchMedia('(pointer: fine)');
const glassReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const glassAbort = new AbortController();
const glassFrames = new Map<HTMLElement, number>();

for (const surface of glassSurfaces) {
  surface.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !glassFinePointer.matches || glassReducedMotion.matches) return;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(100, (event.clientX - rect.left) / rect.width * 100));
    const y = Math.max(0, Math.min(100, (event.clientY - rect.top) / rect.height * 100));
    const queued = glassFrames.get(surface);
    if (queued) cancelAnimationFrame(queued);
    glassFrames.set(surface, requestAnimationFrame(() => {
      surface.style.setProperty('--glass-x', `${x.toFixed(1)}%`);
      surface.style.setProperty('--glass-y', `${y.toFixed(1)}%`);
      glassFrames.delete(surface);
    }));
  }, { passive: true, signal: glassAbort.signal });
  surface.addEventListener('pointerleave', () => {
    const queued = glassFrames.get(surface);
    if (queued) cancelAnimationFrame(queued);
    glassFrames.delete(surface);
    surface.style.removeProperty('--glass-x');
    surface.style.removeProperty('--glass-y');
  }, { passive: true, signal: glassAbort.signal });
}

function disposeGlass() {
  glassAbort.abort();
  for (const request of glassFrames.values()) cancelAnimationFrame(request);
  glassFrames.clear();
}

document.addEventListener('astro:before-swap', disposeGlass, { once: true });
window.addEventListener('pagehide', event => { if (!event.persisted) disposeGlass(); }, { once: true });
