import { BRANCH_GEOGRAPHY } from './branchGeographyData';
import { DEFAULT_CLINIC_TIME_ZONE, type CountryTimeZoneOption } from './countryTimeZones';

export const DEFAULT_BRANCH_COUNTRY = 'CO';
export const CUSTOM_BRANCH_CITY = '__other__';
const names = new Intl.DisplayNames(['es-CO'], { type: 'region' });

export function getBranchCountries() {
  return Object.keys(BRANCH_GEOGRAPHY).map((code) => ({ code, label: names.of(code) || code }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es-CO'));
}

export function getCountryLabel(code?: string): string {
  return code && Object.hasOwn(BRANCH_GEOGRAPHY, code) ? names.of(code) || code : '';
}

export function getBranchCities(code: string): readonly string[] {
  return Object.hasOwn(BRANCH_GEOGRAPHY, code) ? BRANCH_GEOGRAPHY[code].cities : [];
}

const CAPITAL_ZONES: Readonly<Record<string, string>> = {
  AR: 'America/Argentina/Buenos_Aires', AU: 'Australia/Sydney',
  BR: 'America/Sao_Paulo', CA: 'America/Toronto', CD: 'Africa/Kinshasa',
  CL: 'America/Santiago', CN: 'Asia/Shanghai', CY: 'Asia/Nicosia',
  DE: 'Europe/Berlin', EC: 'America/Guayaquil', ES: 'Europe/Madrid',
  FM: 'Pacific/Pohnpei', GL: 'America/Nuuk', ID: 'Asia/Jakarta',
  KI: 'Pacific/Tarawa', KZ: 'Asia/Almaty', MH: 'Pacific/Majuro',
  MN: 'Asia/Ulaanbaatar', MX: 'America/Mexico_City', MY: 'Asia/Kuala_Lumpur',
  NZ: 'Pacific/Auckland', PF: 'Pacific/Tahiti', PG: 'Pacific/Port_Moresby',
  PS: 'Asia/Hebron', PT: 'Europe/Lisbon', RU: 'Europe/Moscow',
  UA: 'Europe/Kyiv', US: 'America/New_York', UZ: 'Asia/Tashkent', XK: 'Europe/Belgrade',
};

export function getBranchTimeZones(code: string, options: readonly CountryTimeZoneOption[]) {
  // Kosovo shares the IANA zone used for Belgrade.
  return options.filter((option) => option.countryCode === (code === 'XK' ? 'RS' : code));
}

export function getBranchLocationDefaults(code: string, options: readonly CountryTimeZoneOption[]) {
  const countryCode = Object.hasOwn(BRANCH_GEOGRAPHY, code) ? code : DEFAULT_BRANCH_COUNTRY;
  const zones = getBranchTimeZones(countryCode, options);
  const preferred = CAPITAL_ZONES[countryCode];
  return {
    countryCode,
    city: BRANCH_GEOGRAPHY[countryCode].capital,
    timezone: zones.find((z) => z.value === preferred)?.value || zones[0]?.value || (countryCode === DEFAULT_BRANCH_COUNTRY ? DEFAULT_CLINIC_TIME_ZONE : ''),
  };
}

export function isValidBranchLocation(countryCode: string, city: string, timezone: string, options: readonly CountryTimeZoneOption[]) {
  return Object.hasOwn(BRANCH_GEOGRAPHY, countryCode) && !!city.trim() && city.trim().length <= 120 &&
    getBranchTimeZones(countryCode, options).some((option) => option.value === timezone);
}
