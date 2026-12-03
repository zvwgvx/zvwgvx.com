const surface = document.querySelector<HTMLElement>('[data-atmosphere]');
const light = surface?.querySelector<HTMLElement>('.atmosphere-pointer');

if (surface && light) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(pointer: fine)');
  const controller = new AbortController();
  const { signal } = controller;
  let frame = 0;
  let active = false;
  let disposed = false;
  let x = innerWidth * .68;
  let y = innerHeight * .3;
  let targetX = x;
  let targetY = y;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    active = false;
    surface.dataset.pointerActive = 'false';
  };

  const draw = () => {
    frame = 0;
    if (disposed || !active || document.hidden || reduced.matches || !pointer.matches) return;
    x += (targetX - x) * .065;
    y += (targetY - y) * .065;
    light.style.transform = `translate3d(${(x - 260).toFixed(1)}px,${(y - 260).toFixed(1)}px,0)`;
    if (Math.abs(targetX - x) + Math.abs(targetY - y) > .3) frame = requestAnimationFrame(draw);
  };

  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || reduced.matches || !pointer.matches || document.hidden) return;
    targetX = event.clientX;
    targetY = event.clientY;
    active = true;
    surface.dataset.pointerActive = 'true';
    if (!frame) frame = requestAnimationFrame(draw);
  }, { passive: true, signal });
  document.documentElement.addEventListener('pointerleave', stop, { passive: true, signal });
  window.addEventListener('blur', stop, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, { signal });
  reduced.addEventListener('change', stop, { signal });
  pointer.addEventListener('change', stop, { signal });
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    stop();
    controller.abort();
  };
  window.addEventListener('pagehide', event => { if (event.persisted) stop(); else cleanup(); }, { signal });
  document.addEventListener('astro:before-swap', cleanup, { once: true, signal });
}
