import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { sanitizeDocId } from '../lib/files';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  FIELD_LIMITS,
  type Appointment,
  type ChatMessage,
  type ChatThread,
  type Clinic,
  type Pet,
} from '../types/zoovioPet';

interface ClinicBookingsCardProps {
  uid: string;
  userName: string;
  pets: Pet[];
  activePet: Pet | null;
  clinics: Clinic[];
  onEnsureDefaultClinic: () => Promise<Clinic>;
}

const STATUS_NAMES: Record<Appointment['status'], string> = {
  solicitada: 'Pendiente de confirmación',
  confirmada: 'Confirmada',
  reprogramada: 'Reprogramada',
  cancelada: 'Cancelada',
  completada: 'Completada',
};

function displayDate(date: string): string {
  if (!date) return '';
  return date.split('-').reverse().join('/');
}

export function ClinicBookingsCard({
  uid,
  userName,
  pets,
  activePet,
  clinics,
  onEnsureDefaultClinic,
}: ClinicBookingsCardProps) {
  const [role, setRole] = useState<'owner' | 'clinic'>('owner');
  const [ownerAppointments, setOwnerAppointments] = useState<Appointment[]>([]);
  const [clinicAppointments, setClinicAppointments] = useState<Appointment[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [petInput, setPetInput] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  const [confirmActionKey, setConfirmActionKey] = useState<string | null>(null);

  // Chat dialog state
  const chatDialogRef = useRef<HTMLDialogElement | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Appointment | null>(null);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [chatFeedback, setChatFeedback] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const myClinic = useMemo(
    () => clinics.find((c) => c.ownerId === uid) || null,
    [clinics, uid]
  );

  const activeClinic = myClinic || clinics[0] || null;

  useEffect(() => {
    if (activePet && !petInput) {
      setPetInput(activePet.name);
    }
  }, [activePet, petInput]);

  // Listen to owner & clinic appointments
  useEffect(() => {
    const ownerQ = query(collection(db, 'appointments'), where('ownerId', '==', uid));
    const unsubOwner = onSnapshot(
      ownerQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
          .sort((a, b) =>
            `${b.requestedDate}${b.requestedTime}`.localeCompare(
              `${a.requestedDate}${a.requestedTime}`
            )
          );
        setOwnerAppointments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    );

    const clinicQ = query(collection(db, 'appointments'), where('clinicOwnerId', '==', uid));
    const unsubClinic = onSnapshot(
      clinicQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
          .sort((a, b) =>
            `${b.requestedDate}${b.requestedTime}`.localeCompare(
              `${a.requestedDate}${a.requestedTime}`
            )
          );
        setClinicAppointments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    );

    const thrOwnerQ = query(collection(db, 'chatThreads'), where('ownerId', '==', uid));
    const unsubThreads = onSnapshot(
      thrOwnerQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }));
        setThreads(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chatThreads')
    );

    return () => {
      unsubOwner();
      unsubClinic();
      unsubThreads();
    };
  }, [uid]);

  // Listen to messages of active chat thread
  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      return;
    }
    const msgPath = `chatThreads/${selectedThreadId}/messages`;
    const msgQ = query(
      collection(db, msgPath),
      where(role === 'clinic' ? 'clinicOwnerId' : 'ownerId', '==', uid)
    );
    const unsub = onSnapshot(
      msgQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, msgPath)
    );
    return () => unsub();
  }, [selectedThreadId, role, uid]);

  const bookings = role === 'clinic' ? clinicAppointments : ownerAppointments;

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPet = petInput.trim();
    const cleanReason = reason.trim();
    if (!cleanPet || cleanReason.length < 2 || !date || !time) {
      setFeedback('Completa todos los campos para solicitar la cita.');
      return;
    }

    const matchedPet =
      pets.find((p) => p.name.trim().toLocaleLowerCase('es') === cleanPet.toLocaleLowerCase('es')) ||
      activePet ||
      pets[0];

    if (!matchedPet) {
      setFeedback('Registra primero una mascota en el panel Mascotas.');
      return;
    }

    setBusy(true);
    setFeedback('');
    try {
      const clinic = activeClinic || (await onEnsureDefaultClinic());
      const apptId = sanitizeDocId('appt');
      await setDoc(doc(db, 'appointments', apptId), {
        ownerId: uid,
        ownerName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        petId: matchedPet.id,
        petName: cleanPet.slice(0, FIELD_LIMITS.PET_NAME_MAX),
        petSpecies: matchedPet.species,
        clinicId: clinic.id,
        clinicName: clinic.name,
        clinicOwnerId: clinic.ownerId,
        packetId: '',
        reason: cleanReason.slice(0, FIELD_LIMITS.REASON_MAX),
        requestedDate: date,
        requestedTime: time,
        status: 'solicitada',
        clinicNotes: '',
        ownerNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setReason('');
      setDate('');
      setTime('');
      setFeedback('Solicitud enviada. La veterinaria debe confirmar el horario.');
    } catch (err) {
      setFeedback('No se pudo enviar la solicitud. Intenta de nuevo.');
      handleFirestoreError(err, OperationType.CREATE, 'appointments');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (
    booking: Appointment,
    nextStatus: 'confirmada' | 'cancelada',
    clinicNote = ''
  ) => {
    setBusy(true);
    setFeedback('');
    setConfirmActionKey(null);
    try {
      if (role === 'clinic') {
        await updateDoc(doc(db, 'appointments', booking.id), {
          status: nextStatus,
          requestedDate: booking.requestedDate,
          requestedTime: booking.requestedTime,
          clinicNotes: clinicNote.slice(0, FIELD_LIMITS.APPT_NOTES_MAX),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'appointments', booking.id), {
          status: 'cancelada',
          ownerNotes: 'Cancelada por el tutor.',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      setFeedback('No se pudo actualizar el estado de la cita.');
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${booking.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenChat = async (booking: Appointment) => {
    setSelectedBooking(booking);
    setChatText('');
    setChatFeedback('');

    const existing = threads.find(
      (t) => t.petId === booking.petId && t.clinicId === booking.clinicId
    );
    if (existing) {
      setSelectedThreadId(existing.id);
    } else {
      const threadId = sanitizeDocId('thr');
      try {
        await setDoc(doc(db, 'chatThreads', threadId), {
          ownerId: booking.ownerId,
          ownerName: booking.ownerName,
          petId: booking.petId,
          petName: booking.petName,
          clinicId: booking.clinicId,
          clinicName: booking.clinicName,
          clinicOwnerId: booking.clinicOwnerId,
          lastMessage: `Chat iniciado sobre ${booking.petName}`,
          lastSenderRole: 'owner',
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSelectedThreadId(threadId);
      } catch (err) {
        setChatFeedback('No se pudo abrir el chat.');
        handleFirestoreError(err, OperationType.CREATE, `chatThreads/${threadId}`);
        return;
      }
    }

    chatDialogRef.current?.showModal();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThreadId || !selectedBooking) return;
    const clean = chatText.trim().slice(0, FIELD_LIMITS.CHAT_TEXT_MAX);
    if (!clean) return;

    setSendingChat(true);
    setChatFeedback('');
    try {
      const msgId = sanitizeDocId('msg');
      const senderRole = role === 'clinic' ? 'vet' : 'owner';
      await setDoc(doc(db, 'chatThreads', selectedThreadId, 'messages', msgId), {
        threadId: selectedThreadId,
        ownerId: selectedBooking.ownerId,
        clinicOwnerId: selectedBooking.clinicOwnerId,
        senderId: uid,
        senderName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        senderRole,
        messageType: 'texto',
        healthStatus: '',
        text: clean,
        attachmentPacketId: '',
        attachmentTitle: '',
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'chatThreads', selectedThreadId), {
        lastMessage: clean.slice(0, 300),
        lastSenderRole: senderRole,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setChatText('');
    } catch (err) {
      setChatFeedback('No se pudo enviar el mensaje.');
      handleFirestoreError(err, OperationType.WRITE, `chatThreads/${selectedThreadId}/messages`);
    } finally {
      setSendingChat(false);
    }
  };

  const clinicHeading = activeClinic
    ? role === 'clinic'
      ? `Agenda de ${activeClinic.name}`
      : `Citas con ${activeClinic.name}`
    : 'Citas y chat';

  return (
    <>
      <section className="card" id="clinicPanel">
        <div className="bar">
          <h2>{clinicHeading}</h2>
          <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => setRole((prev) => (prev === 'owner' ? 'clinic' : 'owner'))}
            >
              {role === 'owner' ? 'Vista clínica' : 'Vista tutor'}
            </button>
            <button
              type="button"
              className="pp-btn alt"
              id="refreshClinic"
              onClick={() => setFeedback('Citas actualizadas.')}
            >
              Actualizar citas
            </button>
          </div>
        </div>

        {role === 'owner' ? (
          <form onSubmit={handleBookAppointment}>
            <label className="pp-label">
              Nombre de la mascota
              <input
                className="pp-input"
                name="pet"
                list="petpass-pet-names"
                maxLength={60}
                value={petInput}
                onChange={(e) => setPetInput(e.target.value)}
                required
              />
              <datalist id="petpass-pet-names">
                {pets.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </label>
            <label className="pp-label">
              Motivo de la cita
              <input
                className="pp-input"
                name="reason"
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </label>
            <label className="pp-label">
              Fecha preferida
              <input
                className="pp-input"
                name="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>
            <label className="pp-label">
              Hora preferida (Bogotá)
              <input
                className="pp-input"
                name="time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="pp-btn" disabled={busy}>
              Solicitar cita
            </button>
          </form>
        ) : null}

        <p role="status">{feedback}</p>

        <div id="clinicBookings">
          {bookings.length === 0 ? (
            <p className="muted">Todavía no hay citas.</p>
          ) : (
            bookings.map((booking) => {
              const canCancel =
                booking.status === 'solicitada' ||
                booking.status === 'confirmada' ||
                booking.status === 'reprogramada';
              const isConfirmingReject = confirmActionKey === `reject_${booking.id}`;
              const isConfirmingCancel = confirmActionKey === `cancel_${booking.id}`;

              return (
                <article key={booking.id} className="appointment">
                  <h3>{booking.petName}</h3>
                  <p>
                    {displayDate(booking.requestedDate)} · {booking.requestedTime} ·{' '}
                    {STATUS_NAMES[booking.status]}
                  </p>
                  <p>{booking.reason}</p>
                  <div className="controls">
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void handleOpenChat(booking)}
                    >
                      Abrir chat
                    </button>

                    {role === 'clinic' && booking.status === 'solicitada' ? (
                      <>
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={busy}
                          onClick={() =>
                            void handleStatusChange(booking, 'confirmada', 'Cita confirmada.')
                          }
                        >
                          Confirmar
                        </button>
                        {isConfirmingReject ? (
                          <>
                            <button
                              type="button"
                              className="pp-btn"
                              disabled={busy}
                              onClick={() =>
                                void handleStatusChange(
                                  booking,
                                  'cancelada',
                                  'Rechazada por la clínica.'
                                )
                              }
                            >
                              Sí, rechazar
                            </button>
                            <button
                              type="button"
                              className="pp-btn alt"
                              onClick={() => setConfirmActionKey(null)}
                            >
                              No
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="pp-btn alt"
                            disabled={busy}
                            onClick={() => setConfirmActionKey(`reject_${booking.id}`)}
                          >
                            Rechazar
                          </button>
                        )}
                      </>
                    ) : canCancel ? (
                      isConfirmingCancel ? (
                        <>
                          <button
                            type="button"
                            className="pp-btn"
                            disabled={busy}
                            onClick={() =>
                              void handleStatusChange(
                                booking,
                                'cancelada',
                                'Cancelada por la clínica.'
                              )
                            }
                          >
                            Sí, cancelar
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => setConfirmActionKey(null)}
                          >
                            No
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={busy}
                          onClick={() => setConfirmActionKey(`cancel_${booking.id}`)}
                        >
                          Cancelar cita
                        </button>
                      )
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      <dialog ref={chatDialogRef} className="pp-dialog" id="chatDialog" aria-labelledby="chatTitle">
        <h2 id="chatTitle">
          {selectedBooking ? `Chat sobre la cita de ${selectedBooking.petName}` : 'Chat de la cita'}
        </h2>
        <ol id="chatMessages" aria-label="Mensajes">
          {messages.length === 0 ? (
            <li>Todavía no hay mensajes.</li>
          ) : (
            messages.map((message) => {
              const at = message.createdAt?.toDate
                ? message.createdAt.toDate().toLocaleString('es-CO', {
                    timeZone: 'America/Bogota',
                  })
                : '';
              const who = message.senderRole === 'vet' ? 'Veterinaria' : 'Tutor';
              return (
                <li key={message.id}>
                  <strong>{at ? `${who} · ${at}` : who}</strong>
                  <p>{message.text}</p>
                </li>
              );
            })
          )}
        </ol>
        <form onSubmit={handleSendMessage}>
          <label className="pp-label">
            Mensaje
            <textarea
              className="pp-textarea"
              name="message"
              maxLength={1000}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="pp-btn" disabled={sendingChat}>
            Enviar mensaje
          </button>
        </form>
        <p role="status">{chatFeedback}</p>
        <div className="controls">
          <button
            type="button"
            className="pp-btn alt"
            id="refreshChat"
            onClick={() => setChatFeedback('Mensajes actualizados.')}
          >
            Actualizar mensajes
          </button>
          <button
            type="button"
            className="pp-btn alt"
            onClick={() => chatDialogRef.current?.close()}
          >
            Cerrar
          </button>
        </div>
      </dialog>
    </>
  );
}
