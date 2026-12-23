/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Clock, MapPin, MessageSquare, Navigation } from 'lucide-react';
import { formatDistanceKm } from '../lib/careHub';
import type { Clinic } from '../types/zoovioPet';

export interface ClinicMapMarkerItem {
  clinic: Clinic;
  lat: number;
  lng: number;
  formattedAddress: string;
  distanceKm: number | null;
  servicesCount: number;
}

export interface UserMapPosition {
  lat: number;
  lng: number;
  label: string;
}

interface ClinicProximityMapProps {
  apiKey: string;
  clinics: ClinicMapMarkerItem[];
  directoryClinics: Clinic[];
  selectedClinicId: string;
  userLocation: UserMapPosition | null;
  geocodingBusy: boolean;
  onSelectClinic: (clinicId: string) => void;
  onOpenDirectChat: (clinic: Clinic) => void;
}

const Z_INDEX_SELECTED = 1000;
const Z_INDEX_HOVER = 999;
const DEFAULT_CO_CENTER = { lat: 4.658, lng: -74.06 }; // Bogotá default center before markers fit

interface AdvancedClinicMarkerProps {
  item: ClinicMapMarkerItem;
  isSelected: boolean;
  zIndex: number;
  onHoverChange: (hovered: boolean) => void;
  onMarkerClick: (
    clinicId: string,
    marker: google.maps.marker.AdvancedMarkerElement
  ) => void;
}

const AdvancedClinicMarker: React.FC<AdvancedClinicMarkerProps> = ({
  item,
  isSelected,
  zIndex,
  onHoverChange,
  onMarkerClick,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: item.lat, lng: item.lng }}
      zIndex={zIndex}
      title={item.clinic.name}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onClick={() => {
        if (marker) {
          onMarkerClick(item.clinic.id, marker);
        }
      }}
    >
      <Pin
        background={isSelected ? '#ea580c' : '#183f33'}
        borderColor={isSelected ? '#9a3412' : '#0f2a22'}
        glyphColor="#ffffff"
        scale={isSelected ? 1.16 : 1}
      />
    </AdvancedMarker>
  );
};

interface MapBoundsFitterProps {
  clinics: ClinicMapMarkerItem[];
  userLocation: UserMapPosition | null;
  selectedClinicId: string;
}

const MapBoundsFitter: React.FC<MapBoundsFitterProps> = ({
  clinics,
  userLocation,
  selectedClinicId,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;

    const points: Array<{ lat: number; lng: number }> = clinics.map((c) => ({
      lat: c.lat,
      lng: c.lng,
    }));
    if (userLocation) {
      points.push({ lat: userLocation.lat, lng: userLocation.lng });
    }

    if (points.length === 0) return;

    if (points.length === 1) {
      map.setCenter(points[0]);
      map.setZoom(14);
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    for (const pt of points) {
      bounds.extend(pt);
    }
    map.fitBounds(bounds, { top: 44, right: 44, bottom: 44, left: 44 });
  }, [map, clinics, userLocation]);

  useEffect(() => {
    if (!map || !selectedClinicId) return;
    const target = clinics.find((c) => c.clinic.id === selectedClinicId);
    if (!target) return;
    if (clinics.length <= 1 && !userLocation) {
      map.panTo({ lat: target.lat, lng: target.lng });
    }
  }, [map, selectedClinicId, clinics, userLocation]);

  return null;
};

type ClinicMapFallbackProps = Pick<ClinicProximityMapProps,
  'directoryClinics' | 'selectedClinicId' | 'onSelectClinic' | 'onOpenDirectChat' | 'clinics' | 'geocodingBusy'>;

function ClinicMapFallback({ directoryClinics, selectedClinicId, onSelectClinic,
  onOpenDirectChat, clinics, geocodingBusy }: ClinicMapFallbackProps) {
  const selected = directoryClinics.find(clinic => clinic.id === selectedClinicId) ?? directoryClinics[0];
  const marker = selected && clinics.find(item => item.clinic.id === selected.id);
  // Only the clinic address goes to Maps, never the tutor's device position.
  // In the demo, never direct users to a fictitious clinic.
  const demo = selected != null && /^(guest_|demo_)/.test(selected.ownerId);
  const destination = demo ? '' :
    [selected?.address?.trim(), selected?.city?.trim(), 'Colombia'].filter(Boolean).join(', ');
  const url = selected && selected.address.trim() && destination
    ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination)
    : null;
  return (
    <div className="care-map-fallback">
      <MapPin size={18} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p role="status">{geocodingBusy ? 'Ubicando clínicas registradas…' : demo
          ? 'Estás viendo una clínica de demostración. Su ubicación es ilustrativa.'
          : 'El mapa integrado no está disponible. Puedes abrir cómo llegar en Google Maps.'}</p>
        {selected ? (
          <>
            <label className="pp-label">
              Clínica para ver en el mapa
              <select className="pp-select" value={selected.id} onChange={e => onSelectClinic(e.target.value)}>
                {directoryClinics.map(clinic => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
              </select>
            </label>
            <p>{selected.address}{selected.city ? ` · ${selected.city}` : ''}
              {marker?.distanceKm != null ? ` · ${formatDistanceKm(marker.distanceKm)} en línea recta` : ''}</p>
            <div className="care-map-iw-actions">
              {url ? <a className="pp-btn" href={url} target="_blank" rel="noopener noreferrer">
                <Navigation size={14} aria-hidden="true" /> Cómo llegar
              </a> : null}
              <button type="button" className="pp-btn alt" onClick={() => onOpenDirectChat(selected)}>
                <MessageSquare size={14} aria-hidden="true" /> Chat
              </button>
            </div>
          </>
        ) : <span>No hay clínicas que coincidan con los filtros.</span>}
      </div>
    </div>
  );
}

const MapInnerView: React.FC<Omit<ClinicProximityMapProps, 'apiKey'>> = ({
  clinics,
  directoryClinics,
  selectedClinicId,
  userLocation,
  geocodingBusy,
  onSelectClinic,
  onOpenDirectChat,
}) => {
  const isLoaded = useApiIsLoaded();
  const status = useApiLoadingStatus();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeClinicId, setActiveClinicId] = useState<string | null>(null);
  const [activeMarker, setActiveMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const sortedClinics = useMemo(() => {
    return [...clinics]
      .sort((a, b) => b.lat - a.lat)
      .map((item, idx) => ({ item, baseZ: idx + 1 }));
  }, [clinics]);

  const activeInfoItem = useMemo(
    () => clinics.find((c) => c.clinic.id === activeClinicId) || null,
    [clinics, activeClinicId]
  );

  const handleMarkerClick = useCallback(
    (clinicId: string, marker: google.maps.marker.AdvancedMarkerElement) => {
      setActiveClinicId(clinicId);
      setActiveMarker(marker);
      onSelectClinic(clinicId);
    },
    [onSelectClinic]
  );

  const handleCloseInfoWindow = useCallback(() => {
    setActiveClinicId(null);
    setActiveMarker(null);
  }, []);

  const initialCenter = useMemo(() => {
    if (userLocation) return { lat: userLocation.lat, lng: userLocation.lng };
    if (clinics[0]) return { lat: clinics[0].lat, lng: clinics[0].lng };
    return DEFAULT_CO_CENTER;
  }, [userLocation, clinics]);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return <ClinicMapFallback {...{ directoryClinics, selectedClinicId, onSelectClinic, onOpenDirectChat, clinics, geocodingBusy }} />;
  }

  return (
    <div className="care-map-frame">
      {!isLoaded || geocodingBusy ? (
        <div className="care-map-loading-chip" role="status">
          {!isLoaded ? 'Cargando mapa de clínicas…' : 'Ubicando clínicas registradas…'}
        </div>
      ) : null}

      <div className="care-map-canvas-shell" aria-label="Mapa de cercanía de clínicas veterinarias">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={initialCenter}
          defaultZoom={12}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          <MapBoundsFitter
            clinics={clinics}
            userLocation={userLocation}
            selectedClinicId={selectedClinicId}
          />

          {userLocation ? (
            <AdvancedMarker
              position={{ lat: userLocation.lat, lng: userLocation.lng }}
              zIndex={Z_INDEX_SELECTED + 10}
              title={userLocation.label}
            >
              <Pin background="#2563eb" borderColor="#1e3a8a" glyphColor="#ffffff" scale={1.1} />
            </AdvancedMarker>
          ) : null}

          {sortedClinics.map(({ item, baseZ }) => {
            const isSelected = item.clinic.id === selectedClinicId;
            let zIndex = baseZ;
            if (hoveredId === item.clinic.id) zIndex = Z_INDEX_HOVER;
            if (isSelected) zIndex = Z_INDEX_SELECTED;

            return (
              <AdvancedClinicMarker
                key={item.clinic.id}
                item={item}
                isSelected={isSelected}
                zIndex={zIndex}
                onHoverChange={(hovered) =>
                  setHoveredId((prev) =>
                    hovered ? item.clinic.id : prev === item.clinic.id ? null : prev
                  )
                }
                onMarkerClick={handleMarkerClick}
              />
            );
          })}

          {activeInfoItem && activeMarker ? (
            <InfoWindow
              anchor={activeMarker}
              pixelOffset={[0, -4]}
              onCloseClick={handleCloseInfoWindow}
            >
              <div className="care-map-infowindow">
                <strong>{activeInfoItem.clinic.name}</strong>
                {activeInfoItem.distanceKm !== null ? (
                  <span className="care-distance-badge tabular-nums">
                    <Navigation size={11} aria-hidden="true" /> A{' '}
                    {formatDistanceKm(activeInfoItem.distanceKm)}
                  </span>
                ) : null}
                <p className="care-map-iw-spec">{activeInfoItem.clinic.specialty}</p>
                <p className="care-map-iw-meta">
                  <MapPin size={12} aria-hidden="true" /> {activeInfoItem.clinic.address} ·{' '}
                  {activeInfoItem.clinic.city}
                </p>
                <p className="care-map-iw-meta">
                  <Clock size={12} aria-hidden="true" /> {activeInfoItem.clinic.hours} ·{' '}
                  {activeInfoItem.servicesCount} servicios
                </p>
                <div className="care-map-iw-actions">
                  <button
                    type="button"
                    className="pp-btn"
                    onClick={() => {
                      onSelectClinic(activeInfoItem.clinic.id);
                      handleCloseInfoWindow();
                    }}
                  >
                    Ver servicios
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => onOpenDirectChat(activeInfoItem.clinic)}
                  >
                    <MessageSquare size={13} aria-hidden="true" />
                    Chat
                  </button>
                </div>
              </div>
            </InfoWindow>
          ) : null}
        </GoogleMap>
      </div>

      <div className="care-map-legend" aria-label="Leyenda del mapa">
        <span className="care-map-legend-item">
          <span className="care-map-dot is-clinic" aria-hidden="true" />
          Clínica registrada
        </span>
        <span className="care-map-legend-item">
          <span className="care-map-dot is-selected" aria-hidden="true" />
          Clínica seleccionada
        </span>
        {userLocation ? (
          <span className="care-map-legend-item">
            <span className="care-map-dot is-user" aria-hidden="true" />
            {userLocation.label}
          </span>
        ) : null}
      </div>
    </div>
  );
};

export const ClinicProximityMap: React.FC<ClinicProximityMapProps> = ({
  apiKey,
  clinics,
  directoryClinics,
  selectedClinicId,
  userLocation,
  geocodingBusy,
  onSelectClinic,
  onOpenDirectChat,
}) => {
  if (!apiKey) {
    return <ClinicMapFallback {...{ directoryClinics, selectedClinicId, onSelectClinic, onOpenDirectChat, clinics, geocodingBusy }} />;
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['marker']} language="es" region="CO">
      <MapInnerView
        clinics={clinics}
        directoryClinics={directoryClinics}
        selectedClinicId={selectedClinicId}
        userLocation={userLocation}
        geocodingBusy={geocodingBusy}
        onSelectClinic={onSelectClinic}
        onOpenDirectChat={onOpenDirectChat}
      />
    </APIProvider>
  );
};
