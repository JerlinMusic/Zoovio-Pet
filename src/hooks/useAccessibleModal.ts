import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'details > summary:first-of-type',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isAvailable(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  return el.isConnected && !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
    !el.matches(':disabled, [aria-disabled="true"]') &&
    style.visibility === 'visible' && el.getClientRects().length > 0;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => {
      if (!isAvailable(el)) return false;
      const nativeDisclosure = el.matches('details > summary:first-of-type')
        && !el.hasAttribute('tabindex');
      if (el.tabIndex < 0 && !nativeDisclosure) return false;
      // Controls hidden inside a closed disclosure must not participate in the focus trap.
      for (let node = el.parentElement; node && container.contains(node); node = node.parentElement) {
        if (node.matches('details:not([open])') && !node.querySelector(':scope > summary')?.contains(el)) {
          return false;
        }
      }
      return true;
    }
  );
}

// Keep scroll locking and keyboard handling owned by the topmost shared dialog.
const modalStack: symbol[] = [];
let originalBodyOverflow = '';

export function useAccessibleModal(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  skipRestoreFocusRef?: RefObject<boolean>
) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const token = Symbol('modal');
    if (modalStack.length === 0) originalBodyOverflow = document.body.style.overflow;
    modalStack.push(token);
    document.body.style.overflow = 'hidden';
    const isTopmost = () => modalStack[modalStack.length - 1] === token;
    const containerAtOpen = containerRef.current;

    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container || !isTopmost()) return;
      const focusables = getFocusableElements(container);
      const preferred = focusables.find(el => el.hasAttribute('data-zoovio-autofocus'));
      if (preferred || focusables.length > 0) {
        (preferred || focusables[0]).focus({preventScroll:true});
      } else {
        container.focus({preventScroll:true});
      }
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container || !isTopmost()) return;

      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          event.preventDefault();
          container.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const keepFocusInside = (event: FocusEvent) => {
      const container = containerRef.current;
      if (!container || !isTopmost() || !(event.target instanceof Node) || container.contains(event.target)) return;
      (getFocusableElements(container)[0] || container).focus({preventScroll:true});
    };
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', keepFocusInside);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', keepFocusInside);
      const wasTopmost = isTopmost();
      const index = modalStack.indexOf(token);
      if (index !== -1) modalStack.splice(index, 1);
      if (modalStack.length === 0) document.body.style.overflow = originalBodyOverflow;

      const prevEl = previousFocusRef.current;
      const restoreToStack = modalStack[modalStack.length - 1];
      // A selected search result performs in-page navigation and owns the next focus target.
      // Do not steal focus back to the search trigger after that destination has been revealed.
      if (wasTopmost && !skipRestoreFocusRef?.current && prevEl && isAvailable(prevEl)) {
        window.setTimeout(() => {
          const active = document.activeElement;
          if (modalStack[modalStack.length - 1] === restoreToStack && isAvailable(prevEl) &&
              (active === document.body || !active?.isConnected || containerAtOpen?.contains(active))) {
            prevEl.focus({ preventScroll: true });
          }
        }, 0);
      }
    };
  }, [open, containerRef]);
}
