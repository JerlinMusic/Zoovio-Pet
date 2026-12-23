export const FORM_OFFLINE_MESSAGE = 'Sin conexión. Lo escrito sigue en este formulario. Reconecta antes de enviar.';
export const FORM_UNCONFIRMED_MESSAGE = 'No se pudo confirmar el guardado. Lo escrito sigue en este formulario. Revisa si el registro aparece al reconectar antes de volver a enviarlo.';

export function isFormOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Keep one write in flight across the current editor, including submits in the same event turn. */
export function createFormSubmitGate() {
  let active: symbol | undefined;
  return {
    tryAcquire() {
      if (active) return undefined;
      const token = Symbol('form-submit');
      active = token;
      return () => { if (active === token) active = undefined; };
    },
    hasPending: () => active !== undefined,
  };
}

export function describeFormFailure(error: unknown, fallback: string) {
  const code = (typeof error === 'object' && error !== null && 'code' in error)
    ? String(error.code).split('/').at(-1)
    : undefined;
  if (isFormOffline() || code === 'unavailable' || code === 'network-request-failed' || code === 'deadline-exceeded') {
    return FORM_UNCONFIRMED_MESSAGE;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
