import React, { useId, useState } from 'react';

const meaning = 'Perfil registrado en Zoovio Pet';

/** Profile identity marker, not a verification of ownership or medical records. */
export function PetProfileBadge() {
  const [expanded, setExpanded] = useState(false);
  const descriptionId = useId();
  return (
    <span className="zv-pet-profile-badge-wrap">
      <button
        type="button"
        className="zv-pet-profile-badge-control"
        aria-label={meaning}
        aria-expanded={expanded}
        aria-controls={descriptionId}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setExpanded(true); }}
        onBlur={() => setExpanded(false)}
        onClick={(event) => setExpanded((open) => event.detail === 0 ? true : !open)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && expanded) {
            event.stopPropagation();
            setExpanded(false);
          }
        }}
      >
        <svg
          className="zv-pet-profile-badge"
          viewBox="0 0 24 24"
          role="img"
          aria-label="Perfil registrado en Zoovio Pet"
          focusable="false"
        >
          <title>Perfil registrado en Zoovio Pet</title>
          <path
            fill="currentColor"
            d="M10.62 1.7a2 2 0 0 1 2.76 0l1.38 1.32c.48.46 1.13.73 1.8.74l1.91.05a2 2 0 0 1 1.95 1.95l.05 1.91c.01.67.28 1.32.74 1.8l1.32 1.38a2 2 0 0 1 0 2.76l-1.32 1.38c-.46.48-.73 1.13-.74 1.8l-.05 1.91a2 2 0 0 1-1.95 1.95l-1.91.05c-.67.01-1.32.28-1.8.74l-1.38 1.32a2 2 0 0 1-2.76 0l-1.38-1.32a2.71 2.71 0 0 0-1.8-.74l-1.91-.05a2 2 0 0 1-1.95-1.95l-.05-1.91a2.71 2.71 0 0 0-.74-1.8l-1.32-1.38a2 2 0 0 1 0-2.76l1.32-1.38c.46-.48.73-1.13.74-1.8l.05-1.91a2 2 0 0 1 1.95-1.95l1.91-.05a2.71 2.71 0 0 0 1.8-.74z"
          />
          <path className="zv-pet-profile-badge-tick" d="m7.7 12.1 2.8 2.8 5.75-5.75" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <span id={descriptionId} className="zv-pet-profile-badge-description" hidden={!expanded}>{meaning}</span>
    </span>
  );
}
