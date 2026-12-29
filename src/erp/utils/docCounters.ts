import { BusinessDocument, DocType, Sale } from '../types';

export const DOC_COUNTERS_STORAGE_KEY = 'mx_doc_counters';

export type DocCountersMap = Partial<Record<DocType, number>>;

interface YearlyDocCountersStore {
  byYear: Record<string, DocCountersMap>;
  lastByYear?: Record<string, DocCountersMap>;
}

type DocLike = Pick<BusinessDocument, 'id' | 'type' | 'number'> & { date?: string };
type SaleLike = Pick<Sale, 'id' | 'invoiceNumber'> & { date?: string };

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

export function inferDocTypeFromNumber(rawNumber?: string, fallback: DocType = 'Facture'): DocType {
  const trimmed = (rawNumber || '').trim().toUpperCase();
  if (/^DEV[\s/-]/.test(trimmed)) return 'Devis';
  if (/^(FAC|FA)[\s/-]/.test(trimmed)) return 'Facture';
  if (/^BL[\s/-]/.test(trimmed)) return 'Bon Livraison';
  if (/^AV[\s/-]/.test(trimmed)) return 'Avoir';
  if (/^BC[\s/-]/.test(trimmed)) return 'Bon Commande';
  if (/^BS[\s/-]/.test(trimmed)) return 'Bon Sortie';
  if (/^BR[\s/-]/.test(trimmed)) return 'Bon Retour';
  return fallback;
}

export function getCurrentDocYear(): number {
  return new Date().getFullYear();
}

export function getDocYearFromDate(dateStr?: string): number {
  const trimmed = (dateStr || '').trim();
  if (trimmed) {
    const isoMatch = trimmed.match(/^(\d{4})[-/]\d{1,2}[-/]\d{1,2}/);
    if (isoMatch) {
      const yr = parseInt(isoMatch[1], 10);
      if (yr >= 1900 && yr <= 2100) return yr;
    }
    const dmyMatch = trimmed.match(/^\d{1,2}[-/]\d{1,2}[-/](\d{4})/);
    if (dmyMatch) {
      const yr = parseInt(dmyMatch[1], 10);
      if (yr >= 1900 && yr <= 2100) return yr;
    }
    const anyYear = trimmed.match(/\b(20\d{2})\b/);
    if (anyYear) {
      return parseInt(anyYear[1], 10);
    }
  }
  return getCurrentDocYear();
}

/**
 * Extracts the year associated with a document/invoice number.
 * Priority: explicit year in number string -> year in document date -> current year.
 */
export function extractDocYear(numberStr?: string, dateStr?: string): number {
  const trimmed = (numberStr || '').trim();
  if (trimmed) {
    // New format: "FAC 0000159 / 2026" or "FAC 0000159 /2026"
    const slashYear = trimmed.match(/\/\s*(20\d{2}|19\d{2})\s*$/);
    if (slashYear) {
      return parseInt(slashYear[1], 10);
    }
    // Legacy format: "FAC-2026-0159"
    const prefixYear = trimmed.match(/^[A-Za-z]+[-\s]+(20\d{2}|19\d{2})[-\s/]+\d+$/);
    if (prefixYear) {
      return parseInt(prefixYear[1], 10);
    }
  }
  return getDocYearFromDate(dateStr);
}

/**
 * Reads stored counters from localStorage.
 * Supports both new year-scoped format ({ byYear: { "2026": { Facture: 190 } } })
 * and legacy flat format ({ Facture: 190 }) without losing existing data.
 */
function readRawCountersStore(): {
  byYear: Record<string, DocCountersMap>;
  lastByYear: Record<string, DocCountersMap>;
  legacyFlat: DocCountersMap;
} {
  try {
    const raw = localStorage.getItem(DOC_COUNTERS_STORAGE_KEY);
    if (!raw) return { byYear: {}, lastByYear: {}, legacyFlat: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { byYear: {}, lastByYear: {}, legacyFlat: {} };
    }
    const obj = parsed as Record<string, unknown>;
    const byYear: Record<string, DocCountersMap> = {};
    const lastByYear: Record<string, DocCountersMap> = {};
    const legacyFlat: DocCountersMap = {};

    if (obj.byYear && typeof obj.byYear === 'object' && !Array.isArray(obj.byYear)) {
      const rawByYear = obj.byYear as Record<string, unknown>;
      for (const [yr, map] of Object.entries(rawByYear)) {
        if (map && typeof map === 'object' && !Array.isArray(map)) {
          byYear[yr] = { ...(map as DocCountersMap) };
        }
      }
    }

    if (obj.lastByYear && typeof obj.lastByYear === 'object' && !Array.isArray(obj.lastByYear)) {
      const rawLastByYear = obj.lastByYear as Record<string, unknown>;
      for (const [yr, map] of Object.entries(rawLastByYear)) {
        if (map && typeof map === 'object' && !Array.isArray(map)) {
          lastByYear[yr] = { ...(map as DocCountersMap) };
        }
      }
    }

    for (const [k, v] of Object.entries(obj)) {
      if (k === 'byYear' || k === 'lastByYear') continue;
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        legacyFlat[k as DocType] = Math.floor(v);
      }
    }

    return { byYear, lastByYear, legacyFlat };
  } catch {
    return { byYear: {}, lastByYear: {}, legacyFlat: {} };
  }
}

export function readDocCounters(year?: number): DocCountersMap {
  const { byYear, legacyFlat } = readRawCountersStore();
  if (year !== undefined) {
    const yrKey = String(year);
    if (byYear[yrKey]) return { ...byYear[yrKey] };
    return {};
  }
  const currentKey = String(getCurrentDocYear());
  if (byYear[currentKey]) return { ...byYear[currentKey] };
  return { ...legacyFlat };
}

export function saveDocCounters(
  counters: DocCountersMap,
  year: number = getCurrentDocYear(),
  lastSeqPatch?: DocCountersMap
): void {
  try {
    const { byYear, lastByYear, legacyFlat } = readRawCountersStore();
    const nextByYear: Record<string, DocCountersMap> = { ...byYear };
    const nextLastByYear: Record<string, DocCountersMap> = { ...lastByYear };
    const yrKey = String(year);
    nextByYear[yrKey] = { ...(nextByYear[yrKey] || {}), ...counters };
    if (lastSeqPatch) {
      nextLastByYear[yrKey] = { ...(nextLastByYear[yrKey] || {}), ...lastSeqPatch };
    }

    // Preserve legacy flat counters under their original year (default 2026) once on migration
    // so year rollover to 2027+ cleanly resets counters to 1 while 2026 stays intact.
    if (Object.keys(legacyFlat).length > 0 && !nextByYear['2026']) {
      nextByYear['2026'] = { ...legacyFlat };
    }

    const payload: YearlyDocCountersStore = {
      byYear: nextByYear,
      ...(Object.keys(nextLastByYear).length > 0 ? { lastByYear: nextLastByYear } : {}),
    };
    localStorage.setItem(DOC_COUNTERS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

/**
 * Extracts the sequence integer from any document/invoice number like:
 * - "FAC 0000159 / 2026" -> 159
 * - "FAC-2026-0159" -> 159
 * - "FAC 00010" -> 10
 * - "DEV 00004 /2026" -> 4
 * - "5" -> 5
 * Ignores standalone year segments.
 */
export function extractDocSequence(numberStr: string): number {
  const trimmed = (numberStr || '').trim();
  if (!trimmed) return 0;
  // Strip trailing "/ 2026" or "/2026" year suffix so it is never treated as sequence
  const withoutYearSuffix = trimmed.replace(/\s*\/\s*(?:20\d{2}|19\d{2})\s*$/, '');
  const parts = withoutYearSuffix.match(/\d+/g) || [];
  if (parts.length === 0) return 0;
  // If multiple numeric groups and first is a year (e.g. FAC-2026-0159), pick the last group
  if (parts.length >= 2 && /^(?:20\d{2}|19\d{2})$/.test(parts[0] || '')) {
    return parseInt(parts[parts.length - 1] || '0', 10) || 0;
  }
  return parseInt(parts[parts.length - 1] || '0', 10) || 0;
}

/**
 * OFFICIAL UNIFIED FORMAT EVERYWHERE:
 * - "FAC 0000001 / 2026"
 * - "DEV 0000001 / 2026"
 * - "BL 0000001 / 2026"
 * - "AV 0000001 / 2026"
 * PREFIX + SPACE + 7 digits + SPACE + "/" + SPACE + YYYY
 */
export function formatSeqNumber(
  type: DocType,
  seq: number,
  year: number = getCurrentDocYear()
): string {
  const safe = Math.max(1, Math.floor(seq));
  const prefix = getCounterPrefix(type);
  return `${prefix} ${String(safe).padStart(7, '0')} / ${year}`;
}

function normalizePrefixForType(rawPrefix: string, type: DocType): string {
  const upper = rawPrefix.toUpperCase();
  if (type === 'Facture' && upper === 'FA') return 'FAC';
  return upper;
}

/**
 * Normalizes user input into the official format "PREFIX 0000001 / YYYY":
 * - "5" -> "FAC 0000005 / 2026" (for Facture in 2026)
 * - "FAC-2026-0191" -> "FAC 0000191 / 2026"
 * - "FAC 0000005 /2027" -> "FAC 0000005 / 2027"
 * - "fac 5" -> "FAC 0000005 / 2026"
 * - "FA 0000307 /2026" -> "FAC 0000307 / 2026"
 * Leaves custom non-matching codes (e.g. "EXT-ABC") trimmed verbatim.
 */
export function normalizeDocNumberInput(
  type: DocType,
  rawInput: string,
  year: number = getCurrentDocYear()
): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';
  const expectedPrefix = getCounterPrefix(type);

  // Pure digits: e.g. "5" -> "FAC 0000005 / 2026"
  if (/^\d+$/.test(trimmed)) {
    const seq = parseInt(trimmed, 10);
    if (Number.isFinite(seq) && seq > 0) {
      return formatSeqNumber(type, seq, year);
    }
    return trimmed;
  }

  // Official or slash-year format: "FAC 0000005 / 2026", "FAC 5 /2026", "FAC-5/2026"
  const slashMatch = trimmed.match(/^([A-Za-z]+)[-\s]+(\d+)\s*\/\s*(20\d{2}|19\d{2})$/);
  if (slashMatch) {
    const pfx = normalizePrefixForType(slashMatch[1], type);
    const seq = parseInt(slashMatch[2], 10);
    const yr = parseInt(slashMatch[3], 10);
    if (Number.isFinite(seq) && seq > 0) {
      return `${pfx} ${String(seq).padStart(7, '0')} / ${yr}`;
    }
  }

  // Legacy year-first format: "FAC-2026-0191", "DEV 2026 0081", "BR-2026-019"
  const yearFirstMatch = trimmed.match(/^([A-Za-z]+)[-\s/]+(20\d{2}|19\d{2})[-\s/]+(\d+)$/);
  if (yearFirstMatch) {
    const pfx = normalizePrefixForType(yearFirstMatch[1], type);
    const yr = parseInt(yearFirstMatch[2], 10);
    const seq = parseInt(yearFirstMatch[3], 10);
    if (Number.isFinite(seq) && seq > 0) {
      return `${pfx} ${String(seq).padStart(7, '0')} / ${yr}`;
    }
  }

  // Short format without year: "FAC 5", "FAC-5", "DEV 12", "BR-019"
  const shortMatch = trimmed.match(/^([A-Za-z]+)[-\s]+(\d+)$/);
  if (shortMatch) {
    const pfx = normalizePrefixForType(shortMatch[1], type);
    const seq = parseInt(shortMatch[2], 10);
    if (Number.isFinite(seq) && seq > 0) {
      return `${pfx} ${String(seq).padStart(7, '0')} / ${year}`;
    }
  }

  // Custom BC-F-12345 / BC-D-12345 style legacy codes
  const legacySupplierBc = trimmed.match(/^([A-Za-z]+)-[A-Za-z]+-(\d+)$/);
  if (legacySupplierBc) {
    const pfx = normalizePrefixForType(legacySupplierBc[1], type);
    const seq = parseInt(legacySupplierBc[2], 10);
    if (Number.isFinite(seq) && seq > 0) {
      return `${pfx} ${String(seq).padStart(7, '0')} / ${year}`;
    }
  }

  // Custom non-numeric or unusual string: keep trimmed
  return trimmed.toLowerCase().startsWith(expectedPrefix.toLowerCase())
    ? expectedPrefix + trimmed.slice(expectedPrefix.length)
    : trimmed;
}

/**
 * Displays any stored document/sale number in the official format "PREFIX 0000001 / YYYY"
 * WITHOUT mutating localStorage. Preserves the document's original sequence and year.
 */
export function formatDocNumberDisplay(
  type: DocType,
  rawNumber?: string,
  dateStr?: string
): string {
  const trimmed = (rawNumber || '').trim();
  if (!trimmed) return '';
  const year = extractDocYear(trimmed, dateStr);
  return normalizeDocNumberInput(type, trimmed, year);
}

/**
 * Formats any document number string by auto-detecting its prefix/type (useful for sourceDocNumber).
 */
export function formatAnyDocNumberDisplay(rawNumber?: string, dateStr?: string): string {
  const trimmed = (rawNumber || '').trim();
  if (!trimmed) return '';
  const inferredType = inferDocTypeFromNumber(trimmed);
  return formatDocNumberDisplay(inferredType, trimmed, dateStr);
}

/**
 * Infers which year legacy flat counters (without year key) belong to.
 * Defaults to the highest existing year for that type (or 2026) so moving to 2027 resets to 1.
 */
function inferLegacyCounterYear(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[]
): number {
  let maxYear = 0;
  for (const doc of documents) {
    if (doc.type !== type) continue;
    const yr = extractDocYear(doc.number, doc.date);
    if (yr > maxYear) maxYear = yr;
  }
  if (type === 'Facture') {
    for (const s of sales) {
      const yr = extractDocYear(s.invoiceNumber, s.date);
      if (yr > maxYear) maxYear = yr;
    }
  }
  return maxYear > 0 && maxYear <= 2026 ? maxYear : 2026;
}

/**
 * Returns the highest sequence number FOR THE GIVEN YEAR across:
 * 1) stored per-year counter in localStorage (mx_doc_counters)
 * 2) all existing documents of matching type AND matching year
 * 3) all existing sales of matching year (when type === 'Facture')
 */
export function getMaxDocSequence(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[] = [],
  year: number = getCurrentDocYear()
): number {
  const { byYear, legacyFlat } = readRawCountersStore();
  const yrKey = String(year);
  let maxSeq = 0;

  const yearCounter = byYear[yrKey]?.[type];
  if (typeof yearCounter === 'number' && Number.isFinite(yearCounter) && yearCounter >= 0) {
    maxSeq = Math.floor(yearCounter);
  } else if (
    typeof legacyFlat[type] === 'number' &&
    Number.isFinite(legacyFlat[type]) &&
    legacyFlat[type]! >= 0
  ) {
    const legacyYear = inferLegacyCounterYear(type, documents, sales);
    if (legacyYear === year) {
      maxSeq = Math.floor(legacyFlat[type]!);
    }
  }

  for (const doc of documents) {
    if (doc.type !== type) continue;
    const docYr = extractDocYear(doc.number, doc.date);
    if (docYr !== year) continue;
    const seq = extractDocSequence(doc.number);
    if (seq > maxSeq) maxSeq = seq;
  }

  if (type === 'Facture') {
    for (const s of sales) {
      const saleYr = extractDocYear(s.invoiceNumber, s.date);
      if (saleYr !== year) continue;
      const seq = extractDocSequence(s.invoiceNumber);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  return maxSeq;
}

/**
 * Returns the last sequence number ACTUALLY used/entered for `type` in `year`.
 * If the user explicitly set/saved a number (even smaller than older docs),
 * returns that saved `dernierNuméro` so the next document continues from `dernierNuméro + 1`.
 * Falls back to getMaxDocSequence when no explicit `dernierNuméro` has been stored yet.
 */
export function getLastDocSequence(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[] = [],
  year: number = getCurrentDocYear()
): number {
  const { lastByYear } = readRawCountersStore();
  const explicitLast = lastByYear[String(year)]?.[type];
  if (typeof explicitLast === 'number' && Number.isFinite(explicitLast) && explicitLast > 0) {
    return Math.floor(explicitLast);
  }
  return getMaxDocSequence(type, documents, sales, year);
}

/**
 * Returns the formatted label for the last used number IN THE GIVEN YEAR,
 * e.g. "FAC 0000001 / 2026". Returns null if no document/sale of this type exists for that year yet.
 */
export function getLastDocNumber(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[] = [],
  year: number = getCurrentDocYear()
): string | null {
  const lastSeq = getLastDocSequence(type, documents, sales, year);
  if (lastSeq <= 0) return null;
  return formatSeqNumber(type, lastSeq, year);
}

/**
 * Returns the next proposed number for `type` in `year` (dernierNuméro + 1)
 * WITHOUT mutating localStorage.
 */
export function peekNextDocNumber(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[] = [],
  year: number = getCurrentDocYear()
): string {
  return formatSeqNumber(type, getLastDocSequence(type, documents, sales, year) + 1, year);
}

/**
 * Checks if a candidate document/invoice number already exists in the SAME YEAR
 * anywhere in documents (or sales for Facture).
 */
export function isDuplicateDocNumber(
  type: DocType,
  candidateNumber: string,
  documents: DocLike[] = [],
  sales: SaleLike[] = [],
  excludeDocId?: string,
  excludeSaleId?: string,
  targetYear: number = getCurrentDocYear()
): boolean {
  const rawCandidate = (candidateNumber || '').trim().toLowerCase();
  const normCandidate = normalizeDocNumberInput(type, candidateNumber, targetYear).toLowerCase();
  if (!rawCandidate && !normCandidate) return false;

  for (const doc of documents) {
    if (excludeDocId && doc.id === excludeDocId) continue;
    const rawDoc = (doc.number || '').trim().toLowerCase();
    const docYr = extractDocYear(doc.number, doc.date);
    const normDoc = normalizeDocNumberInput(doc.type, doc.number, docYr).toLowerCase();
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
      const saleYr = extractDocYear(s.invoiceNumber, s.date);
      const normSale = normalizeDocNumberInput('Facture', s.invoiceNumber, saleYr).toLowerCase();
      if (rawSale === rawCandidate || rawSale === normCandidate || normSale === normCandidate) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Saves the exact validated sequence as `dernierNuméro` for `type` and its year
 * so the next document of that type continues at `chosenSeq + 1` (even if lower than an older doc).
 */
export function recordDocNumber(
  type: DocType,
  chosenNumber: string,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[] = [],
  dateOrYear?: string | number
): void {
  const targetYear =
    typeof dateOrYear === 'number'
      ? dateOrYear
      : extractDocYear(chosenNumber, dateOrYear);
  const counters = readDocCounters(targetYear);
  const maxExisting = getMaxDocSequence(type, documents, sales, targetYear);
  const chosenSeq = extractDocSequence(chosenNumber);
  counters[type] = Math.max(maxExisting, chosenSeq);
  saveDocCounters(counters, targetYear, chosenSeq > 0 ? { [type]: chosenSeq } : undefined);
}

/**
 * Increments ONLY the counter for the given document type and year in localStorage
 * starting from `dernierNuméro + 1` and saves it as the new `dernierNuméro`.
 */
export function getNextDocNumber(
  type: DocType,
  documents: Pick<DocLike, 'type' | 'number' | 'date'>[] = [],
  sales: Pick<SaleLike, 'invoiceNumber' | 'date'>[] = [],
  year: number = getCurrentDocYear()
): string {
  const counters = readDocCounters(year);
  const next = getLastDocSequence(type, documents, sales, year) + 1;
  const maxExisting = getMaxDocSequence(type, documents, sales, year);
  counters[type] = Math.max(maxExisting, next);
  saveDocCounters(counters, year, { [type]: next });
  return formatSeqNumber(type, next, year);
}
