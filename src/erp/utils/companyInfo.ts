import { CompanySettings } from '../types';
import { OFFICIAL_LOGO_URL } from '../components/Brand';

export const OFFICIAL_LETTERHEAD_URL = '/assets/letterhead-belhaj-sud.png';

export const OFFICIAL_EXACT_FOOTER_LINES: [string, string, string] = [
  'Hay TILILA N°1207, TIKIOUINE, AGADIR / Rib 011010000005210002915612, Bank Of Africa Agence Agadir Dchira Route Principale',
  'Bir Anzarane Dchira Inezgane - Tél. 05 28 26 79 86 R.C 65723, Patent 48706426, I.F 68698953 Ice: 003803041000056,',
  'Tel: 0661054777, Email: BELHAJSUDD@GMAIL.COM',
];

export interface EffectiveCompanyInfo {
  name: string;
  subtitle: string;
  address: string;
  city: string;
  phone: string;
  mobilePhone: string;
  email: string;
  ice: string;
  rc: string;
  ifNumber: string;
  patente: string;
  rib: string;
  bankName: string;
  logoUrl: string;
  useOfficialLetterhead: boolean;
  officialLetterheadUrl: string;
}

export const DEFAULT_COMPANY_INFO: EffectiveCompanyInfo = {
  name: 'STE BELHAJ SUD',
  subtitle: 'NEGOCES',
  address: 'Hay Tilila Nr 1207 Tikiouine Agadir',
  city: 'Agadir',
  phone: '0528267986',
  mobilePhone: '0661054777',
  email: 'belhajsudd@gmail.com',
  ice: '003803041000056',
  rc: '65723',
  ifNumber: '68698953',
  patente: '48706426',
  rib: '011010000005210002915612',
  bankName:
    'Bank Of Africa Agence Agadir Dchira Route Principale Bir Anzarane Dchira Inezgane',
  logoUrl: OFFICIAL_LOGO_URL,
  useOfficialLetterhead: true,
  officialLetterheadUrl: OFFICIAL_LETTERHEAD_URL,
};

function cleanOrDefault(value: string | undefined, fallback: string): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return fallback;
  const lower = trimmed.toLowerCase();
  if (lower === 'à compléter' || lower === 'a completer' || lower === '—') {
    return fallback;
  }
  return trimmed;
}

export function getCompanyInfo(settings?: Partial<CompanySettings> | null): EffectiveCompanyInfo {
  const s = settings || {};
  return {
    name: cleanOrDefault(s.name, DEFAULT_COMPANY_INFO.name),
    subtitle: cleanOrDefault(s.subtitle, DEFAULT_COMPANY_INFO.subtitle),
    address: cleanOrDefault(s.address, DEFAULT_COMPANY_INFO.address),
    city: cleanOrDefault(s.city, DEFAULT_COMPANY_INFO.city),
    phone: cleanOrDefault(s.phone, DEFAULT_COMPANY_INFO.phone),
    mobilePhone: cleanOrDefault(s.mobilePhone, DEFAULT_COMPANY_INFO.mobilePhone),
    email: cleanOrDefault(s.email, DEFAULT_COMPANY_INFO.email),
    ice: cleanOrDefault(s.ice, DEFAULT_COMPANY_INFO.ice),
    rc: cleanOrDefault(s.rc, DEFAULT_COMPANY_INFO.rc),
    ifNumber: cleanOrDefault(s.ifNumber, DEFAULT_COMPANY_INFO.ifNumber),
    patente: cleanOrDefault(s.patente, DEFAULT_COMPANY_INFO.patente),
    rib: cleanOrDefault(s.rib, DEFAULT_COMPANY_INFO.rib),
    bankName: cleanOrDefault(s.bankName, DEFAULT_COMPANY_INFO.bankName),
    logoUrl: s.logoDataUrl && s.logoDataUrl.trim() ? s.logoDataUrl : DEFAULT_COMPANY_INFO.logoUrl,
    useOfficialLetterhead:
      typeof s.useOfficialLetterhead === 'boolean' ? s.useOfficialLetterhead : true,
    officialLetterheadUrl:
      s.officialLetterheadUrl && s.officialLetterheadUrl.trim()
        ? s.officialLetterheadUrl
        : OFFICIAL_LETTERHEAD_URL,
  };
}

export function formatSpacedSubtitle(subtitle: string): string {
  const clean = (subtitle || 'NEGOCES').trim().replace(/\s+/g, ' ');
  // Keep already-spaced labels untouched, otherwise space letters cleanly
  if (/^[A-Za-zÀ-ÿ](\s[A-Za-zÀ-ÿ])+$/.test(clean)) return clean.toUpperCase();
  return clean.toUpperCase().split('').join(' ');
}

export function formatOfficialFooterLine(info: EffectiveCompanyInfo): string {
  const addrWithCity = info.address.toLowerCase().includes(info.city.toLowerCase())
    ? info.address
    : `${info.address} ${info.city}`;
  return `${addrWithCity} / Rib ${info.rib}, ${info.bankName} - Tél. ${info.phone} R.C ${info.rc}, Patent ${info.patente}, I.F ${info.ifNumber} Ice: ${info.ice}, Tel: ${info.mobilePhone}, Email: ${info.email}`;
}

export function formatOfficialFooterLines(info: EffectiveCompanyInfo): [string, string] {
  const addr = (info.address || '').trim();
  const line1 = `${addr} / Rib ${info.rib}, ${info.bankName}`;
  const line2 = `Tél. ${info.phone} R.C ${info.rc}, Patent ${info.patente}, I.F ${info.ifNumber} Ice: ${info.ice}, Tel: ${info.mobilePhone}, Email: ${info.email}`;
  return [line1, line2];
}

function formatMoroccanLandline(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
  }
  return (raw || '').trim();
}

export function formatOfficialFooterThreeLines(
  info: EffectiveCompanyInfo
): [string, string, string] {
  const addrRaw = (info.address || '').trim();
  const isDefaultAddr =
    !addrRaw ||
    /^hay\s+tilila\s+(nr\.?|n°)\s*1207[,\s]+tikiouine[,\s]+agadir$/i.test(addrRaw);
  const addrDisplay = isDefaultAddr
    ? 'Hay TILILA N°1207, TIKIOUINE, AGADIR'
    : addrRaw;

  const bankRaw = (info.bankName || '').trim() || DEFAULT_COMPANY_INFO.bankName;
  const splitMatch = bankRaw.match(/^(.*?Route Principale)\s+(.+)$/i);
  let bankPart1 = bankRaw;
  let bankPart2 = '';
  if (splitMatch) {
    bankPart1 = splitMatch[1].trim();
    bankPart2 = splitMatch[2].trim();
  }

  const rib = (info.rib || '').trim() || DEFAULT_COMPANY_INFO.rib;
  const phone = formatMoroccanLandline(info.phone || DEFAULT_COMPANY_INFO.phone);
  const rc = (info.rc || '').trim() || DEFAULT_COMPANY_INFO.rc;
  const patente = (info.patente || '').trim() || DEFAULT_COMPANY_INFO.patente;
  const ifNumber = (info.ifNumber || '').trim() || DEFAULT_COMPANY_INFO.ifNumber;
  const ice = (info.ice || '').trim() || DEFAULT_COMPANY_INFO.ice;
  const mobile = (info.mobilePhone || '').trim() || DEFAULT_COMPANY_INFO.mobilePhone;
  const emailUpper = ((info.email || '').trim() || DEFAULT_COMPANY_INFO.email).toUpperCase();

  const line1 = `${addrDisplay} / Rib ${rib}, ${bankPart1}`;
  const line2Prefix = bankPart2 ? `${bankPart2} - ` : '';
  const line2 = `${line2Prefix}Tél. ${phone} R.C ${rc}, Patent ${patente}, I.F ${ifNumber} Ice: ${ice},`;
  const line3 = `Tel: ${mobile}, Email: ${emailUpper}`;
  return [line1, line2, line3];
}
