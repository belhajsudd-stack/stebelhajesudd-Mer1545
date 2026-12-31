import { Product } from '../types';

export const PRODUCT_TRASH_KEY = 'belhaj_corbeille';
export const TRASH_UPDATED_EVENT = 'belhaj-corbeille-updated';

export interface TrashedProductItem {
  id: string;
  nom: string;
  dateSuppression: string;
  deletedBy: string;
  product: Product;
}

export function loadProductTrash(): TrashedProductItem[] {
  try {
    const raw = localStorage.getItem(PRODUCT_TRASH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrashedProductItem =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.product)
    );
  } catch {
    return [];
  }
}

export function saveProductTrash(items: TrashedProductItem[]): void {
  try {
    localStorage.setItem(PRODUCT_TRASH_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(TRASH_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function moveProductsToTrash(
  products: Product[],
  deletedBy: string
): TrashedProductItem[] {
  if (products.length === 0) return loadProductTrash();
  const current = loadProductTrash();
  const incomingIds = new Set(products.map((p) => p.id));
  const dateSuppression = new Date().toLocaleString('fr-MA');
  const entries: TrashedProductItem[] = products.map((p) => ({
    id: p.id,
    nom: p.name,
    dateSuppression,
    deletedBy: deletedBy || 'Utilisateur',
    product: JSON.parse(JSON.stringify(p)) as Product,
  }));
  const next = [...entries, ...current.filter((item) => !incomingIds.has(item.id))];
  saveProductTrash(next);
  return next;
}

export function removeTrashItem(id: string): TrashedProductItem[] {
  const next = loadProductTrash().filter((item) => item.id !== id);
  saveProductTrash(next);
  return next;
}

export function clearProductTrash(): void {
  saveProductTrash([]);
}
