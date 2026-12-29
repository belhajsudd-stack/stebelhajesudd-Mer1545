import { BusinessDocument, DocType } from '../types';

const UNITS = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
];

function belowHundred(n: number): string {
  if (n < 17) return UNITS[n];
  if (n < 20) return `dix-${UNITS[n - 10]}`;
  if (n < 70) {
    const tensWords = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
    const t = Math.floor(n / 10);
    const u = n % 10;
    if (u === 0) return tensWords[t];
    if (u === 1) return `${tensWords[t]} et un`;
    return `${tensWords[t]}-${UNITS[u]}`;
  }
  if (n < 80) {
    const u = n - 60;
    if (u === 11) return 'soixante et onze';
    return `soixante-${belowHundred(u)}`;
  }
  // 80..99
  const u = n - 80;
  if (u === 0) return 'quatre-vingts';
  return `quatre-vingt-${belowHundred(u)}`;
}

function belowThousand(n: number): string {
  if (n < 100) return belowHundred(n);
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const hWord = h === 1 ? 'cent' : `${UNITS[h]} cent`;
  if (rem === 0) {
    return h > 1 ? `${hWord}s` : hWord;
  }
  return `${hWord} ${belowHundred(rem)}`;
}

function integerToFrench(n: number): string {
  const num = Math.floor(Math.max(0, n));
  if (num === 0) return 'zéro';
  if (num < 1000) return belowThousand(num);

  const parts: string[] = [];
  const millions = Math.floor(num / 1_000_000);
  const thousands = Math.floor((num % 1_000_000) / 1000);
  const rest = num % 1000;

  if (millions > 0) {
    parts.push(
      millions === 1 ? 'un million' : `${integerToFrench(millions)} millions`
    );
  }
  if (thousands > 0) {
    parts.push(
      thousands === 1 ? 'mille' : `${belowThousand(thousands).replace(/quatre-vingts$/, 'quatre-vingt').replace(/cents$/, 'cent')} mille`
    );
  }
  if (rest > 0) {
    parts.push(belowThousand(rest));
  }
  return parts.join(' ');
}

export function amountToFrenchDH(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const rounded = Math.round(safe * 100) / 100;
  const intPart = Math.floor(rounded);
  const centimes = Math.round((rounded - intPart) * 100);

  const intWords = integerToFrench(intPart);
  const dLabel = intPart === 1 ? 'dirham' : 'dirhams';
  if (centimes > 0) {
    const cLabel = centimes === 1 ? 'centime' : 'centimes';
    return `${intWords} ${dLabel} et ${integerToFrench(centimes)} ${cLabel} TTC`;
  }
  return `${intWords} ${dLabel}, zéro centime TTC`;
}

function formatWithDecimals(value: number, decimals: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const fixed = safe.toFixed(decimals);
  const [intStr, decStr] = fixed.split('.');
  const spacedInt = intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decStr !== undefined ? `${spacedInt},${decStr}` : spacedInt;
}

export const formatQty3 = (n: number): string => formatWithDecimals(n, 3);
export const formatPrice4 = (n: number): string => formatWithDecimals(n, 4);
export const formatAmount3 = (n: number): string => formatWithDecimals(n, 3);
export const formatAmount2 = (n: number): string => formatWithDecimals(n, 2);

export function formatInvoiceDate(dateStr?: string): string {
  if (!dateStr) return '';
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return dateStr;
}

export function getDocumentTitleLabel(type: DocType): string {
  switch (type) {
    case 'Facture':
      return 'Facture';
    case 'Devis':
      return 'Devis';
    case 'Bon Livraison':
      return 'Bon de Livraison';
    case 'Bon Commande':
      return 'Bon de Commande';
    case 'Bon Sortie':
      return 'Bon de Sortie';
    case 'Bon Retour':
      return 'Bon de Retour';
    case 'Avoir':
      return 'Avoir';
    default:
      return type;
  }
}

export function getDocumentPrefixCode(type: DocType): string {
  switch (type) {
    case 'Facture':
      return 'FAC';
    case 'Devis':
      return 'DEV';
    case 'Bon Livraison':
      return 'BL';
    case 'Bon Commande':
      return 'BC';
    case 'Bon Sortie':
      return 'BS';
    case 'Bon Retour':
      return 'BR';
    case 'Avoir':
      return 'AV';
    default:
      return 'DOC';
  }
}

export function formatOfficialDocNumber(doc: Pick<BusinessDocument, 'type' | 'number' | 'date'>): string {
  const trimmed = (doc.number || '').trim();
  // Preserve unified format ("FAC-2026-0159", "DEV-2026-0004") and existing/manual numbers verbatim
  // so the exact same number appears everywhere across lists, documents, and printed invoices.
  if (/^(DEV|FAC|FA|BL|AV|BC|BS|BR)[\s-]/i.test(trimmed)) {
    return trimmed;
  }

  const code = getDocumentPrefixCode(doc.type);
  const yearMatch = (doc.date || '').match(/^(\d{4})/) || trimmed.match(/(20\d{2})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

  const digitsParts = trimmed.match(/\d+/g) || [];
  // Drop the year chunk if present so we pick the actual sequence number
  const seqStr: string =
    digitsParts.length >= 2 && /^20\d{2}$/.test(digitsParts[0] || '')
      ? digitsParts[digitsParts.length - 1] || '1'
      : digitsParts[digitsParts.length - 1] || '1';
  const padded = seqStr.padStart(7, '0');
  return `${code} ${padded} /${year}`;
}

export function getDocumentClosingSentence(type: DocType): string {
  switch (type) {
    case 'Facture':
      return 'Arrêtée la présente Facture à la somme de';
    case 'Devis':
      return 'Arrêté le présent Devis à la somme de';
    case 'Bon Livraison':
      return 'Arrêté le présent Bon de Livraison à la somme de';
    case 'Bon Commande':
      return 'Arrêté le présent Bon de Commande à la somme de';
    case 'Bon Sortie':
      return 'Arrêté le présent Bon de Sortie à la somme de';
    case 'Bon Retour':
      return 'Arrêté le présent Bon de Retour à la somme de';
    case 'Avoir':
      return 'Arrêté le présent Avoir à la somme de';
    default:
      return `Arrêté le présent ${type} à la somme de`;
  }
}
