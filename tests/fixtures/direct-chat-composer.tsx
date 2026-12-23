import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Timestamp } from 'firebase/firestore';
import { DirectChatSection, type DirectChatDrafts } from '../../src/components/DirectChatSection';
import { OwnerFloatingChat } from '../../src/components/OwnerFloatingChat';
import type { Appointment, ChatMessage, ChatThread } from '../../src/types/zoovioPet';
import '../../src/index.css';
import '../../src/premium-ui.css';

const query = new URLSearchParams(location.search);
const view = query.get('view') ?? 'floating';
const isFloating = view === 'floating';
const viewerRole = view === 'vet' || view === 'vet-inbox' ? 'vet' : 'owner';
const vetInbox = view === 'vet-inbox';
const thread = {
  id: 'thread-fixture', ownerName: 'Tutor ficticio', clinicName: 'Veterinaria ficticia',
  petName: 'Luna de prueba', clinicId: 'clinic-fixture', clinicOwnerId: 'vet-fixture',
  ownerId: 'owner-fixture', petId: 'pet-fixture', lastSenderRole: 'owner',
  lastMessage: 'Mensaje sintético 38',
  lastMessageAt: Timestamp.fromDate(new Date('2026-12-07T17:42:00Z')),
} satisfies ChatThread;
const messages: ChatMessage[] = Array.from({ length: 38 }, (_, index) => ({
  id: 'message-' + index, threadId: thread.id, ownerId: thread.ownerId, clinicOwnerId: thread.clinicOwnerId,
  senderId: index % 2 ? thread.ownerId : thread.clinicOwnerId,
  senderName: index % 2 ? thread.ownerName : thread.clinicName, senderRole: index % 2 ? 'owner' : 'vet',
  text: 'Mensaje sintético ' + (index + 1), messageType: index === 9 ? 'aviso_cita' : 'texto', healthStatus: '',
  attachmentPacketId: '', attachmentTitle: '',
}));

const archivedThread = {
  ...thread, id: 'thread-archived-fixture', clinicName: 'Centro Veterinario Sur',
  clinicId: 'clinic-sur', clinicOwnerId: 'vet-sur', archivedByOwner: true,
  unreadOwnerCount: 2, lastMessage: 'Historial solo de Sur',
  lastMessageAt: Timestamp.fromDate(new Date('2026-12-06T12:10:00Z')),
} satisfies ChatThread;
const archivedMessages = [{
  ...messages[0], id: 'sur-only', threadId: archivedThread.id,
  clinicOwnerId: archivedThread.clinicOwnerId, senderId: archivedThread.clinicOwnerId,
  senderName: archivedThread.clinicName, text: 'Historial solo de Sur',
}];
const inbox = vetInbox || query.has('inbox');
const messagesByThread = {
  [thread.id]: messages,
  [archivedThread.id]: vetInbox ? archivedMessages.map(message => ({
    ...message, senderRole: 'owner' as const, senderId: thread.ownerId, senderName: 'Tutor archivado',
  })) : archivedMessages,
};

const appointment = {
  id: 'appointment-fixture', ownerId: thread.ownerId, ownerName: thread.ownerName,
  petId: thread.petId, petName: thread.petName, petSpecies: 'Canino',
  clinicId: thread.clinicId, clinicName: thread.clinicName, clinicOwnerId: thread.clinicOwnerId,
  packetId: '', reason: 'Consulta de prueba', requestedDate: '2026-12-12', requestedTime: '10:30',
  status: 'confirmada', clinicNotes: '', ownerNotes: '',
} satisfies Appointment;

function Fixture() {
  const [open, setOpen] = useState(false);
  const [selected, selectThread] = useState(vetInbox && query.has('archivedDeepLink') ? archivedThread.id : thread.id);
  const [threads, setThreads] = useState<ChatThread[]>(inbox ? [vetInbox ? { ...archivedThread, archivedByVet: true, ownerName: 'Tutor archivado', unreadVetCount: 1, clinicOwnerId: thread.clinicOwnerId } : archivedThread, thread] : [thread]);
  const [drafts, setDrafts] = useState<DirectChatDrafts>({});
  const sendingRef = useRef(false);
  const chat = <DirectChatSection
    viewerRole={viewerRole} compactLayout={viewerRole === 'owner' || vetInbox} floating={isFloating}
    isCloudMode={false} interactionActive={!isFloating || open}
    openRequestNonce={inbox && !query.has('archivedDeepLink') ? 0 : 1}
    threads={threads} selectedThreadId={selected} onSelectThread={selectThread}
    onToggleArchiveThread={(row, archived) => setThreads(current =>
      current.map(item => item.id === row.id ? { ...item, [viewerRole === 'vet' ? 'archivedByVet' : 'archivedByOwner']: archived } : item))}
    messages={messagesByThread[selected] ?? []} messagesByThread={messagesByThread} attachments={[]} clinics={[]} appointments={query.has('sinCitas') ? [] : [appointment]} packets={[]}
    sharedComposer={{ drafts, setDrafts, sendingRef }}
    activePetId={thread.petId} activePetName={thread.petName}
    onStartThreadWithClinic={async () => thread.id} onSendMessage={async () => {}}
  />;
  return isFloating ? (
    <div className="zoovio-floating-actions">
      <OwnerFloatingChat open={open} unreadCount={0} onOpen={() => setOpen(true)} onMinimize={() => setOpen(false)}>
        {chat}
      </OwnerFloatingChat>
    </div>
  ) : chat;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
