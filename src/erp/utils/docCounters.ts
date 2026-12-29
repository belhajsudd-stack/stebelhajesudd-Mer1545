import { DocType } from '../types';

export const DOC_COUNTERS_STORAGE_KEY = 'mx_doc_counters';

export type DocCountersMap = Partial<Record<DocType, number>>;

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
 * Increments ONLY the counter for the given document type in localStorage
 * and returns a formatted number like "DEV 000001", "FAC 000001", "BL 000001", "AV 000001".
 * Does NOT affect counters of any other document type.
 */
export function getNextDocNumber(type: DocType): string {
  const counters = readDocCounters();
  const current =
    typeof counters[type] === 'number' && Number.isFinite(counters[type]) && counters[type]! >= 0
      ? Math.floor(counters[type]!)
      : 0;
  const next = current + 1;
  counters[type] = next;
  saveDocCounters(counters);
  const prefix = getCounterPrefix(type);
  return `${prefix} ${String(next).padStart(6, '0')}`;
}
