function initializeHeader() {
  const header = document.querySelector<HTMLElement>('[data-header-slot] .site-header');
  const menu = header?.querySelector<HTMLButtonElement>('.header-menu-toggle');
  const navigation = header?.querySelector<HTMLElement>('.site-navigation');
  if (!header || !menu || !navigation || header.dataset.headerReady) return;

  const controller = new AbortController();
  const { signal } = controller;
  const compact = matchMedia('(max-width: 640px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let request = 0;
  let lastTime = 0;
  let current = 16 * (1 - Math.min(Math.max(scrollY, 0) / 64, 1));
  let target = current;
  let open = false;
  let disposed = false;

  const setOpen = (next: boolean, returnFocus = false) => {
    open = compact.matches && next;
    header.dataset.menuOpen = String(open);
    menu.setAttribute('aria-expanded', String(open));
    navigation.inert = compact.matches && !open;
    if (returnFocus && compact.matches) menu.focus({ preventScroll: true });
  };

  const paint = () => header.style.setProperty('--header-offset', `${current.toFixed(2)}px`);
  const frame = (now: number) => {
    request = 0;
    if (disposed) return;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
    lastTime = now;
    current += (target - current) * (1 - Math.exp(-18 * dt));
    if (Math.abs(target - current) < 0.02) current = target;
    paint();
    if (current !== target) request = requestAnimationFrame(frame);
    else lastTime = 0;
  };

  const syncPosition = () => {
    target = 16 * (1 - Math.min(Math.max(scrollY, 0) / 64, 1));
    if (reduced.matches || document.hidden) {
      cancelAnimationFrame(request);
      request = 0;
      lastTime = 0;
      current = target;
      paint();
    } else if (!request && Math.abs(target - current) > 0.01) {
      request = requestAnimationFrame(frame);
    }
  };

  header.dataset.headerReady = 'true';
  setOpen(false);
  paint();
  menu.addEventListener('click', () => setOpen(!open), { signal });
  navigation.addEventListener('click', event => {
    if ((event.target as Element).closest('a')) setOpen(false);
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (open && event.target instanceof Node && !header.contains(event.target)) setOpen(false);
  }, { passive: true, signal });
  document.addEventListener('keydown', event => {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      setOpen(false, true);
    }
  }, { signal });
  document.addEventListener('focusin', event => {
    if (open && event.target instanceof Node && !header.contains(event.target)) setOpen(false);
  }, { signal });
  compact.addEventListener('change', () => {
    const focusInNavigation = navigation.contains(document.activeElement);
    setOpen(false, compact.matches && focusInNavigation);
    syncPosition();
  }, { signal });
  reduced.addEventListener('change', syncPosition, { signal });
  window.addEventListener('scroll', syncPosition, { passive: true, signal });
  window.addEventListener('pageshow', () => { setOpen(false); syncPosition(); }, { signal });
  document.addEventListener('visibilitychange', syncPosition, { signal });
  const cleanup = () => {
    disposed = true;
    controller.abort();
    cancelAnimationFrame(request);
    navigation.inert = false;
    delete header.dataset.headerReady;
    delete header.dataset.menuOpen;
    header.style.removeProperty('--header-offset');
  };
  document.addEventListener('astro:before-swap', cleanup, { once: true, signal });
  window.addEventListener('pagehide', event => { if (!event.persisted) cleanup(); }, { signal });
}

initializeHeader();
document.addEventListener('astro:page-load', initializeHeader);
window.addEventListener('pageshow', initializeHeader);
