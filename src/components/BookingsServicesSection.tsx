import './bookings-chat-polish.css';
import { ZoovioTeleVetPanel } from './ZoovioTeleVetPanel';
import { queueWorkspaceReveal } from '../lib/workspaceViewport';
import { AppointmentStatusBadge } from './AppointmentStatusBadge';
import { getBookingClock, isFutureBookingSlot } from '../lib/bookingClock';
import { getBookingCancellationDeadline } from '../lib/bookingCancellation';
import { formatClinicalDate } from '../lib/zoovioDesign';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Check,
  Clock,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import {
  evaluateAppointmentCountdown,
  getNextScheduledAppointment,
} from '../lib/appointmentCountdown';
import {
  DISTANCE_FILTER_OPTIONS,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_META,
  calculateDistanceKm,
  computeSlotAvailability,
  detectAppointmentScheduleConflict,
  formatCop,
  formatDistanceKm,
  getValidCoordinates,
  getClinicDirectionsUrl,
  getConflictFreeTimeSuggestions,
  resolveClinicCatalog,
  getTodayLocalIso,
  type AppointmentConflictResult,
} from '../lib/careHub';
import type {
  Appointment,
  Clinic,
  ClinicService,
  ServiceCategory,
  SharedPacket,
} from '../types/zoovioPet';
type UserMapPosition = { lat: number; lng: number; label: string; gpsCapturedAt?: number };

interface GeocodedLocation {
  lat: number;
  lng: number;
  formattedAddress: string;
  placeId?: string;
}

interface BookingsServicesSectionProps {
  isCloudMode: boolean;
  currentUid: string;
  activePetId: string;
  activePetName: string;
  clinics: Clinic[];
  customServices: ClinicService[];
  appointments: Appointment[];
  packets: SharedPacket[];
  onSeedPilotClinic?: () => Promise<void>;
  onCreateAppointment: (params: {
    clinic: Clinic;
    service: ClinicService | null;
    requestedDate: string;
    requestedTime: string;
    reason: string;
    ownerNotes: string;
    packetId?: string;
  }) => Promise<void>;
  onRescheduleAppointment: (
    appt: Appointment,
    newDate: string,
    newTime: string,
    note: string
  ) => Promise<void>;
  onCancelAppointment: (appt: Appointment, note: string) => Promise<void>;
  onOpenDirectChat: (clinic: Clinic, petId: string, petName: string) => Promise<void>;
  embeddedChat?: React.ReactNode;
  chatOpenRequest?: number;
  onChatRequestCompleted?: (request: number) => void;
  catalogOpenRequest?: number;
  appointmentRevealId?: string;
  onAppointmentRevealed?: (uid: string) => void;
  onCatalogRequestCompleted?: (request: number) => void;
  onExportAppointmentIcs: (appt: Appointment) => void;
  syncableEventsCount: number;
  activePetSyncableEventsCount: number;
  onSyncAllCalendarEvents: (scope: 'all' | 'active') => { exportedCount: number; filename: string } | null;
  getAuthToken?: (forceRefresh?: boolean) => Promise<string | null | undefined>;
  geocodeEnabled?: boolean;
}

export function BookingsServicesSection({
  isCloudMode,
  currentUid,
  activePetId,
  activePetName,
  clinics,
  customServices,
  appointments,
  packets,
  onSeedPilotClinic,
  onCreateAppointment,
  onRescheduleAppointment,
  onCancelAppointment,
  onOpenDirectChat,
  embeddedChat,
  chatOpenRequest = 0,
  onChatRequestCompleted,
  catalogOpenRequest = 0,
  appointmentRevealId,
  onAppointmentRevealed,
  onCatalogRequestCompleted,
  onExportAppointmentIcs,
  syncableEventsCount,
  activePetSyncableEventsCount,
  onSyncAllCalendarEvents,
  getAuthToken,
  geocodeEnabled = true,
}: BookingsServicesSectionProps) {
  const [clinicQuery, setClinicQuery] = useState('');
  const clinicSearchRef = useRef<HTMLInputElement>(null);
  const appointmentRows = useRef(new Map<string, HTMLElement>());
  useEffect(() => {
    if (!appointmentRevealId) return;
    return queueWorkspaceReveal(() => appointmentRows.current.get(appointmentRevealId) ?? null, true,
      () => onAppointmentRevealed?.(appointmentRevealId));
  }, [appointmentRevealId, onAppointmentRevealed]);
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'' | ServiceCategory>('');
  const [distanceFilterKm, setDistanceFilterKm] = useState<string>('');

  const [selectedClinicId, setSelectedClinicId] = useState<string>(clinics[0]?.id || '');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [hasUserModifiedSelection, setHasUserModifiedSelection] = useState(false);

  // Clinic geocoding cache and user proximity state.
  const [clinicGeoById, setClinicGeoById] = useState<Record<string, GeocodedLocation>>({});
  const [geocodingBusy, setGeocodingBusy] = useState(false);
  const geocodeQuotaExhaustedRef = useRef(false);
  const geocodeAuthFailedForUidRef = useRef<string | null>(null);
  const [userLocation, setUserLocation] = useState<UserMapPosition | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const [referenceAddressQuery, setReferenceAddressQuery] = useState('');
  const [useGpsReference, setUseGpsReference] = useState(false);
  const [shareGpsWithMaps, setShareGpsWithMaps] = useState(false);
  const locationRequestRef = useRef(0);
  const [locatingReference, setLocatingReference] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');

  const [bookingClock, setBookingClock] = useState(getBookingClock);
  useEffect(() => {
    const refresh = () => {
      const next = getBookingClock();
      setBookingClock(previous => previous.date === next.date && previous.time === next.time ? previous : next);
    };
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  // Booking form state
  // Session-only drafts: never write clinical notes to additional persistent browser storage.
  type BookingDraft = { requestedDate: string; requestedTime: string; reason: string; ownerNotes: string; attachPacketId: string };
  const emptyDraft = (): BookingDraft => ({ requestedDate: bookingClock.date, requestedTime: '', reason: '', ownerNotes: '', attachPacketId: '' });
  const draftKey = JSON.stringify([currentUid, activePetId]);
  const [drafts, setDrafts] = useState<Record<string, BookingDraft>>({});
  const { requestedDate, requestedTime, reason, ownerNotes, attachPacketId } = drafts[draftKey] ?? emptyDraft();
  const updateDraft = (field: keyof BookingDraft, value: string) => setDrafts(prev => ({
    ...prev, [draftKey]: { ...(prev[draftKey] ?? emptyDraft()), [field]: value },
  }));
  const setRequestedDate = (value: string) => updateDraft('requestedDate', value);
  const setRequestedTime = (value: string) => updateDraft('requestedTime', value);
  const setReason = (value: string) => updateDraft('reason', value);
  const setOwnerNotes = (value: string) => updateDraft('ownerNotes', value);
  const setAttachPacketId = (value: string) => updateDraft('attachPacketId', value);
  const requestFormRef = useRef<HTMLFormElement>(null);
  const bookingDateRef = useRef<HTMLInputElement>(null);
  const bookingSlotsRef = useRef<HTMLDivElement>(null);
  const bookingErrorId = useId();
  const [bookingFieldError, setBookingFieldError] = useState<{scope: string; field: 'date' | 'time'; message: string} | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let frame = 0;
    const revealFocusedControl = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!(active instanceof HTMLElement) || !requestFormRef.current?.contains(active)) return;
        if (!active.matches('input, textarea, select') || viewport.scale !== 1) return;
        if (document.documentElement.clientHeight - viewport.height < 120) return;
        const overlap = active.getBoundingClientRect().bottom - (viewport.offsetTop + viewport.height - 16);
        if (overlap > 0) window.scrollBy({ top: overlap, behavior: 'instant' });
      });
    };
    viewport.addEventListener('resize', revealFocusedControl);
    return () => { viewport.removeEventListener('resize', revealFocusedControl); window.cancelAnimationFrame(frame); };
  }, []);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [seedingPilot, setSeedingPilot] = useState(false);
  const [feedback, setFeedbackState] = useState({message:'', error:false, location:'catalog' as 'catalog' | 'appointments'});
  const setFeedback = (message: string, error = false, location: 'catalog' | 'appointments' = 'catalog') => setFeedbackState({message, error, location});
  const [openingChat, setOpeningChat] = useState(false);
  const [chatOpenError, setChatOpenError] = useState('');
  const openClinicChat = async (clinic: Clinic, petId: string, petName: string) => {
    if (openingChat) return;
    setOpeningChat(true);
    setChatOpenError('');
    try { await onOpenDirectChat(clinic, petId, petName); }
    catch { setChatOpenError('No fue posible abrir la conversación. Intenta nuevamente.'); }
    finally { setOpeningChat(false); }
  };
  const [syncFeedback, setSyncFeedback] = useState('');

  // Conflict warning + inline reschedule for conflicting confirmed appointment
  const [submittedConflict, setSubmittedConflict] = useState<AppointmentConflictResult | null>(null);
  const [conflictRescheduleOpen, setConflictRescheduleOpen] = useState(false);
  const [conflictRescheduleDate, setConflictRescheduleDate] = useState('');
  const [conflictRescheduleTime, setConflictRescheduleTime] = useState('');
  const [conflictRescheduleNote, setConflictRescheduleNote] = useState('');
  const [savingConflictReschedule, setSavingConflictReschedule] = useState(false);

  // Reschedule / Cancel inline state in appointments list
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleNote, setRescheduleNote] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyApptId, setBusyApptId] = useState<string | null>(null);

  // Stable query key avoids repeated paid/quota-limited requests on unrelated renders.
  const geocodeQueriesKey = JSON.stringify(clinics
    .filter(c => !getValidCoordinates(c) && !clinicGeoById[c.id] && c.address.trim())
    .map(c => ({id:c.id, query:[c.address,c.city,'Colombia'].filter(Boolean).join(', ')})));
  const getAuthTokenRef = useRef(getAuthToken);
  useEffect(() => { getAuthTokenRef.current = getAuthToken; }, [getAuthToken]);
  useEffect(() => {
    if (
      !geocodeEnabled ||
      !isCloudMode ||
      !currentUid ||
      currentUid === 'guest' ||
      geocodeQuotaExhaustedRef.current ||
      geocodeAuthFailedForUidRef.current === currentUid
    ) {
      setGeocodingBusy(false);
      return;
    }
    const queries = JSON.parse(geocodeQueriesKey) as Array<{id:string; query:string}>;
    if (queries.length === 0) { setGeocodingBusy(false); return; }

    let cancelled = false;
    setGeocodingBusy(true);

    const payload = { queries };

    const fetchGeocode = async (token: string) =>
      fetch('/api/maps/geocode-clinics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });

    const runGeocode = async () => {
      try {
        const token = await getAuthTokenRef.current?.();
        if (!token || cancelled) return;
        let res = await fetchGeocode(token);
        if (res.status === 401 && !cancelled) {
          const refreshed = await getAuthTokenRef.current?.(true);
          if (refreshed && refreshed !== token && !cancelled) {
            res = await fetchGeocode(refreshed);
          }
        }
        if (res.status === 401 || res.status === 403) {
          geocodeAuthFailedForUidRef.current = currentUid;
          return;
        }
        const json = (await res.json().catch(() => ({}))) as {
          quotaExceeded?: boolean;
          error?: string;
          locations?: Record<string, GeocodedLocation>;
        };
        if (res.status === 429 || json?.quotaExceeded || json?.error === 'RESOURCE_EXHAUSTED') {
          geocodeQuotaExhaustedRef.current = true;
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return;
        }
        if (!cancelled && res.ok && json?.locations && Object.keys(json.locations).length > 0) {
          setClinicGeoById((prev) => ({ ...prev, ...json.locations }));
        }
      } catch {
        // Non-blocking: directory cards remain fully usable even without coordinates
      } finally {
        if (!cancelled) setGeocodingBusy(false);
      }
    };
    void runGeocode();

    return () => {
      cancelled = true;
    };
  }, [geocodeQueriesKey, geocodeEnabled, isCloudMode, currentUid]);

  const servicesByClinic = useMemo(() => {
    const record: Record<string, ClinicService[]> = {};
    for (const clinic of clinics) {
      record[clinic.id] = resolveClinicCatalog(clinic, customServices);
    }
    return record;
  }, [clinics, customServices]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    for (const c of clinics) {
      if (c.city.trim()) set.add(c.city.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [clinics]);

  const resolvedClinicGeo = useMemo(() => {
    const points: Record<string, GeocodedLocation> = {};
    for (const clinic of clinics) {
      const registered = getValidCoordinates(clinic);
      const lookedUp = clinicGeoById[clinic.id];
      if (registered) {
        points[clinic.id] = { ...registered, formattedAddress: [clinic.address, clinic.city].filter(Boolean).join(', ') };
      } else if (lookedUp && getValidCoordinates(lookedUp)) {
        points[clinic.id] = lookedUp;
      }
    }
    return points;
  }, [clinics, clinicGeoById]);

  const distanceByClinicId = useMemo<Record<string, number | null>>(() => {
    const result: Record<string, number | null> = {};
    for (const clinic of clinics) {
      const coords = resolvedClinicGeo[clinic.id];
      if (userLocation && coords) {
        result[clinic.id] = calculateDistanceKm(
          userLocation.lat,
          userLocation.lng,
          coords.lat,
          coords.lng
        );
      } else {
        result[clinic.id] = null;
      }
    }
    return result;
  }, [clinics, resolvedClinicGeo, userLocation]);

  const maxDistanceKmNumber = useMemo(() => {
    if (!distanceFilterKm) return null;
    const parsed = Number(distanceFilterKm);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [distanceFilterKm]);

  const filteredClinics = useMemo(() => {
    const q = clinicQuery.trim().toLocaleLowerCase('es');
    const matched = clinics.filter((c) => {
      if (cityFilter && c.city.trim() !== cityFilter) return false;
      const clinicServices = servicesByClinic[c.id] || [];
      if (categoryFilter && !clinicServices.some((s) => s.category === categoryFilter)) {
        return false;
      }
      if (maxDistanceKmNumber !== null && userLocation) {
        const dist = distanceByClinicId[c.id];
        if (dist === null || dist > maxDistanceKmNumber) {
          return false;
        }
      }
      if (!q) return true;
      const serviceText = clinicServices.map((s) => `${s.name} ${s.description}`).join(' ');
      return `${c.name} ${c.specialty} ${c.city} ${c.address} ${c.vetName} ${serviceText}`
        .toLocaleLowerCase('es')
        .includes(q);
    });

    if (!userLocation) return matched;

    return [...matched].sort((a, b) => {
      const da = distanceByClinicId[a.id];
      const db = distanceByClinicId[b.id];
      if (da !== null && db !== null) return da - db;
      if (da !== null) return -1;
      if (db !== null) return 1;
      return a.name.localeCompare(b.name, 'es');
    });
  }, [
    clinics,
    clinicQuery,
    cityFilter,
    categoryFilter,
    maxDistanceKmNumber,
    userLocation,
    distanceByClinicId,
    servicesByClinic,
  ]);

  const distanceFilteredServices = useMemo(() => {
    const q = clinicQuery.trim().toLocaleLowerCase('es');
    const rows: Array<{
      clinic: Clinic;
      service: ClinicService;
      distanceKm: number | null;
    }> = [];
    for (const clinic of filteredClinics) {
      const clinicServices = servicesByClinic[clinic.id] || [];
      for (const srv of clinicServices) {
        if (categoryFilter && srv.category !== categoryFilter) continue;
        if (q) {
          const matchesServiceOrClinic = `${srv.name} ${srv.description} ${clinic.name} ${clinic.city}`
            .toLocaleLowerCase('es')
            .includes(q);
          if (!matchesServiceOrClinic) continue;
        }
        rows.push({
          clinic,
          service: srv,
          distanceKm: distanceByClinicId[clinic.id] ?? null,
        });
      }
    }
    return rows;
  }, [filteredClinics, servicesByClinic, categoryFilter, clinicQuery, distanceByClinicId]);

  const selectedClinic = useMemo(
    () =>
      filteredClinics.find((c) => c.id === selectedClinicId) ||
      clinics.find((c) => c.id === selectedClinicId) ||
      filteredClinics[0] ||
      null,
    [filteredClinics, clinics, selectedClinicId]
  );

  const chatSlotRef = useRef<HTMLDivElement>(null);
  const lastChatRequestRef = useRef(0);
  useEffect(() => {
    if (!chatOpenRequest || lastChatRequestRef.current === chatOpenRequest) return;
    return queueWorkspaceReveal(
      () => chatSlotRef.current?.querySelector<HTMLHeadingElement>('h2') ?? null,
      true,
      () => {
        lastChatRequestRef.current = chatOpenRequest;
        onChatRequestCompleted?.(chatOpenRequest);
      },
    );
  }, [chatOpenRequest, onChatRequestCompleted]);

  const catalogHeadingRef = useRef<HTMLHeadingElement>(null);
  const directoryHeadingRef = useRef<HTMLHeadingElement>(null);
  const lastCatalogRequestRef = useRef(0);

  // Wait for the lazy workspace and visible clinic catalogue to mount; keep the selected clinic.
  useEffect(() => {
    // Do not complete the request on the directory heading while clinic data is still loading.
    // Wait for a selected clinic and reveal the actual service catalog heading.
    if (!catalogOpenRequest || lastCatalogRequestRef.current === catalogOpenRequest || !selectedClinic) return;
    return queueWorkspaceReveal(
      () => catalogHeadingRef.current,
      true,
      () => {
        // Search-modal focus restoration can run after the lazy workspace mounts.
        // Reassert focus after that close cycle, without scrolling the mobile viewport.
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            const heading = catalogHeadingRef.current ?? directoryHeadingRef.current;
            if (heading?.getClientRects().length && !heading.closest('[hidden]')) {
              heading.focus({ preventScroll: true });
            }
            lastCatalogRequestRef.current = catalogOpenRequest;
            onCatalogRequestCompleted?.(catalogOpenRequest);
          });
        });
      },
    );
  }, [catalogOpenRequest, onCatalogRequestCompleted, selectedClinic?.id]);

  const selectedClinicAllServices = useMemo(
    () => (selectedClinic ? servicesByClinic[selectedClinic.id] || [] : []),
    [selectedClinic, servicesByClinic]
  );

  const selectedClinicServices = useMemo(() => {
    if (!selectedClinic) return [];
    if (!categoryFilter) return selectedClinicAllServices;
    return selectedClinicAllServices.filter((s) => s.category === categoryFilter);
  }, [selectedClinic, selectedClinicAllServices, categoryFilter]);

  const selectedServices = useMemo(() => {
    if (hasUserModifiedSelection) {
      const byId = new Map(selectedClinicAllServices.map((s) => [s.id, s]));
      return selectedServiceIds
        .map((id) => byId.get(id))
        .filter((item): item is ClinicService => Boolean(item));
    }
    const defaultService = selectedClinicServices[0] || selectedClinicAllServices[0] || null;
    return defaultService ? [defaultService] : [];
  }, [hasUserModifiedSelection, selectedClinicAllServices, selectedClinicServices, selectedServiceIds]);

  const selectedService = selectedServices[0] || null;
  useEffect(() => {
    if (!reason.trim() && selectedService?.name) setReason(selectedService.name);
  }, [draftKey, selectedService?.name]);

  const totalSelectedPriceCop = useMemo(
    () => selectedServices.reduce((sum, srv) => sum + (Number(srv.priceCop) || 0), 0),
    [selectedServices]
  );

  const totalSelectedDurationMin = useMemo(
    () => selectedServices.reduce((sum, srv) => sum + (Number(srv.durationMinutes) || 0), 0),
    [selectedServices]
  );

  const slots = useMemo(
    () => computeSlotAvailability(requestedDate, selectedClinic?.id || '', appointments),
    [requestedDate, selectedClinic?.id, appointments]
  );

  const confirmedAppointmentsBySlot = useMemo(() => {
    const byTime: Record<string, Appointment> = {};
    for (const appt of appointments) {
      if (appt.status !== 'confirmada') continue;
      if (appt.requestedDate !== requestedDate) continue;
      const t = appt.requestedTime.trim().slice(0, 5);
      if (!byTime[t] || appt.clinicId === selectedClinic?.id) {
        byTime[t] = appt;
      }
    }
    return byTime;
  }, [appointments, requestedDate, selectedClinic?.id]);

  // Real-time schedule conflict check for the chosen requestedDate & requestedTime
  const liveScheduleConflict = useMemo(
    () =>
      detectAppointmentScheduleConflict({
        appointments,
        requestedDate,
        requestedTime,
        targetClinicId: selectedClinic?.id,
        targetPetId: activePetId,
      }),
    [appointments, requestedDate, requestedTime, selectedClinic?.id, activePetId]
  );

  const isSelectedSlotFuture = isFutureBookingSlot(requestedDate, requestedTime, bookingClock);
  const futureSuggestions = getConflictFreeTimeSuggestions(requestedDate, appointments, selectedClinic?.id)
    .filter(time => isFutureBookingSlot(requestedDate, time, bookingClock));
  const nextFutureSuggestion = futureSuggestions[0];
  const hasFutureSlots = slots.some(slot => isFutureBookingSlot(requestedDate, slot.time, bookingClock));

  const activeConflict = !isSelectedSlotFuture ? null : liveScheduleConflict.hasConflict
    ? liveScheduleConflict
    : submittedConflict?.hasConflict
    ? submittedConflict
    : null;

  useEffect(() => {
    if (!activeConflict?.conflictingAppointment) {
      setConflictRescheduleOpen(false);
    }
  }, [activeConflict?.conflictingAppointment?.id]);

  const conflictFreeSuggestions = useMemo(
    () =>
      getConflictFreeTimeSuggestions(
        conflictRescheduleDate || requestedDate,
        appointments,
        activeConflict?.conflictingAppointment?.clinicId || selectedClinic?.id,
        activeConflict?.conflictingAppointment?.id
      ),
    [
      conflictRescheduleDate,
      requestedDate,
      appointments,
      activeConflict?.conflictingAppointment?.clinicId,
      activeConflict?.conflictingAppointment?.id,
      selectedClinic?.id,
    ]
  );

  const petPackets = useMemo(
    () => packets.filter((p) => p.petId === activePetId && p.status !== 'archivado'),
    [packets, activePetId]
  );

  const nextScheduledAppointment = useMemo(
    () => getNextScheduledAppointment(appointments),
    [appointments]
  );

  const nextAppointment = nextScheduledAppointment?.appointment;
  const nextClinic = nextAppointment ? clinics.find(clinic => clinic.id === nextAppointment.clinicId) : undefined;
  const nextDirections = nextClinic && nextAppointment?.status === 'confirmada'
    && nextScheduledAppointment && nextScheduledAppointment.countdown.hoursUntil <= 2
    ? getClinicDirectionsUrl(nextClinic)
    : null;

  const handleRequestBrowserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice(
        'Tu navegador no admite geolocalización automática. Puedes ingresar una dirección o barrio de referencia.'
      );
      return;
    }
    const request = ++locationRequestRef.current;
    setLocatingUser(true);
    setLocatingReference(false);
    setLocationNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (request !== locationRequestRef.current) return;
        const coordinates = getValidCoordinates({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocatingUser(false);
        if (!coordinates) {
          setLocationNotice('El navegador no pudo proporcionar una ubicación válida. Puedes ingresar una referencia.');
          return;
        }
        const accuracy = pos.coords.accuracy;
        const precision = Number.isFinite(accuracy) && accuracy >= 0
          ? ` · precisión estimada: ±${Math.ceil(accuracy)} m`
          : '';
        setUserLocation({ ...coordinates, label: 'Tu ubicación actual', gpsCapturedAt: Date.now() });
        setUseGpsReference(true);
        setLocationNotice(`Ubicación del dispositivo utilizada${precision}. Las distancias son en línea recta.`);
      },
      (err) => {
        if (request !== locationRequestRef.current) return;
        setLocatingUser(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationNotice(
            'Permiso de ubicación denegado. Puedes escribir tu barrio o dirección de referencia para calcular distancias.'
          );
        } else {
          setLocationNotice(
            'No pudimos obtener tu GPS en este momento. Ingresa una dirección o barrio de referencia.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 14000, maximumAge: 0 }
    );
  }, []);

  const handleLocateReferenceAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (useGpsReference || locatingUser) return;
    const trimmed = referenceAddressQuery.trim();
    if (!trimmed) return;
    if (!isCloudMode) {
      setLocationNotice('La ubicación de referencia real está disponible en una sesión autenticada. Puedes explorar el listado de demostración.');
      return;
    }
    if (geocodeQuotaExhaustedRef.current) {
      setLocationNotice('Se alcanzó el límite de consultas de mapa. Usa tu GPS o el listado.');
      return;
    }
    const request = ++locationRequestRef.current;
    setLocatingReference(true);
    setLocationNotice('');
    try {
      const token = await getAuthToken?.();
      if (request !== locationRequestRef.current) return;
      if (!token) {
        setLocationNotice('Inicia sesión para consultar la ubicación de referencia.');
        return;
      }
      const requestRefGeocode = async (bearer: string) =>
        fetch('/api/maps/geocode-clinics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
          body: JSON.stringify({
            queries: [{ id: 'user_ref', query: `${trimmed}, Colombia` }],
          }),
        });
      let resp = await requestRefGeocode(token);
      if (resp.status === 401 && request === locationRequestRef.current) {
        const refreshed = await getAuthToken?.(true);
        if (refreshed && refreshed !== token && request === locationRequestRef.current) {
          resp = await requestRefGeocode(refreshed);
        }
      }
      const json = (await resp.json().catch(() => ({}))) as {
        quotaExceeded?: boolean;
        error?: string;
        locations?: Record<string, GeocodedLocation>;
      };
      if (request !== locationRequestRef.current) return;
      if (resp.status === 401 || resp.status === 403) {
        geocodeAuthFailedForUidRef.current = currentUid;
        setLocationNotice('Tu sesión debe renovarse para buscar direcciones. Inicia sesión de nuevo o usa el GPS.');
        return;
      }
      if (resp.status === 429 || json?.quotaExceeded || json?.error === 'RESOURCE_EXHAUSTED') {
        geocodeQuotaExhaustedRef.current = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setLocationNotice('Se alcanzó el límite de consultas de mapa. Usa tu GPS o el listado.');
        return;
      }
      const resolved = json?.locations?.user_ref;
      if (!resp.ok) {
        setLocationNotice('La búsqueda por dirección no está disponible. Prueba con la ubicación del dispositivo.');
        return;
      }
      if (resolved && getValidCoordinates(resolved)) {
        setUserLocation({
          lat: resolved.lat,
          lng: resolved.lng,
          label: `Referencia: ${trimmed}`,
        });
        setLocationNotice(`Mostrando clínicas ordenadas desde "${resolved.formattedAddress}".`);
      } else {
        setLocationNotice(
          'No encontramos coordenadas exactas para esa dirección. Prueba agregando ciudad o barrio.'
        );
      }
    } catch {
      if (request === locationRequestRef.current) setLocationNotice('No se pudo ubicar la dirección de referencia.');
    } finally {
      if (request === locationRequestRef.current) setLocatingReference(false);
    }
  };

  const handleRemoveService = (serviceId: string) => {
    const prevFirst = selectedServices[0] || null;
    const nextServices = selectedServices.filter((s) => s.id !== serviceId);
    setHasUserModifiedSelection(true);
    setSelectedServiceIds(nextServices.map((s) => s.id));
    if (nextServices.length === 0) {
      if (!reason.trim() || reason === prevFirst?.name) {
        setReason('');
      }
    } else if (prevFirst?.id === serviceId || !reason.trim() || reason === prevFirst?.name) {
      setReason(nextServices[0].name);
    }
  };

  const handleToggleService = (srv: ClinicService) => {
    const exists = selectedServices.some((s) => s.id === srv.id);
    if (exists) {
      handleRemoveService(srv.id);
      return;
    }
    const nextServices = [...selectedServices, srv];
    setHasUserModifiedSelection(true);
    setSelectedServiceIds(nextServices.map((s) => s.id));
    if (selectedServices.length === 0 || !reason.trim()) {
      setReason(nextServices[0].name);
    }
  };

  const handleSelectNearbyService = (clinic: Clinic, srv: ClinicService) => {
    if (selectedClinic?.id !== clinic.id) {
      setSelectedClinicId(clinic.id);
      setHasUserModifiedSelection(true);
      setSelectedServiceIds([srv.id]);
      setReason(srv.name);
      return;
    }
    handleToggleService(srv);
  };

  const openConflictRescheduler = (conflict: AppointmentConflictResult) => {
    const appt = conflict.conflictingAppointment;
    if (!appt) return;
    setConflictRescheduleDate(appt.requestedDate);
    setConflictRescheduleTime(conflict.suggestedNextTime || '16:00');
    setConflictRescheduleNote(
      appt.ownerNotes || 'Reprogramada para liberar horario de agenda.'
    );
    setConflictRescheduleOpen(true);
  };

  const handleSaveConflictReschedule = async () => {
    const appt = activeConflict?.conflictingAppointment;
    if (!appt || !conflictRescheduleDate || !conflictRescheduleTime) return;
    setSavingConflictReschedule(true);
    setFeedback('');
    try {
      await onRescheduleAppointment(
        appt,
        conflictRescheduleDate,
        conflictRescheduleTime,
        conflictRescheduleNote.trim()
      );
      setConflictRescheduleOpen(false);
      setSubmittedConflict(null);
      setFeedback(
        `Se solicitó cambiar la cita de ${appt.petName} al ${conflictRescheduleDate} a las ${conflictRescheduleTime}. La clínica debe confirmar el nuevo horario.`
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'No se pudo reprogramar la cita existente. Intenta de nuevo.', true);
    } finally {
      setSavingConflictReschedule(false);
    }
  };

  const bookingErrorScope = JSON.stringify([draftKey, selectedClinic?.id]);
  const visibleBookingError = bookingFieldError?.scope === bookingErrorScope ? bookingFieldError : null;
  const pointToBookingError = (field: 'date' | 'time', message: string) => {
    setFeedback('');
    setBookingFieldError({ scope: bookingErrorScope, field, message });
    (field === 'date' ? bookingDateRef.current : bookingSlotsRef.current)?.focus();
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!selectedClinic) {
      setFeedback('Selecciona una veterinaria antes de agendar.', true);
      return;
    }
    const currentClock = getBookingClock();
    if (!requestedDate || requestedDate < currentClock.date) {
      pointToBookingError('date', 'Elige hoy o una fecha futura para tu cita.');
      return;
    }
    const futureSlotsNow = slots.some(slot => isFutureBookingSlot(requestedDate, slot.time, currentClock));
    if (!requestedTime) {
      pointToBookingError(futureSlotsNow ? 'time' : 'date',
        futureSlotsNow ? 'Selecciona una franja horaria para tu cita.' : 'No quedan franjas para esta fecha. Elige otro día.');
      return;
    }

    if (!isFutureBookingSlot(requestedDate, requestedTime, currentClock)) {
      setRequestedTime('');
      setSubmittedConflict(null);
      pointToBookingError(futureSlotsNow ? 'time' : 'date', 'Esta franja ya pasó. Elige otro horario o una fecha posterior.');
      return;
    }

    // 1. Check schedule conflict with any confirmed appointment at this date/time
    const conflictCheck = detectAppointmentScheduleConflict({
      appointments,
      requestedDate,
      requestedTime,
      targetClinicId: selectedClinic.id,
      targetPetId: activePetId,
    });
    if (conflictCheck.hasConflict && conflictCheck.conflictingAppointment) {
      setSubmittedConflict(conflictCheck);
      pointToBookingError('time', conflictCheck.message);
      return;
    }

    // 2. Check clinic-specific slot occupancy for non-confirmed pending appointments
    const chosenSlot = slots.find((s) => s.time === requestedTime);
    if (!chosenSlot || !chosenSlot.available) {
      pointToBookingError('time', 'La hora seleccionada ya está ocupada. Elige otra franja disponible.');
      return;
    }

    const finalReason =
      reason.trim() ||
      (selectedService
        ? `${SERVICE_CATEGORY_META[selectedService.category].shortLabel} · ${selectedService.name}`
        : 'Consulta veterinaria');

    const extraServicesSummary =
      selectedServices.length > 1
        ? `Servicios solicitados: ${selectedServices
            .map((srv) => `${srv.name} (${formatCop(srv.priceCop)})`)
            .join(' + ')} · Total estimado: ${formatCop(totalSelectedPriceCop)}`
        : '';
    const trimmedNotes = ownerNotes.trim();
    const combinedNotes = extraServicesSummary
      ? (trimmedNotes ? `${trimmedNotes}\n${extraServicesSummary}` : extraServicesSummary).slice(0, 500)
      : trimmedNotes;

    submittingRef.current = true;
    setBookingFieldError(null);
    setSubmitting(true);
    setFeedback('');
    setSubmittedConflict(null);
    try {
      await onCreateAppointment({
        clinic: selectedClinic,
        service: selectedService,
        requestedDate,
        requestedTime,
        reason: finalReason,
        ownerNotes: combinedNotes,
        packetId: attachPacketId || undefined,
      });
      setReason('');
      setOwnerNotes('');
      setAttachPacketId('');
      setSelectedServiceIds([]);
      setHasUserModifiedSelection(false);
      setFeedback(
        `Cita solicitada en ${selectedClinic.name} para el ${formatClinicalDate(requestedDate)} a las ${requestedTime}. El aviso al chat directo se procesa por separado.`
      );
    } catch {
      setFeedback('No se pudo agendar la cita. Verifica los datos e intenta de nuevo.', true);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const startReschedule = (appt: Appointment) => {
    setReschedulingId(appt.id);
    setRescheduleDate(appt.requestedDate);
    setRescheduleTime(appt.requestedTime);
    setRescheduleNote(appt.ownerNotes || '');
    setConfirmCancelId(null);
  };

  const handleSaveReschedule = async (appt: Appointment) => {
    if (!rescheduleDate || !rescheduleTime) return;
    if (!getBookingCancellationDeadline(appt.requestedDate, appt.requestedTime)?.isOpen) {
      setReschedulingId(null);
      setFeedback('Ya terminó el plazo para reprogramar en línea. Contacta a la clínica.', true, 'appointments');
      return;
    }
    setBusyApptId(appt.id);
    setFeedback('');
    try {
      await onRescheduleAppointment(appt, rescheduleDate, rescheduleTime, rescheduleNote.trim());
      setReschedulingId(null);
      setFeedback(
        `Se solicitó cambiar la cita de ${appt.petName} al ${rescheduleDate} a las ${rescheduleTime}. La clínica debe confirmar el nuevo horario.`, false, 'appointments'
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'No se pudo reprogramar la cita.', true, 'appointments');
    } finally {
      setBusyApptId(null);
    }
  };

  const handleSyncCalendar = (scope: 'all' | 'active') => {
    const result = onSyncAllCalendarEvents(scope);
    if (!result) {
      setSyncFeedback('No hay eventos médicos con fecha válida para exportar todavía.');
      return;
    }
    setSyncFeedback(
      `Se exportaron ${result.exportedCount} eventos médicos en ${result.filename}. Ábrelo para añadirlos automáticamente a Google Calendar o Apple Calendar.`
    );
  };

  const selectedClinicDistance = selectedClinic ? distanceByClinicId[selectedClinic.id] : null;

  const handleClinicDirections = (event: React.MouseEvent<HTMLAnchorElement>, clinic: Clinic) => {
    if (!shareGpsWithMaps || !useGpsReference || !userLocation?.gpsCapturedAt ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // Never put the device's coordinates in the displayed href or in storage.
    // Old fixes fall back to Maps' own location rather than routing from a stale point.
    if (Date.now() - userLocation.gpsCapturedAt > 5 * 60_000) return;
    const url = getClinicDirectionsUrl(clinic, userLocation);
    if (!url) return;
    event.preventDefault();
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const activeDirectoryFilters = [
    ...(clinicQuery.trim() ? [{ key: 'search', label: `Búsqueda: ${clinicQuery.trim()}`, clear: () => setClinicQuery('') }] : []),
    ...(cityFilter ? [{ key: 'city', label: `Ciudad: ${cityFilter}`, clear: () => setCityFilter('') }] : []),
    ...(categoryFilter ? [{ key: 'category', label: `Servicio: ${SERVICE_CATEGORY_META[categoryFilter].label}`, clear: () => setCategoryFilter('') }] : []),
    ...(maxDistanceKmNumber !== null ? [{ key: 'distance', label: `Distancia: hasta ${maxDistanceKmNumber} km${userLocation ? '' : ' (pendiente de ubicación)'}`, clear: () => { setDistanceFilterKm(''); if (!userLocation) setLocationNotice(''); } }] : []),
  ];
  const nearbyServiceCount = Math.min(distanceFilteredServices.length, 6);

  const clinicCards = (
    filteredClinics.length === 0 ? (
      <div className="care-directory-empty">
        <p className="muted" role="status">
          {clinics.length === 0
            ? onSeedPilotClinic ? 'Todavía no hay clínicas disponibles. Puedes activar la clínica de ejemplo para explorar el catálogo.' : 'Todavía no hay clínicas disponibles. Cuando se habilite una, verás aquí sus servicios y horarios.'
            : maxDistanceKmNumber !== null && userLocation
              ? `No hay clínicas registradas a menos de ${maxDistanceKmNumber} km. Quita los filtros para ampliar la búsqueda.`
              : 'No encontramos clínicas con esos criterios. Quita los filtros para ver el catálogo completo.'}
        </p>
        {clinics.length > 0 && (
          <button type="button" className="pp-btn alt" onClick={() => {
            setClinicQuery(''); setCityFilter(''); setCategoryFilter(''); setDistanceFilterKm('');
            clinicSearchRef.current?.focus();
          }}>Quitar filtros</button>
        )}
      </div>
    ) : (
      <div className="care-clinic-grid">
        {filteredClinics.map((clinic) => {
          const isSelected = selectedClinic?.id === clinic.id;
          const srvCount = (servicesByClinic[clinic.id] || []).length;
          const distanceKm = distanceByClinicId[clinic.id];
          const directionsUrl = getClinicDirectionsUrl(clinic);
          return (
            <article
              key={clinic.id}
              className={`care-clinic-card ${isSelected ? 'selected' : ''}`}
            >
              <div className="care-clinic-head">
                <div>
                  <strong>{clinic.name}</strong>
                  <p className="care-clinic-spec">{clinic.specialty}</p>
                </div>
                {distanceKm !== null ? (
                  <span className="care-distance-badge tabular-nums">
                    <Navigation size={11} aria-hidden="true" />
                    {formatDistanceKm(distanceKm)}
                  </span>
                ) : null}
              </div>
              <p className="care-clinic-meta">
                <MapPin size={14} aria-hidden="true" /> {clinic.address} · {clinic.city}
              </p>
              <p className="care-clinic-meta">
                <Clock size={14} aria-hidden="true" /> {clinic.hours} · {clinic.vetName}
              </p>
              <div className="controls care-clinic-actions">
                <button
                  type="button"
                  className={`pp-btn ${isSelected ? '' : 'alt'}`}
                  onClick={() => {
                    if (selectedClinic?.id !== clinic.id) {
                      setSelectedClinicId(clinic.id);
                      setSelectedServiceIds([]);
                      setHasUserModifiedSelection(false);
                      setReason('');
                    }
                  }}
                >
                  {isSelected ? `Seleccionada (${srvCount} servicios)` : `Ver servicios (${srvCount})`}
                </button>
                <button
                  type="button"
                  className="pp-btn alt"
                  disabled={openingChat}
                  onClick={() => void openClinicChat(clinic, activePetId, activePetName)}
                >
                  <MessageSquare size={15} aria-hidden="true" />
                  Chat directo
                </button>
                {directionsUrl ? (
                  <a
                    className="pp-btn alt"
                    aria-label={`Cómo llegar a ${clinic.name}`}
                    href={directionsUrl}
                    onClick={event => handleClinicDirections(event, clinic)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Navigation size={15} aria-hidden="true" />
                    Cómo llegar
                  </a>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    )
  );

  return (
    <div className="care-stack">
      {/* 0. Native Calendar Sync (.ics) */}
      <section className="card care-calendar-sync-card" aria-labelledby="calendarSyncTitle">
        <div className="bar">
          <div>
            <h2 id="calendarSyncTitle">
              <CalendarPlus size={18} aria-hidden="true" /> Agregar a mi calendario
            </h2>
            <p className="muted completeness-meta">
              Exporta en un solo archivo .ics todas tus citas veterinarias, vacunas, próximos controles y tratamientos registrados para importarlos en Google Calendar o Apple Calendar.
            </p>
          </div>
          <div className="controls">
            <button
              type="button"
              id="syncAllCalendarEventsBtn"
              className="pp-btn"
              disabled={syncableEventsCount === 0}
              onClick={() => handleSyncCalendar('all')}
            >
              <CalendarPlus size={16} aria-hidden="true" />
              Agregar a mi calendario ({syncableEventsCount})
            </button>
            {activePetSyncableEventsCount > 0 &&
            activePetSyncableEventsCount < syncableEventsCount ? (
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => handleSyncCalendar('active')}
              >
                Solo {activePetName} ({activePetSyncableEventsCount})
              </button>
            ) : null}
          </div>
        </div>
        {syncFeedback ? (
          <p className="quick-summary-status" role="status">
            {syncFeedback}
          </p>
        ) : null}
      </section>

      {/* 1. Clinic directory and filters */}
      <section className="card" aria-labelledby="bookingsDirectoryTitle">
        <div className="bar">
          <div>
            <h2 ref={directoryHeadingRef} id="bookingsDirectoryTitle" tabIndex={-1}>
              <Stethoscope size={18} aria-hidden="true" /> Clínicas y filtros
            </h2>
            <p className="muted completeness-meta">
              Encuentra una clínica y reserva atención para {activePetName}.
            </p>
          </div>
          <div className="controls">
            {isCloudMode && clinics.length === 0 && onSeedPilotClinic ? (
              <button
                type="button"
                className="pp-btn"
                disabled={seedingPilot}
                onClick={async () => {
                  setSeedingPilot(true);
                  try {
                    await onSeedPilotClinic();
                    setFeedback('Clínica de ejemplo y catálogo de servicios activados.');
                  } finally {
                    setSeedingPilot(false);
                  }
                }}
              >
                <Sparkles size={16} aria-hidden="true" />
                {seedingPilot ? 'Activando clínica…' : 'Activar clínica de ejemplo'}
              </button>
            ) : null}
          </div>
        </div>

        {/* Search, City, Category & Distance Filters */}
        <div className="care-search-grid zvc-filter-group" role="group" aria-label="Filtros de clínicas y servicios">
          <label className="pp-label">
            Buscar veterinaria o servicio
            <div className="care-input-icon-wrap">
              <Search size={16} className="care-input-icon" aria-hidden="true" />
              <input
                id="careClinicSearchInput"
                ref={clinicSearchRef}
                type="search"
                className="pp-input care-input-with-icon"
                placeholder="Nombre, especialidad, vacuna, peluquería…"
                value={clinicQuery}
                onChange={(e) => setClinicQuery(e.target.value)}
              />
            </div>
          </label>

          <label className="pp-label">
            Ciudad
            <select
              className="pp-select"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
            >
              <option value="">Todas las ciudades</option>
              {availableCities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>

          <label className="pp-label">
            Tipo de servicio
            <select
              className="pp-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as '' | ServiceCategory)}
            >
              <option value="">Todos los servicios</option>
              {SERVICE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {SERVICE_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>
          </label>

          <label className="pp-label">
            Distancia máxima
            <select
              className="pp-select"
              value={distanceFilterKm}
              onChange={(e) => {
                const nextVal = e.target.value;
                setDistanceFilterKm(nextVal);
                if (nextVal && !userLocation) {
                  setLocationNotice(
                    'Activa "Usar mi ubicación" o ingresa una dirección de referencia para aplicar el filtro de distancia.'
                  );
                }
              }}
            >
              {DISTANCE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {activeDirectoryFilters.length > 0 && (
          <div className="care-active-filters" role="group" aria-label="Filtros seleccionados">
            {activeDirectoryFilters.map(({key, label, clear}) => (
              <button key={key} type="button" className="pp-btn alt care-filter-tag"
                aria-label={`Quitar filtro. ${label}`}
                onClick={() => { clear(); directoryHeadingRef.current?.focus({preventScroll: true}); }}>
                <span>{label}</span><XCircle size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        {/* User Proximity & Reference Location Toolbar */}
        <div className="care-map-toolbar">
          <div className="care-map-toolbar-actions">
            <button
              type="button"
              className={`pp-btn ${userLocation ? '' : 'alt'}`}
              disabled={locatingUser}
              onClick={handleRequestBrowserLocation}
            >
              <LocateFixed size={15} aria-hidden="true" />
              {locatingUser
                ? 'Obteniendo ubicación…'
                : userLocation
                ? 'Actualizar mi ubicación'
                : 'Usar mi ubicación'}
            </button>

            {userLocation ? (
              <span className="care-distance-badge" role="status">
                <Navigation size={12} aria-hidden="true" />
                {userLocation.label}
                <button
                  type="button"
                  className="care-clear-location-btn"
                  aria-label="Quitar ubicación actual"
                  onClick={() => {
                    locationRequestRef.current += 1;
                    setLocatingUser(false);
                    setLocatingReference(false);
                    setUserLocation(null);
                    setUseGpsReference(false);
                    setShareGpsWithMaps(false);
                    setDistanceFilterKm('');
                    setLocationNotice('');
                  }}
                >
                  ×
                </button>
              </span>
            ) : null}
          </div>

          <form
            className="care-reference-loc-form"
            onSubmit={(e) => void handleLocateReferenceAddress(e)}
          >
            <input
              type="text"
              className="pp-input"
              placeholder="O escribe tu barrio / dirección (ej. Chapinero, Bogotá)"
              aria-label="Origen para calcular distancia"
              readOnly={useGpsReference}
              value={useGpsReference ? 'Ubicación actual del dispositivo' : referenceAddressQuery}
              onChange={(e) => setReferenceAddressQuery(e.target.value)}
            />
            <button
              type={useGpsReference ? 'button' : 'submit'}
              className="pp-btn alt"
              onClick={useGpsReference ? () => { setUseGpsReference(false); setShareGpsWithMaps(false); } : undefined}
              disabled={locatingUser || locatingReference || (!useGpsReference && !referenceAddressQuery.trim())}
            >
              <MapPin size={14} aria-hidden="true" />
              {useGpsReference ? 'Usar otra dirección' : locatingReference ? 'Buscando…' : 'Calcular distancia'}
            </button>
          </form>
        </div>

        {useGpsReference && userLocation?.gpsCapturedAt ? (
          <label className="care-location-notice">
            <input
              type="checkbox"
              checked={shareGpsWithMaps}
              onChange={event => setShareGpsWithMaps(event.target.checked)}
            />{' '}
            Usar mi ubicación en Google Maps al pulsar «Cómo llegar»
            <span className="muted">. Comparte el punto de partida con Google para calcular la ruta.</span>
          </label>
        ) : null}

        {locationNotice ? (
          <p className="care-location-notice" role="status">
            {locationNotice}
          </p>
        ) : null}

        {userLocation && !geocodingBusy && filteredClinics.some(clinic => distanceByClinicId[clinic.id] === null) ? (
          <p className="care-location-notice">Las clínicas sin coordenadas verificables se muestran sin distancia.</p>
        ) : null}

        {chatOpenError ? <p role="alert" className="wizard-error">{chatOpenError}</p> : null}
        <div className="care-directory-results" role="status" aria-atomic="true">
          <strong>{filteredClinics.length} de {clinics.length} {clinics.length === 1 ? 'clínica' : 'clínicas'}</strong>
          {userLocation && geocodingBusy && <span className="muted"> · Actualizando distancias…</span>}
        </div>
        <div className="care-directory-list">{clinicCards}</div>

        {/* Distance-filtered Services Preview Strip */}
        {(clinicQuery.trim() || categoryFilter || userLocation) &&
        distanceFilteredServices.length > 0 ? (
          <div className="care-nearby-services-box">
            <div className="care-nearby-services-head">
              <strong>Servicios según tu búsqueda</strong>
              <span className="muted">Mostrando {nearbyServiceCount} de {distanceFilteredServices.length} {distanceFilteredServices.length === 1 ? 'servicio' : 'servicios'}. Elige uno para ver su agenda.</span>
            </div>
            <div className="care-nearby-services-grid">
              {distanceFilteredServices.slice(0, 6).map(({ clinic, service, distanceKm }) => (
                <button
                  key={`${clinic.id}_${service.id}`}
                  type="button"
                  className={`care-nearby-service-item ${
                    selectedClinic?.id === clinic.id && selectedServices.some((s) => s.id === service.id)
                      ? 'active'
                      : ''
                  }`}
                  onClick={() => handleSelectNearbyService(clinic, service)}
                >
                  <div className="care-service-top">
                    <span className="care-service-cat">
                      {SERVICE_CATEGORY_META[service.category].shortLabel}
                    </span>
                    <span className="tabular-nums">
                      {distanceKm !== null ? `${formatDistanceKm(distanceKm)} · ` : ''}
                      {formatCop(service.priceCop)}
                    </span>
                  </div>
                  <strong>{service.name}</strong>
                  <small className="muted">{clinic.name}</small>
                </button>
              ))}
            </div>
          </div>
        ) : null}

      </section>

      {/* 2. Catalog & Slot Availability Booking Builder */}
      {selectedClinic ? (
        <section className="card" aria-labelledby="serviceCatalogTitle">
          <div className="bar">
            <div>
              <h2 ref={catalogHeadingRef} id="serviceCatalogTitle" tabIndex={-1}>
                Catálogo y agenda · {selectedClinic.name}
                {selectedClinicDistance !== null ? ` (${formatDistanceKm(selectedClinicDistance)})` : ''}
              </h2>
              <p className="muted completeness-meta">
                Puedes elegir uno o más servicios ofrecidos por el establecimiento y seleccionar una fecha y hora disponible.
              </p>
            </div>
            <button
              type="button"
              className="pp-btn alt care-booking-header-chat"
              onClick={() => void openClinicChat(selectedClinic, activePetId, activePetName)}
            >
              <MessageSquare size={15} aria-hidden="true" />
              Chatear con la clínica
            </button>
          </div>

          <div className="care-booking-two-col">
            {/* Left: Service Catalog */}
            <div>
              <h3 className="care-subheading">1. Catálogo de servicios</h3>
              {selectedClinicServices.length === 0 && (
                <p className="muted" role="status">{categoryFilter ? 'No hay servicios en esta categoría. Elige «Todos los servicios» para revisar el catálogo.' : 'Esta clínica aún no ha publicado servicios. Elige otra para revisar su catálogo.'}</p>
              )}
              <div className="care-service-list">
                {selectedClinicServices.map((srv) => {
                  const active = selectedServices.some((s) => s.id === srv.id);
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      aria-pressed={active}
                      className={`care-service-item ${active ? 'active' : ''}`}
                      onClick={() => handleToggleService(srv)}
                    >
                      <div className="care-service-top">
                        <span className="care-service-cat">
                          {SERVICE_CATEGORY_META[srv.category].shortLabel}
                        </span>
                        <span className="care-service-price tabular-nums">
                          {formatCop(srv.priceCop)}
                        </span>
                      </div>
                      <strong className="care-service-name">{srv.name}</strong>
                      <p className="care-service-desc">{srv.description}</p>
                      <div className="care-service-footer-row">
                        <small className="muted tabular-nums">
                          Duración estimada: {srv.durationMinutes} min
                        </small>
                        <span className={`care-service-toggle-label ${active ? 'is-added' : ''}`}>
                          {active ? (
                            <>
                              <Check size={13} aria-hidden="true" />
                              Agregado
                            </>
                          ) : (
                            <>
                              <Plus size={13} aria-hidden="true" />
                              Agregar
                            </>
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Availability & Booking Request Form */}
            <form onSubmit={(e) => void handleSubmitBooking(e)} className="care-booking-form" ref={requestFormRef} noValidate aria-busy={submitting}>
              <h3 className="care-subheading">2. Disponibilidad y solicitud de cita</h3>

              <label className="pp-label">
                Fecha deseada
                <input
                  type="date"
                  className="pp-input"
                  min={bookingClock.date}
                  ref={bookingDateRef}
                  aria-invalid={visibleBookingError?.field === 'date' || undefined}
                  aria-describedby={visibleBookingError?.field === 'date' ? bookingErrorId : undefined}
                  required
                  value={requestedDate}
                  onChange={(e) => {
                    setBookingFieldError(null);
                    setRequestedDate(e.target.value);
                    if (!isFutureBookingSlot(e.target.value, requestedTime, getBookingClock())) {
                      setRequestedTime('');
                    }
                    setSubmittedConflict(null);
                  }}
                />
              </label>

              {visibleBookingError?.field === 'date' && <p id={bookingErrorId} className="wizard-error care-field-error" role="alert">{visibleBookingError.message}</p>}
              <div className="care-slots-block">
                <span className="care-slots-label">
                  Horarios para el {formatClinicalDate(requestedDate)} (se detectan conflictos con citas confirmadas):
                </span>
                <div className="care-slots-grid" role="radiogroup" aria-label="Horarios disponibles" ref={bookingSlotsRef} tabIndex={-1}
                  aria-invalid={visibleBookingError?.field === 'time' || undefined}
                  aria-describedby={visibleBookingError?.field === 'time' ? bookingErrorId : undefined}>
                  {slots.map((slot) => {
                    const expired = !isFutureBookingSlot(requestedDate, slot.time, bookingClock);
                    const selected = !expired && requestedTime === slot.time;
                    const confirmedApptAtSlot = confirmedAppointmentsBySlot[slot.time];
                    const isConfirmedConflictSlot = !expired && Boolean(confirmedApptAtSlot);
                    const isHardDisabled = expired || (!slot.available && !isConfirmedConflictSlot);

                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={isHardDisabled}
                        aria-pressed={selected}
                        title={
                          expired ? 'Este horario ya pasó' : confirmedApptAtSlot
                            ? `Conflicto: cita confirmada de ${confirmedApptAtSlot.petName} en ${confirmedApptAtSlot.clinicName}`
                            : slot.conflictLabel || `Disponible a las ${slot.time}`
                        }
                        onClick={() => {
                          setBookingFieldError(null);
                          setRequestedTime(slot.time);
                          setSubmittedConflict(null);
                        }}
                        className={`care-slot-btn tabular-nums ${selected ? 'selected' : ''} ${
                          isHardDisabled ? 'occupied' : ''
                        } ${isConfirmedConflictSlot ? 'is-confirmed-conflict' : ''}`}
                      >
                        <span>{slot.time}</span>
                        <small>
                          {expired ? 'Pasó' : isConfirmedConflictSlot
                            ? 'Confirmada'
                            : slot.available
                            ? 'Libre'
                            : 'Ocupado'}
                        </small>
                      </button>
                    );
                  })}
                </div>
                {visibleBookingError?.field === 'time' && <p id={bookingErrorId} className="wizard-error care-field-error" role="alert">{visibleBookingError.message}</p>}
                {requestedDate && !hasFutureSlots && visibleBookingError?.field !== 'date' ? (
                  <p className="muted">No quedan franjas para esta fecha. Elige otro día.</p>
                ) : null}
              </div>

              {/* Schedule Conflict Warning + Direct Option to Reschedule Existing Confirmed Appointment */}
              {activeConflict && activeConflict.conflictingAppointment ? (
                <div className="care-conflict-alert" role="alert">
                  <div className="care-conflict-head">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <div>
                      <strong>Conflicto de agenda detectado</strong>
                      <p className="care-conflict-msg">
                        Ya existe una cita confirmada para{' '}
                        <strong>{activeConflict.conflictingAppointment.petName}</strong> el{' '}
                        <strong className="tabular-nums">
                          {formatClinicalDate(activeConflict.conflictingAppointment.requestedDate)}
                        </strong>{' '}
                        a las{' '}
                        <strong className="tabular-nums">
                          {activeConflict.conflictingAppointment.requestedTime}
                        </strong>{' '}
                        en <strong>{activeConflict.conflictingAppointment.clinicName}</strong> (
                        {activeConflict.conflictingAppointment.reason}).
                      </p>
                    </div>
                  </div>

                  <div className="controls">
                    <button
                      type="button"
                      className="pp-btn"
                      onClick={() =>
                        conflictRescheduleOpen
                          ? setConflictRescheduleOpen(false)
                          : openConflictRescheduler(activeConflict)
                      }
                    >
                      <CalendarClock size={15} aria-hidden="true" />
                      {conflictRescheduleOpen
                        ? 'Ocultar reprogramación'
                        : 'Reprogramar cita existente'}
                    </button>

                    {nextFutureSuggestion ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => {
                          setBookingFieldError(null);
                          setRequestedTime(nextFutureSuggestion);
                          setSubmittedConflict(null);
                          setFeedback('');
                        }}
                      >
                        Usar horario libre ({nextFutureSuggestion})
                      </button>
                    ) : null}
                  </div>

                  {conflictRescheduleOpen ? (
                    <div className="care-conflict-reschedule">
                      <p className="care-conflict-reschedule-title">
                        Reprogramar cita confirmada de{' '}
                        <strong>{activeConflict.conflictingAppointment.petName}</strong> (
                        {activeConflict.conflictingAppointment.clinicName})
                      </p>
                      <div className="wizard-two-col">
                        <label className="pp-label">
                          Nueva fecha
                          <input
                            type="date"
                            className="pp-input"
                            min={getTodayLocalIso()}
                            value={conflictRescheduleDate}
                            onChange={(e) => setConflictRescheduleDate(e.target.value)}
                          />
                        </label>
                        <label className="pp-label">
                          Nueva hora
                          <input
                            type="time"
                            className="pp-input"
                            value={conflictRescheduleTime}
                            onChange={(e) => setConflictRescheduleTime(e.target.value)}
                          />
                        </label>
                      </div>

                      {conflictFreeSuggestions.length > 0 ? (
                        <div className="care-conflict-quick-slots">
                          <span className="muted">Horarios sugeridos sin conflicto:</span>
                          <div className="controls">
                            {conflictFreeSuggestions.slice(0, 5).map((slotTime) => (
                              <button
                                key={slotTime}
                                type="button"
                                className={`care-quick-slot-btn tabular-nums ${
                                  conflictRescheduleTime === slotTime ? 'selected' : ''
                                }`}
                                onClick={() => setConflictRescheduleTime(slotTime)}
                              >
                                {slotTime}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <label className="pp-label">
                        Nota de reprogramación (opcional)
                        <input
                          type="text"
                          className="pp-input"
                          maxLength={250}
                          value={conflictRescheduleNote}
                          onChange={(e) => setConflictRescheduleNote(e.target.value)}
                        />
                      </label>

                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={
                            savingConflictReschedule ||
                            !conflictRescheduleDate ||
                            !conflictRescheduleTime
                          }
                          onClick={() => void handleSaveConflictReschedule()}
                        >
                          {savingConflictReschedule
                            ? 'Reprogramando…'
                            : 'Confirmar reprogramación de la existente'}
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setConflictRescheduleOpen(false)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <label className="pp-label">
                Motivo / detalle de la reserva
                <input
                  type="text"
                  className="pp-input"
                  maxLength={180}
                  placeholder={selectedService ? selectedService.name : 'Ej. Refuerzo de vacuna anual'}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>

              <fieldset className="zvi-optional-fields">
                <legend>Información adicional (opcional)</legend>
              {petPackets.length > 0 ? (
                <label className="pp-label">
                  Adjuntar ficha compartida de {activePetName} (opcional)
                  <select
                    className="pp-select"
                    value={attachPacketId}
                    onChange={(e) => setAttachPacketId(e.target.value)}
                  >
                    <option value="">Sin ficha adjunta</option>
                    {petPackets.map((pkt) => (
                      <option key={pkt.id} value={pkt.id}>
                        {pkt.reason} ({pkt.clinicName})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="pp-label">
                Notas o síntomas previos (opcional)
                <textarea
                  className="pp-textarea"
                  maxLength={500}
                  placeholder="Alergias recientes, ayuno, comportamiento en consulta…"
                  value={ownerNotes}
                  onChange={(e) => setOwnerNotes(e.target.value)}
                />
              </label>

              </fieldset>
              <div className="care-selected-services-box care-selected-services-box--summary" aria-live="polite">
                <div className="care-selected-services-head">
                  <span>
                    Mascota: <strong>{activePetName}</strong> ·{' '}
                    {selectedServices.length > 1 ? 'Servicios:' : 'Servicio:'}{' '}
                    <strong>
                      {selectedServices.length > 0
                        ? selectedServices.map((srv) => srv.name).join(', ')
                        : 'Sin servicios seleccionados'}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    Total: <strong>{formatCop(totalSelectedPriceCop)}</strong>
                  </span>
                </div>
                {selectedServices.length > 0 ? (
                  <>
                    <div className="care-selected-services-chips">
                      {selectedServices.map((srv, idx) => (
                        <div key={srv.id} className="care-selected-service-chip">
                          <span className="care-selected-service-name">
                            {idx === 0 ? 'Principal: ' : ''}
                            <strong>{srv.name}</strong>
                            <span className="tabular-nums muted"> · {formatCop(srv.priceCop)}</span>
                          </span>
                          <button
                            type="button"
                            className="care-selected-service-remove"
                            aria-label={`Quitar servicio ${srv.name}`}
                            title={`Quitar ${srv.name}`}
                            onClick={() => handleRemoveService(srv.id)}
                          >
                            <X size={13} aria-hidden="true" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      ))}
                    </div>
                    <small className="muted tabular-nums">
                      Duración total estimada: {totalSelectedDurationMin} min
                    </small>
                  </>
                ) : null}
              </div>

              <button type="submit" className="pp-btn" disabled={submitting}>
                <CalendarClock size={16} aria-hidden="true" />
                {submitting ? 'Enviando solicitud…' : 'Solicitar cita'}
              </button>
            </form>
          </div>

          {feedback.message && feedback.location === 'catalog' ? (
            <p className={feedback.error ? 'wizard-error' : 'quick-summary-status'} role={feedback.error ? 'alert' : 'status'}>
              {feedback.message}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* 3. Appointments Lifecycle: Visual Reminder, Countdown & Actions */}
      <div className={embeddedChat ? "care-appointments-chat-grid" : undefined}>
      <section className="card" aria-labelledby="appointmentsListTitle">
        <div className="bar">
          <h2 id="appointmentsListTitle" tabIndex={-1}>
            <Calendar size={18} aria-hidden="true" /> Mis citas y estado de reservas ({appointments.length})
          </h2>
        </div>

        {feedback.message && (feedback.location === 'appointments' || !selectedClinic) ? (
          <p className={feedback.error ? 'wizard-error' : 'quick-summary-status'} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>
        ) : null}
        {nextScheduledAppointment ? (
          <div
            className="care-next-appt-reminder care-next-action"
            role="region"
            aria-label="Recordatorio de próxima cita veterinaria"
          >
            <div className="care-next-appt-main">
              <span className="care-next-appt-icon" aria-hidden="true"><CalendarClock size={18} /></span>
              <div className="care-next-appt-copy">
                <div className="care-next-appt-kicker-row">
                  <span className="care-next-appt-kicker">
                    {nextScheduledAppointment.appointment.status === 'confirmada' ? 'Próxima cita'
                      : nextScheduledAppointment.appointment.status === 'reprogramada' ? 'Cambio de horario' : 'Próxima solicitud'}
                  </span>
                  <AppointmentStatusBadge status={nextScheduledAppointment.appointment.status} appointmentId={nextScheduledAppointment.appointment.id} />
                </div>
                <strong className="care-next-appt-title">{nextScheduledAppointment.appointment.petName}</strong>
                <p className="care-next-appt-meta tabular-nums">
                  {formatClinicalDate(nextScheduledAppointment.appointment.requestedDate)} a las{' '}
                  {nextScheduledAppointment.appointment.requestedTime}
                </p>
                <p className="care-next-appt-meta">{nextScheduledAppointment.appointment.clinicName}</p>
              </div>
            </div>
            {nextDirections && nextClinic ? (
              <a
                className="pp-btn care-next-action-button"
                href={nextDirections}
                target="_blank"
                rel="noopener noreferrer"
                onClick={event => handleClinicDirections(event, nextClinic)}
              >
                <Navigation size={15} aria-hidden="true" /> Cómo llegar
              </a>
            ) : (
              <button
                type="button"
                className="pp-btn care-next-action-button"
                onClick={() => appointmentRows.current.get(nextScheduledAppointment.appointment.id)?.focus()}
              >
                {nextScheduledAppointment.appointment.status === 'confirmada' ? 'Ver cita' : 'Ver estado'}
              </button>
            )}
          </div>
        ) : (
          <div className="care-next-appt-reminder care-next-action" role="region" aria-label="Próxima acción">
            <div className="care-next-appt-main">
              <span className="care-next-appt-icon" aria-hidden="true"><CalendarPlus size={18} /></span>
              <div className="care-next-appt-copy">
                <strong className="care-next-appt-title">No tienes citas próximas</strong>
                <p className="care-next-appt-meta">Elige una clínica y un servicio para solicitar una cita.</p>
              </div>
            </div>
            <button
              type="button"
              className="pp-btn care-next-action-button"
              onClick={() => clinicSearchRef.current?.focus()}
            >
              <Search size={15} aria-hidden="true" /> Buscar servicio
            </button>
          </div>
        )}

        {appointments.length > 0 ? (
          appointments.map((appt) => {
            const isTerminal = appt.status === 'cancelada' || appt.status === 'completada';
            const countdown = evaluateAppointmentCountdown(appt);
            const isWithin48h = countdown.isUpcoming && countdown.isWithin48Hours;
            const isRescheduling = reschedulingId === appt.id;
            const isConfirmingCancel = confirmCancelId === appt.id;
            const matchedClinic = clinics.find((c) => c.id === appt.clinicId);
            const cancellation = isTerminal ? null : getBookingCancellationDeadline(appt.requestedDate, appt.requestedTime);
            const canCancel = cancellation?.isOpen === true;
            const cancellationHintId = `booking-cancellation-${appt.id}`;

            return (
              <article
                key={appt.id}
                id={`booking-appointment-${appt.id}`}
                tabIndex={-1}
                ref={node => {
                  if (node) appointmentRows.current.set(appt.id, node);
                  else appointmentRows.current.delete(appt.id);
                }}
                className={`care-appt-row ${isWithin48h ? 'is-within-48h' : ''}`}
              >
                <div className="care-appt-main">
                  <div className="care-appt-title-line">
                    <strong>
                      {appt.petName} · {appt.reason}
                    </strong>
                    <div className="care-appt-badges">
                      {countdown.isUpcoming ? (
                        <span
                          className={`care-countdown-tag tabular-nums ${
                            isWithin48h ? 'is-within-48h' : ''
                          }`}
                        >
                          {isWithin48h ? (
                            <BellRing size={12} aria-hidden="true" />
                          ) : (
                            <Clock size={12} aria-hidden="true" />
                          )}
                          {countdown.countdownLabel}
                          {isWithin48h ? ' · Próximas 48 h' : ''}
                        </span>
                      ) : null}
                      <AppointmentStatusBadge status={appt.status} appointmentId={appt.id} />
                    </div>
                  </div>
                  <small className="tabular-nums muted">
                    {appt.clinicName} · {formatClinicalDate(appt.requestedDate)} a las {appt.requestedTime}
                  </small>
                  {appt.status === 'solicitada' || appt.status === 'reprogramada' ? (
                    <small className="muted">{appt.status === 'solicitada'
                      ? 'La clínica aún no confirma esta solicitud.'
                      : 'La clínica debe confirmar el nuevo horario.'}</small>
                  ) : null}
                  {!isTerminal && (
                    <small id={cancellationHintId} className="muted">
                      {cancellation ? (
                        <>
                          {canCancel ? 'Puedes cancelar en línea hasta el ' : 'El plazo para cancelar en línea terminó el '}
                          <time dateTime={cancellation.dateTime}>
                            {formatClinicalDate(cancellation.date)} a las {cancellation.time}
                          </time>{' '}(hora de Bogotá).{canCancel
                            ? ' El mismo límite aplica para cambiar el horario.'
                            : ' Para cancelar o cambiar el horario, contacta a la clínica.'}
                        </>
                      ) : 'No se pudo calcular el plazo de cancelación. Contacta a la clínica.'}
                    </small>
                  )}
                  {appt.ownerNotes ? (
                    <p className="visit-notes">Nota del tutor: {appt.ownerNotes}</p>
                  ) : null}
                  {appt.clinicNotes ? (
                    <p className="visit-notes">Nota de la clínica: {appt.clinicNotes}</p>
                  ) : null}
                </div>

                <div className="controls">
                  {canCancel ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={busyApptId === appt.id}
                      aria-describedby={cancellationHintId}
                      onClick={() => {
                        if (isRescheduling) {
                          setReschedulingId(null);
                        } else if (getBookingCancellationDeadline(appt.requestedDate, appt.requestedTime)?.isOpen) {
                          startReschedule(appt);
                        } else {
                          setFeedback('Ya terminó el plazo para reprogramar en línea. Contacta a la clínica.', true, 'appointments');
                        }
                      }}
                    >
                      Reprogramar
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => onExportAppointmentIcs(appt)}
                  >
                    Calendario (.ics)
                  </button>

                  {matchedClinic ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() =>
                        void openClinicChat(matchedClinic, appt.petId, appt.petName)
                      }
                    >
                      <MessageSquare size={15} aria-hidden="true" />
                      Chat
                    </button>
                  ) : null}

                  {canCancel ? (
                    isConfirmingCancel ? (
                      <div className="care-cancel-confirmation" role="group" aria-label="Confirmar cancelación">
                        <p><strong>¿Cancelar esta cita?</strong><br />{appt.petName} · {appt.clinicName} · {formatClinicalDate(appt.requestedDate)} a las {appt.requestedTime}</p>
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={busyApptId === appt.id}
                          onClick={async () => {
                            // Recheck at the instant of submission; the dialog can outlast the deadline.
                            if (!getBookingCancellationDeadline(appt.requestedDate, appt.requestedTime)?.isOpen) {
                              setConfirmCancelId(null);
                              setFeedback('Ya terminó el plazo para cancelar en línea. Contacta a la clínica.', true, 'appointments');
                              return;
                            }
                            setBusyApptId(appt.id);
                            try {
                              await onCancelAppointment(appt, 'Cancelada por el propietario.');
                              setConfirmCancelId(null);
                              setFeedback(`Cita de ${appt.petName} cancelada.`, false, 'appointments');
                            } catch (error) {
                            setFeedback(error instanceof Error ? error.message : 'No se pudo cancelar la cita. Intenta nuevamente.', true, 'appointments');
                          } finally {
                              setBusyApptId(null);
                            }
                          }}
                        >
                          Sí, cancelar
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setConfirmCancelId(null)}
                        >
                          Conservar cita
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="pp-btn alt"
                        aria-describedby={cancellationHintId}
                        onClick={() => {
                          if (!getBookingCancellationDeadline(appt.requestedDate, appt.requestedTime)?.isOpen) {
                            setFeedback('Ya terminó el plazo para cancelar en línea. Contacta a la clínica.', true, 'appointments');
                            return;
                          }
                          setConfirmCancelId(appt.id);
                          setReschedulingId(null);
                        }}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        Cancelar
                      </button>
                    )
                  ) : null}
                </div>

                {isRescheduling && canCancel ? (
                  <div className="care-reschedule-box">
                    <div className="wizard-two-col">
                      <label className="pp-label">
                        Nueva fecha
                        <input
                          type="date"
                          className="pp-input"
                          min={getTodayLocalIso()}
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                        />
                      </label>
                      <label className="pp-label">
                        Nueva hora
                        <input
                          type="time"
                          className="pp-input"
                          value={rescheduleTime}
                          onChange={(e) => setRescheduleTime(e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="pp-label">
                      Motivo de reprogramación (opcional)
                      <input
                        type="text"
                        className="pp-input"
                        maxLength={250}
                        placeholder="Ej. Cambio de horario laboral"
                        value={rescheduleNote}
                        onChange={(e) => setRescheduleNote(e.target.value)}
                      />
                    </label>
                    <div className="controls">
                      <button
                        type="button"
                        className="pp-btn"
                        disabled={busyApptId === appt.id}
                        onClick={() => void handleSaveReschedule(appt)}
                      >
                        Guardar nuevo horario
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => setReschedulingId(null)}
                      >
                        Cerrar
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        ) : null}
      </section>
          {embeddedChat ? (
            <div ref={chatSlotRef} className="care-appointments-chat-slot">{embeddedChat}</div>
          ) : null}
      </div>

      {activePetId ? (
        <ZoovioTeleVetPanel
          role="owner"
          petId={activePetId}
          scopeKey={`${currentUid}_${activePetId}`}
          petName={activePetName}
          clinicId={selectedClinic?.id}
          clinicName={selectedClinic?.name}
          packets={packets.filter((p) => p.petId === activePetId)}
          onOpenChat={
            selectedClinic
              ? () => {
                  void onOpenDirectChat(selectedClinic, activePetId, activePetName);
                  chatSlotRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              : undefined
          }
          onBookInPerson={() => {
            document
              .getElementById('serviceCatalogTitle')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
      ) : null}

    </div>
  );
}
