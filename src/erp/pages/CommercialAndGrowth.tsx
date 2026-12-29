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

/* ---------------- 15. DELIVERY & ZONES (Driver = Today Only, Zero Prices) ---------------- */
export const DeliveryPage: React.FC = () => {
  const { state, setState, currentUser, isOwner, focusTarget, clearFocusTarget, showToast, t, language } = useApp();
  const [highlightedDeliveryId, setHighlightedDeliveryId] = useState<string | null>(null);
  const deliveryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const isDriver = currentUser?.role === 'driver';
  const deliveries = isDriver
    ? state.deliveries.filter((d) => d.date === 'today')
    : state.deliveries;

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'delivery') return;
    const matched =
      (focusTarget.id && state.deliveries.find((d) => d.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.deliveries.find((d) => d.clientName.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setHighlightedDeliveryId(matched.id);
    window.setTimeout(() => {
      deliveryRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.deliveries, clearFocusTarget]);

  const setStatus = (id: string, status: DeliveryStatus) => {
    setState((prev) => ({
      ...prev,
      deliveries: prev.deliveries.map((d) => (d.id === id ? { ...d, status } : d)),
    }));
    showToast(
      t(
        `Statut livraison mis à jour : ${status}`,
        `تم تحديث حالة التوصيل: ${translateTerm(status, language)}`,
        `Delivery status updated: ${translateTerm(status, language)}`
      ),
      'success'
    );
  };

  const updateZonePrice = (id: string, price: number) => {
    if (!isOwner) return;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        deliveryZones: prev.settings.deliveryZones.map((z) => (z.id === id ? { ...z, price: Math.max(0, price) } : z)),
      },
    }));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {isDriver ? t("Livraisons d'aujourd'hui", 'توصيلات اليوم', "Today's Deliveries") : t('Livraisons & Zones Maroc', 'التوصيل والمناطق بالمغرب', 'Deliveries & Morocco Zones')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {isDriver
            ? t('Uniquement vos livraisons du jour (sans prix ni livraisons de demain)', 'توصيلات اليوم فقط (دون أسعار أو توصيلات الغد)', "Only today's deliveries (no prices or tomorrow's deliveries)")
            : t(
                `Tarifs auto ajoutés à la facture · Livraison gratuite dès ${formatMAD(state.settings.freeDeliveryThreshold)}`,
                `تُضاف الأسعار تلقائيًا إلى الفاتورة · توصيل مجاني ابتداءً من ${formatMAD(state.settings.freeDeliveryThreshold)}`,
                `Rates added automatically to invoices · Free delivery from ${formatMAD(state.settings.freeDeliveryThreshold)}`
              )}
        </p>
      </div>

      {/* Deliveries list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {deliveries.map((d) => (
          <div
            key={d.id}
            ref={(el) => {
              deliveryRefs.current[d.id] = el;
            }}
            onClick={() => highlightedDeliveryId === d.id && setHighlightedDeliveryId(null)}
            className={`mx-card p-5 space-y-3 transition-all ${
              highlightedDeliveryId === d.id ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-[#1A3A7A] inline-flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" /> {formatDocNumberDisplay('Bon Livraison', d.bonNumber)} · {d.date === 'today' ? translateTerm("Aujourd'hui", language) : translateTerm('Demain', language)} · <Clock className="w-3 h-3" /> {d.scheduledTime}
                </div>
                <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mt-0.5">{d.clientName}</h3>
                <div className="text-xs text-[#777777] flex items-center gap-1"><MapPin className="w-3.5 h-3.5 shrink-0" /> {d.city} — {d.address}</div>
                <div className="text-xs text-[#64748B] mt-1">{d.itemsSummary}</div>
              </div>
              {!isDriver && (
                <div className="text-end">
                  <div className="text-base font-bold tabular-nums text-[#000000]">{formatMAD(d.priceTotal)}</div>
                  <div className="text-[11px] text-[#64748B]">{d.driverName}</div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#F2F6FC]">
              {(['Sorti', 'En Route', 'Livré'] as DeliveryStatus[]).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatus(d.id, st)}
                  className={`flex-1 py-2 rounded-full text-xs font-semibold transition-all ${ d.status === st ? 'mx-btn-primary' : 'bg-[#F2F6FC] text-[#000000] hover:bg-[#E2EAF4]' }`}
                >
                  {translateTerm(st, language)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Zones pricing (hidden from driver) */}
      {!isDriver && (
        <div className="mx-card p-4 sm:p-5 min-w-0">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">
            {t('Tarifs livraison par ville', 'أسعار التوصيل حسب المدينة', 'Delivery Rates by City')}
          </h2>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {state.settings.deliveryZones.map((z) => (
              <div key={z.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{z.city}</div>
                  <div className="text-[#64748B]">{z.eta}{z.freeOptionLabel ? ` · ${z.freeOptionLabel}` : ''}</div>
                </div>
                <div className="shrink-0">
                  {isOwner ? (
                    <input type="number" value={z.price} onChange={(e) => updateZonePrice(z.id, Number(e.target.value))} className="mx-input w-20 px-2 py-1 text-end tabular-nums" />
                  ) : (
                    <span className="font-bold tabular-nums">{formatMAD(z.price)}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2EAF4] text-[#777777]">
                  <th className="py-2 pe-2 text-start">{t('Ville / Zone', 'المدينة / المنطقة', 'City / Zone')}</th>
                  <th className="py-2 px-2 text-start">{t('Délai', 'المدة', 'ETA')}</th>
                  <th className="py-2 px-2 text-start">{t('Option', 'خيار', 'Option')}</th>
                  <th className="py-2 ps-2 text-end">{t('Tarif (DH)', 'السعر (درهم)', 'Rate (MAD)')}</th>
                </tr>
              </thead>
              <tbody>
                {state.settings.deliveryZones.map((z) => (
                  <tr key={z.id} className="border-b border-[#F2F6FC] last:border-0">
                    <td className="py-2.5 pe-2 font-semibold text-[#000000]">{z.city}</td>
                    <td className="py-2.5 px-2 text-[#64748B]">{z.eta}</td>
                    <td className="py-2.5 px-2 text-[#1A3A7A]">{z.freeOptionLabel || '—'}</td>
                    <td className="py-2.5 ps-2 text-end">
                      {isOwner ? (
                        <input type="number" value={z.price} onChange={(e) => updateZonePrice(z.id, Number(e.target.value))} className="mx-input w-20 px-2 py-1 text-end tabular-nums" />
                      ) : (
                        <span className="font-bold tabular-nums">{formatMAD(z.price)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 16. CONTRACTS ---------------- */
export const ContractsPage: React.FC = () => {
  const { state, showToast, t, language } = useApp();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Contrats', 'العقود', 'Contracts')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t('Distributeurs et grands clients · Tarifs spéciaux & alertes d’échéance', 'الموزّعون وكبار العملاء · أسعار خاصة وتنبيهات انتهاء العقود', 'Distributors & key accounts · Special rates & expiry alerts')}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.contracts.map((c) => (
          <div key={c.id} className="mx-card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-[#1A3A7A]">{translateTerm(c.partyType, language)} · {translateTerm(c.status, language)}</div>
                <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{c.title}</h3>
                <div className="text-sm font-medium text-[#334155]">{c.partyName}</div>
              </div>
              {c.status === 'Bientôt expiré' && <AlertTriangle className="w-5 h-5 text-[#1A3A7A] shrink-0" />}
            </div>
            <div className="text-xs bg-[#F8FAFD] rounded-xl p-3 text-[#000000]">{c.specialPriceNote}</div>
            <div className="flex items-center justify-between text-xs text-[#64748B] tabular-nums pt-1">
              <span>{c.startDate} → {c.endDate}</span>
              <span className="font-bold text-[#000000]">
                {t('Engagement', 'الالتزام', 'Commitment')}: {formatMAD(c.monthlyCommitment)}/{t('mois', 'شهر', 'mo')}
              </span>
            </div>
            <button
              onClick={() =>
                showToast(
                  t(`PDF contrat ${c.partyName} prêt`, `ملف PDF لعقد ${c.partyName} جاهز`, `Contract PDF ready for ${c.partyName}`),
                  'info'
                )
              }
              className="mx-btn-outline px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" /> {t('Télécharger PDF', 'تحميل PDF', 'Download PDF')}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 17. OFFERS ---------------- */
export const OffersPage: React.FC = () => {
  const { state, setState, showToast, t } = useApp();
  const toggleOffer = (id: string) => {
    setState((prev) => ({
      ...prev,
      offers: prev.offers.map((o) => (o.id === id ? { ...o, activeOnSite1: !o.activeOnSite1 } : o)),
    }));
    showToast(t('Statut promotion synchronisé avec Site 1', 'تمت مزامنة حالة العرض مع الموقع 1', 'Offer status synced with Site 1'), 'success');
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Offres & Promotions', 'العروض والتخفيضات', 'Offers & Promotions')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t('Publication automatique sur Site 1 et retrait automatique à la fin', 'نشر تلقائي على الموقع 1 وإزالة تلقائية عند الانتهاء', 'Auto-published to Site 1 and auto-removed on expiry')}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.offers.map((o) => (
          <div key={o.id} className="mx-card p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#1A3A7A] inline-flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" /> {o.activeOnSite1 ? t('Actif sur Site 1', 'نشط على الموقع 1', 'Active on Site 1') : t('Désactivé', 'غير نشط', 'Disabled')}
                </div>
                <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mt-0.5">{o.title}</h3>
                <div className="text-xs text-[#64748B]">{o.productName}</div>
              </div>
              <div className="text-end tabular-nums">
                <div className="text-xs line-through text-[#64748B]">{formatMAD(o.originalPrice)}</div>
                <div className="text-xl font-bold text-[#1A3A7A]">{formatMAD(o.promoPrice)}</div>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#64748B] border-t border-[#F2F6FC] pt-3">
              <span className="tabular-nums">{o.startsAt} → {o.endsAt} {o.autoRemove ? t('· Retrait auto', '· إزالة تلقائية', '· Auto-remove') : ''}</span>
              <button onClick={() => toggleOffer(o.id)} className={o.activeOnSite1 ? 'mx-btn-outline px-3 py-1 text-[11px] font-semibold' : 'mx-btn-primary px-3 py-1 text-[11px] font-semibold'}>
                {o.activeOnSite1 ? t('Désactiver', 'إيقاف', 'Disable') : t('Activer', 'تفعيل', 'Enable')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 18. TARGETS ---------------- */
export const TargetsPage: React.FC = () => {
  const { state, currentUser, focusTarget, clearFocusTarget, t, language } = useApp();
  const [highlightedTargetId, setHighlightedTargetId] = useState<string | null>(null);
  const targetRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const visible = currentUser?.role === 'commercial'
    ? state.targets.filter((x) => x.commercialId === currentUser.id)
    : state.targets;

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'targets') return;
    const matched =
      (focusTarget.id && state.targets.find((tg) => tg.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.targets.find((tg) => tg.commercialName.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setHighlightedTargetId(matched.id);
    window.setTimeout(() => {
      targetRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.targets, clearFocusTarget]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Objectifs (Targets)', 'الأهداف', 'Targets')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t('Hebdomadaire, mensuel, annuel · Chaque commercial voit uniquement son objectif', 'أسبوعي، شهري، سنوي · يرى كل مندوب مبيعات هدفه فقط', 'Weekly, monthly, annual · Each sales rep sees only their own target')}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {visible.map((tg) => {
          const pct = Math.min(100, Math.round((tg.achieved / tg.goal) * 100));
          const left = Math.max(0, tg.goal - tg.achieved);
          const done = tg.achieved >= tg.goal;
          return (
            <div
              key={tg.id}
              ref={(el) => {
                targetRefs.current[tg.id] = el;
              }}
              onClick={() => highlightedTargetId === tg.id && setHighlightedTargetId(null)}
              className={`mx-card p-5 space-y-3 transition-all ${
                highlightedTargetId === tg.id ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10' : ''
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-[#1A3A7A]">
                    {translateTerm(tg.period, language)} · {tg.daysLeft} {t('j restants', 'يومًا متبقيًا', 'days left')}
                  </div>
                  <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{tg.commercialName}</h3>
                </div>
                <Trophy className={`w-5 h-5 ${done ? 'text-[#1A3A7A]' : 'text-[#1A3A7A]/50'}`} />
              </div>
              <div className="flex items-baseline justify-between tabular-nums">
                <span className="text-[24px] font-bold text-[#000000] dark:text-white">{pct}%</span>
                <span className="text-xs text-[#64748B]">
                  {tg.achieved} / {tg.goal} {translateTerm(tg.metric, language)}
                </span>
              </div>
              <div className="h-2.5 bg-[#E8EEF8] rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${done ? 'bg-[#1A3A7A]' : 'bg-gradient-to-r from-[#C7D6EA] to-[#FF7A00]'}`} style={{ width: `${pct}%` }} />
              </div>
              <div className="text-xs font-medium text-[#777777]">
                {done
                  ? t('Bravo, objectif atteint !', 'أحسنت، تم تحقيق الهدف!', 'Well done, target achieved!')
                  : t(
                      `Reste ${left} ${tg.metric} pour atteindre l'objectif.`,
                      `تبقّى ${left} ${translateTerm(tg.metric, language)} لتحقيق الهدف.`,
                      `${left} ${translateTerm(tg.metric, language)} remaining to reach the target.`
                    )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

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
