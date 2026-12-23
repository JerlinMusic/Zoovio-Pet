import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MessageSquare, Minus } from 'lucide-react';
import { useChatPanelMotion, useChatPanelPlacement } from '../hooks/useChatPanelMotion';
import './owner-floating-chat.css';
import './floating-chat-motion.css';

export function OwnerFloatingChat({
  open, unreadCount, onOpen, onMinimize, children, viewerRole = 'owner',
}: {
  open: boolean;
  unreadCount: number;
  onOpen: () => void;
  onMinimize: () => void;
  children: ReactNode;
  viewerRole?: 'owner' | 'vet';
}) {
  const panelId = useId();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollPosition = useRef({ body: 0, stream: 0 });
  const [hasOpened, setHasOpened] = useState(false);
  const motion = useChatPanelMotion(open);
  const showPanel = motion.present || hasOpened;
  useChatPanelPlacement(motion.present, panelRef, launcherRef);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!open) {
      body?.querySelectorAll('audio').forEach(audio => audio.pause());
      return;
    }
    setHasOpened(true);
    if (body) {
      body.scrollTop = scrollPosition.current.body;
      const stream = body.querySelector<HTMLElement>('.direct-chat-stream');
      if (stream) stream.scrollTop = scrollPosition.current.stream;
    }
    // Keep the virtual keyboard closed until the user chooses the composer.
    headingRef.current?.focus({ preventScroll: true });
  }, [open]);

  function minimize() {
    const body = bodyRef.current;
    if (body) {
      scrollPosition.current.body = body.scrollTop;
      scrollPosition.current.stream = body.querySelector<HTMLElement>('.direct-chat-stream')?.scrollTop ?? 0;
    }
    // Move focus before hiding the panel; switching to PetBot does not use this path.
    launcherRef.current?.focus({ preventScroll: true });
    onMinimize();
  }

  const label = viewerRole === 'vet' ? 'Chat con tutores' : 'Chat con veterinaria';
  const title = viewerRole === 'vet' ? 'Abrir chat directo con tutores' : 'Abrir chat directo con veterinaria';
  const minimizeLabel = `Minimizar ${label.toLowerCase()}`;
  return (
    <>
      <button ref={launcherRef} type="button" className={viewerRole === 'vet' ? 'direct-chat-launcher clinic-chat-launcher' : 'direct-chat-launcher'}
        aria-label={unreadCount > 0
          ? `${title}, ${unreadCount} ${unreadCount === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}`
          : title}
        aria-expanded={open} aria-controls={showPanel ? panelId : undefined}
        title={viewerRole === 'vet' ? 'Chat directo con tutores' : 'Chat directo con veterinaria'} onClick={open ? minimize : onOpen}>
        <MessageSquare size={24} aria-hidden="true" />
        <span className="direct-chat-launcher-label" aria-hidden="true">{viewerRole === 'vet' ? label : 'Chat veterinaria'}</span>
        {unreadCount > 0 && (
          <span className="direct-chat-unread-badge" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>
      {showPanel && (
        <section ref={panelRef} id={panelId} className="owner-floating-chat" role="dialog" aria-labelledby={headingId}
          data-chat-panel-phase={motion.phase} hidden={!motion.present}
          inert={!open} aria-hidden={!open || undefined} onTransitionEnd={motion.onPanelTransitionEnd}
          onKeyDown={event => {
            if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            minimize();
          }}>
          <header className="owner-floating-chat-header">
            <h2 id={headingId} ref={headingRef} tabIndex={-1}>{label}</h2>
            <button type="button" className="pp-btn alt owner-floating-chat-minimize"
              aria-label={minimizeLabel} title={minimizeLabel} onClick={minimize}>
              <Minus size={20} aria-hidden="true" />
            </button>
          </header>
          <div ref={bodyRef} className="owner-floating-chat-body" onScrollCapture={event => {
            if (!open || !(event.target instanceof HTMLElement)) return;
            if (event.target === event.currentTarget) scrollPosition.current.body = event.target.scrollTop;
            else if (event.target.matches('.direct-chat-stream')) scrollPosition.current.stream = event.target.scrollTop;
          }}>{children}</div>
        </section>
      )}
    </>
  );
}
