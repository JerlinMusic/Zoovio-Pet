export function workspaceScrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
}

/** Keep visible headings in place; deliberate shortcuts still reveal their destination. */
export function revealWorkspaceTarget(target: HTMLElement, focus = false, alignStart = false) {
  if (!target.getClientRects().length || target.closest('[hidden]')) return false;
  if (focus) target.focus({ preventScroll: true });
  const bounds = target.getBoundingClientRect();
  const header = document.querySelector('.institutional-header')?.getBoundingClientRect();
  const viewportTop = Math.max(0, window.visualViewport?.offsetTop ?? 0);
  const safeTop = Math.max(viewportTop, header?.bottom ?? 0) + 12;
  const safeBottom = viewportTop + (window.visualViewport?.height ?? window.innerHeight) - 12;
  // Treat a large section as visible when its heading/start is visible.
  const visibleEnd = bounds.top + Math.min(bounds.height, 40);
  if ((alignStart && Math.abs(bounds.top - safeTop) > 1) || bounds.top < safeTop || visibleEnd > safeBottom) {
    window.scrollTo({
      top: Math.max(0, window.scrollY + bounds.top - safeTop),
      behavior: workspaceScrollBehavior(),
    });
  }
  return true;
}

/** Wait for a lazy destination without timers moving the viewport after a new interaction. */
export function queueWorkspaceReveal(find: () => HTMLElement | null, focus = false, onReveal?: () => void, alignStart = false) {
  let frame = 0;
  let settleFrame = 0;
  let timeout = 0;
  let watcher: MutationObserver | undefined;
  function cleanup() {
    window.cancelAnimationFrame(frame);
    window.cancelAnimationFrame(settleFrame);
    window.clearTimeout(timeout);
    watcher?.disconnect();
    for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
      window.removeEventListener(event, cleanup, true);
    }
  }
  const check = () => {
    const target = find();
    if (target && revealWorkspaceTarget(target, focus, alignStart)) {
      cleanup();
      onReveal?.();
    }
  };
  frame = window.requestAnimationFrame(() => {
    settleFrame = window.requestAnimationFrame(() => {
      watcher = new MutationObserver(() => {
        window.cancelAnimationFrame(settleFrame);
        settleFrame = window.requestAnimationFrame(check);
      });
      const root = document.getElementById('main-content');
      if (root) watcher.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'style'] });
      check();
    });
  });
  timeout = window.setTimeout(cleanup, 1800);
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(event, cleanup, { capture: true, passive: true });
  }
  return cleanup;
}
