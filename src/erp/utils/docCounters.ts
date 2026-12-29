import { BusinessDocument, DocType, Sale } from '../types';

export const DOC_COUNTERS_STORAGE_KEY = 'mx_doc_counters';

export type DocCountersMap = Partial<Record<DocType, number>>;

type DocLike = Pick<BusinessDocument, 'id' | 'type' | 'number'>;
type SaleLike = Pick<Sale, 'id' | 'invoiceNumber'>;

export function getCounterPrefix(type: DocType): string {
  switch (type) {
    case 'Devis':
      return 'DEV';
    case 'Facture':
      return 'FAC';
    case 'Bon Livraison':
      return 'BL';
    case 'Avoir':
      return 'AV';
    case 'Bon Commande':
      return 'BC';
    case 'Bon Sortie':
      return 'BS';
    case 'Bon Retour':
      return 'BR';
    default:
      return 'DOC';
  }
}

export function getCurrentDocYear(): number {
  return new Date().getFullYear();
}

export function readDocCounters(): DocCountersMap {
  try {
    const raw = localStorage.getItem(DOC_COUNTERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as DocCountersMap;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function saveDocCounters(counters: DocCountersMap): void {
  try {
    localStorage.setItem(DOC_COUNTERS_STORAGE_KEY, JSON.stringify(counters));
  } catch {
    // ignore storage errors
  }
}

/**
 * Extracts the sequence integer from any document/invoice number like:
 * - "FAC-2026-0159" -> 159
 * - "FAC 00010" -> 10
 * - "DEV 00004 /2026" -> 4
 * - "200" -> 200
 * Ignores standalone year segments.
 */
export function extractDocSequence(numberStr: string): number {
  const trimmed = (numberStr || '').trim();
  if (!trimmed) return 0;
  // Strip trailing "/2026" year suffix so it is never treated as sequence
  const withoutYearSuffix = trimmed.replace(/\s*\/\s*20\d{2}\s*$/, '');
  const parts = withoutYearSuffix.match(/\d+/g) || [];
  if (parts.length === 0) return 0;
  // If multiple numeric groups and first is a year (e.g. FAC-2026-0159), pick the last group
  if (parts.length >= 2 && /^20\d{2}$/.test(parts[0] || '')) {
    return parseInt(parts[parts.length - 1] || '0', 10) || 0;
  }
  return parseInt(parts[parts.length - 1] || '0', 10) || 0;
}

/**
 * Unified format everywhere: "FAC-2026-0160", "DEV-2026-0004", "BL-2026-0001", etc. (4 digits).
 */
export function formatSeqNumber(
  type: DocType,
  seq: number,
  year: number = getCurrentDocYear()
): string {
  const safe = Math.max(1, Math.floor(seq));
  const prefix = getCounterPrefix(type);
  return `${prefix}-${year}-${String(safe).padStart(4, '0')}`;
}

/**
 * Normalizes user input into the unified format "PREFIX-YYYY-XXXX":
 * - "200" -> "FAC-2026-0200" (for Facture)
 * - "FAC-2026-200" -> "FAC-2026-0200"
 * - "FAC 00200" -> "FAC-2026-0200"
 * - "fac-2026-0200" -> "FAC-2026-0200"
 * Leaves custom non-matching codes (e.g. "EXT-ABC") trimmed verbatim.
 */
export function normalizeDocNumberInput(
  type: DocType,
  rawInput: string,
  year: number = getCurrentDocYear()
): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';
  const prefix = getCounterPrefix(type);

  // Pure digits: e.g. "200" -> "FAC-2026-0200"
  if (/^\d+$/.test(trimmed)) {
    const seq = parseInt(trimmed, 10);
    if (Number.isFinite(seq) && seq > 0) {
      return formatSeqNumber(type, seq, year);
    }
    return trimmed;
  }

  // Already PREFIX-YYYY-NNNN (any digit length)
  const fullMatch = trimmed.match(/^([A-Za-z]+)[-\s/](20\d{2})[-\s/](\d+)$/);
  if (fullMatch) {
    const pfx = fullMatch[1].toUpperCase();
    const yr = parseInt(fullMatch[2], 10);
    const seq = parseInt(fullMatch[3], 10);
    if (Number.isFinite(seq) && seq > 0) {
      return `${pfx}-${yr}-${String(seq).padStart(4, '0')}`;
    }
  }

  // Legacy short format PREFIX NNN or PREFIX-NNN (optional trailing /YYYY)
  const shortMatch = trimmed.match(/^([A-Za-z]+)[-\s]+(\d+)(?:\s*\/\s*(20\d{2}))?$/);
  if (shortMatch) {
    const pfx = shortMatch[1].toUpperCase();
    const seq = parseInt(shortMatch[2], 10);
    const yr = shortMatch[3] ? parseInt(shortMatch[3], 10) : year;
    if (Number.isFinite(seq) && seq > 0) {
      return `${pfx}-${yr}-${String(seq).padStart(4, '0')}`;
    }
  }

  // Custom non-numeric or unusual string: keep trimmed
  return trimmed.startsWith(prefix.toLowerCase()) ? prefix + trimmed.slice(prefix.length) : trimmed;
}

/**
 * Returns the highest sequence number across:
 * 1) stored counter in localStorage (mx_doc_counters)
 * 2) all existing documents of matching type
 * 3) all existing sales (when type === 'Facture')
 */
export function getMaxDocSequence(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber'>[] = []
): number {
  const counters = readDocCounters();
  let maxSeq =
    typeof counters[type] === 'number' && Number.isFinite(counters[type]) && counters[type]! >= 0
      ? Math.floor(counters[type]!)
      : 0;

  for (const doc of documents) {
    if (doc.type !== type) continue;
    const seq = extractDocSequence(doc.number);
    if (seq > maxSeq) maxSeq = seq;
  }

  if (type === 'Facture') {
    for (const s of sales) {
      const seq = extractDocSequence(s.invoiceNumber);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  return maxSeq;
}

/**
 * Returns the formatted label for the last (highest) existing number, e.g. "FAC-2026-0159".
 * Returns null if no document/sale of this type exists yet.
 */
export function getLastDocNumber(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber'>[] = []
): string | null {
  const maxSeq = getMaxDocSequence(type, documents, sales);
  if (maxSeq <= 0) return null;
  return formatSeqNumber(type, maxSeq);
}

/**
 * Returns the next proposed number for `type` (max existing + 1) WITHOUT mutating localStorage.
 */
export function peekNextDocNumber(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber'>[] = []
): string {
  return formatSeqNumber(type, getMaxDocSequence(type, documents, sales) + 1);
}

/**
 * Checks if a candidate document/invoice number already exists anywhere in documents (or sales for Facture).
 */
export function isDuplicateDocNumber(
  type: DocType,
  candidateNumber: string,
  documents: DocLike[] = [],
  sales: SaleLike[] = [],
  excludeDocId?: string,
  excludeSaleId?: string
): boolean {
  const rawCandidate = (candidateNumber || '').trim().toLowerCase();
  const normCandidate = normalizeDocNumberInput(type, candidateNumber).toLowerCase();
  if (!rawCandidate && !normCandidate) return false;

  for (const doc of documents) {
    if (excludeDocId && doc.id === excludeDocId) continue;
    const rawDoc = (doc.number || '').trim().toLowerCase();
    const normDoc = normalizeDocNumberInput(doc.type, doc.number).toLowerCase();
    if (
      rawDoc === rawCandidate ||
      rawDoc === normCandidate ||
      (doc.type === type && normDoc === normCandidate)
    ) {
      return true;
    }
  }

  if (type === 'Facture') {
    for (const s of sales) {
      if (excludeSaleId && s.id === excludeSaleId) continue;
      const rawSale = (s.invoiceNumber || '').trim().toLowerCase();
      const normSale = normalizeDocNumberInput('Facture', s.invoiceNumber).toLowerCase();
      if (rawSale === rawCandidate || rawSale === normCandidate || normSale === normCandidate) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Updates the stored counter for `type` so it always tracks the highest sequence number.
 */
export function recordDocNumber(
  type: DocType,
  chosenNumber: string,
  documents: Pick<DocLike, 'type' | 'number'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber'>[] = []
): void {
  const counters = readDocCounters();
  const maxExisting = getMaxDocSequence(type, documents, sales);
  const chosenSeq = extractDocSequence(chosenNumber);
  counters[type] = Math.max(maxExisting, chosenSeq);
  saveDocCounters(counters);
}

/**
 * Increments ONLY the counter for the given document type in localStorage
 * to max(existing docs, existing sales for Facture, stored counter) + 1
 * and returns a formatted number like "FAC-2026-0160" / "DEV-2026-0004".
 */
export function getNextDocNumber(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber'>[] = []
): string {
  const counters = readDocCounters();
  const next = getMaxDocSequence(type, documents, sales) + 1;
  counters[type] = next;
  saveDocCounters(counters);
  return formatSeqNumber(type, next);
}
