import React from 'react';
import { Lock, ShieldAlert } from 'lucide-react';

interface ClinicalPermissionAlertProps {
  title: string;
  message: string;
  compact?: boolean;
}

export function ClinicalPermissionAlert({
  title,
  message,
  compact = false,
}: ClinicalPermissionAlertProps) {
  return (
    <div
      className={`clinic-permission-alert${compact ? ' is-compact' : ''}`}
      role="alert"
      aria-live="polite"
    >
      <span className="clinic-permission-alert-icon" aria-hidden="true">
        {compact ? <Lock size={15} /> : <ShieldAlert size={18} />}
      </span>
      <div className="clinic-permission-alert-body">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
    </div>
  );
}
