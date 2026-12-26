import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../store';
import { getProductDescription, translateTerm } from '../i18n';
import {
  BusinessDocument,
  PaymentMethod,
  Product,
  ProductSize,
  ProductStatus,
  SaleItem,
  StockLocation,
} from '../types';
import { ProductImage, formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { AiInsightsPanel } from '../components/AiInsightsPanel';

/* ---------------- 1. DASHBOARD ---------------- */
export const DashboardPage: React.FC = () => {
  const { state, canSeeFinance, getStockLevel, setActivePage, language, t } = useApp();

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

  const kpis = [
    {
      label: t("Chiffre d'affaires (jour)", 'مبيعات اليوم', "Today's Sales"),
      value: formatMAD(totalToday),
      sub: `${salesToday.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
    },
    {
      label: t('Ventes semaine', 'مبيعات الأسبوع', 'Weekly Sales'),
      value: formatMAD(totalWeek),
      sub: t('7 derniers jours', 'آخر 7 أيام', 'Last 7 days'),
    },
    {
      label: t('Ventes du mois', 'مبيعات الشهر', 'Monthly Sales'),
      value: formatMAD(totalMonth),
      sub: t('+14% vs Novembre', '+14% مقارنة بنونبر', '+14% vs November'),
    },
    ...(canSeeFinance
      ? [
          {
            label: t('Profit brut', 'الربح الإجمالي', 'Gross Profit'),
            value: formatMAD(totalProfit),
            sub: t('Marge moyenne 29%', 'متوسط الهامش 29%', 'Avg. margin 29%'),
          },
          {
            label: t('Dépenses', 'المصاريف', 'Expenses'),
            value: formatMAD(totalExpenses),
            sub: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')}`,
          },
          {
            label: t('Profit net', 'الربح الصافي', 'Net Profit'),
            value: formatMAD(netProfit),
            sub: t('Ventes − Dépenses', 'المبيعات − المصاريف', 'Sales − Expenses'),
            accent: true,
          },
        ]
      : []),
    {
      label: t('Stock restant', 'المخزون المتبقي', 'Remaining Stock'),
      value: `${stockRemaining} ${unitShort}`,
      sub: `${nearOut.length} ${t('produit(s) faibles / rupture', 'منتج منخفض أو نافد', 'low / out-of-stock item(s)')}`,
    },
    {
      label: t('Nouvelles commandes', 'الطلبات الجديدة', 'New Orders'),
      value: `${newOrders.length}`,
      sub: t('Depuis Site 1', 'من الموقع 1', 'From Website'),
      orange: newOrders.length > 0,
    },
  ];

  const heroProduct = state.products[0];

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
        <div className="flex items-center gap-2">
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
        <div className="mx-card p-5 sm:p-6 flex items-center justify-between gap-4 overflow-hidden">
          <div className="space-y-2.5 min-w-0">
            <span className="inline-block px-3 py-1 rounded-full bg-[#FF7A00] text-white text-[12px] font-medium uppercase shadow-sm">
              {t('BEST SELLER', 'الأكثر مبيعًا', 'BEST SELLER')}
            </span>
            <div>
              <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                {heroProduct.name}
              </h2>
              <p className="text-[14px] font-normal text-[#5A6B7A] dark:text-neutral-300 mt-0.5 line-clamp-2 max-w-md">
                {getProductDescription(heroProduct, language) || t('Huile moteur premium haute protection — Agadir', 'زيت محرك ممتاز بحماية عالية — أكادير', 'Premium high-protection engine oil — Agadir')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-[24px] font-bold tabular-nums text-[#FF7A00]">
                {heroProduct.salePrice > 0 ? formatMAD(heroProduct.salePrice) : t('à compléter', 'قيد الاستكمال', 'to complete')}{' '}
                <span className="text-[12px] font-medium text-[#5A6B7A]">/ {heroProduct.size}</span>
              </span>
              <button
                onClick={() => setActivePage('products')}
                className="px-4 py-1.5 rounded-full bg-[#F2F6FC] dark:bg-white/10 text-[14px] font-semibold text-[#0F2A4A] dark:text-white hover:bg-[#E8EEF8] transition"
              >
                {t('Voir catalogue', 'عرض الكتالوج', 'View Catalog')}
              </button>
            </div>
          </div>
          <div className="w-24 h-28 sm:w-32 sm:h-32 shrink-0 rounded-2xl bg-[#FFFFFF] dark:bg-white/5 border border-[#C7D6EA] dark:border-white/10 overflow-hidden flex items-center justify-center p-2">
            <ProductImage src={heroProduct.image} alt={heroProduct.name} className="w-full h-full object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((k, i) => (
          <div
            key={i}
            className={`mx-card p-4 sm:p-5 flex flex-col justify-between ${ k.accent ? 'bg-[#1A3A7A] text-white border-[#1A3A7A]' : '' }`}
          >
            <div className={`text-[12px] font-medium uppercase ${k.accent ? 'text-white/80' : 'text-[#5A6B7A] dark:text-white/75'}`}>
              {k.label}
            </div>
            <div className={`text-[24px] font-bold tabular-nums mt-2 ${k.accent ? 'text-[#FF7A00]' : k.orange ? 'text-[#FF7A00]' : 'text-[#0F2A4A] dark:text-white'}`}>
              {k.value}
            </div>
            <div className={`text-[12px] font-normal mt-1 ${k.accent ? 'text-white/80' : 'text-[#5A6B7A] dark:text-white/70'}`}>
              {k.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Chart + Target & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="mx-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                {t('Comparaison mensuelle (DH)', 'المقارنة الشهرية (د.م)', 'Monthly Comparison (MAD)')}
              </h2>
              <p className="text-[14px] font-normal text-[#5A6B7A] dark:text-neutral-400">
                {t('Ventes & profit sur 6 mois', 'المبيعات والأرباح خلال 6 أشهر', 'Sales & profit over 6 months')}
              </p>
            </div>
            <button onClick={() => setActivePage('reports')} className="text-xs font-semibold text-[#1A3A7A] hover:underline">
              {t('Voir rapports', 'عرض التقارير', 'View reports')}
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF4" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#777777', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#777777', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => formatMAD(Number(v))}
                  contentStyle={{ borderRadius: 14, border: '1px solid #D6E2F0', boxShadow: '0 8px 24px -10px rgba(0,0,0,0.08)' }}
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
    </div>
  );
};

/* ---------------- 2. PRODUCTS ---------------- */
export const ProductsPage: React.FC = () => {
  const { state, setState, canSeeFinance, isOwner, currentUser, showToast, triggerBackup, addSecurityLog, getStockLevel, language, t } = useApp();
  const [search, setSearch] = useState('');
  const [sizeFilter, setSizeFilter] = useState<'ALL' | ProductSize>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProductStatus>('ALL');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [qrProduct, setQrProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const filtered = state.products.filter((p) => {
    const q = search.toLowerCase();
    const matchQ = !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.sku.toLowerCase().includes(q);
    const matchSize = sizeFilter === 'ALL' || p.size === sizeFilter;
    const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
    return matchQ && matchSize && matchStatus;
  });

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
    if (!isOwner) {
      showToast(t('Seul le propriétaire peut supprimer un produit', 'يمكن للمالك فقط حذف المنتج', 'Only the owner can delete a product'), 'error');
      return;
    }
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({ ...prev, products: prev.products.filter((x) => x.id !== p.id) }));
    addSecurityLog('Suppression Produit', p.name);
    showToast(t(`${p.name} supprimé (backup sauvegardé)`, `تم حذف ${p.name} (تم حفظ نسخة احتياطية)`, `${p.name} deleted (backup saved)`), 'info');
  };

  const statusIcon = (s: ProductStatus) => {
    if (s === 'Affiché') return <Eye className="w-3.5 h-3.5" />;
    if (s === 'Caché') return <EyeOff className="w-3.5 h-3.5" />;
    if (s === 'Programmé') return <Clock className="w-3.5 h-3.5" />;
    return <FileEdit className="w-3.5 h-3.5" />;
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

      {/* Filters */}
      <div className="mx-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Chercher nom, SKU ou code-barres...', 'ابحث بالاسم أو SKU أو الباركود...', 'Search name, SKU or barcode...')}
            className="mx-input w-full ps-10 pe-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['ALL', '1L', '1.8L', '4L', '5L', '20L', '200L', '500GM', '1KGS', '5KGS', '15KGS', '180KGS'] as const).map((sz) => (
            <button
              key={sz}
              onClick={() => setSizeFilter(sz)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${ sizeFilter === sz ? 'bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#000000] hover:bg-[#E2EAF4]' }`}
            >
              {sz === 'ALL' ? t('Toutes tailles', 'جميع الأحجام', 'All sizes') : sz}
            </button>
          ))}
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

      {/* Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {filtered.map((p) => {
          const lvl = getStockLevel(p);
          const localizedDesc = getProductDescription(p, language);
          return (
            <div key={p.id} className="mx-card overflow-hidden flex flex-col">
              <div className="h-44 bg-gradient-to-b from-[#FFFFFF] to-[#F2F6FC] dark:from-[#163063] dark:to-[#0F2349] p-3 flex items-center justify-center border-b border-[#C7D6EA]/70 dark:border-white/10">
                <ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain rounded-xl" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#1A3A7A] dark:text-neutral-300">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {statusIcon(p.status)}
                      {translateTerm(p.status, language)}{p.status === 'Programmé' && p.scheduledAt ? ` (${p.scheduledAt})` : ''}
                    </span>
                    <span className="font-semibold text-[#1A3A7A] dark:text-white">{p.size}</span>
                  </div>
                  <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mt-1">
                    {p.name}
                  </h3>
                  {p.gradeType && (
                    <div className="text-[12px] font-medium uppercase text-[#1A3A7A] mt-0.5">
                      {p.gradeType}
                    </div>
                  )}
                  <div className="text-[11px] text-[#1A3A7A] dark:text-neutral-400 tabular-nums mt-0.5">
                    SKU: {p.sku} · EAN: {p.barcode || toComplete}
                  </div>
                  {(p.availablePacks || p.viscosityGrades || p.specs) && (
                    <div className="mt-2 space-y-0.5 text-[10.5px] text-[#555555] dark:text-neutral-300">
                      {p.availablePacks && (
                        <div className="truncate" title={p.availablePacks}>
                          <strong className="text-[#1A3A7A] dark:text-white">{t('Packs', 'العبوات', 'Packs')} :</strong> {p.availablePacks}
                        </div>
                      )}
                      {p.viscosityGrades && (
                        <div className="truncate" title={p.viscosityGrades}>
                          <strong className="text-[#1A3A7A] dark:text-white">{t('Grades', 'درجات اللزوجة', 'Grades')} :</strong> {p.viscosityGrades}
                        </div>
                      )}
                      {p.specs && (
                        <div className="line-clamp-2" title={p.specs}>
                          <strong className="text-[#1A3A7A] dark:text-white">{t('Normes', 'المعايير', 'Specs')} :</strong> {p.specs}
                        </div>
                      )}
                    </div>
                  )}
                  {localizedDesc && (
                    <p className="mt-1.5 text-[10.5px] text-[#1A3A7A] dark:text-neutral-400 line-clamp-2" title={localizedDesc}>
                      {localizedDesc}
                    </p>
                  )}
                </div>

                <div className="flex items-baseline justify-between border-t border-[#F2F6FC] pt-2.5">
                  <div>
                    <div className="text-base sm:text-lg font-bold tabular-nums text-[#000000] dark:text-white">
                      {p.salePrice > 0 ? formatMAD(p.salePrice) : toComplete}
                    </div>
                    {canSeeFinance && (
                      <div className="text-[11px] text-[#64748B] tabular-nums">
                        {t('Achat', 'الشراء', 'Cost')}: {p.purchasePrice > 0 ? formatMAD(p.purchasePrice) : toComplete}
                        {p.salePrice > 0 && p.purchasePrice > 0 ? ` · ${t('Marge', 'الهامش', 'Margin')}: ${formatMAD(p.salePrice - p.purchasePrice)}` : ''}
                      </div>
                    )}
                  </div>
                  <div className={`text-end text-xs font-bold tabular-nums ${ lvl.color === 'red' || lvl.color === 'yellow' || lvl.color === 'blue' ? 'text-[#FF7A00]' : 'text-[#1A3A7A]' }`}>
                    {lvl.total} {unitShort}
                    <div className="text-[10px] font-medium">{lvl.label}</div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => setQrProduct(p)}
                    className="mx-btn-outline flex-1 py-1.5 text-[11px] font-semibold"
                  >
                    {t('QR / Code', 'QR / الرمز', 'QR / Code')}
                  </button>
                  <button
                    onClick={() => setHistoryProduct(p)}
                    aria-label={t('Historique', 'السجل', 'History')}
                    title={t('Historique', 'السجل', 'History')}
                    className="w-8 h-8 rounded-full border border-[#D6E2F0] flex items-center justify-center text-[#000000] hover:bg-[#F2F6FC]"
                  >
                    <History className="w-3.5 h-3.5" />
                  </button>
                  {isOwner && (
                    <>
                      <button
                        onClick={() => setEditing(p)}
                        aria-label={t('Modifier', 'تعديل', 'Edit')}
                        title={t('Modifier', 'تعديل', 'Edit')}
                        className="w-8 h-8 rounded-full border border-[#D6E2F0] flex items-center justify-center text-[#000000] hover:bg-[#F2F6FC]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteProduct(p)}
                        aria-label={t('Supprimer', 'حذف', 'Delete')}
                        title={t('Supprimer', 'حذف', 'Delete')}
                        className="w-8 h-8 rounded-full border border-[#C7D6EA] flex items-center justify-center text-[#FF7A00] hover:bg-[#F2F6FC]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-[#000000]/30 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveProduct} className="mx-card w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                {editing.id ? t('Modifier le produit', 'تعديل المنتج', 'Edit Product') : t('Nouveau produit', 'منتج جديد', 'New Product')}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="w-8 h-8 rounded-full bg-[#F2F6FC] flex items-center justify-center">
                <X className="w-4 h-4 text-[#000000]" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#000000]">{t('Nom', 'الاسم', 'Name')}</span>
                <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000]">{t('Taille', 'الحجم', 'Size')}</span>
                <select value={editing.size || '5L'} onChange={(e) => setEditing({ ...editing, size: e.target.value as ProductSize })} className="mx-input w-full px-3 py-2">
                  <option>1L</option><option>1.8L</option><option>4L</option><option>5L</option><option>20L</option><option>200L</option><option>500GM</option><option>1KGS</option><option>5KGS</option><option>15KGS</option><option>180KGS</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000]">{t('Statut', 'الحالة', 'Status')}</span>
                <select value={editing.status || 'Brouillon'} onChange={(e) => setEditing({ ...editing, status: e.target.value as ProductStatus })} className="mx-input w-full px-3 py-2">
                  <option value="Brouillon">{t('Brouillon (ERP seul)', 'مسودة (النظام فقط)', 'Draft (ERP only)')}</option>
                  <option value="Caché">{t('Caché (en stock)', 'مخفي (في المخزون)', 'Hidden (in stock)')}</option>
                  <option value="Affiché">{t('Affiché (Site 1)', 'معروض (الموقع 1)', 'Published (Website)')}</option>
                  <option value="Programmé">{t('Programmé', 'مجدول', 'Scheduled')}</option>
                </select>
              </label>
              {editing.status === 'Programmé' && (
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-[#000000]">{t('Heure publication auto', 'وقت النشر التلقائي', 'Auto publish time')}</span>
                  <input value={editing.scheduledAt || t('Samedi 10:00', 'السبت 10:00', 'Saturday 10:00')} onChange={(e) => setEditing({ ...editing, scheduledAt: e.target.value })} className="mx-input w-full px-3 py-2" />
                </label>
              )}
              <label className="space-y-1">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Code-barres (EAN)', 'الباركود (EAN)', 'Barcode (EAN)')}</span>
                <input placeholder={toComplete} value={editing.barcode || ''} onChange={(e) => setEditing({ ...editing, barcode: e.target.value })} className="mx-input w-full px-3 py-2 tabular-nums" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Type / Grade', 'النوع / الدرجة', 'Type / Grade')}</span>
                <input placeholder="SYNTHETIC, MINERAL..." value={editing.gradeType || ''} onChange={(e) => setEditing({ ...editing, gradeType: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Packs disponibles', 'العبوات المتوفرة', 'Available packs')}</span>
                <input value={editing.availablePacks || ''} onChange={(e) => setEditing({ ...editing, availablePacks: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Grades de viscosité', 'درجات اللزوجة', 'Viscosity grades')}</span>
                <input value={editing.viscosityGrades || ''} onChange={(e) => setEditing({ ...editing, viscosityGrades: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Normes / Spécifications', 'المعايير / المواصفات', 'Standards / Specifications')}</span>
                <input value={editing.specs || ''} onChange={(e) => setEditing({ ...editing, specs: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Prix d’achat (DH)', 'سعر الشراء (د.م)', 'Purchase price (MAD)')}</span>
                <input type="number" min={0} value={editing.purchasePrice ?? 0} onChange={(e) => setEditing({ ...editing, purchasePrice: Number(e.target.value) })} className="mx-input w-full px-3 py-2 tabular-nums" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Prix de vente (DH)', 'سعر البيع (د.م)', 'Sale price (MAD)')}</span>
                <input type="number" min={0} value={editing.salePrice ?? 0} onChange={(e) => setEditing({ ...editing, salePrice: Number(e.target.value) })} className="mx-input w-full px-3 py-2 tabular-nums" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Description', 'الوصف', 'Description')}</span>
                <textarea rows={3} value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="mx-btn-outline px-4 py-2 text-xs font-semibold">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 text-xs font-semibold">{t('Sauvegarder', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </div>
      )}

      {/* QR / Barcode Modal */}
      {qrProduct && (
        <div className="fixed inset-0 z-50 bg-[#000000]/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="mx-card w-full max-w-xs p-6 text-center space-y-4">
            <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">{qrProduct.name} ({qrProduct.size})</h3>
            <div className="mx-auto w-fit p-3 bg-white border border-[#D6E2F0] rounded-2xl">
              <QRCodeSVG value={qrProduct.barcode || qrProduct.sku} size={150} fgColor="#000000" />
            </div>
            <div className="text-xs tabular-nums text-[#777777]">
              {qrProduct.barcode || t('EAN à compléter', 'EAN قيد الاستكمال', 'EAN to complete')} · {qrProduct.salePrice > 0 ? formatMAD(qrProduct.salePrice) : t('Prix à compléter', 'السعر قيد الاستكمال', 'Price to complete')}
            </div>
            <button onClick={() => setQrProduct(null)} className="mx-btn-primary w-full py-2 text-xs font-semibold">{t('Fermer', 'إغلاق', 'Close')}</button>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 bg-[#000000]/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="mx-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">{t('Historique', 'السجل', 'History')} · {historyProduct.name}</h3>
              <button onClick={() => setHistoryProduct(null)} className="w-8 h-8 rounded-full bg-[#F2F6FC] flex items-center justify-center"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {historyProduct.history.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] text-xs">
                  <div className="flex justify-between font-semibold text-[#000000]">
                    <span>{h.action}</span>
                    <span className="tabular-nums text-[11px] font-normal text-[#64748B]">{h.date}</span>
                  </div>
                  <div className="text-[#334155] mt-0.5">{h.details} — <span className="text-[#1A3A7A]">{h.by}</span></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Simulated Barcode Scanner Modal */}
      {scanOpen && (
        <div className="fixed inset-0 z-50 bg-[#000000]/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="mx-card w-full max-w-sm p-6 text-center space-y-4">
            <ScanBarcode className="w-10 h-10 text-[#1A3A7A] mx-auto" />
            <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">{t('Scanner code-barres / QR', 'مسح الباركود / QR', 'Scan Barcode / QR')}</h3>
            <p className="text-xs text-[#64748B]">{t('Sélectionnez un produit pour simuler la lecture caméra :', 'اختر منتجًا لمحاكاة قراءة الكاميرا:', 'Select a product to simulate camera scanning:')}</p>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-start">
              {state.products.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSearch(p.barcode || p.sku);
                    setScanOpen(false);
                    showToast(`${t('Code scanné', 'تم مسح الرمز', 'Scanned code')} : ${p.name}`, 'success');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] hover:bg-[#E2EAF4] border border-[#D6E2F0] text-xs flex justify-between"
                >
                  <span className="font-medium text-[#000000] truncate">{p.name} ({p.size})</span>
                  <span className="tabular-nums text-[#64748B]">{p.barcode ? p.barcode.slice(-5) : toComplete}</span>
                </button>
              ))}
            </div>
            <button onClick={() => setScanOpen(false)} className="mx-btn-outline w-full py-2 text-xs font-semibold">{t('Fermer', 'إغلاق', 'Close')}</button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 3. STOCK ---------------- */
export const StockPage: React.FC = () => {
  const { state, setState, currentUser, canSeeFinance, getStockLevel, showToast, triggerBackup, language, t } = useApp();
  const [moveType, setMoveType] = useState<'IN' | 'OUT'>('IN');
  const [productId, setProductId] = useState(state.products[0]?.id || '');
  const [qty, setQty] = useState(5);
  const [location, setLocation] = useState<StockLocation>('Dépôt');
  const [party, setParty] = useState('Maghreb Lubrifiants SA');
  const [note, setNote] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'IN' | 'OUT' | 'DAMAGED' | 'RETURN'>('ALL');

  const isWarehouse = currentUser?.role === 'warehouse';

  const submitMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const product = state.products.find((p) => p.id === productId);
    if (!product || qty <= 0) return;

    const unitPrice = moveType === 'IN' ? product.purchasePrice : product.salePrice;
    const ts = nowTimestamp();

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== product.id) return p;
        const delta = moveType === 'IN' ? qty : -qty;
        return {
          ...p,
          stockShop: location === 'Magasin' ? Math.max(0, p.stockShop + delta) : p.stockShop,
          stockWarehouse: location === 'Dépôt' ? Math.max(0, p.stockWarehouse + delta) : p.stockWarehouse,
        };
      }),
      stockMovements: [
        {
          id: `sm-${Date.now()}`,
          type: moveType,
          productId: product.id,
          productName: `${product.name} (${product.size})`,
          qty,
          unitPrice,
          totalPrice: unitPrice * qty,
          who: currentUser?.name || t('Magasinier', 'أمين المخزن', 'Warehouse Keeper'),
          party: party || (moveType === 'IN' ? 'Fournisseur' : 'Client'),
          location,
          timestamp: ts,
          note: note || (moveType === 'IN' ? t('Entrée stock', 'إدخال مخزون', 'Stock in') : t('Sortie stock', 'إخراج مخزون', 'Stock out')),
        },
        ...prev.stockMovements,
      ],
    }));
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast(
      `${moveType === 'IN' ? t('Entrée', 'إدخال', 'Inbound') : t('Sortie', 'إخراج', 'Outbound')} ${t('enregistrée', 'تم تسجيله', 'recorded')} : ${qty}× ${product.name}`,
      'success'
    );
    setNote('');
  };

  const levelStyles: Record<string, string> = {
    green: 'bg-[#F2F6FC] text-[#1A3A7A] border-[#C7D6EA]',
    yellow: 'bg-[#F2F6FC] text-[#1A3A7A] border-[#C7D6EA]',
    red: 'bg-[#F2F6FC] text-[#1A3A7A] border-[#C7D6EA]',
    blue: 'bg-[#E8EEF8] text-[#FF7A00] border-[#D6E2F0]',
  };

  const movements = state.stockMovements.filter((m) => filterType === 'ALL' || m.type === filterType);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Stock & Mouvements', 'المخزون والحركات', 'Stock & Movements')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
          {t(
            `Vert = bon · Jaune = faible (<${state.settings.stockLowThreshold}) · Rouge = 0 (Non disponible Site 1) · Bleu = nouveau`,
            `أخضر = جيد · أصفر = منخفض (<${state.settings.stockLowThreshold}) · أحمر = 0 (غير متوفر بالموقع 1) · أزرق = جديد`,
            `Green = good · Yellow = low (<${state.settings.stockLowThreshold}) · Red = 0 (Unavailable on Website) · Blue = new`
          )}
        </p>
      </div>

      {/* Summary Colors */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { key: 'green', label: t('Bon stock', 'مخزون جيد', 'Good Stock'), count: state.products.filter((p) => getStockLevel(p).color === 'green').length, cls: 'text-[#1A3A7A]' },
          { key: 'yellow', label: `${t('Faible', 'منخفض', 'Low')} (<${state.settings.stockLowThreshold})`, count: state.products.filter((p) => getStockLevel(p).color === 'yellow').length, cls: 'text-[#1A3A7A]' },
          { key: 'red', label: t('Rupture (0)', 'نفاد (0)', 'Out of Stock (0)'), count: state.products.filter((p) => getStockLevel(p).color === 'red').length, cls: 'text-[#FF7A00]' },
          { key: 'blue', label: t('Nouveaux', 'جديدة', 'New Items'), count: state.products.filter((p) => getStockLevel(p).color === 'blue').length, cls: 'text-[#1A3A7A]' },
        ].map((c) => (
          <div key={c.key} className="mx-card p-4">
            <div className="text-xs text-[#64748B]">{c.label}</div>
            <div className={`text-[24px] font-bold tabular-nums mt-1 ${c.cls}`}>{c.count}</div>
          </div>
        ))}
      </div>

      {/* Stock Movement Form + Inventory Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={submitMovement} className="mx-card p-5 space-y-3.5 h-fit">
          <div className="flex items-center gap-1.5 p-1 bg-[#F2F6FC] rounded-full">
            <button
              type="button"
              onClick={() => { setMoveType('IN'); setParty('Maghreb Lubrifiants SA'); }}
              className={`flex-1 py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1 ${moveType === 'IN' ? 'mx-btn-primary' : 'text-[#000000]'}`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" /> {t('Entrée (IN)', 'دخول (IN)', 'Stock IN')}
            </button>
            <button
              type="button"
              onClick={() => { setMoveType('OUT'); setParty('Garage Atlas Marrakech'); }}
              className={`flex-1 py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1 ${moveType === 'OUT' ? 'mx-btn-primary' : 'text-[#000000]'}`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> {t('Sortie (OUT)', 'خروج (OUT)', 'Stock OUT')}
            </button>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[#000000]">{t('Produit', 'المنتج', 'Product')}</span>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="mx-input w-full px-3 py-2">
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.size}) — {t('Dispo', 'متوفر', 'Avail')}: {p.stockShop + p.stockWarehouse}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#000000]">{t('Quantité', 'الكمية', 'Quantity')}</span>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mx-input w-full px-3 py-2 tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#000000]">{t('Lieu', 'الموقع', 'Location')}</span>
              <select value={location} onChange={(e) => setLocation(e.target.value as StockLocation)} className="mx-input w-full px-3 py-2">
                <option value="Dépôt">{translateTerm('Dépôt', language)}</option>
                <option value="Magasin">{translateTerm('Magasin', language)}</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[#000000]">
              {moveType === 'IN' ? t('Fournisseur', 'المورّد', 'Supplier') : t('Destination / Qui a pris', 'الوجهة / المستلم', 'Destination / Taken by')}
            </span>
            <input value={party} onChange={(e) => setParty(e.target.value)} className="mx-input w-full px-3 py-2" />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[#000000]">{t('Note', 'ملاحظة', 'Note')}</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Bon # / motif', 'رقم الإذن / السبب', 'Slip # / reason')} className="mx-input w-full px-3 py-2" />
          </label>
          <button type="submit" className="mx-btn-primary w-full py-2.5 text-xs font-semibold">
            {moveType === 'IN' ? t('Valider Entrée Stock', 'تأكيد إدخال المخزون', 'Confirm Stock IN') : t('Valider Sortie Stock', 'تأكيد إخراج المخزون', 'Confirm Stock OUT')}
          </button>
        </form>

        <div className="mx-card p-5 lg:col-span-2 overflow-x-auto">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">
            {t('Inventaire Magasin & Dépôt', 'جرد المتجر والمستودع', 'Shop & Warehouse Inventory')}
          </h2>
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-3 text-start">{t('Produit', 'المنتج', 'Product')}</th>
                <th className="py-2 px-2 text-end">{translateTerm('Magasin', language)}</th>
                <th className="py-2 px-2 text-end">{translateTerm('Dépôt', language)}</th>
                <th className="py-2 px-2 text-end">{t('Abîmé', 'تالف', 'Damaged')}</th>
                <th className="py-2 px-2 text-end">{t('Total', 'الإجمالي', 'Total')}</th>
                <th className="py-2 ps-2 text-start">{t('Statut', 'الحالة', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {state.products.map((p) => {
                const lvl = getStockLevel(p);
                return (
                  <tr key={p.id} className="border-b border-[#F2F6FC] last:border-0">
                    <td className="py-2.5 pe-3 font-medium text-[#0F172A] dark:text-white">
                      {p.name} <span className="text-[#64748B]">({p.size})</span>
                    </td>
                    <td className="py-2.5 px-2 text-end tabular-nums">{p.stockShop}</td>
                    <td className="py-2.5 px-2 text-end tabular-nums">{p.stockWarehouse}</td>
                    <td className="py-2.5 px-2 text-end tabular-nums text-[#FF7A00]">{p.stockDamaged}</td>
                    <td className="py-2.5 px-2 text-end tabular-nums font-bold text-[#000000] dark:text-white">{lvl.total}</td>
                    <td className="py-2.5 ps-2">
                      <span className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${levelStyles[lvl.color]}`}>
                        {lvl.label}{lvl.color === 'red' ? ` · ${t('Site 1 off', 'الموقع متوقف', 'Site off')}` : ''}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Exact Movements Log */}
      <div className="mx-card p-5 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Journal détaillé (à la seconde)', 'السجل التفصيلي (بالثانية)', 'Detailed Movements Log')}
          </h2>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['ALL', 'IN', 'OUT', 'DAMAGED', 'RETURN'] as const).map((ft) => (
              <button
                key={ft}
                onClick={() => setFilterType(ft)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium ${filterType === ft ? 'bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#000000]'}`}
              >
                {ft === 'ALL' ? t('Tous', 'الكل', 'All') : translateTerm(ft, language)}
              </button>
            ))}
          </div>
        </div>
        <table className="w-full text-start border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E2EAF4] text-[#777777]">
              <th className="py-2 pe-2 text-start">{t('Date & Heure', 'التاريخ والوقت', 'Date & Time')}</th>
              <th className="py-2 px-2 text-start">{t('Type', 'النوع', 'Type')}</th>
              <th className="py-2 px-2 text-start">{t('Produit', 'المنتج', 'Product')}</th>
              <th className="py-2 px-2 text-end">{t('Qté', 'الكمية', 'Qty')}</th>
              {!isWarehouse && canSeeFinance && <th className="py-2 px-2 text-end">{t('Prix', 'السعر', 'Price')}</th>}
              <th className="py-2 px-2 text-start">{t('Qui', 'بواسطة', 'By')}</th>
              <th className="py-2 px-2 text-start">{t('Tiers / Lieu', 'الطرف / الموقع', 'Party / Location')}</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id} className="border-b border-[#F2F6FC] last:border-0">
                <td className="py-2.5 pe-2 tabular-nums text-[#777777] whitespace-nowrap">{m.timestamp}</td>
                <td className="py-2.5 px-2 font-semibold text-[#000000]">{translateTerm(m.type, language)}</td>
                <td className="py-2.5 px-2 font-medium">{m.productName}</td>
                <td className="py-2.5 px-2 text-end tabular-nums font-bold">{m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}</td>
                {!isWarehouse && canSeeFinance && (
                  <td className="py-2.5 px-2 text-end tabular-nums">{formatMAD(m.unitPrice)}</td>
                )}
                <td className="py-2.5 px-2">{m.who}</td>
                <td className="py-2.5 px-2 text-[#64748B]">{m.party} · {translateTerm(m.location, language)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ---------------- 4. SALES + QUICK SALE ---------------- */
export const SalesPage: React.FC = () => {
  const { state, setState, currentUser, canSeeFinance, showToast, setPrintDoc, triggerBackup, language, t } = useApp();
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [clientId, setClientId] = useState<string>(state.clients[0]?.id || '');
  const [payment, setPayment] = useState<PaymentMethod>('Cash');
  const [city, setCity] = useState('Marrakech Centre');
  const [scanCode, setScanCode] = useState('');
  const [plafondBlock, setPlafondBlock] = useState<string | null>(null);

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

  const addProductToCart = (p: Product) => {
    if (p.stockShop + p.stockWarehouse <= 0) {
      showToast(t(`${p.name} est en rupture de stock`, `${p.name} غير متوفر بالمخزون`, `${p.name} is out of stock`), 'error');
      return;
    }
    setPlafondBlock(null);
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === p.id);
      if (ex) {
        return prev.map((i) => (i.productId === p.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { productId: p.id, name: p.name, size: p.size, qty: 1, unitSalePrice: p.salePrice, unitPurchasePrice: p.purchasePrice }];
    });
  };

  const handleScanEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.products.find((x) => x.barcode === scanCode.trim() || x.sku.toLowerCase() === scanCode.trim().toLowerCase());
    if (p) {
      addProductToCart(p);
      setScanCode('');
      showToast(`${t('Ajouté', 'تمت الإضافة', 'Added')} : ${p.name}`, 'success');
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

    const invNum = `FAC-2026-${String(149 + state.sales.length).padStart(4, '0')}`;
    const ts = nowTimestamp();
    const saleObj = {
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
      createdBy: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
    };

    setState((prev) => ({
      ...prev,
      sales: [saleObj, ...prev.sales],
      documents: [doc, ...prev.documents],
      products: prev.products.map((p) => {
        const it = cart.find((c) => c.productId === p.id);
        if (!it) return p;
        const fromShop = Math.min(p.stockShop, it.qty);
        const rem = it.qty - fromShop;
        return {
          ...p,
          stockShop: p.stockShop - fromShop,
          stockWarehouse: Math.max(0, p.stockWarehouse - rem),
          soldThisMonth: p.soldThisMonth + it.qty,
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
        ...cart.map((it) => ({
          id: `sm-${Date.now()}-${it.productId}`,
          type: 'OUT' as const,
          productId: it.productId,
          productName: `${it.name} (${it.size})`,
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

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {state.products.map((p) => {
              const totalStock = p.stockShop + p.stockWarehouse;
              return (
                <button
                  key={p.id}
                  onClick={() => addProductToCart(p)}
                  disabled={totalStock <= 0}
                  className="mx-card p-3 text-start hover:border-[#1A3A7A] disabled:opacity-50 transition-all flex flex-col justify-between"
                >
                  <div className="h-24 bg-[#F8FAFD] rounded-xl p-1.5 mb-2 flex items-center justify-center">
                    <ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain" />
                  </div>
                  <div>
                    <div className="font-semibold text-xs text-[#000000] dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex justify-between items-baseline mt-1">
                      <span className="text-sm font-bold tabular-nums text-[#1A3A7A]">
                        {p.salePrice > 0 ? formatMAD(p.salePrice) : toComplete}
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
              {cart.map((it) => (
                <div key={it.productId} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#F2F6FC]">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#000000] truncate">{it.name} ({it.size})</div>
                    <div className="text-[#64748B] tabular-nums">{formatMAD(it.unitSalePrice)} / {unitShort}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button onClick={() => setCart((prev) => prev.map((x) => x.productId === it.productId ? { ...x, qty: Math.max(0, x.qty - 1) } : x).filter((x) => x.qty > 0))} className="w-6 h-6 rounded-full bg-[#F2F6FC] text-[#000000] font-bold">−</button>
                    <span className="w-5 text-center font-bold tabular-nums">{it.qty}</span>
                    <button onClick={() => setCart((prev) => prev.map((x) => x.productId === it.productId ? { ...x, qty: x.qty + 1 } : x))} className="w-6 h-6 rounded-full bg-[#F2F6FC] text-[#000000] font-bold">+</button>
                  </div>
                </div>
              ))}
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
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-semibold text-[#000000]">{t('Paiement', 'الدفع', 'Payment')}</span>
                <select value={payment} onChange={(e) => { setPayment(e.target.value as PaymentMethod); setPlafondBlock(null); }} className="mx-input w-full px-3 py-2">
                  <option value="Cash">{translateTerm('Cash', language)}</option>
                  <option value="Virement">{translateTerm('Virement', language)}</option>
                  <option value="Crédit">{translateTerm('Crédit', language)}</option>
                  {state.settings.gatewayCmi && <option value="CMI">{translateTerm('CMI', language)}</option>}
                  {state.settings.gatewayCashPlus && <option value="CashPlus">{translateTerm('CashPlus', language)}</option>}
                  <option value="Carte">{t('Apple / Google Pay', 'Apple / Google Pay', 'Apple / Google Pay')}</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000]">{t('Livraison', 'التوصيل', 'Delivery')}</span>
                <select value={city} onChange={(e) => setCity(e.target.value)} className="mx-input w-full px-3 py-2">
                  {state.settings.deliveryZones.map((z) => (
                    <option key={z.id} value={z.city}>{z.city} ({z.price} {t('DH', 'د.م', 'MAD')})</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {plafondBlock && (
            <div className="p-3 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {t('Crédit bloqué', 'تم حظر البيع الآجل', 'Credit Blocked')}
              </div>
              <p>{plafondBlock}</p>
              <button onClick={() => finalizeSale('Cash')} className="px-3 py-1.5 rounded-full bg-[#FF7A00] text-white font-semibold">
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

          <button disabled={cart.length === 0} onClick={() => finalizeSale()} className="mx-btn-primary w-full py-3 text-sm font-semibold inline-flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {t('Vendre & Créer Facture', 'بيع وإنشاء فاتورة', 'Complete Sale & Invoice')}
          </button>
        </div>
      </div>

      {/* Recent Sales Table */}
      <div className="mx-card p-5 overflow-x-auto">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">{t('Dernières ventes', 'آخر المبيعات', 'Recent Sales')}</h2>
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
                <td className="py-2.5 pe-2 font-semibold text-[#000000] tabular-nums">{s.invoiceNumber}</td>
                <td className="py-2.5 px-2 tabular-nums text-[#64748B]">{s.date}</td>
                <td className="py-2.5 px-2">{s.clientName}</td>
                <td className="py-2.5 px-2">{translateTerm(s.payment, language)}</td>
                <td className="py-2.5 px-2 text-end tabular-nums font-bold">{formatMAD(s.total)}</td>
                {canSeeFinance && <td className="py-2.5 px-2 text-end tabular-nums text-[#1A3A7A] font-semibold">+{formatMAD(s.profit)}</td>}
                <td className="py-2.5 ps-2 text-end">
                  <button
                    onClick={() =>
                      setPrintDoc({
                        id: s.id,
                        number: s.invoiceNumber,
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
                        createdBy: s.commercialName,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[#1A3A7A] font-semibold hover:underline"
                  >
                    <Printer className="w-3.5 h-3.5" /> {t('Imprimer', 'طباعة', 'Print')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
