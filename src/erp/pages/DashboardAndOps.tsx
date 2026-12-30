import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Plus,
  Search,
  ScanBarcode,
  ShoppingCart,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  Package,
  Printer,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  History,
  Clock,
  EyeOff,
  Eye,
  FileEdit,
  FileText,
  Download,
  Globe,
  Lock,
  Flame,
  Gift,
  Tag,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../store';
import { getProductDescription, translateTerm } from '../i18n';
import {
  BusinessDocument,
  OfferRecord,
  PaymentMethod,
  Product,
  ProductSize,
  ProductStatus,
  ProductVariant,
  Sale,
  SaleItem,
  StockLocation,
} from '../types';
import { ProductImage, formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { AiInsightsPanel } from '../components/AiInsightsPanel';
import { ProductFormModal } from '../components/ProductFormModal';
import { BulkImportModal } from '../components/BulkImportModal';
import { ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { ParsedProductDraft } from '../utils/localCatalogParser';
import { StockDetailModal } from '../components/StockDetailModal';
import { BreakdownRow, FinanceBreakdownModal } from '../components/FinanceBreakdownModal';
import { buildStockTotalsBreakdown, normSize } from '../utils/variantStock';
import { MISSING_PRICE_MESSAGE, parseNumericValue } from '../utils/documentTotals';
import { getCompanyInfo } from '../utils/companyInfo';
import { OfferFlyerSheet } from '../components/OfferFlyerSheet';
import { PrintLayout } from '../components/PrintLayout';
import {
  formatOfferAmount,
  getCatalogPromoForProduct,
  getTodayIso,
  isOfferAllProducts,
} from '../utils/promoPricing';
import {
  formatDocNumberDisplay,
  getDocYearFromDate,
  getLastDocNumber,
  isDuplicateDocNumber,
  normalizeDocNumberInput,
  peekNextDocNumber,
  recordDocNumber,
} from '../utils/docCounters';
import {
  UNIFIED_PAYMENT_OPTIONS,
  cleanPaymentRef,
  formatPaymentWithRef,
  getPaymentRefConfig,
  normalizePaymentDisplay,
  validatePaymentRef,
} from '../utils/paymentHelpers';

/* ---------------- 1. DASHBOARD ---------------- */
export const DashboardPage: React.FC = () => {
  const { state, canSeeFinance, getStockLevel, setActivePage, setFocusTarget, language, t } = useApp();
  const [stockDetailOpen, setStockDetailOpen] = useState(false);
  const [financeModal, setFinanceModal] = useState<{
    title: string;
    subtitle: string;
    totalAmount: number;
    totalPrefix?: string;
    rows: BreakdownRow[];
    emptyMessage?: string;
    footerActionLabel?: string;
    onFooterAction?: () => void;
  } | null>(null);

  const today = todayDate();
  const salesToday = state.sales.filter((s) => s.date === today);
  const totalToday = salesToday.reduce((a, b) => a + b.total, 0);
  const totalMonth = state.sales.reduce((a, b) => a + b.total, 0);
  const totalWeek = state.sales.slice(0, 4).reduce((a, b) => a + b.total, 0);
  const totalProfit = state.sales.reduce((a, b) => a + b.profit, 0);
  const totalExpenses = state.expenses.reduce((a, b) => a + b.amount, 0);
  const netProfit = totalProfit - totalExpenses;
  const stockRemaining = state.products.reduce((a, p) => a + p.stockShop + p.stockWarehouse, 0);
  const nearOut = state.products.filter((p) => {
    const lvl = getStockLevel(p);
    return lvl.color === 'yellow' || lvl.color === 'red';
  });
  const newOrders = state.orders.filter((o) => o.status === 'Nouveau');
  const monthlyTarget = state.targets.find((x) => x.period === 'Mensuel');
  const targetPct = monthlyTarget ? Math.min(100, Math.round((monthlyTarget.achieved / monthlyTarget.goal) * 100)) : 0;
  const unitShort = t('u.', 'وحدة', 'u.');

  const chartData = [
    { month: translateTerm('Juil', language), ventes: 42000, profit: 11800 },
    { month: translateTerm('Août', language), ventes: 48500, profit: 13900 },
    { month: translateTerm('Sept', language), ventes: 51200, profit: 14700 },
    { month: translateTerm('Oct', language), ventes: 46800, profit: 12900 },
    { month: translateTerm('Nov', language), ventes: 58400, profit: 16800 },
    { month: translateTerm('Déc', language), ventes: Math.max(totalMonth, 62400), profit: Math.max(totalProfit, 18900) },
  ];

  const stockBreakdown = useMemo(
    () => buildStockTotalsBreakdown(state.products, Math.max(1, state.settings.stockLowThreshold || 10)),
    [state.products, state.settings.stockLowThreshold]
  );

  const saleRows = (list: typeof state.sales, field: 'total' | 'profit' = 'total'): BreakdownRow[] =>
    list.map((s) => ({
      id: s.id,
      title: `${formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)} — ${s.clientName}`,
      subtitle: `${s.date} · ${translateTerm(s.payment, language)}`,
      amount: field === 'profit' ? s.profit : s.total,
      amountClass: field === 'profit' ? 'text-emerald-700 dark:text-emerald-300' : undefined,
      meta: s.items.map((it) => `${it.qty}× ${it.name}`).join(' · '),
    }));

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    accent?: boolean;
    orange?: boolean;
    onClick: () => void;
  }> = [
    {
      label: t("Chiffre d'affaires (jour)", 'مبيعات اليوم', "Today's Sales"),
      value: formatMAD(totalToday),
      sub: `${salesToday.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      onClick: () =>
        setFinanceModal({
          title: t("Chiffre d'affaires (jour)", 'مبيعات اليوم', "Today's Sales"),
          subtitle: `${today} · ${salesToday.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
          totalAmount: totalToday,
          rows: saleRows(salesToday),
          emptyMessage: t('Aucune vente enregistrée aujourd’hui.', 'لا توجد مبيعات مسجلة اليوم.', 'No sales recorded today.'),
          footerActionLabel: t('Ouvrir Ventes', 'فتح المبيعات', 'Open Sales'),
          onFooterAction: () => setActivePage('sales'),
        }),
    },
    {
      label: t('Ventes semaine', 'مبيعات الأسبوع', 'Weekly Sales'),
      value: formatMAD(totalWeek),
      sub: `${t('7 derniers jours', 'آخر 7 أيام', 'Last 7 days')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      onClick: () =>
        setFinanceModal({
          title: t('Ventes semaine', 'مبيعات الأسبوع', 'Weekly Sales'),
          subtitle: t('Détail des factures de la semaine', 'تفاصيل فواتير الأسبوع', 'Weekly invoices breakdown'),
          totalAmount: totalWeek,
          rows: saleRows(state.sales.slice(0, 4)),
          footerActionLabel: t('Ouvrir Ventes', 'فتح المبيعات', 'Open Sales'),
          onFooterAction: () => setActivePage('sales'),
        }),
    },
    {
      label: t('Ventes du mois', 'مبيعات الشهر', 'Monthly Sales'),
      value: formatMAD(totalMonth),
      sub: `${state.sales.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      onClick: () =>
        setFinanceModal({
          title: t('Ventes du mois', 'مبيعات الشهر', 'Monthly Sales'),
          subtitle: `${state.sales.length} ${t('facture(s) enregistrée(s)', 'فاتورة مسجلة', 'invoice(s) recorded')}`,
          totalAmount: totalMonth,
          rows: saleRows(state.sales),
          footerActionLabel: t('Voir Rapports', 'عرض التقارير', 'View Reports'),
          onFooterAction: () => setActivePage('reports'),
        }),
    },
    ...(canSeeFinance
      ? [
          {
            label: t('Profit brut', 'الربح الإجمالي', 'Gross Profit'),
            value: formatMAD(totalProfit),
            sub: `${t('Marge moyenne 29%', 'متوسط الهامش 29%', 'Avg. margin 29%')} · ${t('Détail →', 'التفاصيل ←', 'Details →')}`,
            onClick: () =>
              setFinanceModal({
                title: t('Profit brut', 'الربح الإجمالي', 'Gross Profit'),
                subtitle: t('Marge détaillée par facture', 'الهامش التفصيلي لكل فاتورة', 'Margin breakdown by invoice'),
                totalAmount: totalProfit,
                rows: saleRows(state.sales, 'profit'),
              }),
          },
          {
            label: t('Dépenses', 'المصاريف', 'Expenses'),
            value: formatMAD(totalExpenses),
            sub: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
            onClick: () =>
              setFinanceModal({
                title: t('Dépenses', 'المصاريف', 'Expenses'),
                subtitle: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')}`,
                totalAmount: totalExpenses,
                totalPrefix: '−',
                rows: state.expenses.map((ex) => ({
                  id: ex.id,
                  title: translateTerm(ex.category, language),
                  subtitle: translateTerm(ex.description, language),
                  meta: `${ex.date} · ${translateTerm(ex.payment, language)}`,
                  amount: ex.amount,
                  amountPrefix: '−',
                  amountClass: 'text-[#FF7A00]',
                })),
                footerActionLabel: t('Ouvrir Dépenses', 'فتح المصاريف', 'Open Expenses'),
                onFooterAction: () => setActivePage('expenses'),
              }),
          },
          {
            label: t('Profit net', 'الربح الصافي', 'Net Profit'),
            value: formatMAD(netProfit),
            sub: `${t('Ventes − Dépenses', 'المبيعات − المصاريف', 'Sales − Expenses')} · ${t('Détail →', 'التفاصيل ←', 'Details →')}`,
            accent: true,
            onClick: () =>
              setFinanceModal({
                title: t('Profit net', 'الربح الصافي', 'Net Profit'),
                subtitle: t('Profit brut − Total dépenses', 'الربح الإجمالي − إجمالي المصاريف', 'Gross profit − Total expenses'),
                totalAmount: netProfit,
                rows: [
                  {
                    id: 'net-profit',
                    title: t('Profit brut des ventes', 'الربح الإجمالي للمبيعات', 'Gross Profit from Sales'),
                    subtitle: `${state.sales.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
                    amount: totalProfit,
                    amountPrefix: '+',
                    amountClass: 'text-emerald-700',
                  },
                  {
                    id: 'net-expenses',
                    title: t('Total dépenses', 'إجمالي المصاريف', 'Total Expenses'),
                    subtitle: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')}`,
                    amount: totalExpenses,
                    amountPrefix: '−',
                    amountClass: 'text-[#FF7A00]',
                    onClick: () => setActivePage('expenses'),
                  },
                ],
                footerActionLabel: t('Voir Rapports', 'عرض التقارير', 'View Reports'),
                onFooterAction: () => setActivePage('reports'),
              }),
          },
        ]
      : []),
    {
      label: t('Stock restant', 'المخزون المتبقي', 'Remaining Stock'),
      value: `${stockBreakdown.totalUnits} ${unitShort}`,
      sub: `${stockBreakdown.compactSizeSummary} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      onClick: () => setStockDetailOpen(true),
    },
    {
      label: t('Nouvelles commandes', 'الطلبات الجديدة', 'New Orders'),
      value: `${newOrders.length}`,
      sub: `${t('Depuis Site 1', 'من الموقع 1', 'From Website')} · ${t('Ouvrir →', 'فتح ←', 'Open →')}`,
      orange: newOrders.length > 0,
      onClick: () => setActivePage('orders'),
    },
  ];

  const heroProduct =
    state.products.find((p) => p.featured && p.salePrice > 0) ||
    state.products.find((p) => p.salePrice > 0 && p.status === 'Affiché') ||
    state.products.find((p) => p.status === 'Affiché') ||
    state.products[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Tableau de bord', 'لوحة التحكم', 'Dashboard')}
          </h1>
          <p className="text-[14px] font-normal text-[#5A6B7A] dark:text-neutral-300 mt-1">
            {t('Bienvenue, Gérant', 'مرحبًا أيها المدير', 'Welcome back, Manager')} · {t('Vue en temps réel de STE BELHAJ SUD — Agadir', 'نظرة مباشرة على STE BELHAJ SUD — أكادير', 'Real-time overview of STE BELHAJ SUD — Agadir')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setActivePage('sales')}
            className="mx-btn-primary ps-5 pe-2 py-1.5 text-[14px] font-semibold inline-flex items-center gap-2.5"
          >
            <span>{t('Nouvelle Vente', 'بيع جديد', 'New Sale')}</span>
            <span className="w-7 h-7 rounded-full bg-white text-[#0F2A4A] flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </button>
          <button onClick={() => setActivePage('stock')} className="mx-btn-outline px-4 py-2.5 text-[14px] font-semibold">
            {t('Stock', 'المخزون', 'Stock')}
          </button>
          <button onClick={() => setActivePage('growth-2027')} className="px-4 py-2.5 rounded-[14px] bg-[#FFF4E8] border border-[#D6E2F0] text-[#0F2A4A] text-[14px] font-semibold hover:brightness-95 transition">
            {t('Pro 2027', 'برو 2027', 'Pro 2027')}
          </button>
        </div>
      </div>

      {/* Reference HTML BEST SELLER showcase card */}
      {heroProduct && (
        <div className="mx-card p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden min-w-0">
          <div className="space-y-2.5 min-w-0 flex-1">
            <span className="inline-block px-3 py-1 rounded-full bg-[#FF7A00] text-white text-[12px] font-medium uppercase shadow-sm">
              {t('BEST SELLER', 'الأكثر مبيعًا', 'BEST SELLER')}
            </span>
            <div>
              <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start break-words">
                {heroProduct.name}
              </h2>
              <p className="text-[14px] font-normal text-[#5A6B7A] dark:text-neutral-300 mt-0.5 line-clamp-2 max-w-md">
                {getProductDescription(heroProduct, language) || t('Huile moteur premium haute protection — Agadir', 'زيت محرك ممتاز بحماية عالية — أكادير', 'Premium high-protection engine oil — Agadir')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {heroProduct.salePrice > 0 ? (
                <span className="text-[20px] sm:text-[24px] font-bold tabular-nums text-[#FF7A00] break-words">
                  {formatMAD(heroProduct.salePrice)}{' '}
                  <span className="text-[12px] font-medium text-[#5A6B7A]">/ {heroProduct.size}</span>
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full bg-[#F2F6FC] text-[12px] font-semibold text-[#0F2A4A]">
                  {heroProduct.size}
                </span>
              )}
              <button
                onClick={() => setActivePage('products')}
                className="px-4 py-1.5 rounded-full bg-[#F2F6FC] dark:bg-white/10 text-[14px] font-semibold text-[#0F2A4A] dark:text-white hover:bg-[#E8EEF8] transition"
              >
                {t('Voir catalogue', 'عرض الكتالوج', 'View Catalog')}
              </button>
            </div>
          </div>
          <div className="w-24 h-24 sm:w-32 sm:h-32 shrink-0 self-center sm:self-auto rounded-2xl bg-[#FFFFFF] dark:bg-white/5 border border-[#C7D6EA] dark:border-white/10 overflow-hidden flex items-center justify-center p-2">
            <ProductImage src={heroProduct.image} alt={heroProduct.name} className="w-full h-full object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* KPI Grid — every total is clickable for exact breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((k, i) => (
          <button
            key={i}
            type="button"
            onClick={k.onClick}
            className={`text-start mx-card p-4 sm:p-5 flex flex-col justify-between min-w-0 transition cursor-pointer hover:border-[#FF7A00] hover:shadow-[0_10px_24px_-10px_rgba(15,42,74,0.2)] ${ k.accent ? 'bg-[#1A3A7A] text-white border-[#1A3A7A]' : '' }`}
          >
            <div className={`text-[12px] font-medium uppercase break-words ${k.accent ? 'text-white/80' : 'text-[#5A6B7A] dark:text-white/75'}`}>
              {k.label}
            </div>
            <div className={`text-[20px] sm:text-[24px] font-bold tabular-nums mt-2 break-words ${k.accent ? 'text-[#FF7A00]' : k.orange ? 'text-[#FF7A00]' : 'text-[#0F2A4A] dark:text-white'}`}>
              {k.value}
            </div>
            <div className={`text-[12px] font-normal mt-1 break-words ${k.accent ? 'text-white/85' : 'text-[#5A6B7A] dark:text-white/70'}`}>
              {k.sub}
            </div>
          </button>
        ))}
      </div>

      {/* Chart + Target & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="mx-card p-4 sm:p-5 lg:col-span-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-[16px] sm:text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                {t('Comparaison mensuelle (DH)', 'المقارنة الشهرية (د.م)', 'Monthly Comparison (MAD)')}
              </h2>
              <p className="text-[13px] sm:text-[14px] font-normal text-[#5A6B7A] dark:text-neutral-400">
                {t('Ventes & profit sur 6 mois', 'المبيعات والأرباح خلال 6 أشهر', 'Sales & profit over 6 months')}
              </p>
            </div>
            <button onClick={() => setActivePage('reports')} className="text-xs font-semibold text-[#1A3A7A] hover:underline shrink-0">
              {t('Voir rapports', 'عرض التقارير', 'View reports')}
            </button>
          </div>
          <div className="h-[260px] lg:h-[340px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF4" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#777777', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis width={48} tick={{ fill: '#777777', fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => formatMAD(Number(v))}
                  wrapperStyle={{ zIndex: 20, maxWidth: '185px', pointerEvents: 'none' }}
                  contentStyle={{
                    borderRadius: 12,
                    padding: '8px 10px',
                    fontSize: 12,
                    border: '1px solid #D6E2F0',
                    boxShadow: '0 8px 20px -8px rgba(0,0,0,0.12)',
                    whiteSpace: 'normal',
                  }}
                />
                <Bar dataKey="ventes" name={t('Ventes', 'المبيعات', 'Sales')} fill="#1A3A7A" radius={[8, 8, 0, 0]} />
                {canSeeFinance && <Bar dataKey="profit" name={t('Profit', 'الربح', 'Profit')} fill="#FF7A00" radius={[8, 8, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-4">
          <div className="mx-card p-5">
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
              {t('Objectif du mois', 'هدف الشهر', 'Monthly Target')}
            </h2>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-[24px] font-bold tabular-nums text-[#000000] dark:text-white">{targetPct}%</span>
              <span className="text-xs text-[#64748B] tabular-nums">
                {monthlyTarget ? `${formatMAD(monthlyTarget.achieved)} / ${formatMAD(monthlyTarget.goal)}` : '—'}
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#E8EEF8] rounded-full overflow-hidden mt-2.5">
              <div className="h-full rounded-full bg-gradient-to-r from-[#1A3A7A] to-[#FF7A00]" style={{ width: `${targetPct}%` }} />
            </div>
            <button onClick={() => setActivePage('targets')} className="mt-3 text-xs font-semibold text-[#1A3A7A] hover:underline">
              {t('Ouvrir les objectifs →', 'فتح الأهداف ←', 'Open targets →')}
            </button>
          </div>

          <div className="mx-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                {t('Alertes stock', 'تنبيهات المخزون', 'Stock Alerts')}
              </h2>
              <span className="text-xs font-semibold text-[#1A3A7A]">{nearOut.length}</span>
            </div>
            <div className="space-y-2.5">
              {nearOut.slice(0, 4).map((p) => {
                const lvl = getStockLevel(p);
                return (
                  <div key={p.id} className="flex items-center justify-between text-xs pb-2 border-b border-[#F2F6FC] last:border-0 last:pb-0">
                    <div className="min-w-0 pe-2">
                      <div className="font-semibold text-[#0F172A] dark:text-white truncate">{p.name} ({p.size})</div>
                      <div className="text-[#64748B]">
                        {lvl.color === 'red'
                          ? t('Non disponible sur Site 1', 'غير متوفر في الموقع 1', 'Unavailable on Website')
                          : t('Sous le seuil minimal', 'أقل من الحد الأدنى', 'Below minimum threshold')}
                      </div>
                    </div>
                    <span className="font-bold tabular-nums shrink-0 text-[#FF7A00]">
                      {lvl.total} {unitShort}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2027 AI-Powered Insights & Recommendations */}
      <AiInsightsPanel />
      <StockDetailModal
        open={stockDetailOpen}
        initialMode="stock"
        products={state.products}
        lowThreshold={Math.max(1, state.settings.stockLowThreshold || 10)}
        isOwner={canSeeFinance}
        onClose={() => setStockDetailOpen(false)}
        onQuickStockAction={(product, _size, _type) => {
          setFocusTarget({ page: 'stock', id: product.id });
          setActivePage('stock');
        }}
        onOpenProduct={(product) => {
          setFocusTarget({ page: 'products', id: product.id });
          setActivePage('products');
        }}
      />

      <FinanceBreakdownModal
        open={financeModal !== null}
        title={financeModal?.title || ''}
        subtitle={financeModal?.subtitle}
        totalAmount={financeModal?.totalAmount || 0}
        totalPrefix={financeModal?.totalPrefix}
        rows={financeModal?.rows || []}
        emptyMessage={financeModal?.emptyMessage}
        footerActionLabel={financeModal?.footerActionLabel}
        onFooterAction={financeModal?.onFooterAction}
        onClose={() => setFinanceModal(null)}
      />
    </div>
  );
};

/* ---------------- 2. PRODUCTS ---------------- */
export const ProductsPage: React.FC = () => {
  const { state, setState, canSeeFinance, isOwner, canDo, logTaskActivity, currentUser, showToast, triggerBackup, addSecurityLog, getStockLevel, setActivePage, focusTarget, clearFocusTarget, language, t } = useApp();
  const canDeleteProduct = canDo('delete_records');
  const canEditPrices = canDo('edit_prices');
  const [search, setSearch] = useState('');
  const [sizeFilter, setSizeFilter] = useState<'ALL' | ProductSize>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProductStatus>('ALL');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [qrProduct, setQrProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [pdfViewerProduct, setPdfViewerProduct] = useState<Product | null>(null);
  const [bulkImportState, setBulkImportState] = useState<{
    drafts: ParsedProductDraft[];
    fileName: string;
  } | null>(null);
  const [activeCardSize, setActiveCardSize] = useState<Record<string, string>>({});
  const [detailSize, setDetailSize] = useState<string | null>(null);
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<Product | null>(null);
  const [promoFilter, setPromoFilter] = useState<'ALL' | 'PROMO'>('ALL');
  const [viewingOffer, setViewingOffer] = useState<{ offer: OfferRecord; productImage?: string } | null>(null);
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const todayPromoDate = getTodayIso();

  // Open product detail or create modal when navigated from Stock Total detail modal, notification, or global + button
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'products') return;
    if (focusTarget.query === '__QUICK_ADD__') {
      clearFocusTarget();
      setEditing({ size: '5L', status: 'Brouillon', category: 'Huile Moteur', purchasePrice: 0, salePrice: 0 });
      return;
    }
    const matched = focusTarget.id
      ? state.products.find((p) => p.id === focusTarget.id)
      : focusTarget.query
        ? state.products.find((p) =>
            p.name.toLowerCase().includes(focusTarget.query!.toLowerCase())
          )
        : undefined;
    clearFocusTarget();
    if (matched) {
      setDetailProduct(matched);
      setDetailSize(matched.size);
    }
  }, [focusTarget, state.products, clearFocusTarget]);

  const formatTechFileSize = (bytes?: number): string => {
    if (!bytes || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  };

  const getProductVariantRows = (p: Product): ProductVariant[] => {
    const rawVars = Array.isArray(p.variants) ? p.variants : [];
    const totalParentStock = Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
    if (rawVars.length === 0) {
      return [
        {
          id: `${p.id}-main`,
          size: p.size,
          price: Math.max(0, Number(p.salePrice) || 0),
          purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
          stock: totalParentStock,
          barcode: p.barcode || '',
          sku: p.sku || '',
          piecesPerCarton: p.piecesPerCarton,
          image: p.image,
        },
      ];
    }
    const list: ProductVariant[] = rawVars.map((v, idx) => ({
      ...v,
      id: v.id || `${p.id}-v-${idx}`,
      size: (v.size || '').trim() || p.size,
      price: Math.max(0, Number(v.price) || 0),
      purchasePrice:
        v.purchasePrice !== undefined ? Math.max(0, Number(v.purchasePrice) || 0) : undefined,
      stock: Math.max(0, Number(v.stock) || 0),
      barcode: v.barcode || '',
      sku: v.sku || '',
    }));
    // Also recover main product size if missing from legacy variants array
    if (p.size && !list.some((v) => normSize(v.size) === normSize(p.size))) {
      const sumVar = list.reduce((acc, v) => acc + Math.max(0, Number(v.stock) || 0), 0);
      list.unshift({
        id: `${p.id}-main`,
        size: p.size,
        price: Math.max(0, Number(p.salePrice) || 0),
        purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
        stock: Math.max(0, totalParentStock - sumVar),
        barcode: p.barcode || '',
        sku: p.sku || '',
        piecesPerCarton: p.piecesPerCarton,
        image: p.image,
      });
    }
    return list;
  };

  const getProductSizes = (p: Product): string[] => {
    const raw: string[] = [];
    if (Array.isArray(p.variants)) {
      p.variants.forEach((v) => {
        if (v.size?.trim()) raw.push(v.size.trim());
      });
    }
    if (p.size) raw.push(p.size);
    if (Array.isArray(p.images)) {
      p.images.forEach((img) => {
        if (img.size?.trim()) raw.push(img.size.trim());
      });
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of raw) {
      const key = normSize(s);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(s);
    }
    return out;
  };

  const getBestCatalogPromo = (p: Product, overridePrice?: number) => {
    const base =
      typeof overridePrice === 'number' && overridePrice > 0
        ? overridePrice
        : Math.max(0, Number(p.salePrice) || 0);
    return getCatalogPromoForProduct(state.offers, p.id, base, todayPromoDate);
  };

  const activeCatalogPromoItems = useMemo(() => {
    const out: {
      offer: OfferRecord;
      product?: Product;
      title: string;
      subtitle: string;
      image?: string;
      originalPrice: number;
      promoPrice: number;
      badgeShort: string;
      endsAtFormatted: string;
      isAll: boolean;
    }[] = [];

    for (const p of state.products) {
      const promo = getCatalogPromoForProduct(
        state.offers,
        p.id,
        Math.max(0, Number(p.salePrice) || 0),
        todayPromoDate
      );
      if (!promo) continue;
      const img =
        p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url || p.image || undefined;
      out.push({
        offer: promo.offer,
        product: p,
        title: p.name,
        subtitle: promo.offer.title,
        image: img,
        originalPrice: promo.originalPrice,
        promoPrice: promo.promoPrice,
        badgeShort: promo.badgeShort,
        endsAtFormatted: promo.endsAtFormatted,
        isAll: isOfferAllProducts(promo.offer),
      });
    }
    return out;
  }, [state.products, state.offers, todayPromoDate]);

  const promoProductCount = activeCatalogPromoItems.length;

  const filtered = state.products
    .filter((p) => {
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (Array.isArray(p.variants) &&
          p.variants.some(
            (v) =>
              v.barcode?.toLowerCase().includes(q) ||
              v.sku?.toLowerCase().includes(q) ||
              v.size?.toLowerCase().includes(q)
          ));
      const productSizes = getProductSizes(p);
      const matchSize =
        sizeFilter === 'ALL' ||
        productSizes.some((sz) => normSize(sz) === normSize(sizeFilter));
      const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const matchPromo =
        promoFilter === 'ALL' ||
        Boolean(
          getCatalogPromoForProduct(
            state.offers,
            p.id,
            Math.max(0, Number(p.salePrice) || 0),
            todayPromoDate
          )
        );
      return matchQ && matchSize && matchStatus && matchPromo;
    })
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

  const saveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    if (editing.id) {
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === editing.id
            ? {
                ...p,
                ...editing,
                history: [
                  {
                    id: `ph-${Date.now()}`,
                    date: nowTimestamp(),
                    by: currentUser?.name || t('Système', 'النظام', 'System'),
                    action: t('Modifié', 'تم التعديل', 'Updated'),
                    details: `${t('Statut', 'الحالة', 'Status')}: ${translateTerm(editing.status || p.status, language)} · ${t('Prix', 'السعر', 'Price')}: ${editing.salePrice ?? p.salePrice} ${t('DH', 'د.م', 'MAD')}`,
                  },
                  ...p.history,
                ],
              }
            : p
        ),
      }));
      addSecurityLog('Modification Produit', editing.name);
      showToast(t('Produit mis à jour', 'تم تحديث المنتج', 'Product updated'), 'success');
    } else {
      const size = (editing.size || '5L') as ProductSize;
      const defaultImg =
        size === '200L'
          ? '/assets/catalog/cat7_drum_200l.png'
          : size === '5L'
          ? '/assets/catalog/cat4_10w40.png'
          : size === '4L'
          ? '/assets/catalog/cat4_5w30.png'
          : '/assets/catalog/cat3_sae40_5l.png';
      const newP: Product = {
        id: `p-${Date.now()}`,
        sku: editing.sku || `MX-${Date.now().toString().slice(-4)}`,
        barcode: editing.barcode ?? '',
        name: editing.name,
        category: editing.category || 'Huile Moteur',
        size,
        purchasePrice: Number(editing.purchasePrice) || 0,
        salePrice: Number(editing.salePrice) || 0,
        stockShop: Number(editing.stockShop) || 0,
        stockWarehouse: Number(editing.stockWarehouse) || 0,
        stockDamaged: 0,
        isNew: true,
        status: (editing.status || 'Brouillon') as ProductStatus,
        scheduledAt: editing.scheduledAt,
        description: editing.description || '',
        image: editing.image || defaultImg,
        soldThisMonth: 0,
        history: [{ id: `ph-${Date.now()}`, date: nowTimestamp(), by: currentUser?.name || 'Owner', action: t('Créé', 'تم الإنشاء', 'Created'), details: `${t('Statut initial', 'الحالة الأولية', 'Initial status')}: ${translateTerm(editing.status || 'Brouillon', language)}` }],
      };
      setState((prev) => ({ ...prev, products: [newP, ...prev.products] }));
      showToast(t('Nouveau produit ajouté', 'تمت إضافة منتج جديد', 'New product added'), 'success');
    }
    setEditing(null);
  };

  const deleteProduct = (p: Product) => {
    if (!canDeleteProduct) {
      showToast(t('Seul le Gérant (ou rôle autorisé) peut supprimer un produit', 'يمكن للمالك فقط حذف المنتج', 'Only Manager (or authorized role) can delete a product'), 'error');
      return;
    }
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({ ...prev, products: prev.products.filter((x) => x.id !== p.id) }));
    logTaskActivity('Suppression Produit', `${currentUser?.name || 'Utilisateur'} a supprimé ${p.name}`);
    showToast(t(`${p.name} supprimé (backup sauvegardé)`, `تم حذف ${p.name} (تم حفظ نسخة احتياطية)`, `${p.name} deleted (backup saved)`), 'info');
  };

  const extractViscosity = (p: Product) => {
    const match = p.name.match(/\b(\d+W-\d+|SAE\s*\d+|HD\s*\d+|ISO\s*VG|DEX-VI|EP-?\d|MP\d)\b/i);
    if (match) return match[1].toUpperCase();
    return p.gradeType || p.size;
  };

  const getContainerLabel = (size: string) => {
    const s = normSize(size);
    if (s === '200L' || s === '180KGS') return t('Fût', 'برميل', 'Drum');
    if (s === '500GM' || s === '1KGS') return t('Pot', 'علبة', 'Jar');
    if (s === '5KGS' || s === '15KGS') return t('Seau', 'دلو', 'Pail');
    return t('Bidon', 'عبوة', 'Can');
  };

  const buildInfoLine = (p: Product, activeSize: string = p.size) => {
    const parts: string[] = [activeSize, getContainerLabel(activeSize)];
    if (p.specs) {
      const apiMatch = p.specs.match(/API\s+[A-Z0-9/\-]+/i);
      const aceaMatch = p.specs.match(/ACEA\s+[A-Z0-9/\-]+/i);
      const normParts = [apiMatch?.[0], aceaMatch?.[0]].filter(Boolean);
      if (normParts.length > 0) {
        parts.push(normParts.join(' / '));
      } else {
        parts.push(p.specs.split(',')[0].trim());
      }
    } else if (p.gradeType) {
      parts.push(p.gradeType);
    }
    return parts.join(' • ');
  };

  const toComplete = t('à compléter', 'قيد الاستكمال', 'to complete');
  const unitShort = t('u.', 'وحدة', 'u.');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Produits', 'المنتجات', 'Products')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {t(
              'Brouillon · Caché · Affiché (Site 1) · Programmé (ex. Samedi 10:00)',
              'مسودة · مخفي · معروض (الموقع 1) · مجدول (مثال: السبت 10:00)',
              'Draft · Hidden · Published (Website) · Scheduled (e.g. Saturday 10:00)'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setScanOpen(true)} className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
            <ScanBarcode className="w-4 h-4 text-[#1A3A7A]" /> {t('Scanner', 'مسح الباركود', 'Scan')}
          </button>
          {isOwner && (
            <button
              onClick={() => setEditing({ size: '5L', status: 'Brouillon', category: 'Huile Moteur', purchasePrice: 0, salePrice: 0 })}
              className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {t('Ajouter', 'إضافة', 'Add')}
            </button>
          )}
        </div>
      </div>

      {/* Current Offers Banner Section */}
      {activeCatalogPromoItems.length > 0 && (
        <section className="rounded-[20px] border border-[#FF7A00]/35 bg-gradient-to-r from-[#FFF7EE] via-white to-[#FFF4E8] dark:from-[#FF7A00]/15 dark:via-[#163063] dark:to-[#FF7A00]/10 p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#FF7A00] text-white flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F2A4A] dark:text-white leading-tight">
                  🔥 العروض الحالية
                </h2>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
                  {activeCatalogPromoItems.length} {activeCatalogPromoItems.length > 1 ? 'produits en promotion active' : 'produit en promotion active'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPromoFilter((prev) => (prev === 'PROMO' ? 'ALL' : 'PROMO'))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                promoFilter === 'PROMO'
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-[#FF7A00] hover:bg-[#EA6B00] text-white'
              }`}
            >
              {promoFilter === 'PROMO' ? 'عرض الكل' : 'العروض فقط 🔥'}
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1">
            {activeCatalogPromoItems.slice(0, 8).map((item, idx) => (
              <div
                key={`${item.offer.id}-${item.product?.id || idx}`}
                className="min-w-[260px] max-w-[300px] shrink-0 rounded-2xl bg-white dark:bg-[#0F2A4A]/60 border border-[#FF7A00]/25 p-3 flex items-center gap-3 shadow-xs"
              >
                <div className="w-16 h-16 rounded-xl bg-[#F8FAFC] border border-[#E8ECF1] flex items-center justify-center shrink-0 overflow-hidden relative">
                  {item.image ? (
                    <ProductImage src={item.image} alt={item.title} className="w-full h-full object-contain p-1" />
                  ) : (
                    <Gift className="w-7 h-7 text-[#FF7A00]" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded-md bg-[#FF7A00] text-white text-[10px] font-black leading-none shrink-0" dir="ltr">
                      {item.badgeShort}
                    </span>
                    <span className="text-[11px] font-bold text-[#0F2A4A] dark:text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5 tabular-nums text-xs">
                    <span className="text-[#94A3B8] line-through font-medium">
                      {formatOfferAmount(item.originalPrice)} DH
                    </span>
                    <span className="text-emerald-600 font-black">
                      {formatOfferAmount(item.promoPrice)} DH
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#64748B] truncate">
                      Jusqu&apos;au {item.endsAtFormatted}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewingOffer({ offer: item.offer, productImage: item.image })}
                      className="text-[11px] font-extrabold text-[#FF7A00] hover:underline shrink-0 cursor-pointer"
                    >
                      Voir l&apos;offre
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filters */}
      <div className="mx-card p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Chercher nom, SKU ou code-barres...', 'ابحث بالاسم أو SKU أو الباركود...', 'Search name, SKU or barcode...')}
              className="mx-input w-full ps-10 pe-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPromoFilter('ALL')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                promoFilter === 'ALL'
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-[#F2F6FC] text-[#0F2A4A] hover:bg-[#E2EAF4]'
              }`}
            >
              الكل ({state.products.length})
            </button>
            <button
              type="button"
              onClick={() => setPromoFilter('PROMO')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                promoFilter === 'PROMO'
                  ? 'bg-[#FF7A00] text-white shadow-xs'
                  : 'bg-[#FFF4E8] text-[#C25A00] border border-[#FF7A00]/30 hover:bg-[#FFE6CC]'
              }`}
            >
              <span>العروض فقط 🔥</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${promoFilter === 'PROMO' ? 'bg-white/25 text-white' : 'bg-[#FF7A00]/15 text-[#C25A00]'}`}>
                {promoProductCount}
              </span>
            </button>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ProductStatus)}
            className="mx-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">{t('Tous statuts', 'جميع الحالات', 'All statuses')}</option>
            <option value="Affiché">{t('Affiché (Site 1)', 'معروض (الموقع 1)', 'Published (Website)')}</option>
            <option value="Caché">{t('Caché', 'مخفي', 'Hidden')}</option>
            <option value="Brouillon">{t('Brouillon', 'مسودة', 'Draft')}</option>
            <option value="Programmé">{t('Programmé', 'مجدول', 'Scheduled')}</option>
          </select>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['ALL', '1L', '1.8L', '4L', '5L', '20L', '200L', '500GM', '1KGS', '5KGS', '15KGS', '180KGS'] as const).map((sz) => (
            <button
              key={sz}
              onClick={() => {
                setSizeFilter(sz);
                setActiveCardSize({});
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${ sizeFilter === sz ? 'bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#000000] hover:bg-[#E2EAF4]' }`}
            >
              {sz === 'ALL' ? t('Toutes tailles', 'جميع الأحجام', 'All sizes') : sz}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-[18px] border border-[#E8ECF1] py-16 px-6 text-center shadow-[0_4px_20px_-8px_rgba(15,42,74,0.08)]">
          <div className="text-[16px] font-semibold text-[#0F2A4A]">
            {t('Aucun produit trouvé', 'لم يتم العثور على أي منتج', 'No products found')}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filtered.map((p) => {
            const variantRows = getProductVariantRows(p);
            const cardImages = Array.isArray(p.images) ? p.images : [];
            const manualSz = activeCardSize[p.id];
            const effectiveSize =
              (manualSz && variantRows.find((v) => normSize(v.size) === normSize(manualSz))?.size) ||
              (sizeFilter !== 'ALL' &&
                variantRows.find((v) => normSize(v.size) === normSize(sizeFilter))?.size) ||
              variantRows[0]?.size ||
              p.size;

            const activeVariant = variantRows.find(
              (v) => normSize(v.size) === normSize(effectiveSize)
            );
            const activeImgObj =
              cardImages.find((img) => normSize(img.size) === normSize(effectiveSize)) ||
              cardImages.find((img) => img.isPrimary) ||
              cardImages[0];
            const displayImage = activeImgObj?.url || activeVariant?.image || p.image;

            const totalAllVariantsStock = variantRows.reduce(
              (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
              0
            );
            const filteredVariant =
              sizeFilter !== 'ALL'
                ? variantRows.find((v) => normSize(v.size) === normSize(sizeFilter))
                : undefined;
            const badgeStock = filteredVariant
              ? Math.max(0, Number(filteredVariant.stock) || 0)
              : totalAllVariantsStock;

            const stockBadge =
              badgeStock === 0
                ? {
                    label: t('Rupture', 'نفد المخزون', 'Out of stock'),
                    cls: 'bg-red-50 text-red-700 border border-red-200',
                  }
                : badgeStock > 10
                  ? {
                      label: t('En Stock', 'متوفر', 'In Stock'),
                      cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                    }
                  : {
                      label: t('Stock Faible', 'مخزون منخفض', 'Low Stock'),
                      cls: 'bg-orange-50 text-[#FF7A00] border border-orange-200',
                    };
            const viscosity = extractViscosity(p);
            const infoLine =
              variantRows.length > 1
                ? `${variantRows.map((v) => v.size).join(' / ')} • ${p.gradeType || p.category}`
                : buildInfoLine(p, effectiveSize);

            const cardPromo = getBestCatalogPromo(p, activeVariant?.price || p.salePrice);

            return (
              <div
                key={p.id}
                className={`group min-w-0 bg-white rounded-[18px] overflow-hidden flex flex-col shadow-[0_4px_20px_-8px_rgba(15,42,74,0.08),0_1px_4px_rgba(15,42,74,0.04)] hover:-translate-y-1 hover:shadow-[0_14px_30px_-10px_rgba(15,42,74,0.16),0_4px_10px_rgba(15,42,74,0.06)] transition-all duration-200 ease-out border ${
                  cardPromo ? 'border-[#FF7A00]/60' : 'border-[#E8ECF1]'
                }`}
              >
                {/* Top image area */}
                <div className="relative h-[165px] w-full bg-[#F7F8FA] p-4 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailSize(effectiveSize);
                      setDetailProduct(p);
                    }}
                    className="w-full h-full flex items-center justify-center cursor-pointer"
                  >
                    <ProductImage src={displayImage} alt={p.name} className="w-auto h-auto max-h-full max-w-full object-contain" />
                  </button>
                  {cardPromo ? (
                    <>
                      <span
                        title={cardPromo.offer.title}
                        className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#FF7A00] text-white text-[11px] font-black shadow-xs inline-flex items-center gap-1 pointer-events-none"
                        dir="ltr"
                      >
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>{cardPromo.badgeShort} PROMO</span>
                      </span>
                      <span className="absolute bottom-2 end-3 px-2 py-0.5 rounded-full bg-[#0F2A4A]/[0.08] text-[#0F2A4A] text-[10px] font-bold uppercase max-w-[55%] truncate pointer-events-none">
                        {p.category}
                      </span>
                    </>
                  ) : (
                    <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full bg-[#0F2A4A]/[0.08] text-[#0F2A4A] text-[11px] font-bold uppercase max-w-[55%] truncate pointer-events-none">
                      {p.category}
                    </span>
                  )}
                  <span className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap pointer-events-none ${stockBadge.cls}`}>
                    {stockBadge.label}
                  </span>
                  {variantRows.length > 1 && (
                    <span className="absolute bottom-2 start-3 px-2 py-0.5 rounded-full bg-[#0F2A4A]/85 text-white text-[10px] font-bold pointer-events-none">
                      {variantRows.length} {t('tailles', 'أحجام', 'sizes')}
                    </span>
                  )}
                </div>

                {/* Body */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailSize(effectiveSize);
                      setDetailProduct(p);
                    }}
                    className="text-start cursor-pointer"
                  >
                    <h3 className="text-[16px] font-bold text-[#0F2A4A] truncate leading-snug" title={p.name}>
                      {p.name}
                    </h3>
                    <div className="text-[15px] font-bold text-[#0F2A4A]/80 mt-0.5">
                      {viscosity}
                    </div>
                    <div className="text-[12px] text-[#64748B] truncate mt-0.5" title={infoLine}>
                      {infoLine}
                    </div>
                  </button>

                  {cardPromo && (
                    <div className="mt-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FFF4E8] border border-[#FF7A00]/30 text-[11px]">
                      <span className="font-bold text-[#C25A00] truncate">
                        🎁 {cardPromo.offer.title} · Jusqu&apos;au {cardPromo.endsAtFormatted}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingOffer({ offer: cardPromo.offer, productImage: displayImage })}
                        className="font-extrabold text-[#FF7A00] hover:underline shrink-0 cursor-pointer"
                      >
                        Voir
                      </button>
                    </div>
                  )}

                  <div className="border-t border-[#E8ECF1] my-3" />

                  {/* ALL Variants list (visible simultaneously on card) */}
                  <div className="space-y-1.5 flex-1">
                    {variantRows.map((v) => {
                      const isMatchFilter =
                        sizeFilter !== 'ALL' && normSize(v.size) === normSize(sizeFilter);
                      const isSelected = normSize(effectiveSize) === normSize(v.size);
                      const vStock = Math.max(0, Number(v.stock) || 0);
                      const vPrice = Math.max(0, Number(v.price) || 0);
                      const vPromo = vPrice > 0 ? getBestCatalogPromo(p, vPrice) : null;
                      const vStockCls =
                        vStock === 0
                          ? 'text-red-600 bg-red-50 border-red-200'
                          : vStock > 10
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : 'text-[#C2410C] bg-orange-50 border-orange-200';

                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setActiveCardSize((prev) => ({ ...prev, [p.id]: v.size }))}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-start transition-colors cursor-pointer ${
                            isMatchFilter || (variantRows.length > 1 && isSelected)
                              ? 'bg-[#FF7A00]/[0.07] border-[#FF7A00]/60'
                              : 'bg-[#F8FAFD] border-[#E8ECF1] hover:border-[#0F2A4A]/30'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                                isMatchFilter || (variantRows.length > 1 && isSelected)
                                  ? 'bg-[#FF7A00] text-white'
                                  : 'bg-[#0F2A4A] text-white'
                              }`}
                            >
                              {v.size}
                            </span>
                            {vPromo ? (
                              <div className="flex flex-col min-w-0 leading-tight tabular-nums">
                                <div className="flex items-baseline gap-1.5 flex-wrap">
                                  <span className="text-[11px] text-[#94A3B8] line-through font-medium">
                                    {formatMAD(vPromo.originalPrice)}
                                  </span>
                                  <span className="text-[13px] font-black text-emerald-600">
                                    {formatMAD(vPromo.promoPrice)}
                                  </span>
                                </div>
                                <span className="text-[10px] text-[#64748B] font-medium">
                                  Jusqu&apos;au {vPromo.endsAtFormatted}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[13px] font-bold text-[#FF7A00] tabular-nums truncate">
                                {vPrice > 0 ? formatMAD(vPrice) : '—'}
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold tabular-nums shrink-0 ${vStockCls}`}
                          >
                            {t('Stock', 'مخزون', 'Stock')} {vStock}
                          </span>
                        </button>
                      );
                    })}
                    {variantRows.length > 1 && (
                      <div className="flex items-center justify-between px-1 pt-0.5 text-[11px] text-[#64748B]">
                        <span>{t('Stock total', 'المخزون الإجمالي', 'Total stock')}</span>
                        <span className="font-bold text-[#0F2A4A] tabular-nums">
                          {totalAllVariantsStock} {unitShort}
                        </span>
                      </div>
                    )}
                    {canSeeFinance && activeVariant && (activeVariant.purchasePrice || 0) > 0 && (
                      <div className="px-1 text-[11px] text-[#64748B] tabular-nums">
                        {t('Prix Achat', 'سعر الشراء', 'Cost')} ({activeVariant.size}):{' '}
                        {formatMAD(activeVariant.purchasePrice || 0)}
                      </div>
                    )}
                  </div>

                  {/* Buttons Row */}
                  <div className="space-y-2 mt-4 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailSize(effectiveSize);
                        setDetailProduct(p);
                      }}
                      className="w-full py-2 rounded-[12px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isOwner && !canEditPrices) {
                            showToast(t('Accès refusé — tâche Modifier Prix non attribuée', 'تم رفض الوصول — تعديل الأسعار غير مسند', 'Access denied — Edit Prices not assigned'), 'error');
                            return;
                          }
                          setEditing(p);
                        }}
                        className="flex-1 py-2 rounded-[12px] bg-white border border-[#0F2A4A] text-[#0F2A4A] hover:bg-[#0F2A4A]/5 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {t('Modifier', 'تعديل', 'Edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePage('sales')}
                        className="flex-1 py-2 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {t('Vendre', 'بيع', 'Sell')}
                      </button>
                      {canDeleteProduct && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProd(p)}
                          title={t('Supprimer', 'حذف', 'Delete')}
                          aria-label={`Supprimer ${p.name}`}
                          className="p-2 rounded-[12px] border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Product Detail Popup (SKU, Packs, Grades, Normes, QR, History, Delete) */}
      {detailProduct && (
        <ModalPortal
          onClose={() => setDetailProduct(null)}
          ariaLabel={detailProduct.name}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            {/* Sticky Top Header with always-visible 40x40px X button */}
            <div className="sticky top-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/[0.08] text-[#0F2A4A] dark:bg-white/15 dark:text-white text-[11px] font-bold uppercase mb-1">
                  {detailProduct.category}
                </span>
                <h3 className="text-[17px] sm:text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-snug break-words">
                  {detailProduct.name}
                </h3>
              </div>
              <ModalCloseButton
                onClick={() => setDetailProduct(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">

            {(() => {
              const dImgs = Array.isArray(detailProduct.images) ? detailProduct.images : [];
              const dVariantRows = getProductVariantRows(detailProduct);
              const dSizes = dVariantRows.map((v) => v.size);
              const dActiveSize =
                (detailSize && dSizes.find((sz) => normSize(sz) === normSize(detailSize))) ||
                dSizes[0] ||
                detailProduct.size;
              const dVariant = dVariantRows.find(
                (v) => normSize(v.size) === normSize(dActiveSize)
              );
              const dActive =
                dImgs.find((i) => normSize(i.size) === normSize(dActiveSize)) ||
                dImgs.find((i) => i.isPrimary) ||
                dImgs[0];
              const dSrc = dActive?.url || dVariant?.image || detailProduct.image;
              const dTotalStock = dVariantRows.reduce(
                (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
                0
              );
              const dPromo = getBestCatalogPromo(detailProduct, dVariant?.price || detailProduct.salePrice);

              return (
                <>
                  {dPromo && (
                    <div className="rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#F59E0B] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
                      <div className="text-xs sm:text-[13px] font-extrabold leading-snug">
                        🎁 Offre active : {dPromo.badgeShort} jusqu&apos;au {dPromo.endsAtFormatted} — {dPromo.offer.title}
                        {dPromo.isClientTargeted && dPromo.offer.targetClientName && (
                          <span className="ms-1.5 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                            Client : {dPromo.offer.targetClientName}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewingOffer({ offer: dPromo.offer, productImage: dSrc })}
                        className="px-3 py-1.5 rounded-lg bg-white text-[#C25A00] text-[11px] font-black hover:bg-orange-50 shrink-0 cursor-pointer"
                      >
                        Voir l&apos;offre
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="h-[180px] rounded-2xl bg-[#F7F8FA] p-4 flex items-center justify-center relative">
                      <ProductImage src={dSrc} alt={detailProduct.name} className="w-auto h-auto max-h-full max-w-full object-contain" />
                      {dActiveSize && (
                        <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 text-[#0F2A4A] text-[10px] font-bold">
                          {dActiveSize}
                        </span>
                      )}
                    </div>
                    {dSizes.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 justify-center">
                        {dSizes.map((sz) => {
                          const isSel = normSize(dActiveSize) === normSize(sz);
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setDetailSize(sz)}
                              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                                isSel
                                  ? 'bg-[#FF7A00] text-white'
                                  : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E2E8F0]'
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* ALL Variants Section */}
                  <div className="rounded-xl border border-[#E8ECF1] bg-[#F8FAFD] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#0F2A4A]/[0.05] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F2A4A] text-xs">
                        {t('Variantes & Tailles', 'الأحجام والمتغيرات', 'Variants & Sizes')} ({dVariantRows.length})
                      </span>
                      <span className="text-[11px] font-bold text-[#0F2A4A] tabular-nums">
                        {t('Total stock', 'إجمالي المخزون', 'Total stock')}: {dTotalStock} {unitShort}
                      </span>
                    </div>

                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="border-b border-[#E8ECF1] text-[#64748B]">
                            <th className="px-3 py-2 text-start font-bold">{t('Taille', 'الحجم', 'Size')}</th>
                            <th className="px-3 py-2 text-start font-bold">SKU</th>
                            <th className="px-3 py-2 text-start font-bold">EAN</th>
                            <th className="px-3 py-2 text-end font-bold">{t('Prix Vente', 'سعر البيع', 'Price')}</th>
                            <th className="px-3 py-2 text-end font-bold">{t('Stock', 'المخزون', 'Stock')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dVariantRows.map((v) => {
                            const isSel = normSize(dActiveSize) === normSize(v.size);
                            const vStock = Math.max(0, Number(v.stock) || 0);
                            return (
                              <tr
                                key={v.id}
                                onClick={() => setDetailSize(v.size)}
                                className={`border-b border-[#EEF2F6] last:border-0 cursor-pointer transition-colors ${
                                  isSel ? 'bg-[#FF7A00]/[0.07]' : 'hover:bg-white'
                                }`}
                              >
                                <td className="px-3 py-2.5">
                                  <span className="px-2 py-0.5 rounded-md bg-[#0F2A4A] text-white font-bold">
                                    {v.size}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 font-medium text-[#0F2A4A] tabular-nums">
                                  {v.sku || detailProduct.sku || '—'}
                                </td>
                                <td className="px-3 py-2.5 text-[#475569] tabular-nums">
                                  {v.barcode || detailProduct.barcode || toComplete}
                                </td>
                                <td className="px-3 py-2.5 text-end font-bold tabular-nums">
                                  {(() => {
                                    const vp = v.price > 0 ? getBestCatalogPromo(detailProduct, v.price) : null;
                                    if (vp) {
                                      return (
                                        <div className="flex flex-col items-end leading-tight">
                                          <span className="text-[10px] text-[#94A3B8] line-through font-medium">
                                            {formatMAD(vp.originalPrice)}
                                          </span>
                                          <span className="text-emerald-600 font-black">
                                            {formatMAD(vp.promoPrice)}
                                          </span>
                                        </div>
                                      );
                                    }
                                    return (
                                      <span className="text-[#FF7A00]">
                                        {v.price > 0 ? formatMAD(v.price) : '—'}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="px-3 py-2.5 text-end tabular-nums">
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-bold ${
                                      vStock === 0
                                        ? 'bg-red-50 text-red-600'
                                        : vStock > 10
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-orange-50 text-[#C2410C]'
                                    }`}
                                  >
                                    {vStock} {unitShort}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile cards */}
                    <div className="sm:hidden divide-y divide-[#E8ECF1]">
                      {dVariantRows.map((v) => {
                        const isSel = normSize(dActiveSize) === normSize(v.size);
                        const vStock = Math.max(0, Number(v.stock) || 0);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setDetailSize(v.size)}
                            className={`w-full p-3 text-start space-y-1.5 ${
                              isSel ? 'bg-[#FF7A00]/[0.07]' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-md bg-[#0F2A4A] text-white font-bold">
                                  {v.size}
                                </span>
                                {(() => {
                                  const vp = v.price > 0 ? getBestCatalogPromo(detailProduct, v.price) : null;
                                  if (vp) {
                                    return (
                                      <span className="inline-flex items-baseline gap-1.5 tabular-nums">
                                        <span className="text-[10px] text-[#94A3B8] line-through font-medium">
                                          {formatMAD(vp.originalPrice)}
                                        </span>
                                        <span className="font-black text-emerald-600">
                                          {formatMAD(vp.promoPrice)}
                                        </span>
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className="font-bold text-[#FF7A00] tabular-nums">
                                      {v.price > 0 ? formatMAD(v.price) : '—'}
                                    </span>
                                  );
                                })()}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold tabular-nums ${
                                  vStock === 0
                                    ? 'bg-red-50 text-red-600'
                                    : vStock > 10
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-orange-50 text-[#C2410C]'
                                }`}
                              >
                                {vStock} {unitShort}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] text-[#64748B] tabular-nums">
                              <span>SKU: <strong className="text-[#0F2A4A]">{v.sku || detailProduct.sku || '—'}</strong></span>
                              <span>EAN: <strong className="text-[#0F2A4A]">{v.barcode || detailProduct.barcode || toComplete}</strong></span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 bg-[#F8FAFD] border border-[#E8ECF1] rounded-xl p-3.5">
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Nom du produit', 'اسم المنتج', 'Product Name')}</div>
                      <div className="font-bold text-[#0F2A4A]">{detailProduct.name}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Marque', 'العلامة التجارية', 'Brand')}</div>
                      <div className="font-semibold text-[#0F2A4A]">{detailProduct.brand || 'MOTORXIA'}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Catégorie', 'الفئة', 'Category')}</div>
                      <div className="font-semibold text-[#0F2A4A]">{detailProduct.category}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Statut', 'الحالة', 'Status')}</div>
                      <div className="font-semibold text-[#0F2A4A]">
                        {translateTerm(detailProduct.status, language)}
                        {detailProduct.status === 'Programmé' && detailProduct.scheduledAt ? ` (${detailProduct.scheduledAt})` : ''}
                      </div>
                    </div>
                    {detailProduct.availablePacks && (
                      <div className="col-span-2">
                        <div className="text-[#64748B] font-medium">{t('Packs', 'العبوات', 'Packs')}</div>
                        <div className="font-semibold text-[#0F2A4A]">{detailProduct.availablePacks}</div>
                      </div>
                    )}
                    {detailProduct.viscosityGrades && (
                      <div className="col-span-2">
                        <div className="text-[#64748B] font-medium">{t('Grades', 'درجات اللزوجة', 'Grades')}</div>
                        <div className="font-semibold text-[#0F2A4A]">{detailProduct.viscosityGrades}</div>
                      </div>
                    )}
                    {detailProduct.specs && (
                      <div className="col-span-2">
                        <div className="text-[#64748B] font-medium">{t('Normes', 'المعايير', 'Specs')}</div>
                        <div className="font-semibold text-[#0F2A4A]">{detailProduct.specs}</div>
                      </div>
                    )}
                    <div className="col-span-2">
                      <div className="text-[#64748B] font-medium">{t('Stock Magasin / Dépôt', 'المخزون متجر / مستودع', 'Shop / Depot Stock')}</div>
                      <div className="font-semibold text-[#0F2A4A] tabular-nums">
                        {detailProduct.stockShop} / {detailProduct.stockWarehouse} {unitShort}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}

            <div className="rounded-xl border border-[#E8ECF1] bg-white p-3.5 space-y-1">
              <div className="text-[11px] font-bold text-[#64748B]">{t('Description', 'الوصف', 'Description')}</div>
              <p className="text-xs text-[#334155] leading-relaxed whitespace-pre-wrap">
                {getProductDescription(detailProduct, language) || '—'}
              </p>
            </div>

            {/* Dedicated Fiche Technique section inside Admin Product Detail */}
            {detailProduct.techSheetUrl && (isOwner || detailProduct.techSheetVisibility !== 'hidden') && (() => {
              const vis = detailProduct.techSheetVisibility || 'internal';
              return (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#FF7A00] shrink-0" />
                      <span className="font-bold text-[#0F2A4A] text-xs truncate">
                        Fiche Technique
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${
                        vis === 'public'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : vis === 'hidden'
                            ? 'bg-slate-100 text-slate-600 border border-slate-200'
                            : 'bg-orange-50 text-[#FF7A00] border border-orange-200'
                      }`}
                    >
                      {vis === 'public' ? (
                        <>
                          <Globe className="w-3 h-3" /> Public
                        </>
                      ) : vis === 'hidden' ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Masquée
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" /> Interne
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-[#64748B] truncate max-w-[240px]">
                      {detailProduct.techSheetName || 'fiche-technique.pdf'} · {formatTechFileSize(detailProduct.techSheetSize)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => { setPdfViewerProduct(detailProduct); setDetailProduct(null); }}
                        className="px-3 py-1.5 rounded-lg bg-[#0F2A4A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileEdit className="w-3 h-3" /> Voir PDF
                      </button>
                      <a
                        href={detailProduct.techSheetUrl}
                        download={detailProduct.techSheetName || `fiche-${detailProduct.sku}.pdf`}
                        className="px-3 py-1.5 rounded-lg border border-[#0F2A4A] text-[#0F2A4A] bg-white hover:bg-[#0F2A4A]/5 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> Télécharger
                      </a>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8ECF1]">
              <button
                type="button"
                onClick={() => { setQrProduct(detailProduct); setDetailProduct(null); }}
                className="mx-btn-outline px-3.5 py-2 text-xs font-semibold"
              >
                {t('QR / Code', 'QR / الرمز', 'QR / Code')}
              </button>
              <button
                type="button"
                onClick={() => { setHistoryProduct(detailProduct); setDetailProduct(null); }}
                className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1"
              >
                <History className="w-3.5 h-3.5" /> {t('Historique', 'السجل', 'History')}
              </button>
              {(isOwner || canEditPrices) && (
                <button
                  type="button"
                  onClick={() => { setEditing(detailProduct); setDetailProduct(null); }}
                  className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" /> {t('Modifier', 'تعديل', 'Edit')}
                </button>
              )}
              {canDeleteProduct && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProd(detailProduct)}
                  className="ms-auto px-3.5 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> {t('Supprimer', 'حذف', 'Delete')}
                </button>
              )}
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Mandatory Delete Confirmation for Products */}
      <ConfirmActionModal
        open={Boolean(confirmDeleteProd)}
        variant="danger"
        zIndexClass="z-[135]"
        title="Supprimer le produit ?"
        message={`Es-tu sûr de vouloir supprimer le produit ${confirmDeleteProd?.name || ''} ?`}
        details={confirmDeleteProd ? `Marque : ${confirmDeleteProd.brand || 'MOTORXIA'} · Catégorie : ${confirmDeleteProd.category} · SKU : ${confirmDeleteProd.sku}` : undefined}
        cancelLabel="Annuler"
        confirmLabel="Oui, Supprimer"
        onCancel={() => setConfirmDeleteProd(null)}
        onConfirm={() => {
          if (confirmDeleteProd) {
            deleteProduct(confirmDeleteProd);
            if (detailProduct?.id === confirmDeleteProd.id) setDetailProduct(null);
          }
          setConfirmDeleteProd(null);
        }}
      />

      {/* A4 Promo Flyer Viewer from Products / Catalogue */}
      {viewingOffer && (
        <ModalPortal
          onClose={() => setViewingOffer(null)}
          zIndexClass="z-[140]"
          ariaLabel={`Offre ${viewingOffer.offer.title}`}
          overlayClassName="mx-print-portal bg-slate-100 flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              🎁 {viewingOffer.offer.title}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> طباعة / PDF
              </button>
              <button
                type="button"
                onClick={() => setViewingOffer(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full py-6 px-2 flex flex-col items-center print:p-0"
          >
            <OfferFlyerSheet
              offer={viewingOffer.offer}
              company={company}
              productImage={viewingOffer.productImage}
            />
          </div>
        </ModalPortal>
      )}

      {/* Full Professional Add/Edit Modal */}
      {editing && (
        <ProductFormModal
          initialProduct={editing}
          onClose={() => setEditing(null)}
          onBulkExtracted={(drafts, fileName) => {
            setEditing(null);
            setBulkImportState({ drafts, fileName });
          }}
        />
      )}

      {/* Bulk Smart Import Review Modal */}
      {bulkImportState && (
        <BulkImportModal
          initialDrafts={bulkImportState.drafts}
          fileName={bulkImportState.fileName}
          onClose={() => setBulkImportState(null)}
          onSaved={() => setBulkImportState(null)}
        />
      )}

      {/* Attached Datasheet PDF / Image Viewer */}
      {pdfViewerProduct && pdfViewerProduct.techSheetUrl && (
        <ModalPortal
          onClose={() => setPdfViewerProduct(null)}
          ariaLabel={`Fiche Technique — ${pdfViewerProduct.name}`}
          zIndexClass="z-[100]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] shadow-2xl w-full max-w-4xl h-[calc(100dvh-20px)] sm:h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-5 py-3.5 bg-[#0F2A4A] text-white flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-white truncate">
                  Fiche Technique — {pdfViewerProduct.name}
                </h3>
                <p className="text-[11px] text-white/70 truncate">
                  {pdfViewerProduct.techSheetName || 'Document joint'}
                  {pdfViewerProduct.techSheetSize ? ` · ${formatTechFileSize(pdfViewerProduct.techSheetSize)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pdfViewerProduct.techSheetUrl}
                  download={pdfViewerProduct.techSheetName || `fiche-${pdfViewerProduct.sku}.pdf`}
                  className="hidden sm:inline-flex px-3 py-2 rounded-lg bg-[#FF7A00] text-white text-xs font-bold"
                >
                  Télécharger
                </a>
                <ModalCloseButton
                  onClick={() => setPdfViewerProduct(null)}
                  label={t('Fermer', 'إغلاق', 'Close')}
                />
              </div>
            </div>
            <div className="flex-1 min-h-0 bg-[#F2F4F7] overflow-hidden flex items-center justify-center">
              {pdfViewerProduct.techSheetMime === 'application/pdf' ? (
                <iframe
                  title={pdfViewerProduct.techSheetName || 'Fiche technique PDF'}
                  src={pdfViewerProduct.techSheetUrl}
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={pdfViewerProduct.techSheetUrl}
                  alt={pdfViewerProduct.techSheetName || 'Fiche technique'}
                  className="max-w-full max-h-full object-contain p-4"
                />
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* QR / Barcode Modal */}
      {qrProduct && (
        <ModalPortal
          onClose={() => setQrProduct(null)}
          ariaLabel={`QR ${qrProduct.name}`}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-xs p-5 sm:p-6 text-center space-y-4 shadow-2xl max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.4] text-start break-words flex-1 min-w-0">
                {qrProduct.name} ({qrProduct.size})
              </h3>
              <ModalCloseButton
                onClick={() => setQrProduct(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="mx-auto w-fit p-3 bg-white border border-[#D6E2F0] rounded-2xl">
              <QRCodeSVG value={qrProduct.barcode || qrProduct.sku} size={150} fgColor="#000000" />
            </div>
            <div className="text-xs tabular-nums text-[#777777]">
              {qrProduct.barcode || t('EAN à compléter', 'EAN قيد الاستكمال', 'EAN to complete')} · {qrProduct.salePrice > 0 ? formatMAD(qrProduct.salePrice) : t('Prix à compléter', 'السعر قيد الاستكمال', 'Price to complete')}
            </div>
            <button type="button" onClick={() => setQrProduct(null)} className="mx-btn-primary w-full py-2.5 text-xs font-semibold cursor-pointer">
              {t('Fermer', 'إغلاق', 'Close')}
            </button>
          </div>
        </ModalPortal>
      )}

      {/* History Modal */}
      {historyProduct && (
        <ModalPortal
          onClose={() => setHistoryProduct(null)}
          ariaLabel={`${t('Historique', 'السجل', 'History')} ${historyProduct.name}`}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-md max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] text-start break-words min-w-0 flex-1">
                {t('Historique', 'السجل', 'History')} · {historyProduct.name}
              </h3>
              <ModalCloseButton
                onClick={() => setHistoryProduct(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-2.5">
              {historyProduct.history.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] text-xs">
                  <div className="flex justify-between gap-2 font-semibold text-[#000000]">
                    <span>{h.action}</span>
                    <span className="tabular-nums text-[11px] font-normal text-[#64748B] shrink-0">{h.date}</span>
                  </div>
                  <div className="text-[#334155] mt-0.5 break-words">{h.details} — <span className="text-[#1A3A7A]">{h.by}</span></div>
                </div>
              ))}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Simulated Barcode Scanner Modal */}
      {scanOpen && (
        <ModalPortal
          onClose={() => setScanOpen(false)}
          ariaLabel={t('Scanner code-barres / QR', 'مسح الباركود / QR', 'Scan Barcode / QR')}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-sm max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ScanBarcode className="w-5 h-5 text-[#1A3A7A] shrink-0" />
                <h3 className="text-[15px] font-semibold text-[#0F2A4A] dark:text-white leading-snug text-start truncate">
                  {t('Scanner code-barres / QR', 'مسح الباركود / QR', 'Scan Barcode / QR')}
                </h3>
              </div>
              <ModalCloseButton
                onClick={() => setScanOpen(false)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 text-center">
              <p className="text-xs text-[#64748B]">
                {t('Sélectionnez un produit pour simuler la lecture caméra :', 'اختر منتجًا لمحاكاة قراءة الكاميرا:', 'Select a product to simulate camera scanning:')}
              </p>
              <div className="space-y-1.5 text-start">
                {state.products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSearch(p.barcode || p.sku);
                      setScanOpen(false);
                      showToast(`${t('Code scanné', 'تم مسح الرمز', 'Scanned code')} : ${p.name}`, 'success');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] hover:bg-[#E2EAF4] border border-[#D6E2F0] text-xs flex justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-medium text-[#000000] truncate">{p.name} ({p.size})</span>
                    <span className="tabular-nums text-[#64748B] shrink-0">{p.barcode ? p.barcode.slice(-5) : toComplete}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setScanOpen(false)} className="mx-btn-outline w-full py-2.5 text-xs font-semibold cursor-pointer">
                {t('Fermer', 'إغلاق', 'Close')}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

/* ---------------- 3. STOCK ---------------- */
export { StockPage } from './StockPage';

/* ---------------- 4. SALES + QUICK SALE ---------------- */
export const SalesPage: React.FC = () => {
  const { state, setState, currentUser, canSeeFinance, canDo, logTaskActivity, focusTarget, clearFocusTarget, showToast, setPrintDoc, triggerBackup, language, t } = useApp();
  const canDeleteSale = canDo('delete_records');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [clientId, setClientId] = useState<string>(state.clients[0]?.id || '');
  const [payment, setPayment] = useState<PaymentMethod>('Espèces');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentRefError, setPaymentRefError] = useState<string | null>(null);
  const currentSaleYear = getDocYearFromDate(todayDate());
  const [invoiceNumberInput, setInvoiceNumberInput] = useState<string>(() =>
    peekNextDocNumber('Facture', state.documents, state.sales, currentSaleYear)
  );
  const [isInvoiceDirty, setIsInvoiceDirty] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [city, setCity] = useState('Marrakech Centre');
  const [scanCode, setScanCode] = useState('');
  const [plafondBlock, setPlafondBlock] = useState<string | null>(null);
  const [detailSale, setDetailSale] = useState<Sale | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [editSaleNumError, setEditSaleNumError] = useState<string | null>(null);
  const [editSalePayRefError, setEditSalePayRefError] = useState<string | null>(null);
  const [confirmDeleteSale, setConfirmDeleteSale] = useState<Sale | null>(null);
  const [confirmEditSale, setConfirmEditSale] = useState<Sale | null>(null);
  const [salesPrintOpen, setSalesPrintOpen] = useState(false);
  const salesPrintAreaRef = useRef<HTMLDivElement | null>(null);

  const companyInfo = useMemo(() => getCompanyInfo(state.settings), [state.settings]);

  const salesPrintPages = useMemo(() => {
    const ROWS_PER_PAGE = 18;
    const LAST_PAGE_MAX_WITH_TOTALS = 14;
    const allSales = state.sales;
    if (allSales.length === 0) return [[]] as Sale[][];
    if (allSales.length <= LAST_PAGE_MAX_WITH_TOTALS) return [allSales];

    const pages: Sale[][] = [];
    for (let i = 0; i < allSales.length; i += ROWS_PER_PAGE) {
      pages.push(allSales.slice(i, i + ROWS_PER_PAGE));
    }
    const lastPage = pages[pages.length - 1];
    if (lastPage.length > LAST_PAGE_MAX_WITH_TOTALS) {
      pages.push([]);
    }
    return pages;
  }, [state.sales]);

  const salesPrintTotals = useMemo(() => {
    const totalAmount = state.sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const totalProfit = state.sales.reduce((sum, s) => sum + (Number(s.profit) || 0), 0);
    return { count: state.sales.length, totalAmount, totalProfit };
  }, [state.sales]);

  useEffect(() => {
    if (!salesPrintOpen) return;
    document.body.classList.add('mx-printing-modal', 'format-a4', 'orient-portrait');
    document.body.classList.remove('format-ticket', 'orient-landscape');

    const handleAfterPrint = () => {
      document.body.classList.remove('mx-printing-modal');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('mx-printing-modal', 'format-a4', 'orient-portrait');
    };
  }, [salesPrintOpen]);

  const triggerSalesListPrint = () => {
    const container = salesPrintAreaRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.height <= 0 || !container.innerText.trim()) return;

    document.body.classList.add('mx-printing-modal', 'format-a4', 'orient-portrait');
    document.body.classList.remove('format-ticket', 'orient-landscape');

    const imgs = Array.from(container.querySelectorAll('img'));
    const waitForImages = imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
    );

    Promise.all(waitForImages).then(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
        });
      });
    });
  };

  const suggestedNextInvoice = useMemo(
    () => peekNextDocNumber('Facture', state.documents, state.sales, currentSaleYear),
    [state.documents, state.sales, currentSaleYear]
  );
  const lastInvoiceNumber = useMemo(
    () => getLastDocNumber('Facture', state.documents, state.sales, currentSaleYear),
    [state.documents, state.sales, currentSaleYear]
  );

  useEffect(() => {
    if (!isInvoiceDirty) {
      setInvoiceNumberInput(suggestedNextInvoice);
    }
  }, [suggestedNextInvoice, isInvoiceDirty]);

  const paymentRefCfg = getPaymentRefConfig(payment);
  const liveInvoiceCandidate = normalizeDocNumberInput(
    'Facture',
    invoiceNumberInput.trim() || suggestedNextInvoice,
    currentSaleYear
  );
  const isInvoiceDuplicateLive = Boolean(
    invoiceNumberInput.trim() &&
      isDuplicateDocNumber(
        'Facture',
        liveInvoiceCandidate,
        state.documents,
        state.sales,
        undefined,
        undefined,
        currentSaleYear
      )
  );

  const executeDeleteSale = (sale: Sale) => {
    const displayNum = formatDocNumberDisplay('Facture', sale.invoiceNumber, sale.date);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== sale.id),
    }));
    logTaskActivity('Suppression Vente', `${currentUser?.name || 'Utilisateur'} a supprimé la vente ${displayNum} (${sale.clientName})`);
    if (detailSale?.id === sale.id) setDetailSale(null);
    showToast(`Vente ${displayNum} supprimée`, 'info');
  };

  const executeEditSale = (updated: Sale) => {
    const oldSale = state.sales.find((s) => s.id === updated.id);
    const editYear = getDocYearFromDate(updated.date);
    const normInv =
      normalizeDocNumberInput('Facture', updated.invoiceNumber, editYear) || updated.invoiceNumber;
    const cleanedSale: Sale = {
      ...updated,
      invoiceNumber: normInv,
      paymentReference: cleanPaymentRef(updated.payment, updated.paymentReference),
    };
    const oldDisplay = oldSale
      ? formatDocNumberDisplay('Facture', oldSale.invoiceNumber, oldSale.date)
      : '';
    const matchesOldDoc = (d: BusinessDocument) =>
      d.type === 'Facture' &&
      oldSale &&
      (d.number === oldSale.invoiceNumber ||
        formatDocNumberDisplay('Facture', d.number, d.date) === oldDisplay);
    const nextSales = state.sales.map((s) => (s.id === cleanedSale.id ? cleanedSale : s));
    const nextDocs = state.documents.map((d) =>
      matchesOldDoc(d)
        ? {
            ...d,
            number: cleanedSale.invoiceNumber,
            payment: cleanedSale.payment,
            paymentReference: cleanedSale.paymentReference,
            partyName: cleanedSale.clientName,
            city: cleanedSale.city,
          }
        : d
    );
    recordDocNumber('Facture', cleanedSale.invoiceNumber, nextDocs, nextSales, cleanedSale.date);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => (s.id === cleanedSale.id ? cleanedSale : s)),
      documents: prev.documents.map((d) =>
        matchesOldDoc(d)
          ? {
              ...d,
              number: cleanedSale.invoiceNumber,
              payment: cleanedSale.payment,
              paymentReference: cleanedSale.paymentReference,
              partyName: cleanedSale.clientName,
              city: cleanedSale.city,
            }
          : d
      ),
    }));
    logTaskActivity('Modification Vente', `${currentUser?.name || 'Utilisateur'} a modifié la vente ${cleanedSale.invoiceNumber} (${cleanedSale.clientName})`);
    if (detailSale?.id === cleanedSale.id) setDetailSale(cleanedSale);
    setEditingSale(null);
    setEditSaleNumError(null);
    setEditSalePayRefError(null);
    showToast(`Vente ${cleanedSale.invoiceNumber} mise à jour`, 'success');
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'sales' || !focusTarget.id) return;
    const targetClient = state.clients.find((c) => c.id === focusTarget.id);
    clearFocusTarget();
    if (!targetClient) return;
    setClientId(targetClient.id);
    setPlafondBlock(null);
    if (targetClient.preferredPayment === 'Crédit') setPayment('Crédit');
    else if (targetClient.preferredPayment === 'Virement') setPayment('Virement');
    else if (targetClient.preferredPayment === 'Espèces') setPayment('Espèces');
    const matchedZone = state.settings.deliveryZones.find((z) =>
      z.city.toLowerCase().includes(targetClient.city.toLowerCase())
    );
    if (matchedZone) setCity(matchedZone.city);
    showToast(`Nouvelle vente pour : ${targetClient.name}`, 'info');
  }, [focusTarget, state.clients, state.settings.deliveryZones, clearFocusTarget, showToast]);

  const selectedClient = state.clients.find((c) => c.id === clientId);
  const subtotal = useMemo(() => cart.reduce((a, it) => a + it.qty * it.unitSalePrice, 0), [cart]);
  const costTotal = useMemo(() => cart.reduce((a, it) => a + it.qty * it.unitPurchasePrice, 0), [cart]);
  const zone = state.settings.deliveryZones.find((z) => z.city === city);
  const deliveryFee = subtotal === 0 ? 0 : subtotal >= state.settings.freeDeliveryThreshold ? 0 : zone?.price || 0;
  const tva = state.settings.tvaEnabled ? Math.round(subtotal * (state.settings.tvaRate / 100)) : 0;
  const total = subtotal + deliveryFee + tva;
  const profit = subtotal - costTotal;
  const unitShort = t('u.', 'وحدة', 'u.');
  const toComplete = t('à compléter', 'قيد الاستكمال', 'to complete');

  const getSaleVariants = (p: Product): ProductVariant[] => {
    const rawVars = Array.isArray(p.variants) ? p.variants : [];
    const totalParentStock = Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
    if (rawVars.length === 0) return [];
    const list: ProductVariant[] = rawVars.map((v, idx) => ({
      ...v,
      id: v.id || `${p.id}-sv-${idx}`,
      size: (v.size || '').trim() || p.size,
      price: Math.max(0, parseNumericValue(v.price)),
      purchasePrice:
        v.purchasePrice !== undefined ? Math.max(0, parseNumericValue(v.purchasePrice)) : parseNumericValue(p.purchasePrice),
      stock: Math.max(0, parseNumericValue(v.stock)),
      barcode: v.barcode || '',
      sku: v.sku || '',
    }));
    if (p.size && !list.some((v) => normSize(v.size) === normSize(p.size))) {
      const sumVar = list.reduce((acc, v) => acc + Math.max(0, parseNumericValue(v.stock)), 0);
      list.unshift({
        id: `${p.id}-sv-main`,
        size: p.size,
        price: Math.max(0, parseNumericValue(p.salePrice)),
        purchasePrice: Math.max(0, parseNumericValue(p.purchasePrice)),
        stock: Math.max(0, totalParentStock - sumVar),
        barcode: p.barcode || '',
        sku: p.sku || '',
      });
    }
    return list;
  };

  const getCartKey = (productId: string, size: string) => `${productId}::${normSize(size)}`;

  const getVariantAvailStock = (p: Product, size: string): number => {
    const sv = getSaleVariants(p);
    if (sv.length > 0) {
      const matched = sv.find((v) => normSize(v.size) === normSize(size));
      return matched ? Math.max(0, parseNumericValue(matched.stock)) : 0;
    }
    return Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
  };

  const addProductToCart = (p: Product, variant?: ProductVariant) => {
    const targetSize = variant?.size || p.size;
    const rawVarPrice = variant ? parseNumericValue(variant.price) : 0;
    const parentFallback =
      !variant || normSize(variant.size) === normSize(p.size) ? parseNumericValue(p.salePrice) : 0;
    const unitSalePrice = Math.max(0, rawVarPrice > 0 ? rawVarPrice : parentFallback);
    const unitPurchasePrice = variant
      ? Math.max(0, parseNumericValue(variant.purchasePrice ?? p.purchasePrice))
      : Math.max(0, parseNumericValue(p.purchasePrice));
    const availStock = variant
      ? Math.max(0, parseNumericValue(variant.stock))
      : getVariantAvailStock(p, targetSize);

    if (unitSalePrice <= 0) {
      showToast(MISSING_PRICE_MESSAGE, 'error');
    }

    if (availStock <= 0) {
      showToast(
        t(
          `${p.name} (${targetSize}) est en rupture de stock`,
          `${p.name} (${targetSize}) غير متوفر بالمخزون`,
          `${p.name} (${targetSize}) is out of stock`
        ),
        'error'
      );
      return;
    }

    const key = getCartKey(p.id, targetSize);
    const existing = cart.find((i) => getCartKey(i.productId, i.size) === key);
    if (existing && existing.qty >= availStock) {
      showToast(
        t(
          `Stock maximum atteint pour ${p.name} (${targetSize}) : ${availStock} ${unitShort}`,
          `تم بلوغ الحد الأقصى للمخزون لـ ${p.name} (${targetSize}): ${availStock}`,
          `Maximum stock reached for ${p.name} (${targetSize}): ${availStock}`
        ),
        'info'
      );
      return;
    }

    setPlafondBlock(null);
    setCart((prev) => {
      const ex = prev.find((i) => getCartKey(i.productId, i.size) === key);
      if (ex) {
        return prev.map((i) =>
          getCartKey(i.productId, i.size) === key ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          size: targetSize as ProductSize,
          qty: 1,
          unitSalePrice,
          unitPurchasePrice,
        },
      ];
    });
  };

  const handleScanEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    const codeLower = code.toLowerCase();

    // Check variant barcode / SKU first so scanning 1L vs 5L adds the exact variant
    for (const p of state.products) {
      const sv = getSaleVariants(p);
      const matchedVar = sv.find(
        (v) =>
          (v.barcode && v.barcode.trim() === code) ||
          (v.sku && v.sku.trim().toLowerCase() === codeLower)
      );
      if (matchedVar) {
        addProductToCart(p, matchedVar);
        setScanCode('');
        showToast(`${t('Ajouté', 'تمت الإضافة', 'Added')} : ${p.name} (${matchedVar.size})`, 'success');
        return;
      }
    }

    const p = state.products.find(
      (x) => x.barcode === code || x.sku.toLowerCase() === codeLower
    );
    if (p) {
      const sv = getSaleVariants(p);
      const defaultVar = sv.find((v) => normSize(v.size) === normSize(p.size)) || sv[0];
      addProductToCart(p, defaultVar);
      setScanCode('');
      showToast(
        `${t('Ajouté', 'تمت الإضافة', 'Added')} : ${p.name} (${defaultVar?.size || p.size})`,
        'success'
      );
    } else {
      showToast(t('Code-barres introuvable', 'الباركود غير موجود', 'Barcode not found'), 'error');
    }
  };

  const finalizeSale = (overridePayment?: PaymentMethod) => {
    if (cart.length === 0) return;
    const pay = overridePayment || payment;

    if (pay === 'Crédit' && selectedClient) {
      const nextDebt = selectedClient.debt + total;
      if (nextDebt > selectedClient.creditLimit) {
        setPlafondBlock(
          t(
            `Client dépasse le plafond (${formatMAD(nextDebt)} > ${formatMAD(selectedClient.creditLimit)}). Il doit payer l'ancien d'abord.`,
            `تجاوز العميل سقف الائتمان (${formatMAD(nextDebt)} > ${formatMAD(selectedClient.creditLimit)}). يجب سداد الدين السابق أولاً.`,
            `Client exceeds credit limit (${formatMAD(nextDebt)} > ${formatMAD(selectedClient.creditLimit)}). Previous balance must be settled first.`
          )
        );
        return;
      }
      if (nextDebt >= selectedClient.creditLimit * 0.8) {
        showToast(
          t(
            `Alerte 80% : ${selectedClient.name} proche du plafond (${formatMAD(selectedClient.creditLimit - nextDebt)} restants)`,
            `تنبيه 80%: ${selectedClient.name} قريب من السقف (متبقٍ ${formatMAD(selectedClient.creditLimit - nextDebt)})`,
            `80% Alert: ${selectedClient.name} is near limit (${formatMAD(selectedClient.creditLimit - nextDebt)} remaining)`
          ),
          'info'
        );
      }
    }

    const saleDateStr = todayDate();
    const saleYear = getDocYearFromDate(saleDateStr);
    const invNum = normalizeDocNumberInput(
      'Facture',
      invoiceNumberInput.trim() || suggestedNextInvoice,
      saleYear
    );
    if (!invNum) {
      setInvoiceError('Veuillez saisir un N° de facture');
      return;
    }
    if (isDuplicateDocNumber('Facture', invNum, state.documents, state.sales, undefined, undefined, saleYear)) {
      setInvoiceNumberInput(invNum);
      setInvoiceError('Ce numéro existe déjà !');
      showToast('Ce numéro existe déjà !', 'error');
      return;
    }
    const payErr = validatePaymentRef(pay, paymentRef);
    if (payErr) {
      setPaymentRefError(payErr);
      showToast(payErr, 'error');
      return;
    }
    setInvoiceError(null);
    setPaymentRefError(null);
    const cleanedRef = cleanPaymentRef(pay, paymentRef);

    const ts = nowTimestamp();
    const saleObj: Sale = {
      id: `s-${Date.now()}`,
      invoiceNumber: invNum,
      date: todayDate(),
      clientId: selectedClient?.id,
      clientName: selectedClient?.name || t('Client Passage', 'عميل عابر', 'Walk-in Client'),
      commercialId: currentUser?.id || 'u-owner',
      commercialName: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
      items: cart,
      subtotal,
      deliveryFee,
      tva,
      total,
      costTotal,
      profit,
      payment: pay,
      paymentReference: cleanedRef,
      city,
    };

    const doc: BusinessDocument = {
      id: `doc-${Date.now()}`,
      number: invNum,
      type: 'Facture',
      date: todayDate(),
      partyName: selectedClient?.name || t('Client Passage', 'عميل عابر', 'Walk-in Client'),
      partyType: 'Client',
      city,
      address: selectedClient?.address || t('Comptoir Magasin', 'المتجر', 'Shop Counter'),
      phone: selectedClient?.phone || state.settings.phone,
      items: cart.map((it) => ({ productId: it.productId, name: `${it.name} (${it.size})`, qty: it.qty, unitPrice: it.unitSalePrice })),
      subtotal,
      deliveryFee,
      tvaRate: state.settings.tvaEnabled ? state.settings.tvaRate : 0,
      tvaAmount: tva,
      total,
      payment: pay,
      paymentReference: cleanedRef,
      createdBy: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
    };

    const nextSales = [saleObj, ...state.sales];
    const nextDocs = [doc, ...state.documents];
    recordDocNumber('Facture', invNum, nextDocs, nextSales, saleDateStr);

    setState((prev) => ({
      ...prev,
      sales: [saleObj, ...prev.sales],
      documents: [doc, ...prev.documents],
      products: prev.products.map((p) => {
        const lines = cart.filter((c) => c.productId === p.id);
        if (lines.length === 0) return p;

        const totalQtySold = lines.reduce((sum, l) => sum + l.qty, 0);
        const fromShop = Math.min(p.stockShop, totalQtySold);
        const rem = totalQtySold - fromShop;

        let nextVariants = p.variants;
        if (Array.isArray(p.variants) && p.variants.length > 0) {
          nextVariants = p.variants.map((v) => {
            const qtyForVariant = lines
              .filter((l) => normSize(l.size) === normSize(v.size))
              .reduce((sum, l) => sum + l.qty, 0);
            if (qtyForVariant <= 0) return v;
            return {
              ...v,
              stock: Math.max(0, (Number(v.stock) || 0) - qtyForVariant),
            };
          });
        }

        return {
          ...p,
          variants: nextVariants,
          stockShop: Math.max(0, p.stockShop - fromShop),
          stockWarehouse: Math.max(0, p.stockWarehouse - rem),
          soldThisMonth: p.soldThisMonth + totalQtySold,
        };
      }),
      clients: prev.clients.map((c) =>
        c.id === selectedClient?.id
          ? {
              ...c,
              debt: pay === 'Crédit' ? c.debt + total : c.debt,
              debtSince: pay === 'Crédit' && !c.debtSince ? todayDate() : c.debtSince,
              purchasesCount: c.purchasesCount + 1,
              totalSpent: c.totalSpent + total,
              loyaltyPoints: c.loyaltyPoints + Math.floor(total / 100),
              lastPurchase: todayDate(),
            }
          : c
      ),
      stockMovements: [
        ...cart.map((it, idx) => ({
          id: `sm-${Date.now()}-${idx}-${it.productId}`,
          type: 'OUT' as const,
          productId: it.productId,
          productName: `${it.name} (${it.size})`,
          size: it.size,
          qty: it.qty,
          unitPrice: it.unitSalePrice,
          totalPrice: it.qty * it.unitSalePrice,
          who: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
          party: selectedClient?.name || t('Client Passage', 'عميل عابر', 'Walk-in Client'),
          location: 'Magasin' as StockLocation,
          timestamp: ts,
          note: `${t('Vente rapide', 'بيع سريع', 'Quick sale')} ${invNum}`,
        })),
        ...prev.stockMovements,
      ],
    }));

    triggerBackup('Cloud Auto', 'Vente / Stock');
    setCart([]);
    setPlafondBlock(null);
    setPaymentRef('');
    setPaymentRefError(null);
    setInvoiceError(null);
    setIsInvoiceDirty(false);
    setInvoiceNumberInput(peekNextDocNumber('Facture', nextDocs, nextSales, saleYear));
    showToast(
      t(
        `Vente validée · Facture ${invNum} créée & stock mis à jour`,
        `تم تأكيد البيع · إنشاء الفاتورة ${invNum} وتحديث المخزون`,
        `Sale completed · Invoice ${invNum} created & stock updated`
      ),
      'success'
    );
    if (state.settings.autoPrintOnSale) {
      setPrintDoc(doc);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Ventes & Vente Rapide', 'المبيعات والبيع السريع', 'Sales & Quick Sale')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
          {t(
            'Scanner → Vendre → Facture auto · Stock déduit · Contrôle plafond crédit',
            'مسح → بيع → فاتورة تلقائية · خصم المخزون · مراقبة سقف الائتمان',
            'Scan → Sell → Auto Invoice · Stock deducted · Credit limit check'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Product Quick Pick */}
        <div className="lg:col-span-2 space-y-4">
          <form onSubmit={handleScanEnter} className="mx-card p-3 flex items-center gap-2">
            <ScanBarcode className="w-5 h-5 text-[#1A3A7A] ms-1 shrink-0" />
            <input
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder={t('Scanner code-barres ou taper SKU (ex: MX-SAE40-1L)...', 'امسح الباركود أو أدخل SKU...', 'Scan barcode or enter SKU (e.g. MX-SAE40-1L)...')}
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
            <button type="submit" className="mx-btn-primary px-4 py-1.5 text-xs font-semibold">{t('Ajouter', 'إضافة', 'Add')}</button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {state.products.map((p) => {
              const saleVariants = getSaleVariants(p);
              const totalStock =
                saleVariants.length > 0
                  ? saleVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0)
                  : p.stockShop + p.stockWarehouse;

              if (saleVariants.length > 0) {
                return (
                  <div
                    key={p.id}
                    className={`mx-card p-3 text-start flex flex-col justify-between gap-2 ${
                      totalStock <= 0 ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-14 h-14 bg-[#F8FAFD] rounded-xl p-1 flex items-center justify-center shrink-0">
                        <ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-[#000000] dark:text-white line-clamp-2 leading-snug">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                          {saleVariants.length} {t('tailles', 'أحجام', 'sizes')} · {totalStock} {unitShort}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {saleVariants.map((v) => {
                        const vStock = Math.max(0, Number(v.stock) || 0);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={vStock <= 0}
                            onClick={() => addProductToCart(p, v)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] hover:border-[#FF7A00] hover:bg-[#FF7A00]/[0.06] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span className="px-1.5 py-0.5 rounded-md bg-[#0F2A4A] text-white text-[10px] font-bold shrink-0">
                                {v.size}
                              </span>
                              <span className="font-bold text-[#1A3A7A] tabular-nums truncate">
                                {v.price > 0 ? formatMAD(v.price) : '—'}
                              </span>
                            </span>
                            <span className="text-[10px] font-semibold text-[#64748B] tabular-nums shrink-0">
                              {vStock} {unitShort}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p)}
                  disabled={totalStock <= 0}
                  className="mx-card p-3 text-start hover:border-[#1A3A7A] disabled:opacity-50 transition-all flex flex-col justify-between cursor-pointer"
                >
                  <div className="h-24 bg-[#F8FAFD] rounded-xl p-1.5 mb-2 flex items-center justify-center">
                    <ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain" />
                  </div>
                  <div>
                    <div className="font-semibold text-xs text-[#000000] dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex justify-between items-baseline mt-1">
                      <span className="text-sm font-bold tabular-nums text-[#1A3A7A]">
                        {p.salePrice > 0 ? formatMAD(p.salePrice) : '—'}
                      </span>
                      <span className="text-[10px] text-[#64748B] tabular-nums">{p.size} · {totalStock} {unitShort}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="mx-card p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{t('Panier rapide', 'السلة السريعة', 'Quick Cart')}</h2>
            <span className="text-xs font-semibold text-[#1A3A7A] tabular-nums">
              {cart.reduce((a, b) => a + b.qty, 0)} {t('art.', 'منتج', 'item(s)')}
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] border border-dashed border-[#D6E2F0] rounded-2xl">
              {t('Cliquez sur un produit ou scannez un code-barres', 'انقر على منتج أو امسح الباركود', 'Click a product or scan a barcode')}
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {cart.map((it) => {
                const key = getCartKey(it.productId, it.size);
                const prod = state.products.find((pr) => pr.id === it.productId);
                const maxAvail = prod ? getVariantAvailStock(prod, it.size) : it.qty;
                return (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#F2F6FC]">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#000000] truncate">
                        {it.name} <span className="text-[#FF7A00]">({it.size})</span>
                      </div>
                      <div className="text-[#64748B] tabular-nums">{formatMAD(it.unitSalePrice)} / {unitShort}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((x) =>
                                getCartKey(x.productId, x.size) === key
                                  ? { ...x, qty: Math.max(0, x.qty - 1) }
                                  : x
                              )
                              .filter((x) => x.qty > 0)
                          )
                        }
                        className="w-6 h-6 rounded-full bg-[#F2F6FC] text-[#000000] font-bold cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-bold tabular-nums">{it.qty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (it.qty >= maxAvail) {
                            showToast(
                              t(
                                `Stock max atteint (${maxAvail})`,
                                `الحد الأقصى للمخزون (${maxAvail})`,
                                `Max stock reached (${maxAvail})`
                              ),
                              'info'
                            );
                            return;
                          }
                          setCart((prev) =>
                            prev.map((x) =>
                              getCartKey(x.productId, x.size) === key
                                ? { ...x, qty: x.qty + 1 }
                                : x
                            )
                          );
                        }}
                        className="w-6 h-6 rounded-full bg-[#F2F6FC] text-[#000000] font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-[#000000]">{t('Client', 'العميل', 'Client')}</span>
              <select value={clientId} onChange={(e) => { setClientId(e.target.value); setPlafondBlock(null); }} className="mx-input w-full px-3 py-2">
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({t('Dette', 'الدين', 'Debt')}: {c.debt}/{c.creditLimit} {t('DH', 'د.م', 'MAD')})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-[#000000]">{t('Livraison', 'التوصيل', 'Delivery')}</span>
              <select value={city} onChange={(e) => setCity(e.target.value)} className="mx-input w-full px-3 py-2">
                {state.settings.deliveryZones.map((z) => (
                  <option key={z.id} value={z.city}>{z.city} ({z.price} {t('DH', 'د.م', 'MAD')})</option>
                ))}
              </select>
            </label>
          </div>

          {plafondBlock && (
            <div className="p-3 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {t('Crédit bloqué', 'تم حظر البيع الآجل', 'Credit Blocked')}
              </div>
              <p>{plafondBlock}</p>
              <button onClick={() => finalizeSale('Espèces')} className="px-3 py-1.5 rounded-full bg-[#FF7A00] text-white font-semibold">
                {t('Vendre Cash à la place', 'البيع نقدًا بدلاً من ذلك', 'Sell for Cash Instead')}
              </button>
            </div>
          )}

          <div className="border-t border-[#E2EAF4] pt-3 space-y-1 text-xs tabular-nums">
            <div className="flex justify-between"><span>{t('Sous-total', 'المجموع الفرعي', 'Subtotal')}</span><span>{formatMAD(subtotal)}</span></div>
            <div className="flex justify-between">
              <span>{t('Livraison', 'التوصيل', 'Delivery')} {subtotal >= state.settings.freeDeliveryThreshold && subtotal > 0 ? t('(offerte)', '(مجاني)', '(free)') : ''}</span>
              <span>{formatMAD(deliveryFee)}</span>
            </div>
            {tva > 0 && <div className="flex justify-between"><span>{t('TVA', 'ضريبة القيمة المضافة', 'VAT')} ({state.settings.tvaRate}%)</span><span>{formatMAD(tva)}</span></div>}
            <div className="flex justify-between text-base font-bold text-[#000000] pt-1">
              <span>{t('TOTAL', 'الإجمالي', 'TOTAL')}</span><span>{formatMAD(total)}</span>
            </div>
            {canSeeFinance && cart.length > 0 && (
              <div className="flex justify-between text-[11px] text-[#1A3A7A] pt-1">
                <span>{t('Profit estimé', 'الربح المتوقع', 'Est. profit')} ({t('Achat', 'التكلفة', 'Cost')} {formatMAD(costTotal)})</span>
                <span className="font-bold">+{formatMAD(profit)}</span>
              </div>
            )}
          </div>

          {/* Unified N° Facture & Mode de paiement right above "Vendre & Créer Facture" */}
          <div className="border-t border-[#E2EAF4] pt-3 space-y-2.5 text-xs">
            <label className="block space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0F2A4A] dark:text-white">N° Facture</span>
                <span className="text-[10px] text-[#64748B] tabular-nums">
                  Dernière : {lastInvoiceNumber || 'Aucune'}
                </span>
              </div>
              <input
                type="text"
                value={invoiceNumberInput}
                onChange={(e) => {
                  setInvoiceNumberInput(e.target.value);
                  setIsInvoiceDirty(true);
                  setInvoiceError(null);
                }}
                onBlur={() => {
                  if (invoiceNumberInput.trim()) {
                    setInvoiceNumberInput(
                      normalizeDocNumberInput('Facture', invoiceNumberInput, currentSaleYear)
                    );
                  } else {
                    setInvoiceNumberInput(suggestedNextInvoice);
                    setIsInvoiceDirty(false);
                  }
                }}
                placeholder={suggestedNextInvoice}
                className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                  isInvoiceDuplicateLive || invoiceError ? 'border-red-500 ring-1 ring-red-400' : ''
                }`}
              />
              {(isInvoiceDuplicateLive || invoiceError) && (
                <span className="block text-[10px] font-bold text-red-600">
                  {invoiceError || 'Ce numéro existe déjà !'}
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A] dark:text-white">Mode de paiement</span>
              <select
                value={normalizePaymentDisplay(payment)}
                onChange={(e) => {
                  const nextPay = e.target.value as PaymentMethod;
                  setPayment(nextPay);
                  setPlafondBlock(null);
                  setPaymentRefError(null);
                  if (nextPay === 'Espèces') setPaymentRef('');
                }}
                className="mx-input w-full px-3 py-2"
              >
                {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            {paymentRefCfg.show && (
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A] dark:text-white">
                  {paymentRefCfg.label}{' '}
                  {paymentRefCfg.required && <span className="text-red-600">*</span>}
                </span>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => {
                    setPaymentRef(e.target.value);
                    setPaymentRefError(null);
                  }}
                  placeholder={paymentRefCfg.placeholder}
                  className={`mx-input w-full px-3 py-2 tabular-nums ${
                    paymentRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                />
                {paymentRefError && (
                  <span className="block text-[10px] font-bold text-red-600">
                    {paymentRefError}
                  </span>
                )}
              </label>
            )}
          </div>

          <button
            disabled={cart.length === 0 || isInvoiceDuplicateLive}
            onClick={() => finalizeSale()}
            className="mx-btn-primary w-full py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" /> {t('Vendre & Créer Facture', 'بيع وإنشاء فاتورة', 'Complete Sale & Invoice')}
          </button>
        </div>
      </div>

      {/* Recent Sales — Cards on mobile, Table on desktop */}
      <div className="mx-card p-4 sm:p-5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{t('Dernières ventes', 'آخر المبيعات', 'Recent Sales')}</h2>
          <button
            type="button"
            onClick={() => setSalesPrintOpen(true)}
            disabled={state.sales.length === 0}
            className="mx-btn-outline px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-3.5 h-3.5" /> {t('Imprimer liste', 'طباعة القائمة', 'Print List')}
          </button>
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.sales.map((s) => (
            <div key={s.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)}</div>
                  <div className="text-[#64748B] tabular-nums">{s.date}</div>
                </div>
                <div className="text-end shrink-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{formatMAD(s.total)}</div>
                  {canSeeFinance && <div className="text-[11px] font-semibold text-[#1A3A7A] dark:text-[#FF7A00] tabular-nums">+{formatMAD(s.profit)}</div>}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10">
                <div className="min-w-0 text-[#334155] dark:text-slate-200">
                  <span className="font-medium break-words">{s.clientName}</span> · {normalizePaymentDisplay(s.payment)}
                  {s.paymentReference?.trim() && (
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      {formatPaymentWithRef(s.payment, s.paymentReference, 'list')}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailSale(s)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0F2A4A] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditSaleNumError(null);
                      setEditSalePayRefError(null);
                      setEditingSale({
                        ...s,
                        invoiceNumber: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                        payment: normalizePaymentDisplay(s.payment) as PaymentMethod,
                      });
                    }}
                    className="p-1.5 rounded-lg bg-[#FF7A00]/10 text-[#FF7A00] hover:bg-[#FF7A00] hover:text-white cursor-pointer"
                    title="Modifier"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {canDeleteSale && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSale(s)}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-600 hover:text-white cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPrintDoc({
                        id: s.id,
                        number: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                        type: 'Facture',
                        date: s.date,
                        partyName: s.clientName,
                        partyType: 'Client',
                        city: s.city,
                        address: s.city,
                        phone: state.settings.phone,
                        items: s.items.map((i) => ({ productId: i.productId, name: `${i.name} (${i.size})`, qty: i.qty, unitPrice: i.unitSalePrice })),
                        subtotal: s.subtotal,
                        deliveryFee: s.deliveryFee,
                        tvaRate: 0,
                        tvaAmount: s.tva,
                        total: s.total,
                        payment: s.payment,
                        paymentReference: s.paymentReference,
                        createdBy: s.commercialName,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[#1A3A7A] dark:text-white font-semibold hover:underline shrink-0 px-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Facture', 'الفاتورة', 'Invoice')}</th>
                <th className="py-2 px-2 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2 px-2 text-start">{t('Client', 'العميل', 'Client')}</th>
                <th className="py-2 px-2 text-start">{t('Paiement', 'الدفع', 'Payment')}</th>
                <th className="py-2 px-2 text-end">{t('Total', 'الإجمالي', 'Total')}</th>
                {canSeeFinance && <th className="py-2 px-2 text-end">{t('Profit', 'الربح', 'Profit')}</th>}
                <th className="py-2 ps-2 text-end">{t('Action', 'إجراء', 'Action')}</th>
              </tr>
            </thead>
            <tbody>
              {state.sales.map((s) => (
                <tr key={s.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 font-semibold text-[#000000] tabular-nums">{formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)}</td>
                  <td className="py-2.5 px-2 tabular-nums text-[#64748B]">{s.date}</td>
                  <td className="py-2.5 px-2">{s.clientName}</td>
                  <td className="py-2.5 px-2">
                    <div>{normalizePaymentDisplay(s.payment)}</div>
                    {s.paymentReference?.trim() && (
                      <div className="text-[11px] text-[#64748B] tabular-nums">
                        {formatPaymentWithRef(s.payment, s.paymentReference, 'list')}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-end tabular-nums font-bold">{formatMAD(s.total)}</td>
                  {canSeeFinance && <td className="py-2.5 px-2 text-end tabular-nums text-[#1A3A7A] font-semibold">+{formatMAD(s.profit)}</td>}
                  <td className="py-2.5 ps-2 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailSale(s)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F2A4A] hover:bg-[#163B66] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditSaleNumError(null);
                          setEditSalePayRefError(null);
                          setEditingSale({
                            ...s,
                            invoiceNumber: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                            payment: normalizePaymentDisplay(s.payment) as PaymentMethod,
                          });
                        }}
                        title="Modifier"
                        className="p-1.5 rounded-lg bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {canDeleteSale && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSale(s)}
                          title="Supprimer"
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            id: s.id,
                            number: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                            type: 'Facture',
                            date: s.date,
                            partyName: s.clientName,
                            partyType: 'Client',
                            city: s.city,
                            address: s.city,
                            phone: state.settings.phone,
                            items: s.items.map((i) => ({ productId: i.productId, name: `${i.name} (${i.size})`, qty: i.qty, unitPrice: i.unitSalePrice })),
                            subtotal: s.subtotal,
                            deliveryFee: s.deliveryFee,
                            tvaRate: 0,
                            tvaAmount: s.tva,
                            total: s.total,
                            payment: s.payment,
                            paymentReference: s.paymentReference,
                            createdBy: s.commercialName,
                          })
                        }
                        title={t('Imprimer', 'طباعة', 'Print')}
                        className="p-1.5 rounded-lg text-[#1A3A7A] hover:bg-[#F2F6FC] cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sales List Global A4 Print Modal */}
      {salesPrintOpen && (
        <ModalPortal
          onClose={() => setSalesPrintOpen(false)}
          ariaLabel="Impression Liste des Ventes"
          zIndexClass="z-[140]"
          overlayClassName="mx-print-portal bg-[#0F2A4A]/70 backdrop-blur-xs flex flex-col overflow-hidden"
        >
          <div
            className="no-print shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white border-b border-[#D6E2F0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Printer className="w-4 h-4 text-[#FF7A00] shrink-0" />
              <span className="font-bold text-sm text-[#0F2A4A] truncate">
                Liste des Ventes ({salesPrintTotals.count}) — {salesPrintPages.length} page{salesPrintPages.length > 1 ? 's' : ''} A4
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={triggerSalesListPrint}
                className="mx-btn-primary px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Imprimer / PDF
              </button>
              <ModalCloseButton onClick={() => setSalesPrintOpen(false)} label="Fermer l'aperçu d'impression" />
            </div>
          </div>

          <div
            className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#E2EAF4]/70"
            onClick={(e) => e.stopPropagation()}
          >
            <div ref={salesPrintAreaRef} className="print-area space-y-6">
              {salesPrintPages.map((pageRows, pageIdx) => {
                const pageNumber = pageIdx + 1;
                const totalPages = salesPrintPages.length;
                const isLastPage = pageNumber === totalPages;
                const rowOffset = pageIdx * 18;
                const formattedToday = (() => {
                  const raw = getTodayIso();
                  const parts = raw.split('-');
                  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : todayDate();
                })();

                return (
                  <PrintLayout
                    key={`sales-print-page-${pageNumber}`}
                    company={companyInfo}
                    headerLeft={`LISTE DES VENTES (${salesPrintTotals.count})`}
                    headerCenter={`Agadir, Le : ${formattedToday}`}
                    pageNumber={pageNumber}
                    totalPages={totalPages}
                    continuationText="Suite page suivante..."
                  >
                    <div className="flex flex-col flex-1 min-h-0" style={{ color: '#000000' }}>
                      {/* Compact title on Page 1 only */}
                      {pageNumber === 1 && (
                        <div className="mb-2 border-b border-[#0B3D91] pb-1.5 shrink-0">
                          <h1
                            className="text-center font-bold tracking-wide"
                            style={{ color: '#000000', fontSize: '16px', lineHeight: 1.25 }}
                          >
                            Historique des Ventes — سجل المبيعات
                          </h1>
                          <p className="text-center text-[10.5px]" style={{ color: '#000000' }}>
                            {companyInfo.name} · {salesPrintTotals.count} vente{salesPrintTotals.count > 1 ? 's' : ''} enregistrée{salesPrintTotals.count > 1 ? 's' : ''}
                          </p>
                        </div>
                      )}

                      {pageRows.length > 0 ? (
                        <table
                          className="print-table text-[10px]"
                          style={{ color: '#000000', borderCollapse: 'collapse' }}
                        >
                          <thead>
                            <tr style={{ backgroundColor: '#F1F5F9', color: '#000000' }}>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-center font-bold"
                                style={{ width: '5%', color: '#000000', fontSize: '9.5px' }}
                              >
                                N°
                              </th>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-left font-bold"
                                style={{ width: '17%', color: '#000000', fontSize: '9.5px' }}
                              >
                                N° Facture
                              </th>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-center font-bold"
                                style={{ width: '12%', color: '#000000', fontSize: '9.5px' }}
                              >
                                Date
                              </th>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-left font-bold"
                                style={{ width: '24%', color: '#000000', fontSize: '9.5px' }}
                              >
                                Client
                              </th>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-left font-bold"
                                style={{ width: '16%', color: '#000000', fontSize: '9.5px' }}
                              >
                                Employé
                              </th>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-center font-bold"
                                style={{ width: '12%', color: '#000000', fontSize: '9.5px' }}
                              >
                                Paiement
                              </th>
                              <th
                                className="border border-[#334155] px-1.5 py-1 text-right font-bold"
                                style={{ width: '14%', color: '#000000', fontSize: '9.5px' }}
                              >
                                Total DH
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {pageRows.map((s, idx) => (
                              <tr key={s.id} style={{ color: '#000000' }}>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1 text-center tabular-nums"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {rowOffset + idx + 1}
                                </td>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1 font-semibold tabular-nums whitespace-nowrap"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)}
                                </td>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1 text-center tabular-nums whitespace-nowrap"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {s.date}
                                </td>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {s.clientName}
                                </td>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {s.commercialName || '—'}
                                </td>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1 text-center"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {normalizePaymentDisplay(s.payment)}
                                </td>
                                <td
                                  className="border border-[#94A3B8] px-1.5 py-1 text-right font-bold tabular-nums whitespace-nowrap"
                                  style={{ color: '#000000', fontSize: '9.5px' }}
                                >
                                  {formatMAD(s.total)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-2 text-[10.5px] font-semibold" style={{ color: '#000000' }}>
                          {state.sales.length === 0 ? 'Aucune vente enregistrée.' : 'Récapitulatif général & signatures (suite)'}
                        </div>
                      )}

                      {/* Totals & Signatures — ONLY on last page */}
                      {isLastPage && (
                        <div className="mt-auto pt-3 shrink-0" style={{ color: '#000000' }}>
                          <div className="grid grid-cols-12 gap-3 items-stretch mb-3">
                            <div
                              className="col-span-7 border border-[#0B3D91] rounded-sm px-3 py-2 flex flex-col justify-center"
                              style={{ backgroundColor: '#F8FAFC', color: '#000000' }}
                            >
                              <div className="text-[10px] font-bold uppercase mb-0.5" style={{ color: '#000000' }}>
                                Résumé Général des Ventes
                              </div>
                              <div className="text-[11px]" style={{ color: '#000000' }}>
                                Nombre total de ventes : <strong>{salesPrintTotals.count}</strong>
                              </div>
                              {canSeeFinance && (
                                <div className="text-[11px]" style={{ color: '#000000' }}>
                                  Marge / Profit total : <strong className="tabular-nums">{formatMAD(salesPrintTotals.totalProfit)}</strong>
                                </div>
                              )}
                            </div>
                            <div
                              className="col-span-5 border-2 border-[#0B3D91] rounded-sm px-3 py-2 flex flex-col justify-center items-end"
                              style={{ backgroundColor: '#FFFFFF', color: '#000000' }}
                            >
                              <div className="text-[10px] font-bold uppercase" style={{ color: '#000000' }}>
                                Total Général T.T.C
                              </div>
                              <div className="text-[16px] font-extrabold tabular-nums" style={{ color: '#000000' }}>
                                {formatMAD(salesPrintTotals.totalAmount)}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-8 pt-2 text-center text-[10.5px]" style={{ color: '#000000' }}>
                            <div>
                              <div className="font-bold mb-6" style={{ color: '#000000' }}>Responsable Commercial</div>
                              <div className="border-t border-[#334155] pt-1 mx-6" style={{ color: '#000000' }}>Signature &amp; Date</div>
                            </div>
                            <div>
                              <div className="font-bold mb-6" style={{ color: '#000000' }}>Direction {companyInfo.name}</div>
                              <div className="border-t border-[#334155] pt-1 mx-6" style={{ color: '#000000' }}>Cachet &amp; Signature</div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </PrintLayout>
                );
              })}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Sale Detail Modal */}
      {detailSale && (() => {
        const totalQty = detailSale.items.reduce((acc, it) => acc + it.qty, 0);
        const isPaid = detailSale.payment !== 'Crédit';
        return (
          <ModalPortal
            onClose={() => setDetailSale(null)}
            ariaLabel={`Détails vente ${formatDocNumberDisplay('Facture', detailSale.invoiceNumber, detailSale.date)}`}
            zIndexClass="z-[100]"
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-card w-full max-w-xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white border-b border-[#E8ECF1] flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 text-[#0F2A4A] font-bold text-[11px]">
                      Vente · {formatDocNumberDisplay('Facture', detailSale.invoiceNumber, detailSale.date)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border font-bold text-[11px] ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {isPaid ? 'Payé' : 'En attente'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#0F2A4A]">{detailSale.clientName}</h3>
                  <div className="text-[11px] text-[#64748B]">
                    Date : <strong>{detailSale.date}</strong> · Ville : <strong>{detailSale.city}</strong>
                  </div>
                </div>
                <ModalCloseButton onClick={() => setDetailSale(null)} label="Fermer" />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-[#F8FAFD] border border-[#E8ECF1] rounded-xl p-3.5 tabular-nums">
                  <div>
                    <div className="text-[#64748B]">Date</div>
                    <div className="font-bold text-[#0F2A4A]">{detailSale.date}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Quantité totale</div>
                    <div className="font-bold text-[#0F2A4A]">{totalQty} {unitShort}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Mode de paiement</div>
                    <div className="font-bold text-[#0F2A4A] tabular-nums">
                      {formatPaymentWithRef(detailSale.payment, detailSale.paymentReference, 'list')}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8ECF1] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#0F2A4A]/[0.05] border-b border-[#E8ECF1] font-bold text-[#0F2A4A]">
                    Produits vendus ({detailSale.items.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#E8ECF1] text-[#64748B] bg-white">
                          <th className="px-3 py-2 text-start font-bold">Produit</th>
                          <th className="px-3 py-2 text-start font-bold">Taille</th>
                          <th className="px-3 py-2 text-end font-bold">Qté</th>
                          <th className="px-3 py-2 text-end font-bold">Prix unit.</th>
                          <th className="px-3 py-2 text-end font-bold">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F6]">
                        {detailSale.items.map((it, idx) => (
                          <tr key={idx} className="bg-white">
                            <td className="px-3 py-2 font-semibold text-[#0F2A4A]">{it.name}</td>
                            <td className="px-3 py-2">
                              <span className="px-1.5 py-0.5 rounded bg-[#0F2A4A] text-white font-bold text-[10px]">
                                {it.size}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-end tabular-nums font-bold">{it.qty}</td>
                            <td className="px-3 py-2 text-end tabular-nums">{formatMAD(it.unitSalePrice)}</td>
                            <td className="px-3 py-2 text-end tabular-nums font-bold text-[#FF7A00]">
                              {formatMAD(it.qty * it.unitSalePrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8ECF1] bg-[#F8FAFD] p-3.5 space-y-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Sous-total</span>
                    <span className="font-semibold text-[#0F2A4A]">{formatMAD(detailSale.subtotal)}</span>
                  </div>
                  {detailSale.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Livraison</span>
                      <span className="font-semibold text-[#0F2A4A]">{formatMAD(detailSale.deliveryFee)}</span>
                    </div>
                  )}
                  {detailSale.tva > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">TVA</span>
                      <span className="font-semibold text-[#0F2A4A]">{formatMAD(detailSale.tva)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#E2EAF4] text-sm font-bold text-[#0F2A4A]">
                    <span>Total</span>
                    <span className="text-[#FF7A00]">{formatMAD(detailSale.total)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8ECF1]">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSale({
                        ...detailSale,
                        invoiceNumber: formatDocNumberDisplay('Facture', detailSale.invoiceNumber, detailSale.date),
                      })
                    }
                    className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#FF7A00]" /> Modifier
                  </button>
                  {canDeleteSale && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSale(detailSale)}
                      className="ms-auto px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer
                    </button>
                  )}
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Edit Sale Modal */}
      {editingSale && (
        <ModalPortal
          onClose={() => setEditingSale(null)}
          ariaLabel={`Modifier vente ${formatDocNumberDisplay('Facture', editingSale.invoiceNumber, editingSale.date)}`}
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const editYear = getDocYearFromDate(editingSale.date);
              const normNum = normalizeDocNumberInput('Facture', editingSale.invoiceNumber, editYear);
              if (!normNum) {
                setEditSaleNumError('Veuillez saisir un N° de facture');
                return;
              }
              if (
                isDuplicateDocNumber(
                  'Facture',
                  normNum,
                  state.documents,
                  state.sales,
                  undefined,
                  editingSale.id,
                  editYear
                )
              ) {
                setEditingSale({ ...editingSale, invoiceNumber: normNum });
                setEditSaleNumError('Ce numéro existe déjà !');
                return;
              }
              const payErr = validatePaymentRef(editingSale.payment, editingSale.paymentReference);
              if (payErr) {
                setEditSalePayRefError(payErr);
                return;
              }
              setEditSaleNumError(null);
              setEditSalePayRefError(null);
              setConfirmEditSale({ ...editingSale, invoiceNumber: normNum });
            }}
            className="mx-card w-full max-w-sm overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F2A4A]">
                Modifier {formatDocNumberDisplay('Facture', editingSale.invoiceNumber, editingSale.date)}
              </h3>
              <ModalCloseButton onClick={() => setEditingSale(null)} label="Annuler" />
            </div>
            <div className="p-5 space-y-3">
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">N° Facture</span>
                <input
                  value={editingSale.invoiceNumber}
                  onChange={(e) => {
                    setEditingSale({ ...editingSale, invoiceNumber: e.target.value });
                    setEditSaleNumError(null);
                  }}
                  onBlur={() => {
                    if (editingSale.invoiceNumber.trim()) {
                      setEditingSale({
                        ...editingSale,
                        invoiceNumber: normalizeDocNumberInput(
                          'Facture',
                          editingSale.invoiceNumber,
                          getDocYearFromDate(editingSale.date)
                        ),
                      });
                    }
                  }}
                  className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                    editSaleNumError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                />
                <span className="block text-[10px] text-[#64748B] tabular-nums">
                  Dernière : {getLastDocNumber('Facture', state.documents, state.sales, getDocYearFromDate(editingSale.date)) || 'Aucune'}
                </span>
                {editSaleNumError && (
                  <span className="block text-[10px] font-bold text-red-600">{editSaleNumError}</span>
                )}
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Client</span>
                <input
                  value={editingSale.clientName}
                  onChange={(e) => setEditingSale({ ...editingSale, clientName: e.target.value })}
                  className="mx-input w-full px-3 py-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Mode de paiement</span>
                <select
                  value={normalizePaymentDisplay(editingSale.payment)}
                  onChange={(e) => {
                    const nextPay = e.target.value as PaymentMethod;
                    setEditSalePayRefError(null);
                    setEditingSale({
                      ...editingSale,
                      payment: nextPay,
                      paymentReference:
                        nextPay === 'Espèces' ? undefined : editingSale.paymentReference || '',
                    });
                  }}
                  className="mx-input w-full px-3 py-2"
                >
                  {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  {!UNIFIED_PAYMENT_OPTIONS.includes(
                    normalizePaymentDisplay(editingSale.payment) as (typeof UNIFIED_PAYMENT_OPTIONS)[number]
                  ) && (
                    <option value={editingSale.payment}>{editingSale.payment}</option>
                  )}
                </select>
              </label>
              {(() => {
                const editRefCfg = getPaymentRefConfig(editingSale.payment);
                if (!editRefCfg.show) return null;
                return (
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">
                      {editRefCfg.label}{' '}
                      {editRefCfg.required && <span className="text-red-600">*</span>}
                    </span>
                    <input
                      type="text"
                      value={editingSale.paymentReference || ''}
                      onChange={(e) => {
                        setEditSalePayRefError(null);
                        setEditingSale({ ...editingSale, paymentReference: e.target.value });
                      }}
                      placeholder={editRefCfg.placeholder}
                      className={`mx-input w-full px-3 py-2 tabular-nums ${
                        editSalePayRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                      }`}
                    />
                    {editSalePayRefError && (
                      <span className="block text-[10px] font-bold text-red-600">
                        {editSalePayRefError}
                      </span>
                    )}
                  </label>
                );
              })()}
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Ville</span>
                <input
                  value={editingSale.city}
                  onChange={(e) => setEditingSale({ ...editingSale, city: e.target.value })}
                  className="mx-input w-full px-3 py-2"
                />
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E8ECF1] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSale(null)}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-[#0F2A4A] font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-4 py-2 font-bold">
                Sauvegarder
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Mandatory Confirmation Modals for Sales */}
      <ConfirmActionModal
        open={Boolean(confirmDeleteSale)}
        variant="danger"
        zIndexClass="z-[135]"
        title="Supprimer la vente ?"
        message={`Es-tu sûr de vouloir supprimer la vente ${confirmDeleteSale ? formatDocNumberDisplay('Facture', confirmDeleteSale.invoiceNumber, confirmDeleteSale.date) : ''} (${confirmDeleteSale?.clientName || ''}) ?`}
        details={
          confirmDeleteSale
            ? `Date : ${confirmDeleteSale.date} · Total : ${formatMAD(confirmDeleteSale.total)} · Paiement : ${confirmDeleteSale.payment}`
            : undefined
        }
        cancelLabel="Annuler"
        confirmLabel="Oui, Supprimer"
        onCancel={() => setConfirmDeleteSale(null)}
        onConfirm={() => {
          if (confirmDeleteSale) executeDeleteSale(confirmDeleteSale);
          setConfirmDeleteSale(null);
        }}
      />

      <ConfirmActionModal
        open={Boolean(confirmEditSale)}
        variant="primary"
        zIndexClass="z-[135]"
        title="Modifier la vente ?"
        message={`Es-tu sûr de vouloir modifier la vente ${confirmEditSale ? formatDocNumberDisplay('Facture', confirmEditSale.invoiceNumber, confirmEditSale.date) : ''} (${confirmEditSale?.clientName || ''}) ?`}
        details="Si tu cliques Annuler, aucune modification ne sera enregistrée."
        cancelLabel="Annuler"
        confirmLabel="Oui, Modifier"
        onCancel={() => setConfirmEditSale(null)}
        onConfirm={() => {
          if (confirmEditSale) executeEditSale(confirmEditSale);
          setConfirmEditSale(null);
        }}
      />
    </div>
  );
};
