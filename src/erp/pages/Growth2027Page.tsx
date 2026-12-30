import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  Sparkles,
  ShieldAlert,
  HeartHandshake,
  PackagePlus,
  Wallet,
  MessageCircle,
  Phone,
  Printer,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  ShoppingCart,
  Users,
  Boxes,
  ArrowUp,
  ArrowDown,
  DollarSign,
} from 'lucide-react';
import { useApp } from '../store';
import { todayDate } from '../components/Brand';
import { Client, PriceChangeEntry, Product } from '../types';
import { getCompanyInfo } from '../utils/companyInfo';
import { PrintLayout, PrintLayoutSheet, paginatePrintRows } from '../components/PrintLayout';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { ModalCloseButton, ModalPortal } from '../components/ModalPortal';

type Tab2027 = 'forecast' | 'loyalty' | 'antifraud' | 'bundles' | 'cashradar';

const ALERT_META_KEY = 'belhaj_growth2027_alert_meta_v1';

interface AlertMetaEntry {
  status?: 'Vérifié' | 'À vérifier';
  note?: string;
  dismissed?: boolean;
}

function loadAlertMeta(): Record<string, AlertMetaEntry> {
  try {
    const raw = window.localStorage.getItem(ALERT_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAlertMeta(meta: Record<string, AlertMetaEntry>) {
  try {
    window.localStorage.setItem(ALERT_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

/** Format strictly with 2 decimals and space separator: "12 500,00 DH" */
function fmtDH2(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(safe)
    .replace(/\u202F|\u00A0/g, ' ')} DH`;
}

function fmtShortDate(raw?: string): string {
  if (!raw) return '—';
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return raw.slice(0, 10);
}

function daysBetweenFromNow(dateStr?: string): number | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  return Math.max(0, Math.floor((now.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24)));
}

function addDaysFormatted(dateStr: string | undefined, daysToAdd: number): string {
  const base = dateStr ? new Date(dateStr.replace(' ', 'T')) : new Date();
  const validBase = Number.isNaN(base.getTime()) ? new Date() : base;
  validBase.setDate(validBase.getDate() + daysToAdd);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(validBase.getDate())}/${pad(validBase.getMonth() + 1)}/${validBase.getFullYear()}`;
}

function getEffectiveSalePrice(p: Product, latestRev?: PriceChangeEntry): number {
  const direct = Number(p.salePrice) || 0;
  if (direct > 0) return direct;
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    const found = p.variants.find((v) => Number(v.price) > 0);
    if (found) return Number(found.price) || 0;
  }
  const promo = Number(p.promoPrice) || 0;
  if (promo > 0) return promo;
  if (latestRev && Number(latestRev.newSale) > 0) return Number(latestRev.newSale) || 0;
  return 0;
}

function getEffectivePurchasePrice(p: Product, latestRev?: PriceChangeEntry): number {
  const direct = Number(p.purchasePrice) || 0;
  if (direct > 0) return direct;
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    const found = p.variants.find((v) => Number(v.purchasePrice) > 0);
    if (found) return Number(found.purchasePrice) || 0;
  }
  if (latestRev && Number(latestRev.newPurchase) > 0) return Number(latestRev.newPurchase) || 0;
  return 0;
}

function formatWaUrl(phone: string, text: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const intl = digits.startsWith('212')
    ? digits
    : digits.startsWith('0')
      ? `212${digits.slice(1)}`
      : `212${digits}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

function formatSmsUrl(phone: string, text: string): string {
  const digits = (phone || '').replace(/[^\d+]/g, '');
  return `sms:${digits}?body=${encodeURIComponent(text)}`;
}

interface FraudAlertItem {
  id: string;
  title: string;
  type: 'Ventes annulées' | 'Remise anormale' | 'Prix modifié' | 'Stock négatif' | 'Écart caisse' | 'Pertes stock';
  employee: string;
  date: string;
  amount: number;
  severity: 'high' | 'medium';
  detail: string;
  defaultStatus: 'Vérifié' | 'À vérifier';
  targetPage: 'orders' | 'caisse' | 'stock' | 'price-review' | 'debts' | 'clients';
}

interface SuggestedPack {
  id: string;
  title: string;
  prodA: Product;
  prodB: Product;
  discountPct: number;
  basePrice: number;
  packPrice: number;
  cost: number;
  profit: number;
  marginPct: number;
}

type PrintJob =
  | { kind: 'full_report' }
  | { kind: 'single'; title: string; subtitle: string; rows: { label: string; value: string }[]; note?: string };

type EditModalState =
  | {
      kind: 'product';
      productId: string;
      name: string;
      stockShop: string;
      stockWarehouse: string;
      stockMin: string;
      purchasePrice: string;
      salePrice: string;
    }
  | {
      kind: 'client';
      clientId: string;
      name: string;
      phone: string;
      lastPurchase: string;
      debt: string;
      creditLimit: string;
      paymentDelayDays: string;
      loyaltyPoints: string;
    }
  | {
      kind: 'alert';
      alertId: string;
      title: string;
      status: 'Vérifié' | 'À vérifier';
      note: string;
    }
  | {
      kind: 'pack';
      packId: string;
      title: string;
      prodAId: string;
      prodBId: string;
      discountPct: string;
    };

type ConfirmState =
  | { kind: 'delete_product'; id: string; label: string }
  | { kind: 'delete_client'; id: string; label: string }
  | { kind: 'dismiss_alert'; id: string; label: string }
  | { kind: 'hide_pack'; id: string; label: string }
  | { kind: 'mark_paid'; client: Client };

const ACTION_BTN =
  'inline-flex items-center justify-center gap-1 px-2 py-1 rounded-[9px] text-[11px] font-semibold leading-none whitespace-nowrap transition-colors cursor-pointer';

export const Growth2027Page: React.FC = () => {
  const {
    state,
    setState,
    showToast,
    addSecurityLog,
    logTaskActivity,
    triggerBackup,
    currentUser,
    language,
  } = useApp();

  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const todayDisplay = useMemo(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }, []);

  const [tab, setTab] = useState<Tab2027>('forecast');
  const [aiForecast, setAiForecast] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Alert verification/dismiss state (separate localStorage key — never resets main ERP data)
  const [alertMeta, setAlertMeta] = useState<Record<string, AlertMetaEntry>>(() => loadAlertMeta());

  // Bundle Builder & suggested pack overrides
  const [prodAId, setProdAId] = useState(state.products[0]?.id || '');
  const [prodBId, setProdBId] = useState(state.products[1]?.id || state.products[0]?.id || '');
  const [discountPct, setDiscountPct] = useState(8);
  const [hiddenPackIds, setHiddenPackIds] = useState<string[]>([]);
  const [packOverrides, setPackOverrides] = useState<
    Record<string, { title: string; prodAId: string; prodBId: string; discountPct: number }>
  >({});

  // Debt reminder tone
  const [reminderTone, setReminderTone] = useState<'gentle' | 'firm'>('gentle');

  // Modals
  const [orderModal, setOrderModal] = useState<{
    productId: string;
    productName: string;
    currentStock: number;
    qtyInput: string;
    supplier: string;
  } | null>(null);
  const [editModal, setEditModal] = useState<EditModalState | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);

  const updateAlertMeta = (id: string, patch: AlertMetaEntry) => {
    setAlertMeta((prev) => {
      const next = { ...prev, [id]: { ...(prev[id] || {}), ...patch } };
      saveAlertMeta(next);
      return next;
    });
  };

  // Map latest price revision per product
  const latestRevisionByProduct = useMemo(() => {
    const map = new Map<string, PriceChangeEntry>();
    for (const h of state.priceHistory || []) {
      if (!map.has(h.productId)) map.set(h.productId, h);
    }
    return map;
  }, [state.priceHistory]);

  /* --- 1. STOCK FORECASTING & SALES PROJECTION --- */
  const stockForecast = useMemo(() => {
    return state.products
      .map((p) => {
        const latestRev = latestRevisionByProduct.get(p.id);
        const total = (Number(p.stockShop) || 0) + (Number(p.stockWarehouse) || 0);
        const soldMonth = Math.max(0, Number(p.soldThisMonth) || 0);
        const dailyVelocity = Math.max(0.1, soldMonth / 30);
        const daysLeft = total <= 0 ? 0 : Math.floor(total / dailyVelocity);
        const outDate = new Date();
        outDate.setDate(outDate.getDate() + daysLeft);
        const pad = (n: number) => String(n).padStart(2, '0');
        const outDateLabel =
          total <= 0
            ? 'En rupture'
            : `${pad(outDate.getDate())}/${pad(outDate.getMonth() + 1)}/${outDate.getFullYear()}`;
        const minThreshold = Number(p.stockAlertThreshold ?? p.stockMin ?? 10) || 10;
        const targetCover = Math.max(minThreshold * 2, Math.ceil(dailyVelocity * 35));
        const reorderQty = total <= minThreshold || daysLeft <= 20 ? Math.max(0, targetCover - total) : 0;
        const salePrice = getEffectiveSalePrice(p, latestRev);
        const purchasePrice = getEffectivePurchasePrice(p, latestRev);
        const status: 'OK' | 'Urgent' | 'Retard' =
          total <= 0 ? 'Retard' : daysLeft <= 15 || total <= minThreshold ? 'Urgent' : 'OK';
        return {
          product: p,
          total,
          soldMonth,
          dailyVelocity: Number(dailyVelocity.toFixed(1)),
          daysLeft,
          outDateLabel,
          reorderQty,
          minThreshold,
          salePrice,
          purchasePrice,
          status,
        };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [state.products, latestRevisionByProduct]);

  const toOrderProducts = useMemo(
    () => stockForecast.filter((x) => x.reorderQty > 0 || x.total <= x.minThreshold),
    [stockForecast]
  );

  const stockAlerts = useMemo(
    () => stockForecast.filter((x) => x.total <= x.minThreshold),
    [stockForecast]
  );

  // Real monthly sales aggregation for the last 4 months + forecast
  const salesMetrics = useMemo(() => {
    const sales = state.sales || [];
    const totalSales = sales.reduce((a, b) => a + (Number(b.total) || 0), 0);
    const totalProfit = sales.reduce((a, b) => a + (Number(b.profit) || 0), 0);
    const avgMarginRatio = totalSales > 0 ? totalProfit / totalSales : 0.28;

    // Group actual sales by YYYY-MM
    const now = new Date();
    const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const byMonth = new Map<string, number>();
    for (const s of sales) {
      const m = (s.date || '').slice(0, 7);
      if (m) byMonth.set(m, (byMonth.get(m) || 0) + (Number(s.total) || 0));
    }

    const currentMonthSales = byMonth.get(currentKey) || totalSales;
    const baselineCurrent = currentMonthSales > 0 ? currentMonthSales : Math.max(totalSales, 15000);

    // Trend based on recent months when available, otherwise modest +12% growth projection
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    const prevMonthVal = byMonth.get(prevKey) || 0;
    const trendPct =
      prevMonthVal > 0
        ? Math.max(-25, Math.min(45, Math.round(((currentMonthSales - prevMonthVal) / prevMonthVal) * 100)))
        : 14;

    const projectedNext = Math.round(baselineCurrent * (1 + trendPct / 100));
    const projectedNextProfit = Math.round(projectedNext * avgMarginRatio);
    const projectedFeb = Math.round(projectedNext * 1.07);

    // Build curve Sept -> Fév (Est.) using real monthly totals where present
    const getMonthVal = (monthIdx0: number, year: number, fallbackFactor: number) => {
      const key = `${year}-${String(monthIdx0 + 1).padStart(2, '0')}`;
      return byMonth.get(key) || Math.round(baselineCurrent * fallbackFactor);
    };

    const y = now.getFullYear();
    const series = [
      { month: 'Sept', reel: getMonthVal(8, y, 0.78), prevu: getMonthVal(8, y, 0.78) },
      { month: 'Oct', reel: getMonthVal(9, y, 0.84), prevu: getMonthVal(9, y, 0.84) },
      { month: 'Nov', reel: getMonthVal(10, y, 0.92), prevu: getMonthVal(10, y, 0.92) },
      { month: 'Déc', reel: Math.round(baselineCurrent), prevu: Math.round(baselineCurrent) },
      { month: 'Jan (Est.)', reel: null as number | null, prevu: projectedNext },
      { month: 'Fév (Est.)', reel: null as number | null, prevu: projectedFeb },
    ];

    return {
      totalSales,
      currentMonthSales: Math.round(baselineCurrent),
      avgMarginPct: Math.round(avgMarginRatio * 1000) / 10,
      trendPct,
      projectedNext,
      projectedNextProfit,
      series,
    };
  }, [state.sales]);

  /* --- 2. LOYALTY & OIL-CHANGE (VIDANGE) --- */
  const loyaltyClients = useMemo(() => {
    return (state.clients || [])
      .map((c) => {
        const daysSince = daysBetweenFromNow(c.lastPurchase);
        const computedDays = daysSince !== null ? daysSince : 35;
        const vidangeCycleDays = 90;
        const daysRemaining = vidangeCycleDays - computedDays;
        const estKmRemaining = Math.max(0, daysRemaining * 55);
        const nextVidangeDate = addDaysFormatted(c.lastPurchase, vidangeCycleDays);
        const points = Number(c.loyaltyPoints) || Math.round((Number(c.totalSpent) || 0) / 20);
        const tier =
          c.totalSpent >= 40000
            ? 'VIP'
            : c.totalSpent >= 20000
              ? 'Or'
              : c.totalSpent >= 8000
                ? 'Argent'
                : 'Bronze';
        const needsFollowUp = computedDays >= 30;
        const status: 'OK' | 'Urgent' | 'Retard' =
          daysRemaining <= 0 ? 'Retard' : computedDays >= 30 ? 'Urgent' : 'OK';
        const msg = `Bonjour ${c.name}, STE BELHAJ SUD Agadir : votre prochain renouvellement / vidange approche (${nextVidangeDate}). Profitez de vos ${points} points fidélité !`;
        return {
          client: c,
          tier,
          points,
          lastVidange: fmtShortDate(c.lastPurchase),
          nextVidange: nextVidangeDate,
          daysSince: computedDays,
          daysRemaining,
          estKmRemaining,
          needsFollowUp,
          status,
          waUrl: formatWaUrl(c.whatsapp || c.phone, msg),
          smsUrl: formatSmsUrl(c.phone, msg),
        };
      })
      .sort((a, b) => b.daysSince - a.daysSince);
  }, [state.clients]);

  const clientsToFollowUp = useMemo(
    () => loyaltyClients.filter((x) => x.daysSince >= 30),
    [loyaltyClients]
  );

  /* --- 3. ANTI-FRAUD ALERTS (Cancelled sales, High discounts, Modified prices, Negative stock, Caisse) --- */
  const fraudAlerts = useMemo(() => {
    const list: FraudAlertItem[] = [];

    // 1) Cancelled orders / sales
    const cancelledOrders = (state.orders || []).filter((o) => o.status === 'Annulé');
    for (const o of cancelledOrders) {
      list.push({
        id: `af-ord-${o.id}`,
        title: `Commande annulée (${o.clientName})`,
        type: 'Ventes annulées',
        employee: o.assignedTo || 'Équipe commerciale',
        date: fmtShortDate(o.createdAt),
        amount: Number(o.total) || 0,
        severity: cancelledOrders.length >= 2 ? 'high' : 'medium',
        detail: `${o.items.length} article(s) — Source : ${o.source}`,
        defaultStatus: 'À vérifier',
        targetPage: 'orders',
      });
    }

    // 2) Abnormal discounts on clients
    for (const c of state.clients || []) {
      const disc = Number(c.discountPct) || 0;
      if (disc >= 12) {
        list.push({
          id: `af-disc-${c.id}`,
          title: `Remise élevée accordée (${c.name})`,
          type: 'Remise anormale',
          employee: c.commercialId || 'Direction',
          date: fmtShortDate(c.lastPurchase),
          amount: Math.round(((Number(c.totalSpent) || 0) * disc) / 100),
          severity: disc >= 20 ? 'high' : 'medium',
          detail: `Remise client de ${disc}% (seuil de contrôle 12%).`,
          defaultStatus: 'À vérifier',
          targetPage: 'clients',
        });
      }
    }

    // 3) Modified prices
    for (const h of (state.priceHistory || []).slice(0, 8)) {
      list.push({
        id: `af-price-${h.id}`,
        title: `Prix modifié : ${h.productName}`,
        type: 'Prix modifié',
        employee: h.changedBy || 'Owner',
        date: fmtShortDate(h.date),
        amount: Math.abs((Number(h.newSale) || 0) - (Number(h.oldSale) || 0)),
        severity: Math.abs((Number(h.newSale) || 0) - (Number(h.oldSale) || 0)) >= 20 ? 'high' : 'medium',
        detail: `${fmtDH2(h.oldSale)} → ${fmtDH2(h.newSale)}${h.reason ? ` (${h.reason})` : ''}`,
        defaultStatus: h.status === 'Appliqué' ? 'Vérifié' : 'À vérifier',
        targetPage: 'price-review',
      });
    }

    // 4) Negative stock
    for (const p of state.products || []) {
      if ((Number(p.stockShop) || 0) < 0 || (Number(p.stockWarehouse) || 0) < 0) {
        list.push({
          id: `af-neg-${p.id}`,
          title: `Stock négatif détecté : ${p.name} (${p.size})`,
          type: 'Stock négatif',
          employee: 'Système Stock',
          date: todayDisplay,
          amount: Math.abs((Number(p.stockShop) || 0) + (Number(p.stockWarehouse) || 0)) * getEffectiveSalePrice(p),
          severity: 'high',
          detail: `Boutique : ${p.stockShop} · Entrepôt : ${p.stockWarehouse}`,
          defaultStatus: 'À vérifier',
          targetPage: 'stock',
        });
      }
    }

    // 5) Cash shortages
    for (const c of (state.caisseHistory || []).filter((x) => x.status === 'Manquant')) {
      list.push({
        id: `af-caisse-${c.id}`,
        title: 'Écart de caisse (Manquant)',
        type: 'Écart caisse',
        employee: c.closedBy || 'Caissier',
        date: fmtShortDate(c.date),
        amount: Math.abs(Number(c.difference) || 0),
        severity: 'high',
        detail: c.note || 'Clôture avec solde inférieur au montant attendu.',
        defaultStatus: 'À vérifier',
        targetPage: 'caisse',
      });
    }

    // 6) Damaged stock
    for (const m of (state.stockMovements || []).filter((x) => x.type === 'DAMAGED').slice(0, 5)) {
      list.push({
        id: `af-dmg-${m.id}`,
        title: `Perte / produit abîmé : ${m.productName}`,
        type: 'Pertes stock',
        employee: m.who || 'Magasinier',
        date: fmtShortDate(m.timestamp),
        amount: Number(m.totalPrice) || 0,
        severity: 'medium',
        detail: `${m.qty} unité(s) déclarée(s) abîmée(s)${m.note ? ` — ${m.note}` : ''}`,
        defaultStatus: 'À vérifier',
        targetPage: 'stock',
      });
    }

    return list
      .filter((a) => !alertMeta[a.id]?.dismissed)
      .map((a) => ({
        ...a,
        status: alertMeta[a.id]?.status || a.defaultStatus,
        note: alertMeta[a.id]?.note || '',
      }));
  }, [state.orders, state.clients, state.priceHistory, state.products, state.caisseHistory, state.stockMovements, alertMeta, todayDisplay]);

  /* --- 4. PACKS PROFIT --- */
  const prodA = state.products.find((p) => p.id === prodAId) || state.products[0];
  const prodB = state.products.find((p) => p.id === prodBId) || state.products[1] || state.products[0];
  const builderBasePrice =
    (prodA ? getEffectiveSalePrice(prodA, latestRevisionByProduct.get(prodA.id)) : 0) +
    (prodB ? getEffectiveSalePrice(prodB, latestRevisionByProduct.get(prodB.id)) : 0);
  const builderCost =
    (prodA ? getEffectivePurchasePrice(prodA, latestRevisionByProduct.get(prodA.id)) : 0) +
    (prodB ? getEffectivePurchasePrice(prodB, latestRevisionByProduct.get(prodB.id)) : 0);
  const builderPackPrice = Math.round(builderBasePrice * (1 - discountPct / 100) * 100) / 100;
  const builderProfit = builderPackPrice - builderCost;
  const builderMarginPct = builderPackPrice > 0 ? Math.round((builderProfit / builderPackPrice) * 1000) / 10 : 0;

  const suggestedPacks = useMemo<SuggestedPack[]>(() => {
    const prods = state.products || [];
    if (prods.length === 0) return [];
    const sorted = [...prods].sort((a, b) => (b.soldThisMonth || 0) - (a.soldThisMonth || 0));
    const pairs: [Product, Product, string, number][] = [];
    for (let i = 0; i < Math.min(4, Math.max(1, sorted.length - 1)); i++) {
      const a = sorted[i];
      const b = sorted[(i + 1) % sorted.length];
      if (!a || !b) continue;
      pairs.push([a, b, `Pack Pro ${a.name} + ${b.name}`, i === 0 ? 8 : i === 1 ? 10 : 6]);
    }
    return pairs
      .map(([defA, defB, defTitle, defDisc], idx) => {
        const id = `sug-pack-${idx + 1}`;
        const ov = packOverrides[id];
        const pA = (ov && prods.find((x) => x.id === ov.prodAId)) || defA;
        const pB = (ov && prods.find((x) => x.id === ov.prodBId)) || defB;
        const disc = ov ? ov.discountPct : defDisc;
        const basePrice =
          getEffectiveSalePrice(pA, latestRevisionByProduct.get(pA.id)) +
          getEffectiveSalePrice(pB, latestRevisionByProduct.get(pB.id));
        const cost =
          getEffectivePurchasePrice(pA, latestRevisionByProduct.get(pA.id)) +
          getEffectivePurchasePrice(pB, latestRevisionByProduct.get(pB.id));
        const packPrice = Math.round(basePrice * (1 - disc / 100) * 100) / 100;
        const profit = packPrice - cost;
        const marginPct = packPrice > 0 ? Math.round((profit / packPrice) * 1000) / 10 : 0;
        return {
          id,
          title: ov ? ov.title : defTitle,
          prodA: pA,
          prodB: pB,
          discountPct: disc,
          basePrice,
          packPrice,
          cost,
          profit,
          marginPct,
        };
      })
      .filter((pk) => !hiddenPackIds.includes(pk.id));
  }, [state.products, packOverrides, hiddenPackIds, latestRevisionByProduct]);

  const createPackOffer = (pack: {
    title: string;
    prodA: Product;
    prodB: Product;
    basePrice: number;
    packPrice: number;
    discountPct: number;
  }) => {
    const end = new Date();
    end.setDate(end.getDate() + 14);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      offers: [
        {
          id: `of-${Date.now()}`,
          title: pack.title,
          productId: pack.prodA.id,
          productName: `${pack.prodA.name} + ${pack.prodB.name}`,
          originalPrice: pack.basePrice,
          promoPrice: pack.packPrice,
          startsAt: todayDate(),
          endsAt: end.toISOString().slice(0, 10),
          activeOnSite1: true,
          autoRemove: true,
        },
        ...(prev.offers || []),
      ],
    }));
    addSecurityLog('Nouveau Pack Profit', `${pack.title} → ${fmtDH2(pack.packPrice)} (-${pack.discountPct}%)`);
    showToast('Pack créé et publié dans les Offres', 'success');
  };

  /* --- 5. DEBT & CASHFLOW RADAR --- */
  const debtClients = useMemo(() => {
    return (state.clients || [])
      .filter((c) => (Number(c.debt) || 0) > 0)
      .map((c) => {
        const delayDays = Number(c.paymentDelayDays) || 30;
        const sinceRaw = c.debtSince || c.lastPurchase;
        const sinceDays = daysBetweenFromNow(sinceRaw) ?? 0;
        const dueDate = addDaysFormatted(sinceRaw, delayDays);
        const isLate = sinceDays > delayDays;
        const pct = c.creditLimit > 0 ? Math.round((c.debt / c.creditLimit) * 100) : 100;
        const msgGentle = `Bonjour ${c.name}, petit rappel amical de STE BELHAJ SUD : votre solde actuel est de ${fmtDH2(c.debt)}. Merci de votre confiance.`;
        const msgFirm = `Bonjour ${c.name}, votre solde de ${fmtDH2(c.debt)} (${pct}% du plafond) arrive à échéance (${dueDate}). Merci de régulariser rapidement.`;
        return {
          client: c,
          sinceDate: fmtShortDate(sinceRaw),
          sinceDays,
          dueDate,
          isLate,
          pct,
          status: isLate ? ('Retard' as const) : ('À venir' as const),
          waUrl: formatWaUrl(c.whatsapp || c.phone, reminderTone === 'firm' ? msgFirm : msgGentle),
        };
      })
      .sort((a, b) => Number(b.isLate) - Number(a.isLate) || b.client.debt - a.client.debt);
  }, [state.clients, reminderTone]);

  const totalDebt = debtClients.reduce((a, b) => a + (Number(b.client.debt) || 0), 0);

  /* --- BOTTOM 2 TABLES: TOP 5 PRODUCTS & TOP 5 CLIENTS --- */
  const top5Products = useMemo(() => {
    const salesByProduct = new Map<string, { qty: number; total: number }>();
    for (const s of state.sales || []) {
      for (const item of s.items || []) {
        const cur = salesByProduct.get(item.productId) || { qty: 0, total: 0 };
        salesByProduct.set(item.productId, {
          qty: cur.qty + (Number(item.qty) || 0),
          total: cur.total + (Number(item.qty) || 0) * (Number(item.unitSalePrice) || 0),
        });
      }
    }
    return (state.products || [])
      .map((p) => {
        const fromSales = salesByProduct.get(p.id);
        const latestRev = latestRevisionByProduct.get(p.id);
        const unitPrice = getEffectiveSalePrice(p, latestRev);
        const qty = Math.max(Number(p.soldThisMonth) || 0, fromSales?.qty || 0);
        const totalDH = fromSales && fromSales.total > 0 ? fromSales.total : qty * unitPrice;
        const trendUp = qty >= 5;
        return { product: p, qty, totalDH, trendUp };
      })
      .sort((a, b) => b.totalDH - a.totalDH || b.qty - a.qty)
      .slice(0, 5);
  }, [state.products, state.sales, latestRevisionByProduct]);

  const top5Clients = useMemo(() => {
    return [...(state.clients || [])]
      .sort((a, b) => (Number(b.totalSpent) || 0) - (Number(a.totalSpent) || 0))
      .slice(0, 5)
      .map((c) => {
        const points = Number(c.loyaltyPoints) || Math.round((Number(c.totalSpent) || 0) / 20);
        const tier =
          c.totalSpent >= 40000
            ? 'VIP'
            : c.totalSpent >= 20000
              ? 'Or'
              : c.totalSpent >= 8000
                ? 'Argent'
                : 'Bronze';
        return {
          client: c,
          points,
          tier,
          lastVisit: fmtShortDate(c.lastPurchase),
        };
      });
  }, [state.clients]);

  /* --- AI NARRATIVE FORECAST --- */
  const runAiForecast = async () => {
    setAiLoading(true);
    setAiError('');
    setAiForecast('');
    try {
      const context = {
        projectionMoisProchainDH: salesMetrics.projectedNext,
        profitEstimeDH: salesMetrics.projectedNextProfit,
        produitsRisque: stockForecast.slice(0, 6).map((x) => ({
          nom: `${x.product.name} ${x.product.size}`,
          stock: x.total,
          joursRestants: x.daysLeft,
          dateRupture: x.outDateLabel,
          commander: x.reorderQty,
        })),
      };
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt:
            'Donne une prévision claire du chiffre d’affaires du mois prochain et des ruptures de stock exactes avec un plan d’achat prioritaire en 5 lignes max.',
          language,
          context,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) setAiError(data.error || 'Erreur IA.');
      else setAiForecast(data.text || '');
    } catch {
      setAiError('Analyse IA indisponible pour le moment.');
    } finally {
      setAiLoading(false);
    }
  };

  /* --- ACTION HANDLERS --- */
  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderModal) return;
    const qty = Math.max(1, Math.round(Number(orderModal.qtyInput) || 0));
    const prod = state.products.find((p) => p.id === orderModal.productId);
    if (!prod) {
      setOrderModal(null);
      return;
    }
    const unitBuy = getEffectivePurchasePrice(prod, latestRevisionByProduct.get(prod.id));
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === prod.id ? { ...p, stockWarehouse: (Number(p.stockWarehouse) || 0) + qty } : p
      ),
      stockMovements: [
        {
          id: `sm-${Date.now()}`,
          type: 'IN',
          productId: prod.id,
          productName: `${prod.name} (${prod.size})`,
          size: prod.size,
          qty,
          unitPrice: unitBuy,
          totalPrice: qty * unitBuy,
          who: currentUser?.name || 'Owner',
          party: orderModal.supplier.trim() || prod.supplierName || 'Fournisseur principal',
          location: 'Dépôt',
          timestamp: ts,
          note: 'Commande lancée depuis Intelligence & Croissance 2027',
        },
        ...(prev.stockMovements || []),
      ],
    }));
    logTaskActivity('Commande Stock IA', `+${qty} u. pour ${prod.name} (${prod.size})`);
    showToast(`Commande enregistrée : +${qty} u. ajoutées à l'entrepôt`, 'success');
    setOrderModal(null);
  };

  const handleSaveEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;

    if (editModal.kind === 'product') {
      const shop = Math.round(Number(editModal.stockShop) || 0);
      const warehouse = Math.round(Number(editModal.stockWarehouse) || 0);
      const minStock = Math.max(0, Math.round(Number(editModal.stockMin) || 0));
      const buy = Math.max(0, Number(String(editModal.purchasePrice).replace(',', '.')) || 0);
      const sale = Math.max(0, Number(String(editModal.salePrice).replace(',', '.')) || 0);
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === editModal.productId
            ? {
                ...p,
                name: editModal.name.trim() || p.name,
                stockShop: shop,
                stockWarehouse: warehouse,
                stockAlertThreshold: minStock,
                stockMin: minStock,
                purchasePrice: buy,
                salePrice: sale,
              }
            : p
        ),
      }));
      showToast('Produit mis à jour avec succès', 'success');
    } else if (editModal.kind === 'client') {
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        clients: prev.clients.map((c) =>
          c.id === editModal.clientId
            ? {
                ...c,
                name: editModal.name.trim() || c.name,
                phone: editModal.phone.trim(),
                lastPurchase: editModal.lastPurchase || c.lastPurchase,
                debt: Math.max(0, Number(String(editModal.debt).replace(',', '.')) || 0),
                creditLimit: Math.max(0, Number(String(editModal.creditLimit).replace(',', '.')) || 0),
                paymentDelayDays: Math.max(1, Math.round(Number(editModal.paymentDelayDays) || 30)),
                loyaltyPoints: Math.max(0, Math.round(Number(editModal.loyaltyPoints) || 0)),
              }
            : c
        ),
      }));
      showToast('Client mis à jour avec succès', 'success');
    } else if (editModal.kind === 'alert') {
      updateAlertMeta(editModal.alertId, {
        status: editModal.status,
        note: editModal.note.trim(),
      });
      showToast(`Alerte marquée « ${editModal.status} »`, 'success');
    } else if (editModal.kind === 'pack') {
      setPackOverrides((prev) => ({
        ...prev,
        [editModal.packId]: {
          title: editModal.title.trim() || 'Pack Pro',
          prodAId: editModal.prodAId,
          prodBId: editModal.prodBId,
          discountPct: Math.max(0, Math.min(40, Number(editModal.discountPct) || 0)),
        },
      }));
      showToast('Pack suggéré modifié', 'success');
    }

    setEditModal(null);
  };

  const handleConfirmAction = () => {
    if (!confirmState) return;
    if (confirmState.kind === 'delete_product') {
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== confirmState.id),
      }));
      showToast('Produit supprimé', 'info');
    } else if (confirmState.kind === 'delete_client') {
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.id !== confirmState.id),
      }));
      showToast('Client supprimé', 'info');
    } else if (confirmState.kind === 'dismiss_alert') {
      updateAlertMeta(confirmState.id, { dismissed: true });
      showToast('Alerte retirée de la liste active', 'info');
    } else if (confirmState.kind === 'hide_pack') {
      setHiddenPackIds((prev) => [...prev, confirmState.id]);
      showToast('Suggestion de pack retirée', 'info');
    } else if (confirmState.kind === 'mark_paid') {
      const c = confirmState.client;
      const paidAmt = Number(c.debt) || 0;
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        clients: prev.clients.map((x) =>
          x.id === c.id
            ? {
                ...x,
                debt: 0,
                history: [
                  {
                    date: todayDate(),
                    summary: 'Règlement intégral de la dette (Radar Dettes)',
                    amount: paidAmt,
                    status: 'Payé',
                    kind: 'paiement',
                  },
                  ...(x.history || []),
                ],
              }
            : x
        ),
      }));
      logTaskActivity('Paiement Dette', `${c.name} a réglé ${fmtDH2(paidAmt)}`);
      showToast(`Dette de ${c.name} marquée comme payée`, 'success');
    }
    setConfirmState(null);
  };

  /* --- BADGE HELPERS (Exact requested colors) --- */
  const renderStatusBadge = (label: string, tone: 'ok' | 'urgent' | 'retard') => {
    const cls =
      tone === 'ok'
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
        : tone === 'urgent'
          ? 'bg-orange-50 text-orange-800 border-orange-200'
          : 'bg-red-50 text-red-800 border-red-200';
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cls}`}
      >
        {label}
      </span>
    );
  };

  const tabs: { id: Tab2027; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'forecast', label: 'Prévision IA', icon: TrendingUp },
    { id: 'loyalty', label: 'Fidélité & Vidange', icon: HeartHandshake },
    { id: 'antifraud', label: 'Anti-Fraude', icon: ShieldAlert },
    { id: 'bundles', label: 'Packs Profit', icon: PackagePlus },
    { id: 'cashradar', label: 'Radar Dettes', icon: Wallet },
  ];

  // Inline SVG curve for printable report so it always renders crisply in PDF/Print
  const renderPrintCurveSvg = () => {
    const pts = salesMetrics.series;
    const maxVal = Math.max(1000, ...pts.map((p) => p.prevu)) * 1.12;
    const w = 520;
    const h = 135;
    const padL = 52;
    const padR = 16;
    const padT = 14;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const xAt = (i: number) => padL + (i / Math.max(1, pts.length - 1)) * plotW;
    const yAt = (v: number) => padT + plotH - (v / maxVal) * plotH;

    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.prevu).toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${xAt(pts.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[135px] block">
        {[0, 0.5, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          const v = Math.round(maxVal * f);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#CBD5E1" strokeDasharray="3 3" strokeWidth="0.7" />
              <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="8" fill="#1A3A7A">
                {v.toLocaleString('fr-FR')}
              </text>
            </g>
          );
        })}
        <path d={areaPath} fill="#FF7A00" fillOpacity="0.16" />
        <path d={linePath} fill="none" stroke="#1A3A7A" strokeWidth="2.2" />
        {pts.map((p, i) => (
          <g key={p.month}>
            <circle cx={xAt(i)} cy={yAt(p.prevu)} r="3" fill={p.reel !== null ? '#1A3A7A' : '#FF7A00'} />
            <text x={xAt(i)} y={h - 8} textAnchor="middle" fontSize="8.5" fill="#1A1A1A" fontWeight="600">
              {p.month}
            </text>
          </g>
        ))}
      </svg>
    );
  };

  return (
    <div className="space-y-5 pb-12 text-[#1A1A1A]">
      {/* 1. Header */}
      <div className="mx-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-bold text-[#1A3A7A] dark:text-white leading-[1.4]" style={{ fontSize: '18px' }}>
            Intelligence &amp; Croissance 2027
          </h1>
          <p className="text-[13px] text-[#5A6B7A] mt-0.5 leading-[1.5]">
            Pilotage stratégique en temps réel — STE BELHAJ SUD · {todayDisplay}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPrintJob({ kind: 'full_report' })}
          className="mx-btn-primary inline-flex items-center gap-2 px-4 py-2 text-[13px] whitespace-nowrap cursor-pointer shrink-0"
        >
          <Printer className="w-4 h-4 shrink-0" />
          <span>Imprimer le rapport IA</span>
        </button>
      </div>

      {/* 2. Top 6 KPI Cards (real data, white bg, soft shadow, orange icon right, bold navy 20px number) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#5A6B7A]">Prévision Ventes Mois Prochain</div>
            <div className="font-bold text-[#1A3A7A] tabular-nums mt-1 leading-tight" style={{ fontSize: '20px' }}>
              {fmtDH2(salesMetrics.projectedNext)}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5">
              <span className="font-semibold text-[#FF7A00]">
                {salesMetrics.trendPct >= 0 ? '+' : ''}
                {salesMetrics.trendPct}%
              </span>{' '}
              vs mois actuel
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#5A6B7A]">Profit Net Estimé</div>
            <div className="font-bold text-[#1A3A7A] tabular-nums mt-1 leading-tight" style={{ fontSize: '20px' }}>
              {fmtDH2(salesMetrics.projectedNextProfit)}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5">
              Marge moyenne : <strong className="text-[#1A3A7A]">{salesMetrics.avgMarginPct}%</strong>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#5A6B7A]">Produits à Commander</div>
            <div className="font-bold text-[#1A3A7A] tabular-nums mt-1 leading-tight" style={{ fontSize: '20px' }}>
              {toOrderProducts.length}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5 truncate">
              {toOrderProducts.length > 0
                ? toOrderProducts
                    .slice(0, 2)
                    .map((x) => x.product.name)
                    .join(', ')
                : 'Stock suffisant'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#5A6B7A]">Clients à Relancer</div>
            <div className="font-bold text-[#1A3A7A] tabular-nums mt-1 leading-tight" style={{ fontSize: '20px' }}>
              {clientsToFollowUp.length}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5">
              Sans achat depuis ≥ 30 jours
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#5A6B7A]">Dettes à Récupérer</div>
            <div className="font-bold text-[#1A3A7A] tabular-nums mt-1 leading-tight" style={{ fontSize: '20px' }}>
              {fmtDH2(totalDebt)}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5">
              {debtClients.length} client{debtClients.length > 1 ? 's' : ''} débiteur{debtClients.length > 1 ? 's' : ''}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[#5A6B7A]">Alertes Stock</div>
            <div className="font-bold text-[#1A3A7A] tabular-nums mt-1 leading-tight" style={{ fontSize: '20px' }}>
              {stockAlerts.length}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5">
              Produits en rupture / stock bas
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs (Active = Orange #FF7A00, Inactive = Light Gray #F2F6FC) */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'mx-btn-primary'
                  : 'bg-[#F2F6FC] border border-[#D6E2F0] text-[#0F2A4A] hover:bg-[#E2EBF8]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 4. Active Tab Content */}
      {/* TAB 1: PRÉVISION IA */}
      {tab === 'forecast' && (
        <div className="space-y-5">
          <div className="mx-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-bold text-[#1A3A7A] leading-[1.4]" style={{ fontSize: '18px' }}>
                  Courbe réelle &amp; prévisionnelle (Sept → Fév Est.)
                </h2>
                <p className="text-[13px] text-[#5A6B7A]">
                  Ligne bleu nuit = trajectoire calculée · Zone orange transparente = projection en DH
                </p>
              </div>
              <button
                type="button"
                onClick={runAiForecast}
                disabled={aiLoading}
                className="mx-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {aiLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Analyser par IA</span>
              </button>
            </div>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesMetrics.series} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                  <defs>
                    <linearGradient id="growthOrangeArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF7A00" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#FF7A00" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF4" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#1A3A7A', fontSize: 12, fontWeight: 600 }} axisLine={{ stroke: '#D6E2F0' }} tickLine={false} />
                  <YAxis
                    tick={{ fill: '#1A3A7A', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => fmtDH2(Number(value))}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #E2EAF4', fontSize: '12px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="prevu"
                    name="Prévision"
                    stroke="#1A3A7A"
                    strokeWidth={2.5}
                    fill="url(#growthOrangeArea)"
                  />
                  <Area
                    type="monotone"
                    dataKey="reel"
                    name="Réel"
                    stroke="#1A3A7A"
                    strokeWidth={2.5}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {aiError && <div className="mt-3 text-[13px] font-medium text-red-700">{aiError}</div>}
            {aiForecast && (
              <div className="mt-4 p-4 rounded-[14px] bg-[#F2F6FC] border border-[#D6E2F0] text-[13px] text-[#1A1A1A] whitespace-pre-wrap leading-[1.5]">
                {aiForecast}
              </div>
            )}
          </div>

          <div className="mx-card overflow-hidden min-w-0">
            <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between gap-2">
              <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
                Prévision de stock par produit
              </h2>
              <span className="px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A] tabular-nums">
                {stockForecast.length} produits
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
                <thead>
                  <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Produit</th>
                    <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Stock</th>
                    <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Ventes / Jour</th>
                    <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Rupture prévue</th>
                    <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>À commander</th>
                    <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Statut</th>
                    <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {stockForecast.map((row, idx) => (
                    <tr key={row.product.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 font-semibold text-[#0F2A4A]">
                        {row.product.name} <span className="text-[#5A6B7A] font-normal">({row.product.size})</span>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold tabular-nums whitespace-nowrap">
                        {row.total} u.
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap">
                        {row.dailyVelocity}/j
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center whitespace-nowrap tabular-nums">
                        {row.total <= 0 ? 'En rupture' : `${row.daysLeft}j (${row.outDateLabel})`}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold text-[#1A3A7A] tabular-nums whitespace-nowrap">
                        {row.reorderQty > 0 ? `+${row.reorderQty} u.` : '0 u.'}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        {renderStatusBadge(
                          row.status === 'Retard' ? 'Retard' : row.status === 'Urgent' ? 'Urgent' : 'OK',
                          row.status === 'Retard' ? 'retard' : row.status === 'Urgent' ? 'urgent' : 'ok'
                        )}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setOrderModal({
                                productId: row.product.id,
                                productName: `${row.product.name} (${row.product.size})`,
                                currentStock: row.total,
                                qtyInput: String(Math.max(10, row.reorderQty || 20)),
                                supplier: row.product.supplierName || '',
                              })
                            }
                            className={`${ACTION_BTN} bg-[#FF7A00] hover:bg-[#E86E00] text-white`}
                          >
                            <ShoppingCart className="w-3 h-3 shrink-0" />
                            <span>Commander</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditModal({
                                kind: 'product',
                                productId: row.product.id,
                                name: row.product.name,
                                stockShop: String(row.product.stockShop),
                                stockWarehouse: String(row.product.stockWarehouse),
                                stockMin: String(row.minThreshold),
                                purchasePrice: String(row.purchasePrice),
                                salePrice: String(row.salePrice),
                              })
                            }
                            className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Modifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPrintJob({
                                kind: 'single',
                                title: `Fiche Prévision Stock — ${row.product.name}`,
                                subtitle: `Conditionnement : ${row.product.size} · Édité le ${todayDisplay}`,
                                rows: [
                                  { label: 'Produit', value: `${row.product.name} (${row.product.size})` },
                                  { label: 'Stock total', value: `${row.total} u.` },
                                  { label: 'Ventes / Jour', value: `${row.dailyVelocity} u./jour` },
                                  { label: 'Rupture prévue', value: row.outDateLabel },
                                  { label: 'Quantité à commander', value: `${row.reorderQty} u.` },
                                  { label: 'Prix d’achat', value: fmtDH2(row.purchasePrice) },
                                  { label: 'Prix de vente', value: fmtDH2(row.salePrice) },
                                ],
                              })
                            }
                            className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                          >
                            <Printer className="w-3 h-3 shrink-0" />
                            <span>Imprimer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                kind: 'delete_product',
                                id: row.product.id,
                                label: `${row.product.name} (${row.product.size})`,
                              })
                            }
                            className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Supprimer</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FIDÉLITÉ & VIDANGE */}
      {tab === 'loyalty' && (
        <div className="mx-card overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
                Fidélité &amp; Relance Vidange
              </h2>
              <p className="text-[12px] text-[#5A6B7A]">
                {clientsToFollowUp.length} client(s) à relancer (≥ 30 jours depuis dernier achat)
              </p>
            </div>
            <span className="px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A] tabular-nums">
              {loyaltyClients.length} clients
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
              <thead>
                <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                  <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Client</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Dernière vidange</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Prochaine vidange</th>
                  <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Km / Jours restants</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Statut</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loyaltyClients.map((item, idx) => (
                  <tr key={item.client.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5">
                      <div className="font-semibold text-[#0F2A4A]">{item.client.name}</div>
                      <div className="text-[12px] text-[#5A6B7A]">
                        {item.client.phone} · {item.tier} ({item.points} pts)
                      </div>
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center tabular-nums whitespace-nowrap">
                      {item.lastVidange}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center tabular-nums whitespace-nowrap font-semibold text-[#1A3A7A]">
                      {item.nextVidange}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap font-bold">
                      {item.daysRemaining <= 0
                        ? `Dépassé (${Math.abs(item.daysRemaining)}j)`
                        : `${item.estKmRemaining.toLocaleString('fr-FR')} km / ${item.daysRemaining}j`}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                      {renderStatusBadge(
                        item.status,
                        item.status === 'Retard' ? 'retard' : item.status === 'Urgent' ? 'urgent' : 'ok'
                      )}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                      <div className="inline-flex flex-wrap items-center justify-center gap-1">
                        <a
                          href={`tel:${item.client.phone}`}
                          className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                        >
                          <Phone className="w-3 h-3 shrink-0" />
                          <span>Appeler</span>
                        </a>
                        <a
                          href={item.smsUrl}
                          className={`${ACTION_BTN} bg-[#FF7A00] hover:bg-[#E86E00] text-white`}
                        >
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          <span>SMS Rappel</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setEditModal({
                              kind: 'client',
                              clientId: item.client.id,
                              name: item.client.name,
                              phone: item.client.phone,
                              lastPurchase: item.client.lastPurchase,
                              debt: String(item.client.debt || 0),
                              creditLimit: String(item.client.creditLimit || 0),
                              paymentDelayDays: String(item.client.paymentDelayDays || 30),
                              loyaltyPoints: String(item.points),
                            })
                          }
                          className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                        >
                          <Pencil className="w-3 h-3 shrink-0" />
                          <span>Modifier</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintJob({
                              kind: 'single',
                              title: `Fiche Fidélité & Vidange — ${item.client.name}`,
                              subtitle: `Téléphone : ${item.client.phone} · Niveau : ${item.tier}`,
                              rows: [
                                { label: 'Client', value: item.client.name },
                                { label: 'Dernière vidange / visite', value: item.lastVidange },
                                { label: 'Prochaine vidange prévue', value: item.nextVidange },
                                { label: 'Estimation restante', value: item.daysRemaining <= 0 ? 'Échéance dépassée' : `${item.estKmRemaining.toLocaleString('fr-FR')} km / ${item.daysRemaining} jours` },
                                { label: 'Points fidélité', value: `${item.points} pts (${item.tier})` },
                              ],
                            })
                          }
                          className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                        >
                          <Printer className="w-3 h-3 shrink-0" />
                          <span>Imprimer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              kind: 'delete_client',
                              id: item.client.id,
                              label: item.client.name,
                            })
                          }
                          className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          <span>Supprimer</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ANTI-FRAUDE */}
      {tab === 'antifraud' && (
        <div className="mx-card overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
                Alertes Anti-Fraude &amp; Contrôle Interne
              </h2>
              <p className="text-[12px] text-[#5A6B7A]">
                Ventes annulées, remises anormales, prix modifiés, stocks négatifs et écarts de caisse
              </p>
            </div>
            <span className="px-3 py-0.5 rounded-full bg-[#FFF4E8] text-[#FF7A00] text-[12px] font-bold tabular-nums">
              {fraudAlerts.filter((a) => a.status === 'À vérifier').length} à vérifier
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
              <thead>
                <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                  <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Alerte</th>
                  <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Employé</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Date</th>
                  <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Montant</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Statut</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {fraudAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#5A6B7A] bg-white">
                      Aucune alerte anti-fraude active.
                    </td>
                  </tr>
                ) : (
                  fraudAlerts.map((a, idx) => (
                    <tr key={a.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5">
                        <div className="font-semibold text-[#0F2A4A]">{a.title}</div>
                        <div className="text-[12px] text-[#5A6B7A]">
                          {a.type} · {a.detail}
                        </div>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 whitespace-nowrap">
                        {a.employee}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center tabular-nums whitespace-nowrap">
                        {a.date}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold tabular-nums whitespace-nowrap">
                        {fmtDH2(a.amount)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateAlertMeta(a.id, {
                              status: a.status === 'Vérifié' ? 'À vérifier' : 'Vérifié',
                            })
                          }
                          className="cursor-pointer"
                          title="Cliquer pour basculer le statut"
                        >
                          {a.status === 'Vérifié'
                            ? renderStatusBadge('Vérifié', 'ok')
                            : renderStatusBadge('À vérifier', 'urgent')}
                        </button>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setEditModal({
                                kind: 'alert',
                                alertId: a.id,
                                title: a.title,
                                status: a.status,
                                note: a.note,
                              })
                            }
                            className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Modifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPrintJob({
                                kind: 'single',
                                title: `Fiche Contrôle Anti-Fraude — ${a.type}`,
                                subtitle: `Date : ${a.date} · Statut : ${a.status}`,
                                rows: [
                                  { label: 'Alerte', value: a.title },
                                  { label: 'Type', value: a.type },
                                  { label: 'Employé concerné', value: a.employee },
                                  { label: 'Montant impacté', value: fmtDH2(a.amount) },
                                  { label: 'Détail', value: a.detail },
                                  { label: 'Statut', value: a.status },
                                ],
                                note: a.note || undefined,
                              })
                            }
                            className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                          >
                            <Printer className="w-3 h-3 shrink-0" />
                            <span>Imprimer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'dismiss_alert', id: a.id, label: a.title })}
                            className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Supprimer</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PACKS PROFIT */}
      {tab === 'bundles' && (
        <div className="space-y-5">
          {/* Interactive Pack Builder */}
          <div className="mx-card p-5 space-y-4">
            <div>
              <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
                Créateur de Pack Profit
              </h2>
              <p className="text-[13px] text-[#5A6B7A]">
                Associez deux produits (ex. Huile + Filtre) et publiez le pack directement dans les Offres
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
              <label className="space-y-1">
                <span className="font-semibold text-[#0F2A4A]">Produit 1</span>
                <select value={prodAId} onChange={(e) => setProdAId(e.target.value)} className="mx-input w-full px-3 py-2">
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.size}) — {fmtDH2(getEffectiveSalePrice(p, latestRevisionByProduct.get(p.id)))}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#0F2A4A]">Produit 2</span>
                <select value={prodBId} onChange={(e) => setProdBId(e.target.value)} className="mx-input w-full px-3 py-2">
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.size}) — {fmtDH2(getEffectiveSalePrice(p, latestRevisionByProduct.get(p.id)))}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#0F2A4A]">Remise Pack : {discountPct}%</span>
                <input
                  type="range"
                  min={0}
                  max={25}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Number(e.target.value))}
                  className="w-full accent-[#FF7A00] mt-2"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-[14px] bg-[#F2F6FC] border border-[#E2EAF4] p-3">
                <div className="text-[11px] font-semibold text-[#5A6B7A]">Prix normal</div>
                <div className="text-[16px] font-bold tabular-nums line-through text-[#5A6B7A] mt-0.5">
                  {fmtDH2(builderBasePrice)}
                </div>
              </div>
              <div className="rounded-[14px] bg-[#F2F6FC] border border-[#E2EAF4] p-3">
                <div className="text-[11px] font-semibold text-[#5A6B7A]">Prix pack</div>
                <div className="text-[16px] font-bold tabular-nums text-[#FF7A00] mt-0.5">
                  {fmtDH2(builderPackPrice)}
                </div>
              </div>
              <div className="rounded-[14px] bg-[#F2F6FC] border border-[#E2EAF4] p-3">
                <div className="text-[11px] font-semibold text-[#5A6B7A]">Profit / pack</div>
                <div className="text-[16px] font-bold tabular-nums text-[#1A3A7A] mt-0.5">
                  +{fmtDH2(builderProfit)}
                </div>
              </div>
              <div className="rounded-[14px] bg-[#FFF4E8] border border-[#FF7A00]/25 p-3">
                <div className="text-[11px] font-semibold text-[#1A3A7A]">Marge nette</div>
                <div className="text-[16px] font-bold tabular-nums text-[#1A3A7A] mt-0.5">
                  {builderMarginPct}%
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                prodA &&
                prodB &&
                createPackOffer({
                  title: `Pack Pro : ${prodA.name} + ${prodB.name}`,
                  prodA,
                  prodB,
                  basePrice: builderBasePrice,
                  packPrice: builderPackPrice,
                  discountPct,
                })
              }
              className="mx-btn-primary px-5 py-2.5 text-[13px] inline-flex items-center gap-2 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Créer le pack</span>
            </button>
          </div>

          {/* Suggested Packs Table */}
          <div className="mx-card overflow-hidden min-w-0">
            <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between gap-2">
              <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
                Suggestions de packs rentables
              </h2>
              <span className="px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A] tabular-nums">
                {suggestedPacks.length} packs
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
                <thead>
                  <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                    <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Pack suggéré</th>
                    <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Prix normal</th>
                    <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Prix pack</th>
                    <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Marge</th>
                    <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestedPacks.map((pk, idx) => (
                    <tr key={pk.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5">
                        <div className="font-semibold text-[#0F2A4A]">{pk.title}</div>
                        <div className="text-[12px] text-[#5A6B7A]">
                          {pk.prodA.name} ({pk.prodA.size}) + {pk.prodB.name} ({pk.prodB.size}) · -{pk.discountPct}%
                        </div>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold tabular-nums whitespace-nowrap text-[#5A6B7A]">
                        {fmtDH2(pk.basePrice)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold tabular-nums whitespace-nowrap text-[#1A3A7A]">
                        {fmtDH2(pk.packPrice)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold tabular-nums whitespace-nowrap">
                        {pk.marginPct}% ({fmtDH2(pk.profit)})
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => createPackOffer(pk)}
                            className={`${ACTION_BTN} bg-[#FF7A00] hover:bg-[#E86E00] text-white`}
                          >
                            <PackagePlus className="w-3 h-3 shrink-0" />
                            <span>Créer le pack</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditModal({
                                kind: 'pack',
                                packId: pk.id,
                                title: pk.title,
                                prodAId: pk.prodA.id,
                                prodBId: pk.prodB.id,
                                discountPct: String(pk.discountPct),
                              })
                            }
                            className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Modifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPrintJob({
                                kind: 'single',
                                title: `Fiche Pack Profit — ${pk.title}`,
                                subtitle: `Remise : -${pk.discountPct}% · Édité le ${todayDisplay}`,
                                rows: [
                                  { label: 'Pack', value: pk.title },
                                  { label: 'Produit 1', value: `${pk.prodA.name} (${pk.prodA.size})` },
                                  { label: 'Produit 2', value: `${pk.prodB.name} (${pk.prodB.size})` },
                                  { label: 'Prix normal', value: fmtDH2(pk.basePrice) },
                                  { label: 'Prix pack', value: fmtDH2(pk.packPrice) },
                                  { label: 'Bénéfice estimé', value: `${fmtDH2(pk.profit)} (${pk.marginPct}%)` },
                                ],
                              })
                            }
                            className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                          >
                            <Printer className="w-3 h-3 shrink-0" />
                            <span>Imprimer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'hide_pack', id: pk.id, label: pk.title })}
                            className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Supprimer</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: RADAR DETTES */}
      {tab === 'cashradar' && (
        <div className="mx-card overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
                Radar Dettes &amp; Recouvrement
              </h2>
              <p className="text-[12px] text-[#5A6B7A]">
                Total à récupérer : <strong className="text-[#1A3A7A] tabular-nums">{fmtDH2(totalDebt)}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReminderTone('gentle')}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer ${
                  reminderTone === 'gentle'
                    ? 'mx-btn-primary'
                    : 'bg-[#F2F6FC] border border-[#D6E2F0] text-[#0F2A4A]'
                }`}
              >
                Rappel doux
              </button>
              <button
                type="button"
                onClick={() => setReminderTone('firm')}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer ${
                  reminderTone === 'firm'
                    ? 'mx-btn-primary'
                    : 'bg-[#F2F6FC] border border-[#D6E2F0] text-[#0F2A4A]'
                }`}
              >
                Rappel ferme
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
              <thead>
                <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                  <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Client</th>
                  <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Montant dû</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Depuis quand</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Échéance</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Statut</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {debtClients.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#5A6B7A] bg-white">
                      Aucune dette client en cours.
                    </td>
                  </tr>
                ) : (
                  debtClients.map((row, idx) => (
                    <tr key={row.client.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5">
                        <div className="font-semibold text-[#0F2A4A]">{row.client.name}</div>
                        <div className="text-[12px] text-[#5A6B7A]">{row.client.phone}</div>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold text-[#1A3A7A] tabular-nums whitespace-nowrap">
                        {fmtDH2(row.client.debt)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center tabular-nums whitespace-nowrap">
                        {row.sinceDate} ({row.sinceDays}j)
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center tabular-nums whitespace-nowrap font-semibold">
                        {row.dueDate}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        {renderStatusBadge(row.status, row.isLate ? 'retard' : 'urgent')}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1">
                          <a
                            href={row.waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className={`${ACTION_BTN} bg-[#FF7A00] hover:bg-[#E86E00] text-white`}
                          >
                            <MessageCircle className="w-3 h-3 shrink-0" />
                            <span>Relancer</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setConfirmState({ kind: 'mark_paid', client: row.client })}
                            className={`${ACTION_BTN} border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800`}
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Marquer payé</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditModal({
                                kind: 'client',
                                clientId: row.client.id,
                                name: row.client.name,
                                phone: row.client.phone,
                                lastPurchase: row.client.lastPurchase,
                                debt: String(row.client.debt),
                                creditLimit: String(row.client.creditLimit),
                                paymentDelayDays: String(row.client.paymentDelayDays || 30),
                                loyaltyPoints: String(row.client.loyaltyPoints || 0),
                              })
                            }
                            className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Modifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPrintJob({
                                kind: 'single',
                                title: `Relevé de Dette — ${row.client.name}`,
                                subtitle: `Édité le ${todayDisplay} · Statut : ${row.status}`,
                                rows: [
                                  { label: 'Client', value: row.client.name },
                                  { label: 'Téléphone', value: row.client.phone },
                                  { label: 'Montant dû', value: fmtDH2(row.client.debt) },
                                  { label: 'Plafond crédit', value: fmtDH2(row.client.creditLimit) },
                                  { label: 'Depuis le', value: `${row.sinceDate} (${row.sinceDays} jours)` },
                                  { label: 'Échéance', value: row.dueDate },
                                ],
                              })
                            }
                            className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                          >
                            <Printer className="w-3 h-3 shrink-0" />
                            <span>Imprimer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                kind: 'delete_client',
                                id: row.client.id,
                                label: row.client.name,
                              })
                            }
                            className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Supprimer</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. BOTTOM 2 TABLES: TOP 5 PRODUITS & TOP 5 CLIENTS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Top 5 Produits */}
        <div className="mx-card overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between gap-2">
            <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
              Top 5 Produits les plus vendus ce mois
            </h2>
            <span className="px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A]">
              Top 5
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
              <thead>
                <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                  <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Produit</th>
                  <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Quantité</th>
                  <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Total DH</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Tendance</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {top5Products.map((row, idx) => (
                  <tr key={row.product.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 font-semibold text-[#0F2A4A]">
                      {row.product.name} <span className="font-normal text-[#5A6B7A]">({row.product.size})</span>
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold tabular-nums whitespace-nowrap">
                      {row.qty} u.
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold text-[#1A3A7A] tabular-nums whitespace-nowrap">
                      {fmtDH2(row.totalDH)}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                      {row.trendUp
                        ? renderStatusBadge('↑ Hausse', 'ok')
                        : renderStatusBadge('↓ Calme', 'urgent')}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditModal({
                              kind: 'product',
                              productId: row.product.id,
                              name: row.product.name,
                              stockShop: String(row.product.stockShop),
                              stockWarehouse: String(row.product.stockWarehouse),
                              stockMin: String(row.product.stockAlertThreshold ?? row.product.stockMin ?? 10),
                              purchasePrice: String(getEffectivePurchasePrice(row.product, latestRevisionByProduct.get(row.product.id))),
                              salePrice: String(getEffectiveSalePrice(row.product, latestRevisionByProduct.get(row.product.id))),
                            })
                          }
                          title="Modifier"
                          className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintJob({
                              kind: 'single',
                              title: `Top Produit — ${row.product.name}`,
                              subtitle: `Performance mensuelle au ${todayDisplay}`,
                              rows: [
                                { label: 'Produit', value: `${row.product.name} (${row.product.size})` },
                                { label: 'Quantité vendue', value: `${row.qty} u.` },
                                { label: 'Total ventes', value: fmtDH2(row.totalDH) },
                              ],
                            })
                          }
                          title="Imprimer"
                          className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              kind: 'delete_product',
                              id: row.product.id,
                              label: row.product.name,
                            })
                          }
                          title="Supprimer"
                          className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top 5 Clients */}
        <div className="mx-card overflow-hidden min-w-0">
          <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between gap-2">
            <h2 className="font-bold text-[#1A3A7A]" style={{ fontSize: '18px' }}>
              Top 5 Clients
            </h2>
            <span className="px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A]">
              Top 5
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
              <thead>
                <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                  <th className="px-3 py-3 text-start font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Client</th>
                  <th className="px-3 py-3 text-end font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Total acheté</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Dernière visite</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Fidélité</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap" style={{ color: '#FFFFFF' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {top5Clients.map((row, idx) => (
                  <tr key={row.client.id} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 font-semibold text-[#0F2A4A]">
                      {row.client.name}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end font-bold text-[#1A3A7A] tabular-nums whitespace-nowrap">
                      {fmtDH2(row.client.totalSpent)}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center tabular-nums whitespace-nowrap">
                      {row.lastVisit}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                      {renderStatusBadge(`${row.tier} · ${row.points} pts`, 'ok')}
                    </td>
                    <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditModal({
                              kind: 'client',
                              clientId: row.client.id,
                              name: row.client.name,
                              phone: row.client.phone,
                              lastPurchase: row.client.lastPurchase,
                              debt: String(row.client.debt || 0),
                              creditLimit: String(row.client.creditLimit || 0),
                              paymentDelayDays: String(row.client.paymentDelayDays || 30),
                              loyaltyPoints: String(row.points),
                            })
                          }
                          title="Modifier"
                          className={`${ACTION_BTN} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintJob({
                              kind: 'single',
                              title: `Top Client — ${row.client.name}`,
                              subtitle: `Fidélité : ${row.tier} · ${row.points} points`,
                              rows: [
                                { label: 'Client', value: row.client.name },
                                { label: 'Téléphone', value: row.client.phone },
                                { label: 'Total acheté', value: fmtDH2(row.client.totalSpent) },
                                { label: 'Dernière visite', value: row.lastVisit },
                                { label: 'Points fidélité', value: `${row.points} pts` },
                              ],
                            })
                          }
                          title="Imprimer"
                          className={`${ACTION_BTN} border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#1A3A7A]`}
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              kind: 'delete_client',
                              id: row.client.id,
                              label: row.client.name,
                            })
                          }
                          title="Supprimer"
                          className={`${ACTION_BTN} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* --- MODALS --- */}
      {/* Quick Order Modal */}
      {orderModal && (
        <ModalPortal
          onClose={() => setOrderModal(null)}
          zIndexClass="z-[130]"
          ariaLabel="Commander du stock"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onSubmit={handleConfirmOrder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[20px] bg-white border border-[#E2EAF4] shadow-2xl overflow-hidden text-[13px]"
          >
            <div className="px-5 py-3.5 bg-[#1A3A7A] text-white flex items-center justify-between">
              <h3 className="font-bold text-white" style={{ fontSize: '16px' }}>
                Commander du stock
              </h3>
              <ModalCloseButton onClick={() => setOrderModal(null)} label="Fermer" />
            </div>
            <div className="p-5 space-y-3">
              <div className="rounded-[12px] bg-[#F2F6FC] border border-[#E2EAF4] p-3">
                <div className="font-bold text-[#0F2A4A]">{orderModal.productName}</div>
                <div className="text-[12px] text-[#5A6B7A]">Stock actuel : {orderModal.currentStock} u.</div>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A]">Quantité à commander</span>
                <input
                  type="number"
                  min={1}
                  value={orderModal.qtyInput}
                  onChange={(e) => setOrderModal({ ...orderModal, qtyInput: e.target.value })}
                  className="mx-input w-full px-3 py-2 font-bold tabular-nums"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A]">Fournisseur</span>
                <input
                  type="text"
                  value={orderModal.supplier}
                  onChange={(e) => setOrderModal({ ...orderModal, supplier: e.target.value })}
                  placeholder="Nom du fournisseur"
                  className="mx-input w-full px-3 py-2"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F2F6FC] flex justify-end gap-2">
              <button type="button" onClick={() => setOrderModal(null)} className="mx-btn-outline px-4 py-2 text-[13px] cursor-pointer">
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-4 py-2 text-[13px] cursor-pointer">
                Confirmer la commande
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Edit Modal */}
      {editModal && (
        <ModalPortal
          onClose={() => setEditModal(null)}
          zIndexClass="z-[130]"
          ariaLabel="Modifier"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onSubmit={handleSaveEditModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[20px] bg-white border border-[#E2EAF4] shadow-2xl overflow-hidden text-[13px]"
          >
            <div className="px-5 py-3.5 bg-[#1A3A7A] text-white flex items-center justify-between">
              <h3 className="font-bold text-white" style={{ fontSize: '16px' }}>
                {editModal.kind === 'product'
                  ? 'Modifier le produit'
                  : editModal.kind === 'client'
                    ? 'Modifier le client'
                    : editModal.kind === 'alert'
                      ? 'Modifier le statut de l’alerte'
                      : 'Modifier le pack suggéré'}
              </h3>
              <ModalCloseButton onClick={() => setEditModal(null)} label="Fermer" />
            </div>
            <div className="p-5 space-y-3">
              {editModal.kind === 'product' && (
                <>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Nom du produit</span>
                    <input value={editModal.name} onChange={(e) => setEditModal({ ...editModal, name: e.target.value })} className="mx-input w-full px-3 py-2" required />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Boutique</span>
                      <input type="number" value={editModal.stockShop} onChange={(e) => setEditModal({ ...editModal, stockShop: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Entrepôt</span>
                      <input type="number" value={editModal.stockWarehouse} onChange={(e) => setEditModal({ ...editModal, stockWarehouse: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Seuil alerte</span>
                      <input type="number" min={0} value={editModal.stockMin} onChange={(e) => setEditModal({ ...editModal, stockMin: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Prix achat (DH)</span>
                      <input type="number" step="0.01" min={0} value={editModal.purchasePrice} onChange={(e) => setEditModal({ ...editModal, purchasePrice: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Prix vente (DH)</span>
                      <input type="number" step="0.01" min={0} value={editModal.salePrice} onChange={(e) => setEditModal({ ...editModal, salePrice: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                  </div>
                </>
              )}

              {editModal.kind === 'client' && (
                <>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Nom client</span>
                    <input value={editModal.name} onChange={(e) => setEditModal({ ...editModal, name: e.target.value })} className="mx-input w-full px-3 py-2" required />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Téléphone</span>
                      <input value={editModal.phone} onChange={(e) => setEditModal({ ...editModal, phone: e.target.value })} className="mx-input w-full px-2.5 py-2" />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Dernière visite</span>
                      <input type="date" value={editModal.lastPurchase.slice(0, 10)} onChange={(e) => setEditModal({ ...editModal, lastPurchase: e.target.value })} className="mx-input w-full px-2.5 py-2" />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Dette (DH)</span>
                      <input type="number" step="0.01" min={0} value={editModal.debt} onChange={(e) => setEditModal({ ...editModal, debt: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Plafond (DH)</span>
                      <input type="number" step="0.01" min={0} value={editModal.creditLimit} onChange={(e) => setEditModal({ ...editModal, creditLimit: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Délai échéance (j)</span>
                      <input type="number" min={1} value={editModal.paymentDelayDays} onChange={(e) => setEditModal({ ...editModal, paymentDelayDays: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[#0F2A4A] text-[12px]">Points fidélité</span>
                      <input type="number" min={0} value={editModal.loyaltyPoints} onChange={(e) => setEditModal({ ...editModal, loyaltyPoints: e.target.value })} className="mx-input w-full px-2.5 py-2 tabular-nums" />
                    </label>
                  </div>
                </>
              )}

              {editModal.kind === 'alert' && (
                <>
                  <div className="rounded-[12px] bg-[#F2F6FC] border border-[#E2EAF4] px-3 py-2 font-semibold text-[#0F2A4A]">
                    {editModal.title}
                  </div>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Statut</span>
                    <select
                      value={editModal.status}
                      onChange={(e) => setEditModal({ ...editModal, status: e.target.value as 'Vérifié' | 'À vérifier' })}
                      className="mx-input w-full px-3 py-2 font-semibold"
                    >
                      <option value="À vérifier">À vérifier</option>
                      <option value="Vérifié">Vérifié</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Note de vérification</span>
                    <textarea
                      rows={3}
                      value={editModal.note}
                      onChange={(e) => setEditModal({ ...editModal, note: e.target.value })}
                      className="mx-input w-full px-3 py-2 resize-none"
                      placeholder="Observation interne..."
                    />
                  </label>
                </>
              )}

              {editModal.kind === 'pack' && (
                <>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Nom du pack</span>
                    <input value={editModal.title} onChange={(e) => setEditModal({ ...editModal, title: e.target.value })} className="mx-input w-full px-3 py-2" required />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Produit 1</span>
                    <select value={editModal.prodAId} onChange={(e) => setEditModal({ ...editModal, prodAId: e.target.value })} className="mx-input w-full px-3 py-2">
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.size})</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Produit 2</span>
                    <select value={editModal.prodBId} onChange={(e) => setEditModal({ ...editModal, prodBId: e.target.value })} className="mx-input w-full px-3 py-2">
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.size})</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">Remise (%)</span>
                    <input type="number" min={0} max={40} value={editModal.discountPct} onChange={(e) => setEditModal({ ...editModal, discountPct: e.target.value })} className="mx-input w-full px-3 py-2 tabular-nums" />
                  </label>
                </>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F2F6FC] flex justify-end gap-2">
              <button type="button" onClick={() => setEditModal(null)} className="mx-btn-outline px-4 py-2 text-[13px] cursor-pointer">
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-4 py-2 text-[13px] cursor-pointer">
                Enregistrer
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'mark_paid'
            ? 'Confirmer le paiement'
            : 'Confirmer la suppression'
        }
        message={
          confirmState?.kind === 'mark_paid'
            ? `Marquer la dette de « ${confirmState.client.name} » (${fmtDH2(confirmState.client.debt)}) comme intégralement payée ?`
            : `Êtes-vous sûr de vouloir supprimer « ${confirmState?.label || ''} » ? Cette action est irréversible.`
        }
        confirmLabel={confirmState?.kind === 'mark_paid' ? 'Oui, marquer payé' : 'Supprimer'}
        cancelLabel="Annuler"
        variant={confirmState?.kind === 'mark_paid' ? 'primary' : 'danger'}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
      />

      {/* --- OFFICIAL PRINTLAYOUT (EXACT DOCUMENTS MODEL) --- */}
      {printJob && printJob.kind === 'single' && (
        <PrintLayout
          isOpen={true}
          onClose={() => setPrintJob(null)}
          title={printJob.title}
          pageCountLabel="1 page A4"
          printButtonLabel="Imprimer / PDF"
        >
          <PrintLayoutSheet
            company={company}
            pageNumber={1}
            totalPages={1}
            headerLeft="Rapport Intelligence 2027"
            headerCenter={`Agadir, Le : ${todayDisplay}`}
            title={printJob.title}
            subtitle={printJob.subtitle}
            showSignatures={true}
            leftSignatureLabel="Responsable"
            rightSignatureLabel="Direction STE BELHAJ SUD"
          >
            <table className="w-full border-collapse text-[10.5px] mt-2" style={{ color: '#000000' }}>
              <thead>
                <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                  <th className="border border-[#1A3A7A] px-2.5 py-2 text-start font-bold" style={{ color: '#FFFFFF' }}>Élément</th>
                  <th className="border border-[#1A3A7A] px-2.5 py-2 text-end font-bold" style={{ color: '#FFFFFF' }}>Valeur</th>
                </tr>
              </thead>
              <tbody>
                {printJob.rows.map((r, i) => (
                  <tr key={r.label} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                    <td className="border border-[#94A3B8] px-2.5 py-2 font-semibold">{r.label}</td>
                    <td className="border border-[#94A3B8] px-2.5 py-2 text-end font-bold tabular-nums">{r.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {printJob.note && (
              <div className="mt-3 rounded border border-[#94A3B8] px-3 py-2 text-[10px]">
                <strong>Note :</strong> {printJob.note}
              </div>
            )}
          </PrintLayoutSheet>
        </PrintLayout>
      )}

      {printJob && printJob.kind === 'full_report' && (() => {
        const forecastPages = paginatePrintRows(stockForecast, {
          firstPageBudget: 240,
          contPageBudget: 560,
          signaturesHeight: 110,
          estimateRowHeight: () => 18,
        });
        const extraRows = [
          ...debtClients.map((d) => ({
            group: 'Dette Client',
            name: d.client.name,
            metric: `${fmtDH2(d.client.debt)}`,
            detail: `Échéance : ${d.dueDate} (${d.status})`,
          })),
          ...fraudAlerts.slice(0, 10).map((a) => ({
            group: 'Alerte Contrôle',
            name: a.title,
            metric: fmtDH2(a.amount),
            detail: `${a.employee} · ${a.status}`,
          })),
          ...top5Products.map((p) => ({
            group: 'Top Produit',
            name: `${p.product.name} (${p.product.size})`,
            metric: fmtDH2(p.totalDH),
            detail: `${p.qty} u. vendues`,
          })),
          ...top5Clients.map((c) => ({
            group: 'Top Client',
            name: c.client.name,
            metric: fmtDH2(c.client.totalSpent),
            detail: `${c.tier} · ${c.points} pts`,
          })),
        ];
        const extraPages = extraRows.length
          ? paginatePrintRows(extraRows, {
              firstPageBudget: 560,
              contPageBudget: 560,
              signaturesHeight: 115,
              estimateRowHeight: () => 18,
            })
          : [];
        const totalPages = forecastPages.length + extraPages.length;

        return (
          <PrintLayout
            isOpen={true}
            onClose={() => setPrintJob(null)}
            title="Rapport IA — Intelligence & Croissance 2027"
            pageCountLabel={`${totalPages} page${totalPages > 1 ? 's' : ''} A4`}
            printButtonLabel="Imprimer / PDF"
          >
            {forecastPages.map((pg, idx) => (
              <PrintLayoutSheet
                key={`ai-pg-f-${idx + 1}`}
                company={company}
                pageNumber={idx + 1}
                totalPages={totalPages}
                headerLeft="Rapport IA — Croissance 2027"
                headerCenter={`Agadir, Le : ${todayDisplay}`}
                title={idx === 0 ? 'Rapport Stratégique — Intelligence & Croissance 2027' : undefined}
                subtitle={idx === 0 ? `STE BELHAJ SUD · Synthèse calculée depuis les données réelles au ${todayDisplay}` : undefined}
                showSignatures={extraPages.length === 0 && pg.showSignatures}
                leftSignatureLabel="Responsable"
                rightSignatureLabel="Direction STE BELHAJ SUD"
              >
                <div className="space-y-3" style={{ color: '#000000', background: 'transparent' }}>
                  {idx === 0 && (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-[9px] leading-[1.25]">
                        <div className="rounded border border-[#94A3B8] px-2 py-1.5" style={{ background: 'transparent' }}>
                          <div className="font-semibold text-[#5A6B7A]">Prévision Mois Prochain</div>
                          <div className="font-bold text-[10.5px] tabular-nums">{fmtDH2(salesMetrics.projectedNext)}</div>
                        </div>
                        <div className="rounded border border-[#94A3B8] px-2 py-1.5" style={{ background: 'transparent' }}>
                          <div className="font-semibold text-[#5A6B7A]">Profit Net Estimé</div>
                          <div className="font-bold text-[10.5px] tabular-nums">{fmtDH2(salesMetrics.projectedNextProfit)}</div>
                        </div>
                        <div className="rounded border border-[#94A3B8] px-2 py-1.5" style={{ background: 'transparent' }}>
                          <div className="font-semibold text-[#5A6B7A]">Produits à Commander</div>
                          <div className="font-bold text-[10.5px] tabular-nums">{toOrderProducts.length}</div>
                        </div>
                        <div className="rounded border border-[#94A3B8] px-2 py-1.5" style={{ background: 'transparent' }}>
                          <div className="font-semibold text-[#5A6B7A]">Clients à Relancer</div>
                          <div className="font-bold text-[10.5px] tabular-nums">{clientsToFollowUp.length}</div>
                        </div>
                        <div className="rounded border border-[#94A3B8] px-2 py-1.5" style={{ background: 'transparent' }}>
                          <div className="font-semibold text-[#5A6B7A]">Dettes à Récupérer</div>
                          <div className="font-bold text-[10.5px] tabular-nums">{fmtDH2(totalDebt)}</div>
                        </div>
                        <div className="rounded border border-[#94A3B8] px-2 py-1.5" style={{ background: 'transparent' }}>
                          <div className="font-semibold text-[#5A6B7A]">Alertes Stock</div>
                          <div className="font-bold text-[10.5px] tabular-nums">{stockAlerts.length}</div>
                        </div>
                      </div>
                      <div className="rounded border border-[#CBD5E1] px-2 py-1.5" style={{ background: 'transparent' }}>
                        <div className="text-[9.5px] font-bold mb-1">Courbe réelle &amp; prévisionnelle (Sept → Fév Est.)</div>
                        {renderPrintCurveSvg()}
                      </div>
                    </>
                  )}

                  {pg.rows.length > 0 && (
                    <div>
                      <div className="text-[9.5px] font-bold mb-1">Prévision de stock par produit</div>
                      <table className="w-full border-collapse text-[8.5px] leading-[1.2]">
                        <thead>
                          <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                            <th className="border border-[#1A3A7A] px-1.5 py-1 text-start font-bold" style={{ color: '#FFFFFF' }}>Produit</th>
                            <th className="border border-[#1A3A7A] px-1.5 py-1 text-end font-bold" style={{ color: '#FFFFFF' }}>Stock</th>
                            <th className="border border-[#1A3A7A] px-1.5 py-1 text-end font-bold" style={{ color: '#FFFFFF' }}>Ventes/j</th>
                            <th className="border border-[#1A3A7A] px-1.5 py-1 text-center font-bold" style={{ color: '#FFFFFF' }}>Rupture</th>
                            <th className="border border-[#1A3A7A] px-1.5 py-1 text-end font-bold" style={{ color: '#FFFFFF' }}>À cmd</th>
                            <th className="border border-[#1A3A7A] px-1.5 py-1 text-center font-bold" style={{ color: '#FFFFFF' }}>Statut</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pg.rows.map((r, rIdx) => (
                            <tr key={r.product.id} style={{ backgroundColor: rIdx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                              <td className="border border-[#94A3B8] px-1.5 py-1 font-semibold">{r.product.name} ({r.product.size})</td>
                              <td className="border border-[#94A3B8] px-1.5 py-1 text-end tabular-nums">{r.total} u.</td>
                              <td className="border border-[#94A3B8] px-1.5 py-1 text-end tabular-nums">{r.dailyVelocity}/j</td>
                              <td className="border border-[#94A3B8] px-1.5 py-1 text-center tabular-nums">{r.outDateLabel}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-1 text-end font-bold tabular-nums">{r.reorderQty} u.</td>
                              <td className="border border-[#94A3B8] px-1.5 py-1 text-center font-bold">{r.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </PrintLayoutSheet>
            ))}

            {extraPages.map((pg, idx) => (
              <PrintLayoutSheet
                key={`ai-pg-e-${idx + 1}`}
                company={company}
                pageNumber={forecastPages.length + idx + 1}
                totalPages={totalPages}
                headerLeft="Rapport IA — Détails & Top 5"
                headerCenter={`Agadir, Le : ${todayDisplay}`}
                showSignatures={pg.showSignatures}
                leftSignatureLabel="Responsable"
                rightSignatureLabel="Direction STE BELHAJ SUD"
              >
                <div className="space-y-2" style={{ color: '#000000', background: 'transparent' }}>
                  <div className="text-[9.5px] font-bold">Dettes, Alertes Anti-Fraude &amp; Top 5</div>
                  <table className="w-full border-collapse text-[8.5px] leading-[1.2]">
                    <thead>
                      <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                        <th className="border border-[#1A3A7A] px-1.5 py-1 text-start font-bold" style={{ color: '#FFFFFF' }}>Catégorie</th>
                        <th className="border border-[#1A3A7A] px-1.5 py-1 text-start font-bold" style={{ color: '#FFFFFF' }}>Désignation</th>
                        <th className="border border-[#1A3A7A] px-1.5 py-1 text-end font-bold" style={{ color: '#FFFFFF' }}>Montant</th>
                        <th className="border border-[#1A3A7A] px-1.5 py-1 text-start font-bold" style={{ color: '#FFFFFF' }}>Détail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pg.rows.map((r, rIdx) => (
                        <tr key={`${r.group}-${r.name}-${rIdx}`} style={{ backgroundColor: rIdx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}>
                          <td className="border border-[#94A3B8] px-1.5 py-1 font-semibold whitespace-nowrap">{r.group}</td>
                          <td className="border border-[#94A3B8] px-1.5 py-1">{r.name}</td>
                          <td className="border border-[#94A3B8] px-1.5 py-1 text-end font-bold tabular-nums whitespace-nowrap">{r.metric}</td>
                          <td className="border border-[#94A3B8] px-1.5 py-1">{r.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PrintLayoutSheet>
            ))}
          </PrintLayout>
        );
      })()}
    </div>
  );
};
