import { NotificationItem, Order, OrderMessage, OrderStatus } from '../types';
import { loadGlobalTrash } from './globalTrash';

export const S2_COMMANDES_KEY = 's2_commandes';
const S2_SYNCED_IDS_KEY = 'belhaj_s2_synced_ids';
export const S2_SYNC_INTERVAL_MS = 5000;

const VALID_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'Nouveau',
  'Contacté',
  'Confirmé',
  'Vendu',
  'Livré',
  'Annulé',
]);

function normalizeStatus(raw: unknown): OrderStatus {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (VALID_STATUSES.has(trimmed as OrderStatus)) {
      return trimmed as OrderStatus;
    }
    const lower = trimmed.toLowerCase();
    if (lower.includes('contact')) return 'Contacté';
    if (lower.includes('confirm')) return 'Confirmé';
    if (lower.includes('vendu') || lower.includes('sold')) return 'Vendu';
    if (lower.includes('livr') || lower.includes('deliver')) return 'Livré';
    if (lower.includes('annul') || lower.includes('cancel')) return 'Annulé';
  }
  return 'Nouveau';
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d.,-]/g, '').replace(',', '.');
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toStringSafe(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function buildFallbackId(raw: Record<string, unknown>, idx: number): string {
  const signature = [
    toStringSafe(raw.clientName ?? raw.client ?? raw.nom ?? raw.name),
    toStringSafe(raw.phone ?? raw.tel ?? raw.telephone ?? raw.whatsapp),
    toStringSafe(raw.createdAt ?? raw.date),
    toStringSafe(raw.total ?? raw.montant ?? raw.prix),
    String(idx),
  ].join('|');
  let hash = 0;
  for (let i = 0; i < signature.length; i += 1) {
    hash = (hash * 31 + signature.charCodeAt(i)) >>> 0;
  }
  return `S1-${hash.toString(36).toUpperCase()}`;
}

function loadSyncedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(S2_SYNCED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

function saveSyncedIds(ids: Set<string>): void {
  try {
    // Cap stored history generously to avoid unbounded storage growth
    const list = Array.from(ids).slice(-1000);
    localStorage.setItem(S2_SYNCED_IDS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeItems(
  raw: Record<string, unknown>
): Order['items'] {
  const rawList = raw.items ?? raw.produits ?? raw.products ?? raw.cart;
  if (Array.isArray(rawList) && rawList.length > 0) {
    return rawList.map((entry, idx) => {
      const obj = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const qty = Math.max(1, toNumber(obj.qty ?? obj.quantite ?? obj.qte ?? obj.quantity, 1));
      const unitPrice = Math.max(0, toNumber(obj.unitPrice ?? obj.prix ?? obj.price ?? obj.montant, 0));
      const name = toStringSafe(
        obj.name ?? obj.nom ?? obj.produit ?? obj.product ?? obj.title,
        `Produit ${idx + 1}`
      );
      const productId = toStringSafe(obj.productId ?? obj.id ?? obj.sku, `S1-ITEM-${idx + 1}`);
      return { productId, name, qty, unitPrice };
    });
  }

  const singleName = toStringSafe(raw.produit ?? raw.product ?? raw.productName);
  if (singleName) {
    const qty = Math.max(1, toNumber(raw.qty ?? raw.quantite ?? raw.qte ?? raw.quantity, 1));
    const unitPrice = Math.max(
      0,
      toNumber(raw.unitPrice ?? raw.prix ?? raw.price ?? raw.total ?? raw.montant, 0)
    );
    return [
      {
        productId: toStringSafe(raw.productId ?? raw.sku, 'S1-PROD'),
        name: singleName,
        qty,
        unitPrice,
      },
    ];
  }

  return [];
}

function normalizeMessages(
  raw: Record<string, unknown>,
  createdAt: string,
  note: string,
  orderId: string,
  clientName: string
): OrderMessage[] {
  if (Array.isArray(raw.messages) && raw.messages.length > 0) {
    return raw.messages
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m, idx): OrderMessage => {
        const sender: OrderMessage['sender'] =
          m.sender === 'team' || m.sender === 'admin' ? 'team' : 'client';
        return {
          id: toStringSafe(m.id, `${orderId}-m-${idx}`),
          sender,
          author: toStringSafe(m.author, sender === 'team' ? 'Équipe' : clientName),
          text: toStringSafe(m.text ?? m.message),
          time: toStringSafe(m.time ?? m.date, createdAt),
        };
      })
      .filter((m) => m.text.length > 0);
  }
  if (note) {
    return [
      {
        id: `${orderId}-m-0`,
        sender: 'client',
        author: clientName,
        text: note,
        time: createdAt,
      },
    ];
  }
  return [];
}

export function normalizeIncomingOrder(
  entry: unknown,
  idx: number,
  fallbackTimestamp: string
): Order | null {
  if (!entry || typeof entry !== 'object') return null;
  const raw = entry as Record<string, unknown>;

  const rawId = toStringSafe(raw.id ?? raw.orderId ?? raw.ref ?? raw.code ?? raw.numero);
  const id = rawId || buildFallbackId(raw, idx);

  const clientName = toStringSafe(
    raw.clientName ?? raw.client ?? raw.nom ?? raw.name ?? raw.fullName,
    'Client Site 1'
  );
  const phone = toStringSafe(raw.phone ?? raw.tel ?? raw.telephone ?? raw.whatsapp);
  const city = toStringSafe(raw.city ?? raw.ville);
  const address = toStringSafe(raw.address ?? raw.adresse, city);
  const items = normalizeItems(raw);
  const computedSubtotal = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
  const subtotal = toNumber(raw.subtotal ?? raw.sousTotal, computedSubtotal);
  const deliveryFee = Math.max(0, toNumber(raw.deliveryFee ?? raw.livraison ?? raw.fraisLivraison, 0));
  const total = toNumber(raw.total ?? raw.montant ?? raw.prixTotal, subtotal + deliveryFee);
  const createdAt = toStringSafe(raw.createdAt ?? raw.date, fallbackTimestamp);
  const note = toStringSafe(raw.note ?? raw.commentaire ?? raw.message);
  const paymentMethod = toStringSafe(raw.paymentMethod ?? raw.paiement) || undefined;
  const paymentState =
    raw.paymentState === 'Payé' || raw.paymentState === 'En attente'
      ? raw.paymentState
      : undefined;

  return {
    id,
    source: 'Site 1',
    clientId: toStringSafe(raw.clientId) || undefined,
    clientName,
    phone,
    city,
    address,
    items,
    subtotal: subtotal || Math.max(0, total - deliveryFee),
    deliveryFee,
    total,
    status: normalizeStatus(raw.status ?? raw.statut),
    createdAt,
    assignedTo: toStringSafe(raw.assignedTo, 'Non assigné'),
    messages: normalizeMessages(raw, createdAt, note, id, clientName),
    paymentMethod,
    paymentState,
    note: note || undefined,
  };
}

/**
 * Reads incoming Site 1 orders from `localStorage['s2_commandes']` without mutating it,
 * deduplicates against existing orders, trash, and previously synced IDs, and returns
 * any brand-new normalized Order entries.
 */
export function pullNewSite1Orders(
  existingOrders: Order[],
  fallbackTimestamp: string
): Order[] {
  let rawEntries: unknown[] = [];
  try {
    const raw = localStorage.getItem(S2_COMMANDES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    rawEntries = parsed;
  } catch {
    return [];
  }

  const existingIds = new Set(existingOrders.map((o) => o.id));
  const trashedIds = new Set(
    loadGlobalTrash()
      .filter((item) => item.type === 'Commande')
      .map((item) => item.id)
  );
  const syncedIds = loadSyncedIds();

  const added: Order[] = [];
  let syncedChanged = false;

  rawEntries.forEach((entry, idx) => {
    const normalized = normalizeIncomingOrder(entry, idx, fallbackTimestamp);
    if (!normalized) return;
    if (
      existingIds.has(normalized.id) ||
      trashedIds.has(normalized.id) ||
      syncedIds.has(normalized.id)
    ) {
      return;
    }
    added.push(normalized);
    existingIds.add(normalized.id);
    syncedIds.add(normalized.id);
    syncedChanged = true;
  });

  if (syncedChanged) {
    saveSyncedIds(syncedIds);
  }

  return added;
}

export function buildIncomingOrderNotifications(
  orders: Order[],
  timestamp: string
): NotificationItem[] {
  const shortTime = timestamp.slice(11, 16) || new Date().toTimeString().slice(0, 5);
  return orders.map((order) => ({
    id: `notif-s1-${order.id}`,
    category: 'Commande',
    title: `Nouvelle commande Site 1 (#${order.id})`,
    message: `${order.clientName}${order.city ? ` • ${order.city}` : ''} — ${order.total} DH`,
    time: shortTime,
    date: timestamp,
    createdBy: 'Site 1 Auto',
    severity: 'alert',
    read: false,
    roles: ['owner', 'secretary', 'commercial'],
    targetPage: 'orders',
    targetId: order.id,
  }));
}
