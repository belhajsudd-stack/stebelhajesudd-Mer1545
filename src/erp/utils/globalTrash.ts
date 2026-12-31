import {
  AdviceItem,
  BusinessDocument,
  Client,
  Distributor,
  NoteItem,
  NotificationItem,
  Order,
  Product,
  ReturnRecord,
  Sale,
  Supplier,
  Worker,
} from '../types';

export const GLOBAL_TRASH_KEY = 'belhaj_corbeille_global';
export const GLOBAL_TRASH_EVENT = 'belhaj-corbeille-global-updated';

export type TrashEntityType =
  | 'Produit'
  | 'Client'
  | 'Commande'
  | 'Vente'
  | 'Document'
  | 'Notification'
  | 'Note'
  | 'Employé'
  | 'Fournisseur'
  | 'Distributeur'
  | 'Retour'
  | 'Conseil';

export type TrashEntityPayload =
  | Product
  | Client
  | Order
  | Sale
  | BusinessDocument
  | NotificationItem
  | NoteItem
  | Worker
  | Supplier
  | Distributor
  | ReturnRecord
  | AdviceItem;

export interface GlobalTrashItem {
  id: string;
  nom: string;
  type: TrashEntityType;
  page: string;
  dateSuppression: string;
  deletedBy: string;
  data: TrashEntityPayload;
}

export function loadGlobalTrash(): GlobalTrashItem[] {
  try {
    const raw = localStorage.getItem(GLOBAL_TRASH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is GlobalTrashItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.type === 'string' &&
            item.data
        )
    );
  } catch {
    return [];
  }
}

export function saveGlobalTrash(items: GlobalTrashItem[]): void {
  try {
    localStorage.setItem(GLOBAL_TRASH_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(GLOBAL_TRASH_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function moveItemsToGlobalTrash(
  entries: Array<{
    id: string;
    nom: string;
    type: TrashEntityType;
    page: string;
    data: TrashEntityPayload;
  }>,
  deletedBy: string
): GlobalTrashItem[] {
  if (entries.length === 0) return loadGlobalTrash();
  const current = loadGlobalTrash();
  const incomingKeys = new Set(entries.map((e) => `${e.type}::${e.id}`));
  const dateSuppression = new Date().toLocaleString('fr-MA');
  const wrapped: GlobalTrashItem[] = entries.map((e) => ({
    id: e.id,
    nom: e.nom || e.id,
    type: e.type,
    page: e.page,
    dateSuppression,
    deletedBy: deletedBy || 'Utilisateur',
    data: JSON.parse(JSON.stringify(e.data)) as TrashEntityPayload,
  }));
  const next = [
    ...wrapped,
    ...current.filter((item) => !incomingKeys.has(`${item.type}::${item.id}`)),
  ];
  saveGlobalTrash(next);
  return next;
}

export function removeGlobalTrashItem(type: TrashEntityType, id: string): GlobalTrashItem[] {
  const next = loadGlobalTrash().filter((item) => !(item.type === type && item.id === id));
  saveGlobalTrash(next);
  return next;
}

export function clearGlobalTrash(): void {
  saveGlobalTrash([]);
}

export function exportRowsToCsv(
  fileNameBase: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const cell = (val: unknown) => {
    const s = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = `\uFEFF${headers.map(cell).join(';')}\r\n${rows
    .map((r) => r.map(cell).join(';'))
    .join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${fileNameBase}-${dateStamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
