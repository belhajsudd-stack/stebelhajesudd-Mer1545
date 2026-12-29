import {
  BusinessDocument,
  Distributor,
  PartnerDocument,
  PartnerKind,
  PartnerOrderEntry,
  PartnerPaymentEntry,
  PartnerPaymentTerms,
  Supplier,
  SupplierProductItem,
} from '../types';
import { formatDocNumberDisplay } from './docCounters';

export interface UnifiedPartnerRecord {
  id: string;
  kind: PartnerKind;
  name: string;
  contactName?: string;
  phone: string;
  phone2?: string;
  whatsapp?: string;
  email?: string;
  city: string;
  address?: string;
  ice?: string;
  rc?: string;
  patente?: string;
  ifNumber?: string;
  bankName?: string;
  rib?: string;
  paymentTerms?: PartnerPaymentTerms;
  products: SupplierProductItem[];
  deliveryDelayDays?: number;
  supplierDiscountPct?: number;
  deliveryFee?: number;
  specialDiscountPct: number;
  qtyMonthly: number;
  salesMonthly: number;
  territory?: string;
  contractEnd: string;
  monthlyTarget?: number;
  amountWeOwe: number;
  dueDate?: string;
  rating: number;
  reliabilityPct?: number;
  lastOrderDate?: string;
  documents: PartnerDocument[];
  notes?: string;
  paymentHistory: PartnerPaymentEntry[];
  orderHistory: PartnerOrderEntry[];
}

export const supplierToUnified = (s: Supplier): UnifiedPartnerRecord => ({
  id: s.id,
  kind: 'supplier',
  name: s.name,
  contactName: s.contactName,
  phone: s.phone,
  phone2: s.phone2,
  whatsapp: s.whatsapp,
  email: s.email,
  city: s.city,
  address: s.address,
  ice: s.ice,
  rc: s.rc,
  patente: s.patente,
  ifNumber: s.ifNumber,
  bankName: s.bankName,
  rib: s.rib,
  paymentTerms: s.paymentTerms || 'Comptant',
  products: s.products || [],
  deliveryDelayDays: s.deliveryDelayDays,
  supplierDiscountPct: s.supplierDiscountPct,
  deliveryFee: s.deliveryFee,
  specialDiscountPct: 0,
  qtyMonthly: 0,
  salesMonthly: 0,
  territory: '',
  contractEnd: '',
  monthlyTarget: undefined,
  amountWeOwe: Number(s.amountWeOwe) || 0,
  dueDate: s.dueDate,
  rating: s.rating || 4,
  reliabilityPct: s.reliabilityPct,
  lastOrderDate: s.lastOrderDate,
  documents: s.documents || [],
  notes: s.notes,
  paymentHistory: s.paymentHistory || [],
  orderHistory: s.orderHistory || [],
});

export const distributorToUnified = (d: Distributor): UnifiedPartnerRecord => ({
  id: d.id,
  kind: 'distributor',
  name: d.name,
  contactName: d.contactName,
  phone: d.phone,
  phone2: d.phone2,
  whatsapp: d.whatsapp,
  email: d.email,
  city: d.city,
  address: d.address,
  ice: d.ice,
  rc: d.rc,
  patente: d.patente,
  ifNumber: d.ifNumber,
  bankName: d.bankName,
  rib: d.rib,
  paymentTerms: d.paymentTerms || '30j',
  products: d.products || [],
  deliveryDelayDays: d.deliveryDelayDays,
  supplierDiscountPct: undefined,
  deliveryFee: undefined,
  specialDiscountPct: Number(d.specialDiscountPct) || 0,
  qtyMonthly: Number(d.qtyMonthly) || 0,
  salesMonthly: Number(d.salesMonthly) || 0,
  territory: d.territory || d.city,
  contractEnd: d.contractEnd || '',
  monthlyTarget: d.monthlyTarget,
  amountWeOwe: Number(d.amountWeOwe) || 0,
  dueDate: d.dueDate,
  rating: d.rating || 4,
  reliabilityPct: d.reliabilityPct,
  lastOrderDate: d.lastOrderDate,
  documents: d.documents || [],
  notes: d.notes,
  paymentHistory: d.paymentHistory || [],
  orderHistory: d.orderHistory || [],
});

export const unifiedToSupplier = (p: UnifiedPartnerRecord): Supplier => ({
  id: p.id,
  name: p.name,
  phone: p.phone,
  city: p.city,
  products: p.products,
  amountWeOwe: p.amountWeOwe,
  lastOrderDate: p.lastOrderDate || new Date().toISOString().slice(0, 10),
  rating: p.rating,
  contactName: p.contactName,
  phone2: p.phone2,
  whatsapp: p.whatsapp,
  email: p.email,
  address: p.address,
  ice: p.ice,
  rc: p.rc,
  patente: p.patente,
  ifNumber: p.ifNumber,
  bankName: p.bankName,
  rib: p.rib,
  paymentTerms: p.paymentTerms,
  deliveryDelayDays: p.deliveryDelayDays,
  supplierDiscountPct: p.supplierDiscountPct,
  deliveryFee: p.deliveryFee,
  dueDate: p.dueDate,
  reliabilityPct: p.reliabilityPct,
  documents: p.documents,
  notes: p.notes,
  paymentHistory: p.paymentHistory,
  orderHistory: p.orderHistory,
});

export const unifiedToDistributor = (p: UnifiedPartnerRecord): Distributor => ({
  id: p.id,
  name: p.name,
  city: p.city,
  phone: p.phone,
  specialDiscountPct: p.specialDiscountPct,
  qtyMonthly: p.qtyMonthly,
  salesMonthly: p.salesMonthly,
  contractEnd: p.contractEnd,
  contactName: p.contactName,
  phone2: p.phone2,
  whatsapp: p.whatsapp,
  email: p.email,
  address: p.address,
  ice: p.ice,
  rc: p.rc,
  patente: p.patente,
  ifNumber: p.ifNumber,
  bankName: p.bankName,
  rib: p.rib,
  paymentTerms: p.paymentTerms,
  territory: p.territory,
  monthlyTarget: p.monthlyTarget,
  amountWeOwe: p.amountWeOwe,
  dueDate: p.dueDate,
  rating: p.rating,
  deliveryDelayDays: p.deliveryDelayDays,
  reliabilityPct: p.reliabilityPct,
  products: p.products,
  documents: p.documents,
  notes: p.notes,
  paymentHistory: p.paymentHistory,
  orderHistory: p.orderHistory,
  lastOrderDate: p.lastOrderDate,
});

export const getPartnerInitials = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const buildPartnerOrdersList = (
  partner: UnifiedPartnerRecord,
  documents: BusinessDocument[]
): PartnerOrderEntry[] => {
  const normalizedName = partner.name.trim().toLowerCase();
  const seenNumbers = new Set<string>();
  const combined: PartnerOrderEntry[] = [];

  (partner.orderHistory || []).forEach((o) => {
    if (o.number) seenNumbers.add(o.number);
    combined.push(o);
  });

  documents
    .filter(
      (d) =>
        d.type === 'Bon Commande' &&
        d.partyType === 'Fournisseur' &&
        d.partyName.trim().toLowerCase() === normalizedName
    )
    .forEach((d) => {
      if (seenNumbers.has(d.number)) return;
      seenNumbers.add(d.number);
      const totalQty = d.items.reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
      const summary = d.items.map((it) => `${it.qty}× ${it.name}`).join(', ');
      const formattedNum = formatDocNumberDisplay(d.type, d.number, d.date);
      combined.push({
        id: d.id,
        number: formattedNum,
        date: d.date,
        summary: summary || formattedNum,
        totalQty,
        totalAmount: Number(d.total) || 0,
        status: d.deliveryStatus === 'Livré' ? 'Livré' : 'En cours',
      });
    });

  return combined.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
};

export const getPartnerPendingOrdersCount = (
  partner: UnifiedPartnerRecord,
  documents: BusinessDocument[]
): number => {
  return buildPartnerOrdersList(partner, documents).filter((o) => o.status !== 'Livré').length;
};

export const getContractEndAlert = (
  contractEnd?: string
): { expired: boolean; daysLeft: number; text: string } | null => {
  if (!contractEnd) return null;
  const end = new Date(`${contractEnd}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.ceil((end.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 60) {
    return {
      expired: diffDays < 0,
      daysLeft: diffDays,
      text:
        diffDays < 0
          ? `Contrat expiré depuis le ${contractEnd}`
          : `Fin de contrat proche : ${contractEnd} (${diffDays}j restants)`,
    };
  }
  return null;
};

export const getPartnerReliabilityLabel = (rating: number, reliabilityPct?: number): string => {
  const pct =
    typeof reliabilityPct === 'number' && !Number.isNaN(reliabilityPct)
      ? Math.round(reliabilityPct)
      : Math.min(100, Math.max(50, Math.round((rating || 4) * 20)));
  if (pct >= 90) return `Excellente (${pct}%)`;
  if (pct >= 75) return `Bonne (${pct}%)`;
  return `À surveiller (${pct}%)`;
};
