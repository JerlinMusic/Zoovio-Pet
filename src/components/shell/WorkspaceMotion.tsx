import { allowsBackgroundWork } from '../../lib/signatureExperience';
import { workspaceScrollBehavior } from '../../lib/workspaceViewport';
import { memo, useEffect, useRef } from 'react';

/** Keep the workspace mounted and give feedback without resizing content. */
export const WorkspaceMotion = memo(function WorkspaceMotion({ route }: { route: string }) {
  const marker = useRef<HTMLSpanElement>(null);
  const previousRoute = useRef(route);
  useEffect(() => {
    const changed = previousRoute.current !== route;
    previousRoute.current = route;
    const main = marker.current?.closest('main');
    if (!main) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const visible = (el: HTMLElement) => el.getClientRects().length > 0 && !el.closest('[hidden]');
    const nav = 'nav,[role="navigation"]';
    for (const strip of main.querySelectorAll<HTMLElement>(nav)) {
      const target = Array.from(strip.querySelectorAll<HTMLElement>('button[aria-current="page"], button[aria-current="true"]')).find(visible);
      if (!target) continue;
      for (let scroller = target.parentElement; scroller && scroller !== main; scroller = scroller.parentElement) {
        const overflow = window.getComputedStyle(scroller).overflowX;
        if (!/(auto|scroll)/.test(overflow) || scroller.scrollWidth <= scroller.clientWidth) continue;
        const bounds = scroller.getBoundingClientRect();
        const item = target.getBoundingClientRect();
        const delta = item.left < bounds.left ? item.left - bounds.left - 8
          : item.right > bounds.right ? item.right - bounds.right + 8 : 0;
        if (delta) scroller.scrollBy({ left: delta, behavior: workspaceScrollBehavior() });
        break;
      }
    }
    if (!changed || preference.matches || !allowsBackgroundWork()) return;
    const content = Array.from(main.querySelectorAll<HTMLElement>('[data-workspace-content]')).find(visible);
    if (!content || typeof content.animate !== 'function') return;
    const bounds = content.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
    const style = window.getComputedStyle(content);
    const duration = Number.parseFloat(style.getPropertyValue('--zv-motion-workspace')) || 280;
    const easing = style.getPropertyValue('--zv-motion-ease').trim() || 'cubic-bezier(0.16, 1, 0.3, 1)';
    const animation = content.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration, easing }
    );
    const cancel = () => { if (preference.matches || document.hidden) animation.cancel(); };
    preference.addEventListener('change', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      preference.removeEventListener('change', cancel);
      document.removeEventListener('visibilitychange', cancel);
      animation.cancel();
    };
  }, [route]);
  return <span ref={marker} hidden aria-hidden="true" />;
});
