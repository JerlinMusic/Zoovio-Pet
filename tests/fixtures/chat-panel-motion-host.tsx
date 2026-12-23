import React, { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OwnerFloatingChat } from '../../src/components/OwnerFloatingChat';
import { PetBotWidget } from '../../src/components/PetBotWidget';
import '../../src/index.css';
import '../../src/premium-ui.css';

function Fixture() {
  const [chatOpen, setChatOpen] = useState(false);
  const [petBotOpen, setPetBotOpen] = useState(false);
  const [minimizeNonce, setMinimizeNonce] = useState(0);
  const [, setVetToolsHost] = useState<HTMLDivElement | null>(null);
  const handleBotOpen = useCallback((open: boolean) => {
    setPetBotOpen(open);
    if (open) setChatOpen(false);
  }, []);
  return <div className={`zoovio-floating-actions${petBotOpen ? ' is-petbot-open' : ''}`}>
    <OwnerFloatingChat viewerRole="vet" open={chatOpen && !petBotOpen} unreadCount={0}
      onOpen={() => {
        if (petBotOpen) setMinimizeNonce(previous => previous + 1);
        setChatOpen(true);
      }} onMinimize={() => setChatOpen(false)}>
      <p>Panel sintético de conversación</p>
    </OwnerFloatingChat>
    <PetBotWidget portalMode="vet" petPassContext={{ portalMode: 'vet', vetClinic: null }}
      ownerPets={[]} activePetId="" getAuthToken={async () => null} localToolsOnly
      canSaveClinicalOcr={false} onSaveOcrRecord={async () => {}} onSaveReminder={async () => {}}
      onNavigateOwnerTab={() => {}} onViewOpenChange={handleBotOpen}
      onVetToolsHostChange={setVetToolsHost} minimizeTriggerNonce={minimizeNonce}
    />
  </div>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);
