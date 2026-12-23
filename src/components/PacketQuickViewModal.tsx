import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, FileText, Pill, ShieldCheck, X, Eye } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { SharedPacket, SharedPacketAttachment } from '../types/zoovioPet';
import { SafeImage } from './SafeImage';
import { DocumentPreviewModal } from './DocumentPreviewModal';

interface PacketQuickViewModalProps {
  packet: SharedPacket | null;
  onClose: () => void;
  onMarkReviewed?: (packetId: string) => Promise<void>;
  isClinicView?: boolean;
}

export function PacketQuickViewModal(props: PacketQuickViewModalProps) {
  if (!props.packet) return null;
  const key = JSON.stringify([props.packet.id, props.packet.ownerId, props.packet.clinicOwnerId, props.isClinicView]);
  return <ScopedPacketView key={key} {...props} />;
}

function ScopedPacketView({
  packet,
  onClose,
  onMarkReviewed,
  isClinicView = false,
}: PacketQuickViewModalProps) {
  const [attachments, setAttachments] = useState<SharedPacketAttachment[]>([]);
  const [previewDoc, setPreviewDoc] = useState<SharedPacketAttachment | null>(null);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    if (!packet) {
      setAttachments([]);
      return;
    }

    const path = `sharedPackets/${packet.id}/attachments`;
    const q = query(
      collection(db, path),
      where(
        isClinicView ? 'clinicOwnerId' : 'ownerId',
        '==',
        isClinicView ? packet.clinicOwnerId : packet.ownerId
      )
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SharedPacketAttachment, 'id'>),
        }));
        setAttachments(list);
      },
      (error) => {
        setAttachments([]);
        setPreviewDoc(null);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsubscribe();
  }, [packet, isClinicView]);

  if (!packet) return null;

  const handleReview = async () => {
    if (!onMarkReviewed) return;
    setMarking(true);
    try {
      await onMarkReviewed(packet.id);
    } finally {
      setMarking(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Ficha clínica de ${packet.petName}`}
      >
        <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-3 min-w-0">
              <SafeImage
                src={packet.petPhotoUrl}
                alt={packet.petName}
                className="w-12 h-12 rounded-xl object-cover shrink-0"
                fallbackType="pet"
              />
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900 truncate">
                  Ficha de consulta · {packet.petName}
                </h3>
                <p className="text-xs text-slate-600 truncate tabular-nums">
                  {packet.petSpecies} · {packet.petBreed} · {packet.petWeightKg} kg · Destino:{' '}
                  {packet.clinicName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ficha"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Motivo de la consulta</p>
              <p className="text-base font-semibold text-slate-900">{packet.reason}</p>
              {packet.summaryNotes ? (
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  {packet.summaryNotes}
                </p>
              ) : null}
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center gap-2 text-red-700 mb-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <h4 className="text-sm font-semibold">Alergias y advertencias</h4>
              </div>
              {packet.allergiesSnapshot.length > 0 ? (
                <ul className="space-y-1.5">
                  {packet.allergiesSnapshot.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-sm text-slate-800 bg-red-50/70 border border-red-200/80 rounded-xl px-3.5 py-2"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Sin alergias registradas en esta ficha.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
              <div>
                <div className="flex items-center gap-2 text-slate-800 mb-2">
                  <Pill className="w-4 h-4 text-teal-700 shrink-0" />
                  <h4 className="text-sm font-semibold">Medicamentos actuales</h4>
                </div>
                {packet.medicationsSnapshot.length > 0 ? (
                  <ul className="space-y-1.5 text-sm text-slate-700">
                    {packet.medicationsSnapshot.map((item, idx) => (
                      <li key={idx} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">Sin medicamentos compartidos.</p>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2 text-slate-800 mb-2">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <h4 className="text-sm font-semibold">Vacunas recientes</h4>
                </div>
                {packet.vaccinesSnapshot.length > 0 ? (
                  <ul className="space-y-1.5 text-sm text-slate-700">
                    {packet.vaccinesSnapshot.map((item, idx) => (
                      <li key={idx} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">Sin vacunas seleccionadas.</p>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center gap-2 text-slate-800 mb-2">
                <FileText className="w-4 h-4 text-teal-700 shrink-0" />
                <h4 className="text-sm font-semibold">Documentos compartidos</h4>
              </div>
              {attachments.length > 0 ? (
                <div className="space-y-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{att.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {att.fileName || 'Archivo clínico'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(att)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Abrir archivo
                      </button>
                    </div>
                  ))}
                </div>
              ) : packet.attachedDocumentTitles.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {packet.attachedDocumentTitles.map((title, idx) => (
                    <li key={idx} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      {title}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No se adjuntaron documentos adicionales.</p>
              )}
            </div>
          </div>

          <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              Estado de la ficha:{' '}
              <strong className="font-semibold text-slate-900">
                {packet.status === 'revisado'
                  ? 'Revisada por la clínica'
                  : packet.status === 'archivado'
                  ? 'Archivada'
                  : 'Lista para consulta'}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              {isClinicView && packet.status === 'activo' && onMarkReviewed ? (
                <button
                  type="button"
                  disabled={marking}
                  onClick={handleReview}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {marking ? 'Guardando...' : 'Marcar como revisada'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc && attachments.some(item => item.id === previewDoc.id && item.fileDataUrl === previewDoc.fileDataUrl))}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? ''}
        fileName={previewDoc?.fileName ?? ''}
        mimeType={previewDoc?.mimeType ?? ''}
        fileDataUrl={previewDoc?.fileDataUrl ?? ''}
      />
    </>
  );
}
