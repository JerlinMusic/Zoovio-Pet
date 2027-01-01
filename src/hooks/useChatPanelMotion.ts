import { useLayoutEffect, useState, type RefObject, type TransitionEvent } from 'react';

type PanelPhase = 'hidden' | 'entering' | 'open' | 'closing';
const CLOSE_FALLBACK_MS = 360;
const PANEL_MARGIN = 12;

/** Measure in layout-viewport coordinates even while the keyboard shifts the visual viewport. */
export function useChatPanelPlacement(
  present: boolean,
  panelRef: RefObject<HTMLElement | null>,
  anchorRef: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    if (!present) return;
    const panel = panelRef.current;
    const anchor = anchorRef.current;
    if (!panel || !anchor) return;
    const viewport = window.visualViewport;
    const dock = anchor.closest('.zoovio-floating-actions');
    const widgetRoot = anchor.closest('.petbot-root');
    let frame = 0;

    function measure() {
      if (!panel || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const fixedHost = dock && getComputedStyle(dock).position === 'fixed' ? dock : widgetRoot;
      const hostStyle = fixedHost && getComputedStyle(fixedHost);
      const hostRect = fixedHost?.getBoundingClientRect();
      const hostRight = hostStyle ? parseFloat(hostStyle.right) : NaN;
      const hostBottom = hostStyle ? parseFloat(hostStyle.bottom) : NaN;
      // A reserved root scrollbar gutter can remain included in clientWidth.
      // Resolve the fixed coordinate edge from the real dock and its CSS insets.
      const layoutWidth = hostRect && Number.isFinite(hostRight) ? hostRect.right + hostRight
        : document.documentElement.clientWidth || window.innerWidth;
      const layoutHeight = hostRect && Number.isFinite(hostBottom) ? hostRect.bottom + hostBottom
        : document.documentElement.clientHeight || window.innerHeight;
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? layoutWidth;
      const height = viewport?.height ?? layoutHeight;
      const bottom = Math.min(top + height, layoutHeight);
      const right = Math.min(left + width, layoutWidth);
      // Compact screens need almost the full usable width for the chat controls;
      // the panel may extend past its button's right edge but never the viewport.
      const horizontalMargin = width <= 360 ? 4 : width <= 420 ? 8 : PANEL_MARGIN;
      const topMargin = width <= 420 ? 8 : PANEL_MARGIN;
      const compactGutterOffset = width <= 420 ? PANEL_MARGIN - horizontalMargin : 0;
      const panelRight = Math.min(right - horizontalMargin, Math.max(left + horizontalMargin, rect.right + compactGutterOffset));
      // During typing, the launcher can be behind the on-screen keyboard. Pin to
      // the visible bottom instead, keeping the input and send action reachable.
      const dockBox = dock?.getBoundingClientRect();
      const dockTop = dockBox && dockBox.height > 0 ? dockBox.top : rect.top;
      const panelBottom = Math.max(top, Math.min(dockTop - (width <= 420 ? 8 : 10), rect.top - (width <= 420 ? 8 : 10), bottom - topMargin));
      const anchorX = Math.min(right - PANEL_MARGIN, Math.max(left + PANEL_MARGIN, rect.left + rect.width / 2));
      const anchorY = Math.min(bottom, Math.max(top, rect.top + rect.height / 2));
      panel.style.setProperty('--zv-floating-right', `${layoutWidth - panelRight}px`);
      panel.style.setProperty('--zv-floating-bottom', `${layoutHeight - panelBottom}px`);
      panel.style.setProperty('--zv-floating-max-width', `${Math.max(0, panelRight - left - horizontalMargin)}px`);
      panel.style.setProperty('--zv-floating-max-height', `${Math.max(0, panelBottom - top - topMargin)}px`);
      panel.style.setProperty('--zv-floating-anchor-x', `${anchorX - panelRight}px`);
      panel.style.setProperty('--zv-floating-anchor-y', `${anchorY - panelBottom}px`);
    }
    function schedule() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    }

    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(anchor);
    if (dock && dock !== anchor) observer?.observe(dock);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [present, panelRef, anchorRef]);
}

export function useChatPanelMotion(open: boolean) {
  const [phase, setPhase] = useState<PanelPhase>('hidden');

  useLayoutEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let firstFrame = 0;
    let secondFrame = 0;
    let timer = 0;
    function skipMotion() {
      if (!preference.matches && !document.hidden) return false;
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(timer);
      setPhase(open ? 'open' : 'hidden');
      return true;
    }
    if (!skipMotion()) {
      if (open) {
        setPhase(previous => previous === 'closing' ? 'open' : 'entering');
        firstFrame = window.requestAnimationFrame(() => {
          secondFrame = window.requestAnimationFrame(() => setPhase('open'));
        });
      } else {
        setPhase(previous => previous === 'open' ? 'closing' : 'hidden');
        timer = window.setTimeout(() => setPhase('hidden'), CLOSE_FALLBACK_MS);
      }
    }
    preference.addEventListener('change', skipMotion);
    document.addEventListener('visibilitychange', skipMotion);
    return () => {
      preference.removeEventListener('change', skipMotion);
      document.removeEventListener('visibilitychange', skipMotion);
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(timer);
    };
  }, [open]);

  const onPanelTransitionEnd = (event: TransitionEvent<HTMLElement>) => {
    if (event.target === event.currentTarget && event.propertyName === 'transform' && !open && phase === 'closing') {
      setPhase('hidden');
    }
  };

  return {
    phase: open && phase === 'hidden' ? 'entering' : phase,
    present: open || phase !== 'hidden',
    onPanelTransitionEnd,
  };
}
