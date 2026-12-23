import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lock,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  ExternalLink,
} from 'lucide-react';
import type { PushPermissionStatus } from '../lib/fcm';
import { getSafeStandaloneAppUrl, isEmbeddedFrame } from '../lib/firebase';

interface NotificationPermissionGuideProps {
  permission: PushPermissionStatus;
  variant?: 'modal' | 'panel';
  onRetrySubscribe?: () => Promise<void> | void;
  subscribing?: boolean;
}

const GUIDE_STEPS = [
  {
    num: '01',
    title: 'Abre los controles del sitio en la barra de direcciones',
    detail:
      'Haz clic en el icono de candado o ajustes (a la izquierda de la URL de Zoovio Pet en tu navegador).',
    icon: Lock,
  },
  {
    num: '02',
    title: 'Ingresa a Permisos o Configuración del sitio',
    detail:
      'Selecciona «Permisos para este sitio» o «Configuración del sitio» en el menú desplegable.',
    icon: SlidersHorizontal,
  },
  {
    num: '03',
    title: 'Cambia Notificaciones a «Permitir»',
    detail:
      'Busca la fila de «Notificaciones» y cambia su estado de «Bloqueado» o «Preguntar» a «Permitir».',
    icon: Settings,
  },
  {
    num: '04',
    title: 'Aplica el cambio y comprueba el permiso',
    detail:
      'Recarga la pestaña si el navegador lo solicita y pulsa «Verificar permiso» para activar las alertas.',
    icon: RefreshCw,
  },
] as const;

export function NotificationPermissionGuide({
  permission,
  variant = 'panel',
  onRetrySubscribe,
  subscribing = false,
}: NotificationPermissionGuideProps) {
  const [expanded, setExpanded] = useState(permission === 'denied');
  const [livePermission, setLivePermission] = useState<PushPermissionStatus>(permission);
  const [checkFeedback, setCheckFeedback] = useState('');

  useEffect(() => {
    setLivePermission(permission);
    if (permission === 'denied') {
      setExpanded(true);
    }
  }, [permission]);

  const embedded = isEmbeddedFrame();
  const standaloneUrl = getSafeStandaloneAppUrl();

  if (livePermission === 'unsupported') {
    return (
      <div
        className={`notif-guide-box notif-guide-${variant} is-warning`}
        role="region"
        aria-label="Compatibilidad de notificaciones del navegador"
      >
        <div className="notif-guide-header-row">
          <div className="notif-guide-heading">
            <AlertTriangle size={16} aria-hidden="true" />
            <strong>Este navegador o vista embebida no admite notificaciones push</strong>
          </div>
        </div>
        <p className="notif-guide-lead">
          Abre Zoovio Pet directamente en una pestaña estándar de Chrome, Edge, Firefox o Safari (iOS
          16.4+ instalado en pantalla de inicio) para recibir avisos del sistema. Mientras tanto, tus
          recordatorios siguen guardándose dentro de la aplicación.
        </p>
        {embedded && standaloneUrl ? (
          <div className="notif-guide-actions">
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="pp-btn alt notif-guide-recheck-btn"
            >
              <ExternalLink size={14} aria-hidden="true" />
              Abrir en pestaña nueva
            </a>
          </div>
        ) : null}
      </div>
    );
  }

  const isDenied = livePermission === 'denied';
  const isGranted = livePermission === 'granted';

  const handleRecheck = async () => {
    setCheckFeedback('');
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setLivePermission('unsupported');
      return;
    }
    const current = window.Notification.permission as PushPermissionStatus;
    setLivePermission(current);
    if (current === 'granted') {
      setCheckFeedback('Permiso detectado como concedido. Activando suscripción de alertas…');
      await onRetrySubscribe?.();
    } else if (current === 'denied') {
      setCheckFeedback(
        'Sigue bloqueado en el navegador. Cambia «Notificaciones» a «Permitir» arriba en la barra de direcciones y recarga.'
      );
    } else {
      await onRetrySubscribe?.();
    }
  };

  return (
    <div
      className={`notif-guide-box notif-guide-${variant} ${
        isDenied ? 'is-denied' : isGranted ? 'is-granted' : ''
      }`}
      role="region"
      aria-label="Guía paso a paso para habilitar permisos de notificación"
    >
      <div className="notif-guide-header-row">
        <div className="notif-guide-heading">
          {isDenied ? (
            <AlertTriangle size={16} aria-hidden="true" />
          ) : isGranted ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <HelpCircle size={16} aria-hidden="true" />
          )}
          <div>
            <strong>
              {isDenied
                ? 'Permiso bloqueado: habilítalo manualmente en 4 pasos'
                : isGranted
                ? 'Permisos del navegador activos · Ver guía de respaldo'
                : 'Cómo habilitar permisos de notificación en tu navegador'}
            </strong>
            <p className="notif-guide-sub">
              {isDenied
                ? 'Tu navegador bloqueó las solicitudes automáticas. Sigue estos pasos para reactivar los recordatorios.'
                : 'Si el navegador no muestra el aviso emergente o rechazaste el permiso antes, puedes activarlo manualmente.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="pp-btn alt notif-guide-toggle-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? (
            <>
              <ChevronUp size={15} aria-hidden="true" />
              Ocultar guía
            </>
          ) : (
            <>
              <ChevronDown size={15} aria-hidden="true" />
              Ver pasos
            </>
          )}
        </button>
      </div>

      {expanded ? (
        <div className="notif-guide-body">
          <ol className="notif-guide-steps">
            {GUIDE_STEPS.map((step) => {
              const StepIcon = step.icon;
              return (
                <li key={step.num} className="notif-guide-step">
                  <div className="notif-guide-step-num tabular-nums" aria-hidden="true">
                    {step.num}
                  </div>
                  <div className="notif-guide-step-copy">
                    <div className="notif-guide-step-title">
                      <StepIcon size={14} aria-hidden="true" />
                      <span>{step.title}</span>
                    </div>
                    <p>{step.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="notif-guide-browsers">
            <strong>Referencia rápida por navegador:</strong>
            <ul>
              <li>
                <strong>Chrome / Edge (escritorio):</strong> Icono de ajustes junto a la URL →{' '}
                <em>Notificaciones</em> → <em>Permitir</em>.
              </li>
              <li>
                <strong>Safari (Mac / iOS):</strong> Ajustes → <em>Sitios web</em> →{' '}
                <em>Notificaciones</em> (en iPhone/iPad añade primero la app a la pantalla de inicio).
              </li>
              <li>
                <strong>Firefox / Android Chrome:</strong> Candado en la barra → <em>Permisos</em> →{' '}
                <em>Notificaciones</em> → <em>Permitir</em>.
              </li>
            </ul>
          </div>

          {onRetrySubscribe || (embedded && standaloneUrl) ? (
            <div className="notif-guide-actions">
              {onRetrySubscribe ? (
                <button
                  type="button"
                  className="pp-btn alt notif-guide-recheck-btn"
                  disabled={subscribing}
                  onClick={() => void handleRecheck()}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {subscribing ? 'Comprobando…' : 'Verificar permiso y activar'}
                </button>
              ) : null}
              {embedded && standaloneUrl ? (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pp-btn alt notif-guide-recheck-btn"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Abrir en pestaña nueva
                </a>
              ) : null}
              {checkFeedback ? (
                <span className="notif-guide-feedback" role="status">
                  {checkFeedback}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
