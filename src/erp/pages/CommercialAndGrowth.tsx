import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Truck,
  MapPin,
  Clock,
  Tag,
  Trophy,
  Download,
  Printer,
  RefreshCw,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { useApp } from '../store';
import { DeliveryStatus } from '../types';
import { formatMAD, nowTimestamp } from '../components/Brand';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { translateTerm } from '../i18n';
import { DeliveryView } from '../components/DeliveryView';
import { ContractsView } from '../components/ContractsView';
import { OffersView } from '../components/OffersView';
import { TargetsView } from '../components/TargetsView';

/* ---------------- 15. DELIVERY & ZONES (Driver = Today Only, Zero Prices) ---------------- */
export const DeliveryPage: React.FC = () => <DeliveryView />;

/* ---------------- 16. CONTRACTS ---------------- */
export const ContractsPage: React.FC = () => <ContractsView />;

/* ---------------- 17. OFFERS ---------------- */
export const OffersPage: React.FC = () => <OffersView />;

/* ---------------- 18. TARGETS ---------------- */
export const TargetsPage: React.FC = () => <TargetsView />;

/* ---------------- 19. REPORTS ---------------- */
export const ReportsPage: React.FC = () => {
  const { state, exportReportExcel, t, language } = useApp();
  const [period, setPeriod] = useState<'Semaine' | 'Mois' | 'Année'>('Mois');

  const bestSellers = [...state.products].sort((a, b) => b.soldThisMonth - a.soldThisMonth).slice(0, 6);
  const chartData = bestSellers.map((p) => ({ name: p.name.replace('MOTORXIA ', ''), vendus: p.soldThisMonth }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Rapports & Export', 'التقارير والتصدير', 'Reports & Export')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777]">
            {t('Semaine / Mois / Année · Meilleures ventes · Export Excel & PDF', 'أسبوع / شهر / سنة · الأكثر مبيعًا · تصدير Excel و PDF', 'Week / Month / Year · Best sellers · Excel & PDF Export')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              exportReportExcel(
                bestSellers.map((p) => ({
                  [t('Produit', 'المنتج', 'Product')]: p.name,
                  [t('Taille', 'الحجم', 'Size')]: p.size,
                  [t('Vendus', 'المباع', 'Sold')]: p.soldThisMonth,
                  [t('CA_Estime_DH', 'الإيرادات_درهم', 'Est_Revenue_MAD')]: p.soldThisMonth * p.salePrice,
                })),
                `Rapport_${period}`
              )
            }
            className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button onClick={() => window.print()} className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> {t('PDF / Imprimer', 'PDF / طباعة', 'PDF / Print')}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {(['Semaine', 'Mois', 'Année'] as const).map((p) => (
          <button key={p} onClick={() => setPeriod(p)} className={`px-4 py-1.5 rounded-full text-xs font-semibold ${period === p ? 'mx-btn-primary' : 'bg-white border border-[#D6E2F0] text-[#000000]'}`}>
            {translateTerm(p, language)}
          </button>
        ))}
      </div>

      <div className="mx-card p-5">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-4">
          {t(`Meilleures ventes (${period})`, `الأكثر مبيعًا (${translateTerm(period, language)})`, `Best Sellers (${translateTerm(period, language)})`)}
        </h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF4" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#777777', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#777777', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #D6E2F0' }} />
              <Bar dataKey="vendus" name={t('Unités vendues', 'الوحدات المباعة', 'Units Sold')} fill="#FF7A00" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 20. PRICE REVIEW ---------------- */
export const PriceReviewPage: React.FC = () => {
  const { state, setState, canDo, logTaskActivity, currentUser, triggerBackup, showToast, t, language } = useApp();
  const canEditPrices = canDo('edit_prices');
  const [draftSale, setDraftSale] = useState<Record<string, number>>({});

  const applyPrice = (id: string) => {
    if (!canEditPrices) {
      showToast(t('Seul le Gérant (ou rôle autorisé) peut modifier les prix', 'المالك فقط يمكنه تعديل الأسعار', 'Only Manager (or authorized role) can modify prices'), 'error');
      return;
    }
    const p = state.products.find((x) => x.id === id);
    const nextSale = draftSale[id];
    if (!p || nextSale === undefined || nextSale === p.salePrice) return;
    const ts = nowTimestamp();
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      products: prev.products.map((x) => (x.id === id ? { ...x, salePrice: nextSale } : x)),
      priceHistory: [
        {
          id: `pr-${Date.now()}`,
          date: ts,
          productId: p.id,
          productName: `${p.name} (${p.size})`,
          oldPurchase: p.purchasePrice,
          newPurchase: p.purchasePrice,
          oldSale: p.salePrice,
          newSale: nextSale,
          changedBy: currentUser?.name || 'Owner',
          syncedSite1: true,
        },
        ...prev.priceHistory,
      ],
      settings: { ...prev.settings, site1SyncedAt: ts },
    }));
    logTaskActivity('Changement Prix', `${currentUser?.name || 'Utilisateur'} a changé le prix de ${p.name} : ${p.salePrice} → ${nextSale} DH`);
    showToast(
      t(
        `Prix mis à jour & synchronisé avec Site 1 (${formatMAD(nextSale)})`,
        `تم تحديث السعر ومزامنته مع الموقع 1 (${formatMAD(nextSale)})`,
        `Price updated & synced with Site 1 (${formatMAD(nextSale)})`
      ),
      'success'
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Révision des Prix', 'مراجعة الأسعار', 'Price Review')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            `Modifiez une fois → mise à jour auto sur Site 1 · Dernière sync : ${state.settings.site1SyncedAt}`,
            `عدّل مرة واحدة ← تحديث تلقائي على الموقع 1 · آخر مزامنة: ${state.settings.site1SyncedAt}`,
            `Edit once → auto-update on Site 1 · Last sync: ${state.settings.site1SyncedAt}`
          )}
        </p>
      </div>

      <div className="mx-card p-4 sm:p-5 min-w-0">
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.products.map((p) => (
            <div key={p.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2.5 text-xs">
              <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{p.name} ({p.size})</div>
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div>
                  <div className="text-[#64748B] text-[11px]">{t('Achat', 'الشراء', 'Cost')}</div>
                  <div className="font-medium break-words">{p.purchasePrice > 0 ? formatMAD(p.purchasePrice) : translateTerm('à compléter', language)}</div>
                </div>
                <div className="text-end">
                  <div className="text-[#64748B] text-[11px]">{t('Prix vente actuel', 'سعر البيع الحالي', 'Current Sale Price')}</div>
                  <div className="font-bold text-[#1A3A7A] dark:text-white break-words">{p.salePrice > 0 ? formatMAD(p.salePrice) : translateTerm('à compléter', language)}</div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10">
                <input
                  type="number"
                  defaultValue={p.salePrice}
                  onChange={(e) => setDraftSale({ ...draftSale, [p.id]: Number(e.target.value) })}
                  className="mx-input flex-1 min-w-0 px-2.5 py-1.5 text-end tabular-nums"
                />
                <button onClick={() => applyPrice(p.id)} className="mx-btn-primary px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0">
                  <RefreshCw className="w-3 h-3" /> {t('Sync Site 1', 'مزامنة الموقع 1', 'Sync Site 1')}
                </button>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Produit', 'المنتج', 'Product')}</th>
                <th className="py-2 px-2 text-end">{t('Achat', 'الشراء', 'Cost')}</th>
                <th className="py-2 px-2 text-end">{t('Prix vente actuel', 'سعر البيع الحالي', 'Current Sale Price')}</th>
                <th className="py-2 px-2 text-end">{t('Nouveau prix', 'السعر الجديد', 'New Price')}</th>
                <th className="py-2 ps-2 text-end">{t('Action', 'إجراء', 'Action')}</th>
              </tr>
            </thead>
            <tbody>
              {state.products.map((p) => (
                <tr key={p.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 font-semibold text-[#000000] dark:text-white">{p.name} ({p.size})</td>
                  <td className="py-2.5 px-2 text-end tabular-nums text-[#64748B]">
                    {p.purchasePrice > 0 ? formatMAD(p.purchasePrice) : translateTerm('à compléter', language)}
                  </td>
                  <td className="py-2.5 px-2 text-end tabular-nums font-bold text-[#1A3A7A] dark:text-white">
                    {p.salePrice > 0 ? formatMAD(p.salePrice) : translateTerm('à compléter', language)}
                  </td>
                  <td className="py-2.5 px-2 text-end">
                    <input
                      type="number"
                      defaultValue={p.salePrice}
                      onChange={(e) => setDraftSale({ ...draftSale, [p.id]: Number(e.target.value) })}
                      className="mx-input w-24 px-2 py-1 text-end tabular-nums"
                    />
                  </td>
                  <td className="py-2.5 ps-2 text-end">
                    <button onClick={() => applyPrice(p.id)} className="mx-btn-primary px-3 py-1 text-[11px] font-semibold inline-flex items-center gap-1">
                      <RefreshCw className="w-3 h-3" /> {t('Sync Site 1', 'مزامنة الموقع 1', 'Sync Site 1')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mx-card p-5 space-y-2.5">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">
          {t('Historique des changements', 'سجل التغييرات', 'Change History')}
        </h2>
        {state.priceHistory.map((h) => (
          <div key={h.id} className="flex flex-wrap justify-between gap-2 text-xs p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4]">
            <div><strong>{h.productName}</strong> : {formatMAD(h.oldSale)} → <strong className="text-[#1A3A7A]">{formatMAD(h.newSale)}</strong></div>
            <div className="text-[#64748B] tabular-nums">{h.changedBy} · {h.date} · {t('Sync Site 1 OK', 'تمت المزامنة مع الموقع 1', 'Site 1 Sync OK')}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
