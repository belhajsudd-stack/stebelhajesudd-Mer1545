import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  ChevronRight,
  Layers,
  Package,
  Search,
  Wallet,
} from 'lucide-react';
import { Product } from '../types';
import { ProductImage, formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { buildStockTotalsBreakdown } from '../utils/variantStock';

export type StockDetailMode = 'stock' | 'products' | 'value' | 'alerts';

interface StockDetailModalProps {
  open: boolean;
  initialMode: StockDetailMode;
  products: Product[];
  lowThreshold: number;
  isOwner: boolean;
  onClose: () => void;
  onQuickStockAction?: (product: Product, size: string, type: 'IN' | 'OUT') => void;
  onOpenProduct?: (product: Product) => void;
}

export const StockDetailModal: React.FC<StockDetailModalProps> = ({
  open,
  initialMode,
  products,
  lowThreshold,
  isOwner,
  onClose,
  onQuickStockAction,
  onOpenProduct,
}) => {
  const [mode, setMode] = useState<StockDetailMode>(initialMode);
  const [search, setSearch] = useState('');
  const [hideZero, setHideZero] = useState(false);

  // Sync mode whenever opened with a new card click
  React.useEffect(() => {
    if (open) {
      setMode(initialMode === 'value' && !isOwner ? 'stock' : initialMode);
      setSearch('');
      setHideZero(false);
    }
  }, [open, initialMode, isOwner]);

  const breakdown = useMemo(
    () => buildStockTotalsBreakdown(products, lowThreshold),
    [products, lowThreshold]
  );

  if (!open) return null;

  const q = search.trim().toLowerCase();

  const filteredGroups = breakdown.groups
    .filter((g) => {
      if (mode === 'alerts' && !g.isLow) return false;
      if (hideZero && mode === 'stock' && g.totalStock === 0) return false;
      if (!q) return true;
      return (
        g.product.name.toLowerCase().includes(q) ||
        g.product.sku.toLowerCase().includes(q) ||
        g.product.category.toLowerCase().includes(q) ||
        g.variants.some((v) => v.size.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (mode === 'value') return b.totalValue - a.totalValue || b.totalStock - a.totalStock;
      if (mode === 'alerts') return a.totalStock - b.totalStock;
      return b.totalStock - a.totalStock;
    });

  const headerMeta: Record<
    StockDetailMode,
    { title: string; subtitle: string; icon: React.ReactNode; accent: string }
  > = {
    stock: {
      title: `Détail du Stock Total (${breakdown.totalUnits} unité${breakdown.totalUnits > 1 ? 's' : ''})`,
      subtitle: `TOTAL : ${breakdown.totalUnits} pièce${breakdown.totalUnits > 1 ? 's' : ''} = ${breakdown.sizeFormula}`,
      icon: <Layers className="w-5 h-5 text-[#FF7A00]" />,
      accent: 'bg-[#FF7A00]/12',
    },
    products: {
      title: `Produits Total (${breakdown.totalProducts})`,
      subtitle: `${breakdown.totalVariants} variante${breakdown.totalVariants > 1 ? 's' : ''} / taille${breakdown.totalVariants > 1 ? 's' : ''} au catalogue`,
      icon: <Package className="w-5 h-5 text-[#0F2A4A] dark:text-white" />,
      accent: 'bg-[#0F2A4A]/10 dark:bg-white/10',
    },
    value: {
      title: `Valeur Stock (${formatMAD(breakdown.totalValue)})`,
      subtitle: 'Détail calculé par variante : Quantité × Prix d’achat',
      icon: <Wallet className="w-5 h-5 text-emerald-600" />,
      accent: 'bg-emerald-50 dark:bg-emerald-500/15',
    },
    alerts: {
      title: `Alertes Stock Faible (${breakdown.lowStockCount})`,
      subtitle: `${breakdown.outOfStockCount} en rupture · Seuil d’alerte : < ${lowThreshold} unités`,
      icon: <AlertTriangle className="w-5 h-5 text-red-600" />,
      accent: 'bg-red-50 dark:bg-red-500/15',
    },
  };

  const currentMeta = headerMeta[mode];

  const tabs: Array<{ key: StockDetailMode; label: string; count: string }> = [
    { key: 'stock', label: 'Stock Total', count: `${breakdown.totalUnits}` },
    { key: 'products', label: 'Produits', count: `${breakdown.totalProducts}` },
    ...(isOwner
      ? [{ key: 'value' as const, label: 'Valeur', count: formatMAD(breakdown.totalValue) }]
      : []),
    { key: 'alerts', label: 'Alertes', count: `${breakdown.lowStockCount}` },
  ];

  return (
    <ModalPortal
      onClose={onClose}
      ariaLabel={currentMeta.title}
      overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#163063] w-full sm:max-w-3xl rounded-t-[24px] sm:rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden"
      >
        {/* Sticky Header with 40x40px X button */}
        <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-[12px] ${currentMeta.accent} flex items-center justify-center shrink-0`}
              >
                {currentMeta.icon}
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#0F2A4A] dark:text-white leading-snug break-words">
                  {currentMeta.title}
                </h2>
                <p className="text-[11px] sm:text-xs font-medium text-[#64748B] dark:text-slate-300 break-words">
                  {currentMeta.subtitle}
                </p>
              </div>
            </div>
            <ModalCloseButton onClick={onClose} />
          </div>

          {/* Quick Tab Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {tabs.map((tab) => {
              const active = mode === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMode(tab.key)}
                  className={`px-3 py-1.5 rounded-[10px] text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                    active
                      ? tab.key === 'alerts'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#0F2A4A] text-white'
                      : 'bg-[#F2F4F7] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 hover:bg-[#E2E8F0]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white dark:bg-[#0F2349] text-[#0F2A4A] dark:text-white'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Exact Formula Summary Box */}
          <div className="rounded-[16px] bg-[#0F2A4A] text-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-white/75">
                Décomposition exacte
              </div>
              {breakdown.bySizeSummary.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {breakdown.bySizeSummary.map((s) => (
                    <span
                      key={s.size}
                      className="px-2.5 py-0.5 rounded-full bg-[#FF7A00] text-white text-[11px] font-bold tabular-nums"
                    >
                      {s.qty} × {s.size}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="text-sm sm:text-base font-bold tabular-nums leading-relaxed break-words">
              TOTAL : {breakdown.totalUnits} pièce{breakdown.totalUnits > 1 ? 's' : ''} ={' '}
              <span className="text-[#FF9D42]">{breakdown.sizeFormula}</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/15 text-xs">
              <div className="rounded-[10px] bg-white/10 px-3 py-2">
                <div className="text-[10px] text-white/70">Cartons pleins</div>
                <div className="font-bold tabular-nums text-sm">{breakdown.totalCartons}</div>
              </div>
              <div className="rounded-[10px] bg-white/10 px-3 py-2">
                <div className="text-[10px] text-white/70">Pièces seules</div>
                <div className="font-bold tabular-nums text-sm">{breakdown.totalLoosePieces}</div>
              </div>
              <div className="rounded-[10px] bg-white/10 px-3 py-2">
                <div className="text-[10px] text-white/70">Barils / Fûts</div>
                <div className="font-bold tabular-nums text-sm">{breakdown.totalBarrels}</div>
              </div>
              {isOwner ? (
                <div className="rounded-[10px] bg-white/10 px-3 py-2">
                  <div className="text-[10px] text-white/70">Valeur totale</div>
                  <div className="font-bold tabular-nums text-sm text-[#FF9D42] break-words">
                    {formatMAD(breakdown.totalValue)}
                  </div>
                </div>
              ) : (
                <div className="rounded-[10px] bg-white/10 px-3 py-2">
                  <div className="text-[10px] text-white/70">Produits alertes</div>
                  <div className="font-bold tabular-nums text-sm text-red-300">
                    {breakdown.lowStockCount}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Search + Filter toggle */}
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#94A3B8] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer par produit, taille (1L, 5L, 200L)..."
                className="mx-input w-full ps-9 pe-3 py-2 text-xs sm:text-sm rounded-[12px]"
              />
            </div>
            {mode === 'stock' && (
              <button
                type="button"
                onClick={() => setHideZero((v) => !v)}
                className={`px-3 py-2 rounded-[10px] text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                  hideZero
                    ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                    : 'bg-[#F8FAFC] dark:bg-white/10 border-[#D5DCE6] dark:border-white/20 text-[#0F2A4A] dark:text-white'
                }`}
              >
                {hideZero ? 'En stock uniquement ✓' : 'Masquer stock = 0'}
              </button>
            )}
          </div>

          {/* Product-by-Product & Variant Breakdown */}
          {filteredGroups.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#64748B] rounded-[16px] border border-dashed border-[#CBD5E1] dark:border-white/20">
              {mode === 'alerts'
                ? 'Aucune alerte de stock faible 🎉'
                : 'Aucun produit ne correspond à ce filtre.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGroups.map(({ product, totalStock, totalValue, isOut, isLow, variants }) => (
                <div
                  key={product.id}
                  className={`rounded-[16px] border overflow-hidden ${
                    isOut
                      ? 'border-red-200 dark:border-red-400/30 bg-red-50/30 dark:bg-red-500/5'
                      : isLow
                        ? 'border-orange-200 dark:border-orange-400/30 bg-orange-50/20 dark:bg-orange-500/5'
                        : 'border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-[#0F2349]/50'
                  }`}
                >
                  {/* Product Header */}
                  <div className="px-3.5 sm:px-4 py-3 bg-[#F8FAFC] dark:bg-[#0F2349] border-b border-[#E8ECF1] dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProduct?.(product);
                        onClose();
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-start group cursor-pointer"
                    >
                      <ProductImage
                        src={product.image}
                        alt={product.name}
                        className="w-10 h-10 rounded-[10px] object-contain bg-white border border-[#E2E8F0] p-1 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-bold text-[#0F2A4A] dark:text-white truncate group-hover:text-[#FF7A00] transition">
                            {product.name}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#FF7A00] shrink-0" />
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-slate-300 truncate">
                          {product.sku} · {variants.length} taille{variants.length > 1 ? 's' : ''}
                          {isOut && (
                            <span className="ms-1.5 font-bold text-red-600">· Rupture</span>
                          )}
                          {!isOut && isLow && (
                            <span className="ms-1.5 font-bold text-[#FF7A00]">· Stock faible</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-end">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            isOut
                              ? 'text-red-600'
                              : isLow
                                ? 'text-[#FF7A00]'
                                : 'text-[#0F2A4A] dark:text-white'
                          }`}
                        >
                          {totalStock} u.
                        </div>
                        {isOwner && (
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {formatMAD(totalValue)}
                          </div>
                        )}
                      </div>
                      {onOpenProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenProduct(product);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-[9px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-white/10 text-[#0F2A4A] dark:text-white text-[11px] font-bold hover:border-[#FF7A00] hover:text-[#FF7A00] transition cursor-pointer whitespace-nowrap"
                        >
                          Produits
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Variant Rows */}
                  <div className="divide-y divide-[#EEF1F5] dark:divide-white/10">
                    {variants.map((v) => {
                      const rowLow = v.stock === 0 || v.stock < lowThreshold;
                      return (
                        <div
                          key={`${product.id}-${v.size}`}
                          className="px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F8FAFC]/80 dark:hover:bg-white/5 transition"
                        >
                          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className={`px-2.5 py-1 rounded-[9px] text-xs font-bold shrink-0 min-w-[52px] text-center tabular-nums ${
                                v.stock === 0
                                  ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-200'
                                  : rowLow
                                    ? 'bg-orange-100 text-[#C2410C] dark:bg-orange-500/20 dark:text-orange-200'
                                    : 'bg-[#0F2A4A]/10 text-[#0F2A4A] dark:bg-white/15 dark:text-white'
                              }`}
                            >
                              {v.size}
                            </span>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                                <span
                                  className={`font-bold tabular-nums ${
                                    v.stock === 0
                                      ? 'text-red-600'
                                      : 'text-[#0F2A4A] dark:text-white'
                                  }`}
                                >
                                  {v.breakdown.pieceLabel}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] dark:text-slate-300 bg-[#F2F4F7] dark:bg-white/10 px-2 py-0.5 rounded-full">
                                  <Box className="w-3 h-3 shrink-0" />
                                  {v.breakdown.packagingDetail}
                                </span>
                              </div>
                              {isOwner && (
                                <div className="text-[11px] text-[#64748B] dark:text-slate-300 tabular-nums">
                                  {v.purchasePrice > 0 ? (
                                    <>
                                      P. achat : {formatMAD(v.purchasePrice)}/u · Valeur :{' '}
                                      <strong className="text-[#0F2A4A] dark:text-white">
                                        {formatMAD(v.value)}
                                      </strong>
                                    </>
                                  ) : (
                                    <span>
                                      Valeur : <strong className="text-[#0F2A4A] dark:text-white">{formatMAD(0)}</strong> (prix d’achat non renseigné)
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Direct Entrée / Sortie actions per variant */}
                          {onQuickStockAction && (
                            <div className="flex items-center gap-1.5 shrink-0 justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  onQuickStockAction(product, v.size, 'IN');
                                  onClose();
                                }}
                                className="px-2.5 py-1.5 rounded-[9px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                              >
                                <ArrowDownLeft className="w-3.5 h-3.5" /> Entrée
                              </button>
                              <button
                                type="button"
                                disabled={v.stock === 0}
                                onClick={() => {
                                  onQuickStockAction(product, v.size, 'OUT');
                                  onClose();
                                }}
                                className="px-2.5 py-1.5 rounded-[9px] bg-[#0F2A4A] hover:bg-[#163B66] disabled:opacity-40 disabled:cursor-not-allowed text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" /> Sortie
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-[#0F2349] border-t border-[#E8ECF1] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#0F2A4A] dark:text-white tabular-nums break-words">
            TOTAL : {breakdown.totalUnits} pièce{breakdown.totalUnits > 1 ? 's' : ''} ={' '}
            <span className="text-[#FF7A00]">{breakdown.sizeFormula}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[10px] bg-[#0F2A4A] text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Fermer
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
