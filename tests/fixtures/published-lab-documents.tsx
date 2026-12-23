import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DocumentsInsurancePrivacySection } from '../../src/components/zoovioPet/DocumentsInsurancePrivacySection';
import { createDefaultOwnerPrivacySettings } from '../../src/lib/zoovioPet';
import '../../src/index.css';
import '../../src/premium-ui.css';

const ownerId = 'fixture_owner';
const getIdToken = async () => 'synthetic-owner-token';
const privacySettings = createDefaultOwnerPrivacySettings(ownerId);
const noop = async () => {};

function Fixture() {
  const [petId, setPetId] = useState('fixture_luna');
  return <>
    <label>Perfil de mascota<select value={petId} onChange={event => setPetId(event.target.value)}>
      <option value="fixture_luna">Luna ficticia</option>
      <option value="fixture_milo">Milo ficticio</option>
    </select></label>
    <DocumentsInsurancePrivacySection key={petId} petId={petId}
      petName={petId === 'fixture_luna' ? 'Luna ficticia' : 'Milo ficticio'}
      isCloudMode userId={ownerId} getIdToken={getIdToken} clinicalDocs={[]} ownerEntries={[]} privacySettings={privacySettings}
      onSaveInsurancePolicy={noop} onSaveOwnerVaultDocument={noop} onDeleteOwnerEntry={noop}
      onSavePrivacySettings={noop} onExportFullPortabilityJson={noop} />
  </>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
