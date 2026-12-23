import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { PetBotWidget } from '../../src/components/PetBotWidget';
import '../../src/index.css';
import '../../src/premium-ui.css';

function Fixture() {
  const vet = new URLSearchParams(location.search).get('role') === 'vet';
  const [target, setTarget] = useState('');
  const [toolsHost, setToolsHost] = useState<HTMLDivElement | null>(null);
  return <>
    <PetBotWidget portalMode={vet ? 'vet' : 'owner'} petPassContext={{ portalMode: vet ? 'vet' : 'owner' }} ownerPets={[]} activePetId=""
      getAuthToken={async () => null} canSaveClinicalOcr={false} onSaveOcrRecord={async () => {}}
      onSaveReminder={async () => {}} onNavigateOwnerTab={setTarget}
      onVetToolsHostChange={vet ? setToolsHost : undefined} />
    {toolsHost ? createPortal(<p role="region" aria-label="Herramientas locales de prueba">Expediente local de prueba</p>, toolsHost) : null}
    <p aria-label="Destino local">{target}</p>
  </>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);
