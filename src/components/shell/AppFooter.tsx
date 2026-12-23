import React from 'react';

interface AppFooterProps {
  compact?: boolean;
  onOpenHelpCenter?: () => void;
  onOpenFeedbackModal?: () => void;
}

export const AppFooter: React.FC<AppFooterProps> = ({
  compact = false,
  onOpenHelpCenter,
  onOpenFeedbackModal,
}) => {
  return (
    <footer className={`zoovio-footer ${compact ? 'is-compact' : ''}`}>
      <div className="zoovio-footer-inner">
        <p className="zoovio-footer-copy">© 2026 Zoovio Pet Colombia. Todos los derechos reservados.</p>
        {(onOpenHelpCenter || onOpenFeedbackModal) ? (
          <div className="zoovio-footer-links">
            {onOpenHelpCenter ? (
              <button
                type="button"
                className="zoovio-footer-link-btn"
                onClick={onOpenHelpCenter}
              >
                Centro de ayuda y FAQ
              </button>
            ) : null}
            {onOpenFeedbackModal ? (
              <button
                type="button"
                className="zoovio-footer-link-btn"
                onClick={onOpenFeedbackModal}
              >
                Reportar error o feedback
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </footer>
  );
};


