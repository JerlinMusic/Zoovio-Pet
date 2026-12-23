import React from 'react';
import { createRoot } from 'react-dom/client';
import { deferRecoverableOwnerFeature } from '../../src/components/RecoverableOwnerFeature';

let attempts = 0;
const permanentFailure = new URLSearchParams(window.location.search).has('persistent');
const Chat = deferRecoverableOwnerFeature('Chat directo con veterinaria', async () => {
  document.body.dataset.chatAttempts = String(++attempts);
  if (attempts === 1 || permanentFailure) {
    throw new TypeError('Failed to fetch dynamically imported module');
  }
  return { default: () => <h2>Conversaciones activas</h2> };
});
const Reservations = deferRecoverableOwnerFeature('Reservas y chat', async () => ({
  default: () => <>
    <h1>Mis citas y estado de reservas</h1>
    <label>Nota de reserva<input /></label>
    <Chat />
  </>,
}));

createRoot(document.getElementById('root')!).render(<Reservations />);
