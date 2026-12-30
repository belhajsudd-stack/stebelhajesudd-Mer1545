import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Tag,
  Percent,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { useApp } from '../store';
import { PriceChangeEntry, PriceRevisionStatus, Product } from '../types';
import { getCompanyInfo } from '../utils/companyInfo';
import { PrintLayout, PrintLayoutSheet, paginatePrintRows } from './PrintLayout';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { QUICK_ADD_QUERY } from './GlobalQuickAddButton';

/** Format strictly with 2 decimals and space thousands separator: "210,00 DH" */
function fmtDH2(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(safe)
    .replace(/\u202F|\u00A0/g, ' ');
  return `${formatted} DH`;
}

function fmtPct2(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(safe)
    .replace(/\u202F|\u00A0/g, ' ')} %`;
}

/** Resolve sale price from product fields, variants, promoPrice, or latest price history */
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
  if (latestRev && Number(latestRev.oldSale) > 0) return Number(latestRev.oldSale) || 0;
  return 0;
}

/** Resolve purchase price from product fields, variants, or latest price history */
function getEffectivePurchasePrice(p: Product, latestRev?: PriceChangeEntry): number {
  const direct = Number(p.purchasePrice) || 0;
  if (direct > 0) return direct;
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    const found = p.variants.find((v) => Number(v.purchasePrice) > 0);
    if (found) return Number(found.purchasePrice) || 0;
  }
  if (latestRev && Number(latestRev.newPurchase) > 0) return Number(latestRev.newPurchase) || 0;
  if (latestRev && Number(latestRev.oldPurchase) > 0) return Number(latestRev.oldPurchase) || 0;
  return 0;
}

function getNowParts(): { dateDisplay: string; dateIso: string; time: string; timestamp: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return {
    dateDisplay: `${d}/${m}/${y}`,
    dateIso: `${y}-${m}-${d}`,
    time: `${hh}:${mm}:${ss}`,
    timestamp: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
  };
}

function splitEntryDateTime(entry: PriceChangeEntry): { datePart: string; timePart: string } {
  const raw = (entry.date || '').trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/);
  if (m) {
    return {
      datePart: `${m[3]}/${m[2]}/${m[1]}`,
      timePart: entry.time || m[4] || '—',
    };
  }
  return { datePart: raw || '—', timePart: entry.time || '—' };
}

function getEntryStatus(entry: PriceChangeEntry): PriceRevisionStatus {
  if (entry.status === 'En attente' || entry.status === 'Annulé' || entry.status === 'Appliqué') {
    return entry.status;
  }
  return 'Appliqué';
}

function getNextRevisionNumber(history: PriceChangeEntry[]): string {
  const year = new Date().getFullYear();
  const maxSeq = history.reduce((max, h) => {
    const match = (h.revisionNumber || '').match(/(\d+)$/);
    const n = match ? Number(match[1]) : 0;
    return n > max ? n : max;
  }, history.length);
  return `RP-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

function getRevisionDisplayNum(entry: PriceChangeEntry, fallbackIndex: number): string {
  if (entry.revisionNumber && entry.revisionNumber.trim()) return entry.revisionNumber;
  const yearMatch = (entry.date || '').match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  return `RP-${year}-${String(Math.max(1, fallbackIndex)).padStart(4, '0')}`;
}

interface RevisionModalState {
  mode: 'add' | 'edit_product' | 'restore';
  productId: string;
  productName: string;
  purchasePrice: number;
  oldSale: number;
  newSaleInput: string;
  reason: string;
  employee: string;
  status: PriceRevisionStatus;
  sourceRevisionId?: string;
}

type PrintTargetState =
  | { kind: 'single'; entry: PriceChangeEntry; revNum: string }
  | { kind: 'register'; entries: PriceChangeEntry[] };

/* Exact Site Design Tokens from src/index.css:
   - Navy Blue: #1A3A7A (headings #0F2A4A)
   - Primary Orange: #FF7A00 (hover #E86E00, via .mx-btn-primary)
   - Canvas Gray: #F2F6FC (inherited naturally from body)
   - Card White: #FFFFFF (.mx-card)
   - Fine Border: #E2EAF4 / #D6E2F0 / #C7D6EA
   - Table Text: #1A1A1A (13px, regular, line-height 1.5)
   - Font: inherited site font (var(--font-sans))
*/
const ACTION_BTN_BASE =
  'inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-[10px] text-[12px] font-semibold leading-none whitespace-nowrap transition-colors cursor-pointer';

export const PriceReviewView: React.FC = () => {
  const {
    state,
    setState,
    canDo,
    logTaskActivity,
    currentUser,
    triggerBackup,
    showToast,
    focusTarget,
    clearFocusTarget,
  } = useApp();
  const canEditPrices = canDo('edit_prices');
  const canDeleteRevision = canDo('delete_records');
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const todayDisplay = useMemo(() => getNowParts().dateDisplay, []);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PriceRevisionStatus>('ALL');
  const [modalState, setModalState] = useState<RevisionModalState | null>(null);
  const [formError, setFormError] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<{ entry: PriceChangeEntry; revNum: string } | null>(null);
  const [printTarget, setPrintTarget] = useState<PrintTargetState | null>(null);

  const history = state.priceHistory || [];

  // Employee list suggestions from existing workers + current user
  const employeeOptions = useMemo(() => {
    const names = new Set<string>();
    if (currentUser?.name) names.add(currentUser.name);
    for (const w of state.workers || []) {
      if (w.name && w.name.trim()) names.add(w.name.trim());
    }
    return Array.from(names);
  }, [currentUser?.name, state.workers]);

  // Map latest revision per product for quick access & price fallback
  const latestRevisionByProduct = useMemo(() => {
    const map = new Map<string, PriceChangeEntry>();
    for (const h of history) {
      if (!map.has(h.productId)) map.set(h.productId, h);
    }
    return map;
  }, [history]);

  // 4 Executive KPI Cards
  const kpis = useMemo(() => {
    const revisedProductIds = new Set(history.map((h) => h.productId));
    const increases = history.filter((h) => h.newSale > h.oldSale && getEntryStatus(h) !== 'Annulé').length;
    const decreases = history.filter((h) => h.newSale < h.oldSale && getEntryStatus(h) !== 'Annulé').length;

    const margins: number[] = [];
    for (const p of state.products) {
      const latest = latestRevisionByProduct.get(p.id);
      const sale = getEffectiveSalePrice(p, latest);
      const buy = getEffectivePurchasePrice(p, latest);
      if (sale > 0 && buy > 0) {
        margins.push(((sale - buy) / sale) * 100);
      }
    }
    const avgMargin =
      margins.length > 0 ? margins.reduce((sum, m) => sum + m, 0) / margins.length : null;

    return {
      revisedCount: revisedProductIds.size,
      totalRevisions: history.length,
      increases,
      decreases,
      avgMargin,
    };
  }, [history, state.products, latestRevisionByProduct]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [state.products, search]);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((h, idx) => {
      const st = getEntryStatus(h);
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (!q) return true;
      const revNum = getRevisionDisplayNum(h, history.length - idx).toLowerCase();
      return (
        h.productName.toLowerCase().includes(q) ||
        (h.changedBy || '').toLowerCase().includes(q) ||
        (h.reason || '').toLowerCase().includes(q) ||
        revNum.includes(q)
      );
    });
  }, [history, search, statusFilter]);

  const openAddRevisionModal = () => {
    if (!canEditPrices) {
      showToast('Seul le Gérant (ou rôle autorisé) peut ajouter une révision de prix.', 'error');
      return;
    }
    const firstProduct = state.products[0];
    const latest = firstProduct ? latestRevisionByProduct.get(firstProduct.id) : undefined;
    const sale = firstProduct ? getEffectiveSalePrice(firstProduct, latest) : 0;
    const buy = firstProduct ? getEffectivePurchasePrice(firstProduct, latest) : 0;
    setFormError('');
    setModalState({
      mode: 'add',
      productId: firstProduct ? firstProduct.id : '',
      productName: firstProduct ? `${firstProduct.name} (${firstProduct.size})` : '',
      purchasePrice: buy,
      oldSale: sale,
      newSaleInput: sale > 0 ? sale.toFixed(2) : '',
      reason: '',
      employee: currentUser?.name || 'Owner',
      status: 'Appliqué',
    });
  };

  // Connect bottom-right orange "+" button on this page to the exact same add popup
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'price-review' || focusTarget.query !== QUICK_ADD_QUERY) return;
    clearFocusTarget();
    openAddRevisionModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget, clearFocusTarget]);

  const handleSelectProductInAddModal = (productId: string) => {
    if (!modalState) return;
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) {
      setModalState({
        ...modalState,
        productId: '',
        productName: '',
        purchasePrice: 0,
        oldSale: 0,
        newSaleInput: '',
      });
      return;
    }
    const latest = latestRevisionByProduct.get(prod.id);
    const sale = getEffectiveSalePrice(prod, latest);
    const buy = getEffectivePurchasePrice(prod, latest);
    setModalState({
      ...modalState,
      productId: prod.id,
      productName: `${prod.name} (${prod.size})`,
      purchasePrice: buy,
      oldSale: sale,
      newSaleInput: sale > 0 ? sale.toFixed(2) : '',
    });
    if (formError) setFormError('');
  };

  const openEditModalForProduct = (p: Product) => {
    if (!canEditPrices) {
      showToast('Seul le Gérant (ou rôle autorisé) peut modifier les prix.', 'error');
      return;
    }
    const latest = latestRevisionByProduct.get(p.id);
    const currentSale = getEffectiveSalePrice(p, latest);
    const currentBuy = getEffectivePurchasePrice(p, latest);
    setFormError('');
    setModalState({
      mode: 'edit_product',
      productId: p.id,
      productName: `${p.name} (${p.size})`,
      purchasePrice: currentBuy,
      oldSale: currentSale,
      newSaleInput: currentSale > 0 ? currentSale.toFixed(2) : '',
      reason: '',
      employee: currentUser?.name || 'Owner',
      status: 'Appliqué',
    });
  };

  const openRestoreModal = (entry: PriceChangeEntry) => {
    if (!canEditPrices) {
      showToast('Seul le Gérant (ou rôle autorisé) peut restaurer un prix.', 'error');
      return;
    }
    const prod = state.products.find((x) => x.id === entry.productId);
    const currentSale = prod ? getEffectiveSalePrice(prod, entry) : entry.newSale;
    const currentBuy = prod ? getEffectivePurchasePrice(prod, entry) : entry.newPurchase;
    setFormError('');
    setModalState({
      mode: 'restore',
      productId: entry.productId,
      productName: entry.productName,
      purchasePrice: currentBuy,
      oldSale: currentSale,
      newSaleInput: entry.oldSale.toFixed(2),
      reason: `Restauration du tarif précédent (${fmtDH2(entry.oldSale)})`,
      employee: currentUser?.name || 'Owner',
      status: 'Appliqué',
      sourceRevisionId: entry.id,
    });
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState) return;
    if (!canEditPrices) {
      showToast('Action non autorisée.', 'error');
      return;
    }

    if (!modalState.productId) {
      setFormError('Veuillez sélectionner un produit.');
      return;
    }

    const parsedNew = Number(String(modalState.newSaleInput).replace(',', '.'));
    if (String(modalState.newSaleInput).trim() === '' || !Number.isFinite(parsedNew) || parsedNew < 0) {
      setFormError('Veuillez saisir un nouveau prix valide (nombre positif ou zéro).');
      return;
    }

    const trimmedReason = modalState.reason.trim();
    if (!trimmedReason) {
      setFormError('Le motif de la révision est obligatoire pour enregistrer.');
      return;
    }

    const employeeName = modalState.employee.trim() || currentUser?.name || 'Owner';
    const roundedNew = Math.round(parsedNew * 100) / 100;
    const now = getNowParts();
    const revNumber = getNextRevisionNumber(history);

    const newEntry: PriceChangeEntry = {
      id: `pr-${Date.now()}`,
      revisionNumber: revNumber,
      date: now.timestamp,
      time: now.time,
      productId: modalState.productId,
      productName: modalState.productName,
      oldPurchase: modalState.purchasePrice,
      newPurchase: modalState.purchasePrice,
      oldSale: modalState.oldSale,
      newSale: roundedNew,
      changedBy: employeeName,
      syncedSite1: modalState.status === 'Appliqué',
      reason: trimmedReason,
      status: modalState.status,
    };

    triggerBackup('Cloud Auto', 'Avant modification');

    setState((prev) => ({
      ...prev,
      products:
        modalState.status === 'Appliqué'
          ? prev.products.map((p) => {
              if (p.id !== modalState.productId) return p;
              const updatedVariants = Array.isArray(p.variants)
                ? p.variants.map((v, vIdx) =>
                    v.size === p.size || (vIdx === 0 && p.variants!.length === 1)
                      ? { ...v, price: roundedNew }
                      : v
                  )
                : p.variants;
              return { ...p, salePrice: roundedNew, variants: updatedVariants };
            })
          : prev.products,
      priceHistory: [newEntry, ...prev.priceHistory],
      settings:
        modalState.status === 'Appliqué'
          ? { ...prev.settings, site1SyncedAt: now.timestamp }
          : prev.settings,
    }));

    logTaskActivity(
      modalState.mode === 'restore' ? 'Restauration Prix' : 'Révision Prix',
      `${employeeName} — ${revNumber} — ${modalState.productName} : ${fmtDH2(modalState.oldSale)} → ${fmtDH2(roundedNew)} (${modalState.status}) — Motif : ${trimmedReason}`
    );

    setModalState(null);
    setFormError('');
    showToast('Prix modifié avec succès', 'success');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (!canDeleteRevision && !canEditPrices) {
      showToast('Vous ne disposez pas des droits pour supprimer cette révision.', 'error');
      setDeleteTarget(null);
      return;
    }
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      priceHistory: prev.priceHistory.filter((h) => h.id !== deleteTarget.entry.id),
    }));
    logTaskActivity(
      'Suppression Révision Prix',
      `${currentUser?.name || 'Utilisateur'} a supprimé la révision ${deleteTarget.revNum} (${deleteTarget.entry.productName})`
    );
    setDeleteTarget(null);
    showToast('Révision supprimée', 'info');
  };

  const handlePrintProductFiche = (p: Product) => {
    const latest = latestRevisionByProduct.get(p.id);
    if (latest) {
      const idx = history.findIndex((x) => x.id === latest.id);
      setPrintTarget({
        kind: 'single',
        entry: latest,
        revNum: getRevisionDisplayNum(latest, idx >= 0 ? history.length - idx : 1),
      });
      return;
    }
    const sale = getEffectiveSalePrice(p, latest);
    const buy = getEffectivePurchasePrice(p, latest);
    const now = getNowParts();
    const syntheticEntry: PriceChangeEntry = {
      id: `preview-${p.id}`,
      revisionNumber: getNextRevisionNumber(history),
      date: now.timestamp,
      time: now.time,
      productId: p.id,
      productName: `${p.name} (${p.size})`,
      oldPurchase: buy,
      newPurchase: buy,
      oldSale: sale,
      newSale: sale,
      changedBy: currentUser?.name || 'Owner',
      syncedSite1: true,
      reason: 'Tarif actuel en vigueur (consultation officielle)',
      status: 'Appliqué',
    };
    setPrintTarget({
      kind: 'single',
      entry: syntheticEntry,
      revNum: syntheticEntry.revisionNumber || 'RP-INFO',
    });
  };

  /* Requested status badges:
     - [Appliqué]   : fond vert très clair + texte vert foncé
     - [En attente] : fond orange très clair + texte orange foncé
     - [Annulé]     : fond rouge très clair + texte rouge foncé
  */
  const renderStatusBadge = (status: PriceRevisionStatus) => {
    if (status === 'Appliqué') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Appliqué
        </span>
      );
    }
    if (status === 'En attente') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-800 border border-orange-200 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          En attente
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-800 border border-red-200 whitespace-nowrap">
        <XCircle className="w-3 h-3 shrink-0" />
        Annulé
      </span>
    );
  };

  const renderVariationBadge = (oldSale: number, newSale: number) => {
    const diff = newSale - oldSale;
    const pct = oldSale > 0 ? (diff / oldSale) * 100 : 0;
    if (diff > 0.001) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-800 border border-red-200 whitespace-nowrap tabular-nums">
          <ArrowUp className="w-3 h-3 shrink-0" />
          Augmentation {oldSale > 0 ? `(+${fmtPct2(pct)})` : ''}
        </span>
      );
    }
    if (diff < -0.001) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap tabular-nums">
          <ArrowDown className="w-3 h-3 shrink-0" />
          Baisse {oldSale > 0 ? `(${fmtPct2(pct)})` : ''}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F2F6FC] text-[#5A6B7A] border border-[#D6E2F0] whitespace-nowrap">
        Stable (0,00 %)
      </span>
    );
  };

  const liveModalDiff = useMemo(() => {
    if (!modalState) return null;
    if (String(modalState.newSaleInput).trim() === '') return null;
    const n = Number(String(modalState.newSaleInput).replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    return {
      newVal: n,
      diff: Math.round((n - modalState.oldSale) * 100) / 100,
    };
  }, [modalState]);

  const modalTitle =
    modalState?.mode === 'add'
      ? 'Nouvelle Révision de Prix'
      : modalState?.mode === 'restore'
        ? 'Restaurer un ancien prix'
        : 'Modifier le prix de vente';

  return (
    <div className="space-y-5 pb-12 text-[#1A1A1A]">
      {/* 1. Page Header (exact site .mx-card, navy #1A3A7A title 18px bold, orange .mx-btn-primary & .mx-btn-outline) */}
      <div className="mx-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1
            className="font-bold text-[#1A3A7A] dark:text-white leading-[1.4]"
            style={{ fontSize: '18px' }}
          >
            Révision des Prix
          </h1>
          <p className="text-[13px] font-normal text-[#5A6B7A] dark:text-slate-300 mt-0.5 leading-[1.5]">
            Gestion des prix de vente — STE BELHAJ SUD · Date du jour :{' '}
            <strong className="text-[#0F2A4A] dark:text-white tabular-nums">{todayDisplay}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openAddRevisionModal}
            className="mx-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[13px] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Nouvelle Révision</span>
          </button>
          <button
            type="button"
            disabled={history.length === 0}
            onClick={() => setPrintTarget({ kind: 'register', entries: filteredHistory })}
            className="mx-btn-outline inline-flex items-center gap-1.5 px-4 py-2 text-[13px] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Imprimer le registre</span>
          </button>
        </div>
      </div>

      {/* 2. Top 4 KPI Cards (exact site .mx-card style: white bg, soft shadow, orange icon on right) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="mx-label">Produits révisés</div>
            <div className="mx-kpi-number mt-0.5">{kpis.revisedCount}</div>
            <div className="text-[12px] text-[#5A6B7A] tabular-nums mt-0.5">
              {kpis.totalRevisions} révision{kpis.totalRevisions > 1 ? 's' : ''} au total
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="mx-label">Augmentations</div>
            <div className="mx-kpi-number mt-0.5">{kpis.increases}</div>
            <div className="text-[12px] text-[#5A6B7A] inline-flex items-center gap-1 mt-0.5">
              <ArrowUp className="w-3 h-3 text-[#FF7A00]" /> Hausses tarifaires
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="mx-label">Baisses</div>
            <div className="mx-kpi-number mt-0.5">{kpis.decreases}</div>
            <div className="text-[12px] text-[#5A6B7A] inline-flex items-center gap-1 mt-0.5">
              <ArrowDown className="w-3 h-3 text-[#FF7A00]" /> Réductions tarifaires
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <TrendingDown className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="mx-label">Marge moyenne</div>
            <div className="mx-kpi-number mt-0.5">
              {kpis.avgMargin !== null ? fmtPct2(kpis.avgMargin) : '—'}
            </div>
            <div className="text-[12px] text-[#5A6B7A] mt-0.5">Sur produits chiffrés</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
            <Percent className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Search & Rounded-Pill Filter Bar (exact same style as Documents & other pages) */}
      <div className="mx-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5A6B7A] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un produit, N° révision, employé ou motif..."
            className="mx-input w-full ps-9 pe-3 py-2 text-[13px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'Appliqué', 'En attente', 'Annulé'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'mx-btn-primary'
                  : 'bg-[#F2F6FC] text-[#0F2A4A] hover:bg-[#E2EBF8]'
              }`}
            >
              {st === 'ALL' ? 'Tous les statuts' : st}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Table 1 — Tarifs en vigueur (IDENTICAL style to Table 2) */}
      <div className="mx-card overflow-hidden min-w-0">
        <div className="px-5 py-3.5 bg-white dark:bg-[#163063] border-b border-[#E2EAF4] flex flex-wrap items-center justify-between gap-2">
          <h2
            className="font-bold text-[#1A3A7A] dark:text-white leading-[1.4]"
            style={{ fontSize: '18px' }}
          >
            Tarifs en vigueur — Catalogue Produits
          </h2>
          <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A] tabular-nums">
            {filteredProducts.length} produit{filteredProducts.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
            <thead>
              <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-start font-bold whitespace-nowrap"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Produit
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-end font-bold whitespace-nowrap w-[130px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Prix d&apos;achat
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-end font-bold whitespace-nowrap w-[140px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Prix vente actuel
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-end font-bold whitespace-nowrap w-[100px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Marge
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-center font-bold whitespace-nowrap w-[165px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Dernière variation
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-center font-bold whitespace-nowrap w-[115px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Statut
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-center font-bold whitespace-nowrap w-[270px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="border-b border-[#E2EAF4] px-4 py-8 text-center text-[#5A6B7A] bg-white"
                  >
                    Aucun produit ne correspond à la recherche.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p, idx) => {
                  const lastRev = latestRevisionByProduct.get(p.id);
                  const buy = getEffectivePurchasePrice(p, lastRev);
                  const sale = getEffectiveSalePrice(p, lastRev);
                  const marginPct = sale > 0 && buy > 0 ? ((sale - buy) / sale) * 100 : null;
                  const lastStatus: PriceRevisionStatus = lastRev ? getEntryStatus(lastRev) : 'Appliqué';
                  const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC';

                  return (
                    <tr key={p.id} style={{ backgroundColor: rowBg }}>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-[13px] font-normal text-[#1A1A1A] leading-[1.5]">
                        <div className="font-semibold text-[#0F2A4A]">{p.name}</div>
                        <div className="text-[12px] text-[#5A6B7A]">
                          {p.category} · {p.size}
                        </div>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap font-bold text-[#1A1A1A]" style={{ fontSize: '13px' }}>
                        {buy > 0 ? fmtDH2(buy) : '—'}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap font-bold text-[#1A3A7A]" style={{ fontSize: '13px' }}>
                        {sale > 0 ? fmtDH2(sale) : '—'}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap font-bold text-[#1A1A1A]" style={{ fontSize: '13px' }}>
                        {marginPct !== null ? fmtPct2(marginPct) : '—'}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        {lastRev ? renderVariationBadge(lastRev.oldSale, lastRev.newSale) : (
                          <span className="text-[12px] text-[#5A6B7A]">Tarif initial</span>
                        )}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        {renderStatusBadge(lastStatus)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModalForProduct(p)}
                            className={`${ACTION_BTN_BASE} border border-[#C7D6EA] bg-white hover:bg-[#1A3A7A] text-[#1A3A7A] hover:text-white`}
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                            <span>Modifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintProductFiche(p)}
                            className={`${ACTION_BTN_BASE} border border-[#FF7A00]/40 bg-[#FFF4E8] hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white`}
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            <span>Imprimer</span>
                          </button>
                          {lastRev && lastRev.oldSale !== sale && (
                            <button
                              type="button"
                              onClick={() => openRestoreModal(lastRev)}
                              className={`${ACTION_BTN_BASE} border border-[#D6E2F0] bg-[#F2F6FC] hover:bg-[#E2EAF4] text-[#0F2A4A]`}
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                              <span>Restaurer</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Table 2 — Historique officiel (EXACT SAME style as Table 1) */}
      <div className="mx-card overflow-hidden min-w-0">
        <div className="px-5 py-3.5 bg-white dark:bg-[#163063] border-b border-[#E2EAF4] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              className="font-bold text-[#1A3A7A] dark:text-white leading-[1.4]"
              style={{ fontSize: '18px' }}
            >
              Historique officiel des révisions
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[#1A3A7A] text-[12px] font-semibold whitespace-nowrap">
              <Lock className="w-3 h-3 shrink-0" />
              Trace officielle non modifiable
            </span>
          </div>
          <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[12px] font-semibold text-[#1A3A7A] tabular-nums">
            {filteredHistory.length} entrée{filteredHistory.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px] leading-[1.5] text-[#1A1A1A]">
            <thead>
              <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-start font-bold whitespace-nowrap w-[115px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  N° Révision
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-start font-bold whitespace-nowrap w-[110px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Date &amp; Heure
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-start font-bold whitespace-nowrap"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Produit
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-end font-bold whitespace-nowrap w-[115px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Ancien prix
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-end font-bold whitespace-nowrap w-[115px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Nouveau prix
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-center font-bold whitespace-nowrap w-[160px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Variation
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-start font-bold whitespace-nowrap w-[130px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Employé
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-start font-bold whitespace-nowrap w-[180px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Motif
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-center font-bold whitespace-nowrap w-[110px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Statut
                </th>
                <th
                  className="border-b border-[#1A3A7A] px-3 py-3 text-center font-bold whitespace-nowrap w-[280px]"
                  style={{ color: '#FFFFFF', fontSize: '13px' }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="border-b border-[#E2EAF4] px-4 py-8 text-center text-[#5A6B7A] bg-white"
                  >
                    Aucune révision enregistrée pour ce filtre.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((h, idx) => {
                  const fullIdx = history.findIndex((x) => x.id === h.id);
                  const revNum = getRevisionDisplayNum(h, fullIdx >= 0 ? history.length - fullIdx : idx + 1);
                  const { datePart, timePart } = splitEntryDateTime(h);
                  const st = getEntryStatus(h);
                  const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F2F6FC';

                  return (
                    <tr key={h.id} style={{ backgroundColor: rowBg }}>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 font-semibold text-[#1A3A7A] tabular-nums whitespace-nowrap" style={{ fontSize: '13px' }}>
                        {revNum}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 tabular-nums whitespace-nowrap text-[#1A1A1A]" style={{ fontSize: '13px' }}>
                        <div className="font-normal">{datePart}</div>
                        <div className="text-[11px] text-[#5A6B7A]">{timePart}</div>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 font-normal text-[#1A1A1A]" style={{ fontSize: '13px' }}>
                        {h.productName}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap font-bold text-[#1A1A1A]" style={{ fontSize: '13px' }}>
                        {fmtDH2(h.oldSale)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-end tabular-nums whitespace-nowrap font-bold text-[#1A3A7A]" style={{ fontSize: '13px' }}>
                        {fmtDH2(h.newSale)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        {renderVariationBadge(h.oldSale, h.newSale)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 whitespace-nowrap font-normal text-[#1A1A1A]" style={{ fontSize: '13px' }}>
                        {h.changedBy}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 font-normal text-[#1A1A1A] max-w-[180px]" style={{ fontSize: '13px' }}>
                        <span className="line-clamp-2 break-words">
                          {h.reason || 'Révision tarifaire enregistrée'}
                        </span>
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        {renderStatusBadge(st)}
                      </td>
                      <td className="border-b border-[#E2EAF4] px-3 py-2.5 text-center">
                        <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ kind: 'single', entry: h, revNum })}
                            className={`${ACTION_BTN_BASE} border border-[#FF7A00]/40 bg-[#FFF4E8] hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white`}
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            <span>Imprimer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRestoreModal(h)}
                            className={`${ACTION_BTN_BASE} border border-[#D6E2F0] bg-[#F2F6FC] hover:bg-[#E2EAF4] text-[#0F2A4A]`}
                          >
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                            <span>Restaurer</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ entry: h, revNum })}
                            className={`${ACTION_BTN_BASE} border border-red-200 bg-red-50 hover:bg-red-100 text-red-700`}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Supprimer</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Unified Add / Edit / Restore Revision Popup (opened by BOTH [+ Nouvelle Révision] and bottom-right orange "+") */}
      {modalState && (
        <ModalPortal
          onClose={() => setModalState(null)}
          zIndexClass="z-[130]"
          ariaLabel={modalTitle}
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onSubmit={handleConfirmSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[20px] bg-white border border-[#E2EAF4] shadow-2xl overflow-hidden text-[13px] text-[#1A1A1A]"
          >
            <div className="px-5 py-4 bg-[#1A3A7A] flex items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <h3 className="font-bold leading-tight text-white" style={{ fontSize: '16px' }}>
                  {modalTitle}
                </h3>
                {modalState.mode !== 'add' && (
                  <div className="text-[12px] text-white/85 mt-0.5 truncate">
                    {modalState.productName}
                  </div>
                )}
              </div>
              <ModalCloseButton onClick={() => setModalState(null)} label="Fermer" />
            </div>

            <div className="p-5 space-y-4">
              {modalState.mode === 'add' && (
                <div className="space-y-1">
                  <label className="font-semibold text-[#0F2A4A] block">
                    Choisir Produit <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={modalState.productId}
                    onChange={(e) => handleSelectProductInAddModal(e.target.value)}
                    className="mx-input w-full px-3 py-2 font-semibold text-[#1A1A1A]"
                    required
                  >
                    {state.products.length === 0 ? (
                      <option value="">Aucun produit disponible</option>
                    ) : (
                      state.products.map((p) => {
                        const latest = latestRevisionByProduct.get(p.id);
                        const price = getEffectiveSalePrice(p, latest);
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.size}) — {price > 0 ? fmtDH2(price) : 'Non défini'}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
              )}

              {/* Automatic Old Price display */}
              <div className="grid grid-cols-2 gap-3 tabular-nums">
                <div className="rounded-[14px] border border-[#E2EAF4] bg-[#F2F6FC] px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-[#5A6B7A]">Prix d&apos;achat</div>
                  <div className="text-[14px] font-bold text-[#1A1A1A] mt-0.5">
                    {modalState.purchasePrice > 0 ? fmtDH2(modalState.purchasePrice) : '—'}
                  </div>
                </div>
                <div className="rounded-[14px] border border-[#C7D6EA] bg-[#F2F6FC] px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-[#1A3A7A]">Ancien Prix (automatique)</div>
                  <div className="text-[14px] font-bold text-[#1A3A7A] mt-0.5">
                    {fmtDH2(modalState.oldSale)}
                  </div>
                </div>
              </div>

              {/* New Price + Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-[#0F2A4A] block">
                    Nouveau Prix (DH) <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={modalState.newSaleInput}
                    onChange={(e) => {
                      setModalState({ ...modalState, newSaleInput: e.target.value });
                      if (formError) setFormError('');
                    }}
                    placeholder="0,00"
                    className="mx-input w-full px-3 py-2 text-end font-bold tabular-nums text-[14px]"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-[#0F2A4A] block">Statut</label>
                  <select
                    value={modalState.status}
                    onChange={(e) =>
                      setModalState({
                        ...modalState,
                        status: e.target.value as PriceRevisionStatus,
                      })
                    }
                    className="mx-input w-full px-3 py-2 font-semibold"
                  >
                    <option value="Appliqué">Appliqué</option>
                    <option value="En attente">En attente</option>
                    <option value="Annulé">Annulé</option>
                  </select>
                </div>
              </div>

              {/* Employee */}
              <div className="space-y-1">
                <label className="font-semibold text-[#0F2A4A] block">Employé</label>
                <input
                  type="text"
                  list="price-revision-employees"
                  value={modalState.employee}
                  onChange={(e) => setModalState({ ...modalState, employee: e.target.value })}
                  placeholder="Nom de l'employé"
                  className="mx-input w-full px-3 py-2 font-medium"
                />
                <datalist id="price-revision-employees">
                  {employeeOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {liveModalDiff && (
                <div className="rounded-[14px] border border-[#E2EAF4] bg-[#F2F6FC] px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#5A6B7A]">Variation calculée :</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums text-[#0F2A4A]">
                      {liveModalDiff.diff >= 0 ? '+' : ''}
                      {fmtDH2(liveModalDiff.diff)}
                    </span>
                    {renderVariationBadge(modalState.oldSale, liveModalDiff.newVal)}
                  </div>
                </div>
              )}

              {/* Mandatory Motif */}
              <div className="space-y-1">
                <label className="font-semibold text-[#0F2A4A] block">
                  Motif <span className="text-red-600">* (obligatoire)</span>
                </label>
                <textarea
                  rows={3}
                  value={modalState.reason}
                  onChange={(e) => {
                    setModalState({ ...modalState, reason: e.target.value });
                    if (formError) setFormError('');
                  }}
                  placeholder="Ex. Hausse tarifaire fournisseur, alignement marché, remise exceptionnelle..."
                  className={`mx-input w-full px-3 py-2 resize-none ${
                    formError && !modalState.reason.trim()
                      ? 'border-red-500 ring-1 ring-red-400'
                      : ''
                  }`}
                />
                <p className="text-[11px] text-[#5A6B7A]">
                  Enregistrée dans l&apos;historique officiel non modifiable avec le nom, la date et l&apos;heure exactes.
                </p>
              </div>

              {formError && (
                <div className="rounded-[12px] border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-semibold">
                  {formError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2EAF4] bg-[#F2F6FC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="mx-btn-outline px-4 py-2 text-[13px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!modalState.reason.trim() || !modalState.productId}
                className="mx-btn-primary px-5 py-2 text-[13px] cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* 7. Professional Delete Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Supprimer cette révision de prix"
        message="Êtes-vous sûr de vouloir supprimer cette révision ? Cette action est irréversible."
        confirmLabel="Supprimer définitivement"
        cancelLabel="Annuler"
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* 8. Official Corporate PrintLayout (exact Documents model) */}
      {printTarget && (() => {
        if (printTarget.kind === 'single') {
          const { entry, revNum } = printTarget;
          const { datePart, timePart } = splitEntryDateTime(entry);
          const diff = entry.newSale - entry.oldSale;
          const pct = entry.oldSale > 0 ? (diff / entry.oldSale) * 100 : 0;
          const st = getEntryStatus(entry);

          return (
            <PrintLayout
              isOpen={true}
              onClose={() => setPrintTarget(null)}
              title={`Fiche de Révision de Prix N° ${revNum}`}
              pageCountLabel="1 page A4"
              printButtonLabel="Imprimer / PDF"
            >
              <PrintLayoutSheet
                company={company}
                pageNumber={1}
                totalPages={1}
                headerLeft={`Fiche de Révision N° : ${revNum}`}
                headerCenter={`Agadir, Le : ${datePart}`}
                title={`Fiche de Révision de Prix N° ${revNum}`}
                subtitle={`STE BELHAJ SUD · Enregistrée le ${datePart} à ${timePart} · Employé : ${entry.changedBy}`}
                showSignatures={false}
              >
                <div className="space-y-4 mt-2" style={{ color: '#000000' }}>
                  <div className="grid grid-cols-2 gap-3 text-[11px] leading-[1.3]">
                    <div className="rounded border border-[#94A3B8] px-3 py-2 space-y-1">
                      <div><strong>Référence :</strong> {revNum}</div>
                      <div><strong>Date &amp; Heure :</strong> {datePart} à {timePart}</div>
                      <div><strong>Statut :</strong> {st}</div>
                    </div>
                    <div className="rounded border border-[#94A3B8] px-3 py-2 space-y-1">
                      <div><strong>Saisie par :</strong> {entry.changedBy}</div>
                      <div><strong>Produit :</strong> {entry.productName}</div>
                      <div><strong>Synchronisation :</strong> {entry.syncedSite1 ? 'Synchronisé' : 'En attente'}</div>
                    </div>
                  </div>

                  <table className="w-full border-collapse text-[10.5px] leading-[1.25]" style={{ color: '#000000' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                        <th className="border border-[#1A3A7A] px-2.5 py-2 text-start font-bold" style={{ color: '#FFFFFF' }}>Désignation</th>
                        <th className="border border-[#1A3A7A] px-2.5 py-2 text-end font-bold w-28" style={{ color: '#FFFFFF' }}>Prix Achat</th>
                        <th className="border border-[#1A3A7A] px-2.5 py-2 text-end font-bold w-28" style={{ color: '#FFFFFF' }}>Ancien Prix</th>
                        <th className="border border-[#1A3A7A] px-2.5 py-2 text-end font-bold w-28" style={{ color: '#FFFFFF' }}>Nouveau Prix</th>
                        <th className="border border-[#1A3A7A] px-2.5 py-2 text-end font-bold w-28" style={{ color: '#FFFFFF' }}>Écart</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="break-inside-avoid" style={{ backgroundColor: '#FFFFFF' }}>
                        <td className="border border-[#94A3B8] px-2.5 py-2.5 font-bold">
                          {entry.productName}
                        </td>
                        <td className="border border-[#94A3B8] px-2.5 py-2.5 text-end tabular-nums whitespace-nowrap">
                          {fmtDH2(entry.oldPurchase)}
                        </td>
                        <td className="border border-[#94A3B8] px-2.5 py-2.5 text-end tabular-nums whitespace-nowrap">
                          {fmtDH2(entry.oldSale)}
                        </td>
                        <td className="border border-[#94A3B8] px-2.5 py-2.5 text-end tabular-nums font-bold whitespace-nowrap">
                          {fmtDH2(entry.newSale)}
                        </td>
                        <td className="border border-[#94A3B8] px-2.5 py-2.5 text-end tabular-nums font-bold whitespace-nowrap">
                          {diff >= 0 ? '+' : ''}{fmtDH2(diff)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="grid grid-cols-12 gap-3">
                    <div className="col-span-7 rounded border border-[#94A3B8] px-3 py-2 text-[10.5px] leading-[1.35]">
                      <div className="font-bold underline underline-offset-2 mb-1">
                        Motif officiel de la révision :
                      </div>
                      <div>{entry.reason || 'Révision tarifaire enregistrée.'}</div>
                    </div>
                    <div className="col-span-5 rounded border border-[#1A3A7A] px-3 py-2 text-[10.5px] space-y-1 tabular-nums">
                      <div className="flex justify-between">
                        <span>Ancien Total :</span>
                        <span className="font-bold">{fmtDH2(entry.oldSale)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Nouveau Total :</span>
                        <span className="font-bold">{fmtDH2(entry.newSale)}</span>
                      </div>
                      <div className="flex justify-between border-t border-[#CBD5E1] pt-1 font-bold">
                        <span>Variation :</span>
                        <span>
                          {diff > 0 ? '↑ ' : diff < 0 ? '↓ ' : ''}
                          {diff >= 0 ? '+' : ''}{fmtDH2(diff)} ({entry.oldSale > 0 ? `${pct >= 0 ? '+' : ''}${fmtPct2(pct)}` : '0,00 %'})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="print-signatures mt-6 grid grid-cols-2 gap-6 pt-3 border-t border-dashed border-[#94A3B8]"
                    style={{ background: 'transparent' }}
                  >
                    <div
                      className="signature-box rounded border border-[#94A3B8] px-3 py-2.5 text-[10.5px] space-y-2.5"
                      style={{ background: 'transparent' }}
                    >
                      <div className="font-bold text-center border-b border-[#CBD5E1] pb-1">
                        Approuvé par
                      </div>
                      <div>Nom : ___________________________</div>
                      <div>Signature : ______________________</div>
                      <div>Date : ____ / ____ / ________</div>
                    </div>
                    <div
                      className="signature-box rounded border border-[#94A3B8] px-3 py-2.5 text-[10.5px] flex flex-col justify-between"
                      style={{ background: 'transparent', minHeight: '104px' }}
                    >
                      <div className="font-bold text-center border-b border-[#CBD5E1] pb-1">
                        Cachet Officiel — {company.name || 'STE BELHAJ SUD'}
                      </div>
                      <div className="text-center text-[9.5px] text-[#475569] pt-8">
                        Cachet &amp; Visa de la Direction
                      </div>
                    </div>
                  </div>
                </div>
              </PrintLayoutSheet>
            </PrintLayout>
          );
        }

        const regEntries = printTarget.entries;
        const totalOld = regEntries.reduce((s, x) => s + x.oldSale, 0);
        const totalNew = regEntries.reduce((s, x) => s + x.newSale, 0);
        const totalDiff = totalNew - totalOld;
        const regPages = paginatePrintRows(regEntries, {
          firstPageBudget: 500,
          contPageBudget: 580,
          signaturesHeight: 135,
          estimateRowHeight: (h) =>
            14 + Math.max(1, Math.ceil((h.productName || '').length / 28), Math.ceil((h.reason || '').length / 26)) * 12,
        });
        const totalPages = regPages.length;

        return (
          <PrintLayout
            isOpen={true}
            onClose={() => setPrintTarget(null)}
            title="Registre des Révisions de Prix"
            pageCountLabel={`${regEntries.length} révision${regEntries.length > 1 ? 's' : ''} · ${totalPages} page${totalPages > 1 ? 's' : ''} A4`}
            printButtonLabel="Imprimer / PDF"
          >
            {regPages.map((pg, pageIdx) => (
              <PrintLayoutSheet
                key={`reg-page-${pageIdx + 1}`}
                company={company}
                pageNumber={pageIdx + 1}
                totalPages={totalPages}
                headerLeft={`Registre des Révisions (${regEntries.length})`}
                headerCenter={`Agadir, Le : ${todayDisplay}`}
                title={pageIdx === 0 ? 'Registre Officiel des Révisions de Prix' : undefined}
                subtitle={
                  pageIdx === 0
                    ? `STE BELHAJ SUD · Gestion des prix de vente · Edité le ${todayDisplay}`
                    : undefined
                }
                showSignatures={false}
              >
                <div className="space-y-3" style={{ color: '#000000' }}>
                  {pg.rows.length > 0 && (
                    <table className="w-full border-collapse text-[9px] leading-[1.2]" style={{ color: '#000000' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#1A3A7A', color: '#FFFFFF' }}>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-start font-bold" style={{ color: '#FFFFFF' }}>N°</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-start font-bold" style={{ color: '#FFFFFF' }}>Date</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-start font-bold" style={{ color: '#FFFFFF' }}>Produit</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-end font-bold" style={{ color: '#FFFFFF' }}>Ancien</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-end font-bold" style={{ color: '#FFFFFF' }}>Nouveau</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-start font-bold" style={{ color: '#FFFFFF' }}>Employé</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-start font-bold" style={{ color: '#FFFFFF' }}>Motif</th>
                          <th className="border border-[#1A3A7A] px-1.5 py-[4px] text-center font-bold" style={{ color: '#FFFFFF' }}>Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pg.rows.map((h, rIdx) => {
                          const fullIdx = history.findIndex((x) => x.id === h.id);
                          const revNum = getRevisionDisplayNum(h, fullIdx >= 0 ? history.length - fullIdx : rIdx + 1);
                          const { datePart } = splitEntryDateTime(h);
                          return (
                            <tr
                              key={h.id}
                              className="break-inside-avoid"
                              style={{ backgroundColor: rIdx % 2 === 0 ? '#FFFFFF' : '#F2F6FC' }}
                            >
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] font-bold tabular-nums whitespace-nowrap">{revNum}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] tabular-nums whitespace-nowrap">{datePart}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] font-semibold">{h.productName}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-end tabular-nums whitespace-nowrap">{fmtDH2(h.oldSale)}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-end tabular-nums font-bold whitespace-nowrap">{fmtDH2(h.newSale)}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] whitespace-nowrap">{h.changedBy}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px]">{h.reason || '—'}</td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-center font-bold whitespace-nowrap">{getEntryStatus(h)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}

                  {pg.showSignatures && (
                    <>
                      <div className="rounded border border-[#1A3A7A] px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-[10px] tabular-nums font-bold">
                        <span>Total Ancien : {fmtDH2(totalOld)}</span>
                        <span>Total Nouveau : {fmtDH2(totalNew)}</span>
                        <span>Écart net : {totalDiff >= 0 ? '+' : ''}{fmtDH2(totalDiff)}</span>
                      </div>

                      <div
                        className="print-signatures mt-4 grid grid-cols-2 gap-6 pt-2 border-t border-dashed border-[#94A3B8]"
                        style={{ background: 'transparent' }}
                      >
                        <div
                          className="signature-box rounded border border-[#94A3B8] px-3 py-2 text-[10px] space-y-1.5"
                          style={{ background: 'transparent' }}
                        >
                          <div className="font-bold text-center border-b border-[#CBD5E1] pb-1">
                            Approuvé par
                          </div>
                          <div>Nom : ___________________________</div>
                          <div>Signature : ______________________</div>
                          <div>Date : ____ / ____ / ________</div>
                        </div>
                        <div
                          className="signature-box rounded border border-[#94A3B8] px-3 py-2 text-[10px] flex flex-col justify-between"
                          style={{ background: 'transparent', minHeight: '92px' }}
                        >
                          <div className="font-bold text-center border-b border-[#CBD5E1] pb-1">
                            Cachet Officiel — {company.name || 'STE BELHAJ SUD'}
                          </div>
                          <div className="text-center text-[9.5px] text-[#475569] pt-6">
                            Cachet &amp; Visa de la Direction
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </PrintLayoutSheet>
            ))}
          </PrintLayout>
        );
      })()}
    </div>
  );
};
