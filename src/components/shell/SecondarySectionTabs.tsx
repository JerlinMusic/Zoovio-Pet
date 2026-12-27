import React from 'react';

/**
 * Fila de pestañas de una sección principal y sus secundarias.
 * Las secciones secundarias salieron del menú principal en la simplificación
 * estructural (2026-12-26), pero siguen a un clic desde su sección hermana.
 */
export function SecondarySectionTabs<T extends string>({
  tabs,
  activeId,
  onSelect,
  extra,
}: {
  tabs: readonly { id: T; label: string; shortLabel: string }[];
  activeId: T;
  onSelect: (id: T) => void;
  extra?: React.ReactNode;
}) {
  if (tabs.length === 0 && !extra) return null;
  return (
    <nav className="zv-vet-subtabs zv-secondary-tabs" aria-label="Secciones relacionadas">
      {tabs.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={activeId === item.id ? 'page' : undefined}
          className={`zv-vet-subtab ${activeId === item.id ? 'is-active' : ''}`}
          onClick={() => onSelect(item.id)}
        >
          {item.shortLabel}
        </button>
      ))}
      {extra}
    </nav>
  );
}
