import React, { useMemo } from 'react';
import { CalendarCheck, RotateCcw } from 'lucide-react';
import {
  getVaccineProtocolById,
  getVaccineProtocolsForSpecies,
  suggestNextVaccineDose,
  type VaccineDoseRegimen,
  type VaccineProtocolId,
} from '../lib/vaccineSchedule';
import type { PetSpecies } from '../types/zoovioPet';

interface VaccineSuggestionPanelProps {
  species?: PetSpecies;
  protocolId: VaccineProtocolId;
  regimen: VaccineDoseRegimen;
  applicationDate: string;
  currentNextDueDate: string;
  titleValue: string;
  onSelectProtocol: (
    nextProtocolId: VaccineProtocolId,
    nextTitleSuggestion: string,
    suggestedDueDate: string
  ) => void;
  onChangeRegimen: (nextRegimen: VaccineDoseRegimen, suggestedDueDate: string) => void;
  onApplySuggestedDate: (suggestedDueDate: string) => void;
}

export function VaccineSuggestionPanel({
  species,
  protocolId,
  regimen,
  applicationDate,
  currentNextDueDate,
  titleValue,
  onSelectProtocol,
  onChangeRegimen,
  onApplySuggestedDate,
}: VaccineSuggestionPanelProps) {
  const protocols = useMemo(() => getVaccineProtocolsForSpecies(species), [species]);
  const suggestion = useMemo(
    () =>
      suggestNextVaccineDose({
        protocolId,
        applicationDate,
        regimen,
      }),
    [protocolId, applicationDate, regimen]
  );

  const isCustomDateApplied =
    Boolean(currentNextDueDate) && currentNextDueDate !== suggestion.suggestedDate;

  const handleProtocolChange = (nextId: VaccineProtocolId) => {
    const proto = getVaccineProtocolById(nextId);
    const nextSug = suggestNextVaccineDose({
      protocolId: nextId,
      applicationDate,
      regimen,
    });
    const isCurrentTitleEmptyOrPreset =
      !titleValue.trim() ||
      protocols.some(
        (p) =>
          p.presetTitle &&
          p.presetTitle.toLocaleLowerCase('es') === titleValue.trim().toLocaleLowerCase('es')
      );
    const nextTitle =
      isCurrentTitleEmptyOrPreset && proto.presetTitle ? proto.presetTitle : titleValue;
    onSelectProtocol(nextId, nextTitle, nextSug.suggestedDate);
  };

  return (
    <div className="vaccine-suggestion-box">
      <div className="wizard-two-col">
        <label className="pp-label">
          Tipo de vacuna (guía clínica)
          <select
            className="pp-select"
            value={protocolId}
            onChange={(e) => handleProtocolChange(e.target.value as VaccineProtocolId)}
          >
            {protocols.map((proto) => (
              <option key={proto.id} value={proto.id}>
                {proto.name}
                {proto.species !== 'Ambos' ? ` (${proto.species})` : ''}
              </option>
            ))}
          </select>
        </label>

        {suggestion.hasPrimaryOption ? (
          <div className="pp-label">
            <span>Esquema clínico</span>
            <div className="vaccine-regimen-toggle" role="group" aria-label="Esquema de dosis">
              <button
                type="button"
                className={`pp-btn vaccine-regimen-btn ${regimen === 'estandar' ? '' : 'alt'}`}
                aria-pressed={regimen === 'estandar'}
                onClick={() => {
                  const next = suggestNextVaccineDose({
                    protocolId,
                    applicationDate,
                    regimen: 'estandar',
                  });
                  onChangeRegimen('estandar', next.suggestedDate);
                }}
              >
                Refuerzo anual
              </button>
              <button
                type="button"
                className={`pp-btn vaccine-regimen-btn ${regimen === 'primovacunacion' ? '' : 'alt'}`}
                aria-pressed={regimen === 'primovacunacion'}
                onClick={() => {
                  const next = suggestNextVaccineDose({
                    protocolId,
                    applicationDate,
                    regimen: 'primovacunacion',
                  });
                  onChangeRegimen('primovacunacion', next.suggestedDate);
                }}
              >
                Esquema inicial
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="vaccine-suggestion-note" role="status">
        <div className="vaccine-suggestion-copy">
          <p className="vaccine-suggestion-title">
            <CalendarCheck size={15} aria-hidden="true" />
            Próxima dosis sugerida:{' '}
            <strong className="tabular-nums">{suggestion.suggestedDate}</strong> ·{' '}
            <span>{suggestion.intervalLabel}</span>
          </p>
          <p className="muted vaccine-suggestion-rationale">{suggestion.rationale}</p>
        </div>

        {isCustomDateApplied ? (
          <button
            type="button"
            className="pp-btn alt vaccine-apply-btn"
            onClick={() => onApplySuggestedDate(suggestion.suggestedDate)}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Usar {suggestion.suggestedDate}
          </button>
        ) : null}
      </div>
    </div>
  );
}
