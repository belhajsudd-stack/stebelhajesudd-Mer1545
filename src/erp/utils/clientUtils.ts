import { BusinessDocument, Client, Order, ReturnRecord, Sale } from '../types';
import { formatDocNumberDisplay } from './docCounters';

export const normalizeMoroccanPhoneForWa = (phone?: string): string => {
  if (!phone) return '';
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 10) return `212${digits.slice(1)}`;
  if (digits.startsWith('212')) return digits;
  return digits;
};

export const getTelHref = (phone?: string): string => {
  if (!phone) return '';
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
};

export const getWhatsAppHref = (phone?: string, message?: string): string => {
  const num = normalizeMoroccanPhoneForWa(phone);
  if (!num) return '';
  const base = `https://wa.me/${num}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
};

export interface LoyaltyTier {
  label: 'Bronze' | 'Argent' | 'Or' | 'Platine';
  badgeClass: string;
  barClass: string;
  nextThreshold: number | null;
}

export const getLoyaltyTier = (points: number): LoyaltyTier => {
  const pts = Math.max(0, Number(points) || 0);
  if (pts >= 1000) {
    return {
      label: 'Platine',
      badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/30',
      barClass: 'bg-indigo-600',
      nextThreshold: null,
    };
  }
  if (pts >= 500) {
    return {
      label: 'Or',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/30',
      barClass: 'bg-amber-500',
      nextThreshold: 1000,
    };
  }
  if (pts >= 200) {
    return {
      label: 'Argent',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-white/15 dark:text-slate-200 dark:border-white/25',
      barClass: 'bg-slate-500',
      nextThreshold: 500,
    };
  }
  return {
    label: 'Bronze',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-400/30',
    barClass: 'bg-[#FF7A00]',
    nextThreshold: 200,
  };
};

export interface DebtStatus {
  pct: number;
  rawPct: number;
  level: 'ok' | 'warning' | 'danger';
  barClass: string;
  textClass: string;
  badgeClass: string;
  bgClass: string;
  label: string;
}

export const getDebtStatus = (debt: number, creditLimit: number): DebtStatus => {
  const safeDebt = Math.max(0, Number(debt) || 0);
  const safeLimit = Math.max(0, Number(creditLimit) || 0);
  if (safeLimit <= 0) {
    const danger = safeDebt > 0;
    return {
      pct: danger ? 100 : 0,
      rawPct: danger ? 100 : 0,
      level: danger ? 'danger' : 'ok',
      barClass: danger ? 'bg-red-500' : 'bg-emerald-500',
      textClass: danger ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400',
      badgeClass: danger
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      bgClass: danger
        ? 'bg-red-50/70 border-red-200 dark:bg-red-500/10 dark:border-red-400/30'
        : 'bg-emerald-50/60 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-400/25',
      label: danger ? 'Sans plafond' : 'Aucune dette',
    };
  }
  const rawPct = Math.round((safeDebt / safeLimit) * 100);
  const pct = Math.min(100, rawPct);
  if (rawPct >= 85) {
    return {
      pct,
      rawPct,
      level: 'danger',
      barClass: 'bg-red-500',
      textClass: 'text-red-600 dark:text-red-400',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      bgClass: 'bg-red-50/70 border-red-200 dark:bg-red-500/10 dark:border-red-400/30',
      label: rawPct > 100 ? 'Plafond dépassé' : 'Critique',
    };
  }
  if (rawPct >= 60) {
    return {
      pct,
      rawPct,
      level: 'warning',
      barClass: 'bg-[#FF7A00]',
      textClass: 'text-[#D96500] dark:text-[#FFA24A]',
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
      bgClass: 'bg-orange-50/70 border-orange-200 dark:bg-orange-500/10 dark:border-orange-400/30',
      label: 'Attention',
    };
  }
  return {
    pct,
    rawPct,
    level: 'ok',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    bgClass: 'bg-emerald-50/60 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-400/25',
    label: 'Sain',
  };
};

export const getClientInitials = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export type UnifiedHistoryKind = 'vente' | 'commande' | 'paiement' | 'facture' | 'retour';

export interface UnifiedClientHistoryItem {
  id: string;
  date: string;
  kind: UnifiedHistoryKind;
  reference?: string;
  summary: string;
  amount: number;
  status: string;
}

const sameClient = (client: Client, id?: string, name?: string): boolean => {
  if (id && id === client.id) return true;
  if (name && name.trim().toLowerCase() === client.name.trim().toLowerCase()) return true;
  return false;
};

export const buildClientUnifiedHistory = (
  client: Client,
  sales: Sale[],
  orders: Order[],
  documents: BusinessDocument[],
  returns: ReturnRecord[]
): UnifiedClientHistoryItem[] => {
  const list: UnifiedClientHistoryItem[] = [];
  const seenKeys = new Set<string>();

  // 1. Sales
  sales.forEach((s) => {
    if (!sameClient(client, s.clientId, s.clientName)) return;
    const saleRef = formatDocNumberDisplay('Facture', s.invoiceNumber, s.date);
    const itemsSummary =
      s.items.map((it) => `${it.qty}× ${it.name}${it.size ? ` ${it.size}` : ''}`).join(', ') ||
      `Vente ${saleRef}`;
    list.push({
      id: `sale-${s.id}`,
      date: s.date.slice(0, 10),
      kind: 'vente',
      reference: saleRef,
      summary: itemsSummary,
      amount: s.total,
      status: s.payment === 'Crédit' ? 'Crédit' : `Payé (${s.payment})`,
    });
    seenKeys.add(`${s.date.slice(0, 10)}|${Math.round(s.total)}`);
  });

  // 2. Orders
  orders.forEach((o) => {
    if (!sameClient(client, o.clientId, o.clientName)) return;
    const itemsSummary =
      o.items.map((it) => `${it.qty}× ${it.name}`).join(', ') || `Commande ${o.source}`;
    list.push({
      id: `order-${o.id}`,
      date: o.createdAt.slice(0, 10),
      kind: 'commande',
      reference: o.id.toUpperCase(),
      summary: `${o.source} · ${itemsSummary}`,
      amount: o.total,
      status: o.status,
    });
  });

  // 3. Documents (Factures, Devis, BL, etc.)
  documents.forEach((d) => {
    if (d.partyType !== 'Client') return;
    if (!sameClient(client, undefined, d.partyName)) return;
    list.push({
      id: `doc-${d.id}`,
      date: d.date.slice(0, 10),
      kind: 'facture',
      reference: formatDocNumberDisplay(d.type, d.number, d.date),
      summary: `${d.type} · ${d.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}`,
      amount: d.total,
      status: d.deliveryStatus || d.payment,
    });
  });

  // 4. Returns
  returns.forEach((r) => {
    if (!sameClient(client, r.clientId, r.clientName)) return;
    list.push({
      id: `ret-${r.id}`,
      date: r.date.slice(0, 10),
      kind: 'retour',
      reference: formatDocNumberDisplay('Bon Retour', r.number, r.date),
      summary: `${r.qty}× ${r.productName} · ${r.reason}`,
      amount: -Math.abs(r.totalAmount),
      status: `${r.refundMethod} (${r.condition})`,
    });
  });

  // 5. Client embedded history (payments & legacy summaries not already covered by sales)
  (client.history || []).forEach((h, idx) => {
    const day = (h.date || '').slice(0, 10);
    const kind: UnifiedHistoryKind =
      h.kind ||
      (/r[èe]glement|paiement|versement/i.test(h.summary)
        ? 'paiement'
        : /retour/i.test(h.summary)
          ? 'retour'
          : /facture/i.test(h.summary)
            ? 'facture'
            : /commande/i.test(h.summary)
              ? 'commande'
              : 'vente');
    const dedupeKey = `${day}|${Math.round(Math.abs(h.amount))}`;
    if (kind === 'vente' && seenKeys.has(dedupeKey)) return;
    list.push({
      id: `hist-${idx}-${day}`,
      date: day,
      kind,
      summary: h.summary,
      amount: h.amount,
      status: h.status || (kind === 'paiement' ? 'Encaissé' : 'Enregistré'),
    });
  });

  return list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
};

export const getClientPreferredProducts = (
  client: Client,
  sales: Sale[],
  orders: Order[],
  documents: BusinessDocument[]
): Array<{ label: string; qty: number }> => {
  const counts = new Map<string, number>();

  const addLabel = (rawName: string, qty: number) => {
    const clean = (rawName || '').trim();
    if (!clean) return;
    const gradeMatch = clean.match(/\b(\d+W-\d+|SAE\s*\d+|ATF|DOT\s*\d+|EP\s*\d+)\b/i);
    const key = gradeMatch
      ? gradeMatch[1].toUpperCase().replace(/\s+/g, ' ')
      : clean.replace(/^MOTORXIA\s+/i, '').slice(0, 26).trim();
    if (!key) return;
    counts.set(key, (counts.get(key) || 0) + Math.max(1, Number(qty) || 1));
  };

  sales.forEach((s) => {
    if (!sameClient(client, s.clientId, s.clientName)) return;
    s.items.forEach((it) => addLabel(it.name, it.qty));
  });

  orders.forEach((o) => {
    if (!sameClient(client, o.clientId, o.clientName)) return;
    o.items.forEach((it) => addLabel(it.name, it.qty));
  });

  documents.forEach((d) => {
    if (d.partyType !== 'Client' || !sameClient(client, undefined, d.partyName)) return;
    d.items.forEach((it) => addLabel(it.name, it.qty));
  });

  // Fallback to history & notes if no structured line items matched
  if (counts.size === 0) {
    (client.history || []).forEach((h) => {
      const matches = h.summary.match(/\b(\d+W-\d+|SAE\s*\d+|F[ûu]t\s*200L)\b/gi);
      if (matches) matches.forEach((m) => addLabel(m, 1));
    });
    const noteMatches = (client.notes || '').match(/\b(\d+W-\d+|SAE\s*\d+)\b/gi);
    if (noteMatches) noteMatches.forEach((m) => addLabel(m, 1));
  }

  return Array.from(counts.entries())
    .map(([label, qty]) => ({ label, qty }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 4);
};
