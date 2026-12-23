import { PawPrint } from 'lucide-react';

/** Decorative fallback; the containing profile already supplies the accessible name. */
export function AvatarInitial({ name }: { name?: string }) {
  const initial = Array.from((name || '').trim())[0]?.toLocaleUpperCase('es-CO') || 'Z';
  return (
    <span className="zoovio-avatar-initial" aria-hidden="true">
      <PawPrint className="zoovio-avatar-initial-paw" aria-hidden="true" focusable="false" />
      <span className="zoovio-avatar-initial-letter">{initial}</span>
    </span>
  );
}
