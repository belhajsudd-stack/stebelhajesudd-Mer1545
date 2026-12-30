import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CheckCircle2,
  MapPin,
  Package,
  Phone,
  Play,
  RotateCcw,
  ShoppingCart,
  Target,
  Truck,
  Users,
} from 'lucide-react';
import { useApp } from '../store';
import { DeliveryStatus } from '../types';
import { formatMAD, todayDate } from './Brand';

/* ------------------------------------------------------------------ */
/*  CHAUFFEUR — "Mes livraisons du jour" + [Démarrer tournée]          */
/* ------------------------------------------------------------------ */
export const DriverDashboardView: React.FC = () => {
  const { state, setState, currentUser, showToast, addSecurityLog, t } = useApp();
  const today = todayDate();

  const myDeliveries = useMemo(() => {
    const matched = state.deliveries.filter((d) => {
      const sameDriver =
        !currentUser ||
        !d.driverName ||
        d.driverName.toLowerCase().includes(currentUser.name.split(' ')[0].toLowerCase()) ||
        (currentUser.workerId && d.driverId === currentUser.workerId);
      const isToday =
        d.deliveryDate ? d.deliveryDate === today : d.date === 'today';
      return sameDriver && isToday;
    });
    // Fallback: if no delivery explicitly tagged for today, show assigned ones so screen is never unexpectedly blank
    if (matched.length > 0) return matched;
    return state.deliveries.filter((d) =>
      d.deliveryDate ? d.deliveryDate === today : d.date === 'today'
    );
  }, [state.deliveries, currentUser, today]);

  const setDeliveryStatus = (id: string, status: DeliveryStatus, label: string) => {
    setState((prev) => ({
      ...prev,
      deliveries: prev.deliveries.map((d) =>
        d.id === id ? { ...d, status } : d
      ),
    }));
    addSecurityLog('Statut Livraison', `${label} (${id})`);
    showToast(t(`Statut mis à jour : ${label}`, `تم تحديث الحالة: ${label}`, `Status updated: ${label}`), 'success');
  };

  const startTour = () => {
    const toStart = myDeliveries.filter(
      (d) => d.status === 'En attente' || d.status === 'Sorti'
    );
    if (toStart.length === 0) {
      showToast(t('Tournée déjà démarrée ou aucune livraison en attente.', 'الجولة بدأت بالفعل أو لا توجد توصيلات معلقة.', 'Tour already started or no pending deliveries.'), 'info');
      return;
    }
    const ids = new Set(toStart.map((d) => d.id));
    setState((prev) => ({
      ...prev,
      deliveries: prev.deliveries.map((d) =>
        ids.has(d.id) ? { ...d, status: 'En Route' as DeliveryStatus } : d
      ),
    }));
    addSecurityLog('Démarrer tournée', `${toStart.length} livraison(s) passée(s) En route`);
    showToast(t(`Tournée démarrée (${toStart.length} livraisons En route)`, `انطلقت الجولة (${toStart.length} توصيلات في الطريق)`, `Tour started (${toStart.length} in route)`), 'success');
  };

  const deliveredCount = myDeliveries.filter((d) => d.status === 'Livré').length;
  const inRouteCount = myDeliveries.filter((d) => d.status === 'En Route').length;
  const returnCount = myDeliveries.filter((d) => d.status === 'Annulé').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            {t('Mes livraisons du jour', 'توصيلاتي اليوم', 'My deliveries today')}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-sky-100">
            {today} · {myDeliveries.length} {t('livraison(s)', 'توصيلة', 'delivery(ies)')}
          </p>
        </div>
        <button
          type="button"
          onClick={startTour}
          className="mx-btn-primary px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{t('Démarrer tournée', 'بدء الجولة', 'Start tour')}</span>
        </button>
      </div>

      {/* Simple counts — NO prices */}
      <div className="grid grid-cols-3 gap-3">
        <div className="mx-card p-4 text-center">
          <div className="text-xs text-[#64748B]">{t('À livrer', 'للتوصيل', 'Total')}</div>
          <div className="text-2xl font-bold text-[#0F2A4A] tabular-nums mt-1">{myDeliveries.length}</div>
        </div>
        <div className="mx-card p-4 text-center">
          <div className="text-xs text-[#64748B]">{t('En route', 'في الطريق', 'In route')}</div>
          <div className="text-2xl font-bold text-[#FF7A00] tabular-nums mt-1">{inRouteCount}</div>
        </div>
        <div className="mx-card p-4 text-center">
          <div className="text-xs text-[#64748B]">{t('Livrées', 'تم التسليم', 'Delivered')}</div>
          <div className="text-2xl font-bold text-emerald-600 tabular-nums mt-1">{deliveredCount}</div>
        </div>
      </div>

      {returnCount > 0 && (
        <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">
          {returnCount} {t('retour(s) signalé(s) aujourd’hui', 'مرتجع مسجل اليوم', 'return(s) today')}
        </div>
      )}

      {/* Delivery cards — Nom + Tél + Adresse + Statut buttons ONLY (no prices!) */}
      {myDeliveries.length === 0 ? (
        <div className="mx-card p-10 text-center space-y-2">
          <Truck className="w-10 h-10 mx-auto text-[#94A3B8]" />
          <p className="text-sm font-semibold text-[#0F2A4A]">
            {t('Aucune livraison prévue aujourd’hui.', 'لا توجد توصيلات مبرمجة اليوم.', 'No deliveries scheduled today.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myDeliveries.map((d) => (
            <div key={d.id} className="mx-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#0F2A4A]">{d.clientName}</div>
                  <div className="text-xs text-[#475569] flex items-center gap-1.5 mt-1">
                    <Phone className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                    <span className="tabular-nums font-medium">{d.phone || '—'}</span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-start gap-1.5 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FF7A00] shrink-0 mt-0.5" />
                    <span>{d.city}{d.address ? ` — ${d.address}` : ''}</span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                    d.status === 'Livré'
                      ? 'bg-emerald-100 text-emerald-700'
                      : d.status === 'En Route'
                      ? 'bg-[#FFF4E8] text-[#FF7A00]'
                      : d.status === 'Annulé'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-[#F2F6FC] text-[#0F2A4A]'
                  }`}
                >
                  {d.status === 'Annulé' ? t('Retour', 'مرتجع', 'Return') : d.status}
                </span>
              </div>

              {d.note && (
                <div className="text-xs bg-[#F8FAFD] border border-[#E2EAF4] rounded-lg px-3 py-2 text-[#475569]">
                  {d.note}
                </div>
              )}

              {/* Exact 3 status actions: [En route] [Livrée] [Retour] */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeliveryStatus(d.id, 'En Route', 'En route')}
                  className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    d.status === 'En Route'
                      ? 'bg-[#FF7A00] text-white'
                      : 'bg-[#F2F6FC] text-[#0F2A4A] border border-[#E2EAF4] hover:border-[#FF7A00]'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>{t('En route', 'في الطريق', 'En route')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryStatus(d.id, 'Livré', 'Livrée')}
                  className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    d.status === 'Livré'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#F2F6FC] text-[#0F2A4A] border border-[#E2EAF4] hover:border-emerald-600'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('Livrée', 'تم التسليم', 'Delivered')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryStatus(d.id, 'Annulé', 'Retour')}
                  className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    d.status === 'Annulé'
                      ? 'bg-red-600 text-white'
                      : 'bg-[#F2F6FC] text-[#0F2A4A] border border-[#E2EAF4] hover:border-red-600'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('Retour', 'مرتجع', 'Return')}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  GARDIEN — "Stock du jour + Alertes" (NO prices, read-only!)        */
/* ------------------------------------------------------------------ */
export const GuardDashboardView: React.FC = () => {
  const { state, getStockLevel, setActivePage, t } = useApp();
  const threshold = state.settings.stockLowThreshold || 10;

  const stockRows = useMemo(
    () =>
      state.products.map((p) => {
        const level = getStockLevel(p);
        return { p, level };
      }),
    [state.products, getStockLevel]
  );

  const lowItems = stockRows.filter((r) => r.level.total > 0 && r.level.total < threshold);
  const outItems = stockRows.filter((r) => r.level.total <= 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
          {t('Stock du jour + Alertes', 'مخزون اليوم والتنبيهات', 'Today’s Stock + Alerts')}
        </h1>
        <p className="text-sm text-[#64748B] dark:text-sky-100">
          {t('Consultation uniquement (quantités et alertes, aucun prix).', 'عرض فقط (الكميات والتنبيهات، بدون أسعار).', 'Read-only view (quantities and alerts, no prices).')}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="mx-card p-4 text-center">
          <div className="text-xs text-[#64748B]">{t('Produits', 'المنتجات', 'Products')}</div>
          <div className="text-2xl font-bold text-[#0F2A4A] tabular-nums mt-1">{stockRows.length}</div>
        </div>
        <div className="mx-card p-4 text-center">
          <div className="text-xs text-[#64748B]">{t('Stock faible', 'مخزون منخفض', 'Low stock')}</div>
          <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{lowItems.length}</div>
        </div>
        <div className="mx-card p-4 text-center">
          <div className="text-xs text-[#64748B]">{t('Ruptures', 'نفاد المخزون', 'Out of stock')}</div>
          <div className="text-2xl font-bold text-red-600 tabular-nums mt-1">{outItems.length}</div>
        </div>
      </div>

      {(lowItems.length > 0 || outItems.length > 0) && (
        <div className="mx-card p-4 border-l-4 border-[#FF7A00] space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm text-[#0F2A4A]">
            <AlertTriangle className="w-4 h-4 text-[#FF7A00]" />
            <span>{t('Alertes stock actives', 'تنبيهات المخزون النشطة', 'Active stock alerts')}</span>
          </div>
          <div className="space-y-1.5 text-xs">
            {[...outItems, ...lowItems].slice(0, 8).map(({ p, level }) => (
              <div key={p.id} className="flex items-center justify-between py-1 border-b border-[#E2EAF4] last:border-0">
                <span className="font-semibold text-[#0F2A4A]">{p.name}</span>
                <span className={`font-bold tabular-nums px-2 py-0.5 rounded-full ${level.total <= 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                  {level.total} {t('unités', 'وحدة', 'units')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mx-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F2A4A] inline-flex items-center gap-2">
            <Boxes className="w-4 h-4 text-[#FF7A00]" />
            <span>{t('Quantités en stock', 'الكميات في المخزون', 'Stock quantities')}</span>
          </h2>
          <button
            type="button"
            onClick={() => setActivePage('stock')}
            className="text-xs font-bold text-[#FF7A00] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t('Voir tout', 'عرض الكل', 'View all')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                <th className="py-2 px-3 text-start">{t('Produit', 'المنتج', 'Product')}</th>
                <th className="py-2 px-3 text-center">{t('Magasin', 'المتجر', 'Shop')}</th>
                <th className="py-2 px-3 text-center">{t('Dépôt', 'المخزن', 'Warehouse')}</th>
                <th className="py-2 px-3 text-center">{t('Total', 'المجموع', 'Total')}</th>
                <th className="py-2 px-3 text-center">{t('Statut', 'الحالة', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {stockRows.slice(0, 20).map(({ p, level }, idx) => (
                <tr key={p.id} className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}>
                  <td className="py-2 px-3 font-semibold text-[#0F2A4A]">{p.name}</td>
                  <td className="py-2 px-3 text-center tabular-nums">{p.stockShop}</td>
                  <td className="py-2 px-3 text-center tabular-nums">{p.stockWarehouse}</td>
                  <td className="py-2 px-3 text-center font-bold tabular-nums">{level.total}</td>
                  <td className="py-2 px-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      level.color === 'red' ? 'bg-red-100 text-red-700' : level.color === 'yellow' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {level.label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  MAGASINIER — Tableau de bord Stock uniquement (NO sales / margins) */
/* ------------------------------------------------------------------ */
export const WarehouseDashboardView: React.FC = () => {
  const { state, getStockLevel, setActivePage, t } = useApp();
  const threshold = state.settings.stockLowThreshold || 10;

  const lowStock = useMemo(
    () => state.products.filter((p) => {
      const total = getStockLevel(p).total;
      return total > 0 && total < threshold;
    }),
    [state.products, getStockLevel, threshold]
  );

  const outOfStock = useMemo(
    () => state.products.filter((p) => getStockLevel(p).total <= 0),
    [state.products, getStockLevel]
  );

  const totalUnits = useMemo(
    () => state.products.reduce((sum, p) => sum + getStockLevel(p).total, 0),
    [state.products, getStockLevel]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            {t('Tableau de bord Stock / Magasin', 'لوحة تحكم المخزون / المتجر', 'Stock / Warehouse Dashboard')}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-sky-100">
            {t('Gestion des quantités, produits et prix d’achat uniquement.', 'إدارة الكميات والمنتجات وأسعار الشراء فقط.', 'Quantities, products and purchase prices only.')}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setActivePage('products')} className="mx-btn-outline px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Package className="w-4 h-4" /> {t('Produits', 'المنتجات', 'Products')}
          </button>
          <button type="button" onClick={() => setActivePage('stock')} className="mx-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Boxes className="w-4 h-4" /> {t('Gérer le stock', 'إدارة المخزون', 'Manage stock')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Références', 'المنتجات', 'Products')}</div>
          <div className="text-2xl font-bold text-[#0F2A4A] tabular-nums mt-1">{state.products.length}</div>
        </div>
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Unités en stock', 'إجمالي الوحدات', 'Total units')}</div>
          <div className="text-2xl font-bold text-[#0F2A4A] tabular-nums mt-1">{totalUnits}</div>
        </div>
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Stock faible', 'مخزون منخفض', 'Low stock')}</div>
          <div className="text-2xl font-bold text-amber-600 tabular-nums mt-1">{lowStock.length}</div>
        </div>
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Ruptures', 'نفاد المخزون', 'Out of stock')}</div>
          <div className="text-2xl font-bold text-red-600 tabular-nums mt-1">{outOfStock.length}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="mx-card p-4 space-y-3">
          <h2 className="text-base font-bold text-[#0F2A4A] inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#FF7A00]" />
            <span>{t('Alertes stock à réapprovisionner', 'منتجات تحتاج للتزويد', 'Stock to replenish')}</span>
          </h2>
          {outOfStock.length === 0 && lowStock.length === 0 ? (
            <p className="text-xs text-[#64748B]">{t('Tout le stock est à un bon niveau.', 'المخزون في مستوى جيد.', 'All stock levels are healthy.')}</p>
          ) : (
            <div className="space-y-2 text-xs">
              {[...outOfStock, ...lowStock].slice(0, 10).map((p) => {
                const total = getStockLevel(p).total;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-[#E2EAF4] last:border-0">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F2A4A] truncate">{p.name}</div>
                      {p.purchasePrice > 0 && (
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {t('Prix achat', 'سعر الشراء', 'Cost')}: {formatMAD(p.purchasePrice)}
                        </div>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full font-bold tabular-nums shrink-0 ${total <= 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                      {total}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mx-card p-4 space-y-3">
          <h2 className="text-base font-bold text-[#0F2A4A]">{t('Derniers mouvements stock', 'آخر حركات المخزون', 'Recent stock movements')}</h2>
          <div className="space-y-2 text-xs">
            {state.stockMovements.slice(0, 8).map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-[#E2EAF4] last:border-0">
                <div className="min-w-0">
                  <div className="font-semibold text-[#0F2A4A] truncate">{m.productName}</div>
                  <div className="text-[11px] text-[#64748B]">{m.timestamp} · {m.location}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full font-bold tabular-nums shrink-0 ${
                  m.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : m.type === 'OUT' ? 'bg-[#FFF4E8] text-[#FF7A00]' : 'bg-red-100 text-red-700'
                }`}>
                  {m.type === 'IN' ? '+' : '-'}{m.qty}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  COMMERCIAL — Ses ventes, ses clients, ses objectifs (NO margin!)   */
/* ------------------------------------------------------------------ */
export const CommercialDashboardView: React.FC = () => {
  const { state, currentUser, setActivePage, t } = useApp();

  const mySales = useMemo(
    () => state.sales.filter((s) => s.commercialId === currentUser?.id),
    [state.sales, currentUser?.id]
  );

  const myClients = useMemo(
    () => state.clients.filter((c) => c.commercialId === currentUser?.id),
    [state.clients, currentUser?.id]
  );

  const myTotalSales = useMemo(
    () => mySales.reduce((sum, s) => sum + (Number(s.total) || 0), 0),
    [mySales]
  );

  const myTargetRec = state.targets.find(
    (tr) => tr.commercialId === currentUser?.id
  );
  const myTarget = myTargetRec?.goal || 100000;
  const pct = Math.min(100, Math.round((myTotalSales / Math.max(1, myTarget)) * 100));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            {t('Mon espace Commercial', 'لوحة المبيعات الخاصة بي', 'My Sales Dashboard')}
          </h1>
          <p className="text-sm text-[#64748B] dark:text-sky-100">
            {t('Vos ventes, vos clients et vos objectifs uniquement.', 'مبيعاتك وعملاؤك وأهدافك فقط.', 'Your sales, your clients and your targets only.')}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setActivePage('clients')} className="mx-btn-outline px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <Users className="w-4 h-4" /> {t('Mes clients', 'عملائي', 'My clients')}
          </button>
          <button type="button" onClick={() => setActivePage('sales')} className="mx-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <ShoppingCart className="w-4 h-4" /> {t('Nouvelle vente', 'بيع جديد', 'New sale')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Mes ventes (CA)', 'مبيعاتي', 'My sales')}</div>
          <div className="text-2xl font-bold text-[#0F2A4A] tabular-nums mt-1">{formatMAD(myTotalSales)}</div>
          <div className="text-xs text-[#64748B] mt-1">{mySales.length} {t('vente(s)', 'عملية بيع', 'sale(s)')}</div>
        </div>
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Mes clients', 'عملائي', 'My clients')}</div>
          <div className="text-2xl font-bold text-[#0F2A4A] tabular-nums mt-1">{myClients.length}</div>
        </div>
        <div className="mx-card p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1"><Target className="w-3.5 h-3.5 text-[#FF7A00]" /> {t('Mon objectif', 'هدفي', 'My target')}</span>
            <span className="font-bold text-[#FF7A00] tabular-nums">{pct}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#E2EAF4] overflow-hidden">
            <div className="h-full bg-[#FF7A00] rounded-full" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="mx-card p-4 space-y-3">
        <h2 className="text-base font-bold text-[#0F2A4A]">{t('Mes dernières ventes', 'آخر مبيعاتي', 'My recent sales')}</h2>
        {mySales.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center">{t('Aucune vente enregistrée pour votre compte.', 'لا توجد مبيعات مسجلة لحسابك بعد.', 'No sales recorded for your account yet.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="bg-[#0F2A4A] text-white">
                  <th className="py-2 px-3 text-start">{t('Facture', 'الفاتورة', 'Invoice')}</th>
                  <th className="py-2 px-3 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                  <th className="py-2 px-3 text-start">{t('Client', 'العميل', 'Client')}</th>
                  <th className="py-2 px-3 text-end">{t('Total', 'المجموع', 'Total')}</th>
                </tr>
              </thead>
              <tbody>
                {mySales.slice(0, 12).map((s, idx) => (
                  <tr key={s.id} className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}>
                    <td className="py-2 px-3 font-bold text-[#0F2A4A] tabular-nums">{s.invoiceNumber}</td>
                    <td className="py-2 px-3 text-[#64748B] tabular-nums">{s.date}</td>
                    <td className="py-2 px-3">{s.clientName}</td>
                    <td className="py-2 px-3 text-end font-bold text-[#FF7A00] tabular-nums">{formatMAD(s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
