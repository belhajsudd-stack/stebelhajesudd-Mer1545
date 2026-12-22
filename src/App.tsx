import React, { useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  Inbox,
  Users,
  UserCheck,
  Building2,
  Truck,
  FileText,
  Wallet,
  RotateCcw,
  Receipt,
  CreditCard,
  MapPin,
  FileSignature,
  Tag,
  Trophy,
  BarChart3,
  RefreshCw,
  Bell,
  StickyNote,
  Cloud,
  Printer,
  Shield,
  Settings,
  Lightbulb,
  Menu,
  X,
  LogOut,
  Globe,
  Search,
  Sparkles,
} from 'lucide-react';
import { AppProvider, useApp } from './erp/store';
import { PageId } from './erp/types';
import { LoginScreen } from './erp/components/LoginScreen';
import { MoroccanSidePattern, MotorxiaLogo } from './erp/components/Brand';
import { PrintModal } from './erp/components/PrintModal';
import { DashboardPage, ProductsPage, StockPage, SalesPage } from './erp/pages/DashboardAndOps';
import { OrdersPage, ClientsPage, WorkersPage, SuppliersPage, DistributorsPage } from './erp/pages/OrdersClientsPeople';
import { DocumentsPage, CaissePage, ReturnsPage, ExpensesPage, DebtsPage } from './erp/pages/DocumentsAndFinance';
import { DeliveryPage, ContractsPage, OffersPage, TargetsPage, ReportsPage, PriceReviewPage } from './erp/pages/CommercialAndGrowth';
import { NotificationsPage, NotesPage, BackupPage, PrintingPage, SecurityPage, SettingsPage, AdvicePage } from './erp/pages/SystemAndSettings';
import { Growth2027Page } from './erp/pages/Growth2027Page';

interface NavEntry {
  id: PageId;
  fr: string;
  darija: string;
  icon: React.FC<{ className?: string }>;
  group: string;
}

const ALL_NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', fr: 'Tableau de bord', darija: 'لوحة القيادة', icon: LayoutDashboard, group: 'Opérations' },
  { id: 'sales', fr: 'Ventes / Rapide', darija: 'المبيعات', icon: ShoppingCart, group: 'Opérations' },
  { id: 'orders', fr: 'Commandes Site 1', darija: 'الكوموندات', icon: Inbox, group: 'Opérations' },
  { id: 'products', fr: 'Produits', darija: 'المنتجات', icon: Package, group: 'Opérations' },
  { id: 'stock', fr: 'Stock (IN / OUT)', darija: 'الستوك', icon: Boxes, group: 'Opérations' },

  { id: 'clients', fr: 'Clients', darija: 'الزبناء', icon: Users, group: 'Relations' },
  { id: 'workers', fr: 'Employés / Paie', darija: 'الخدامة', icon: UserCheck, group: 'Relations' },
  { id: 'suppliers', fr: 'Fournisseurs', darija: 'الموردين', icon: Building2, group: 'Relations' },
  { id: 'distributors', fr: 'Distributeurs', darija: 'الموزعين', icon: Truck, group: 'Relations' },

  { id: 'documents', fr: 'Documents', darija: 'الوثائق', icon: FileText, group: 'Finance' },
  { id: 'caisse', fr: 'Caisse', darija: 'الصندوق', icon: Wallet, group: 'Finance' },
  { id: 'returns', fr: 'Retours', darija: 'المرجوعات', icon: RotateCcw, group: 'Finance' },
  { id: 'expenses', fr: 'Dépenses', darija: 'المصاريف', icon: Receipt, group: 'Finance' },
  { id: 'debts', fr: 'Dettes & Plafond', darija: 'الديون والسقف', icon: CreditCard, group: 'Finance' },

  { id: 'delivery', fr: 'Livraisons', darija: 'التوصيل', icon: MapPin, group: 'Croissance' },
  { id: 'contracts', fr: 'Contrats', darija: 'العقود', icon: FileSignature, group: 'Croissance' },
  { id: 'offers', fr: 'Offres Site 1', darija: 'العروض', icon: Tag, group: 'Croissance' },
  { id: 'targets', fr: 'Objectifs', darija: 'الأهداف', icon: Trophy, group: 'Croissance' },
  { id: 'reports', fr: 'Rapports', darija: 'التقارير', icon: BarChart3, group: 'Croissance' },
  { id: 'price-review', fr: 'Révision Prix', darija: 'الأثمنة', icon: RefreshCw, group: 'Croissance' },
  { id: 'growth-2027', fr: 'Pro 2027 (IA)', darija: 'ذكاء ونمو 2027', icon: Sparkles, group: 'Croissance' },

  { id: 'notifications', fr: 'Notifications', darija: 'الإشعارات', icon: Bell, group: 'Système' },
  { id: 'notes', fr: 'Mes Notes', darija: 'ملاحظاتي', icon: StickyNote, group: 'Système' },
  { id: 'backup', fr: 'Backup Auto', darija: 'النسخ الاحتياطي', icon: Cloud, group: 'Système' },
  { id: 'printing', fr: 'Impression', darija: 'الطباعة', icon: Printer, group: 'Système' },
  { id: 'security', fr: 'Sécurité', darija: 'الأمان', icon: Shield, group: 'Système' },
  { id: 'settings', fr: 'Paramètres', darija: 'الإعدادات', icon: Settings, group: 'Système' },
  { id: 'advice', fr: 'Conseils Société', darija: 'نصائح الشركة', icon: Lightbulb, group: 'Système' },
];

const PageRenderer: React.FC<{ page: PageId }> = ({ page }) => {
  switch (page) {
    case 'dashboard': return <DashboardPage />;
    case 'products': return <ProductsPage />;
    case 'stock': return <StockPage />;
    case 'sales': return <SalesPage />;
    case 'orders': return <OrdersPage />;
    case 'clients': return <ClientsPage />;
    case 'workers': return <WorkersPage />;
    case 'suppliers': return <SuppliersPage />;
    case 'distributors': return <DistributorsPage />;
    case 'documents': return <DocumentsPage />;
    case 'caisse': return <CaissePage />;
    case 'returns': return <ReturnsPage />;
    case 'expenses': return <ExpensesPage />;
    case 'debts': return <DebtsPage />;
    case 'delivery': return <DeliveryPage />;
    case 'contracts': return <ContractsPage />;
    case 'offers': return <OffersPage />;
    case 'targets': return <TargetsPage />;
    case 'reports': return <ReportsPage />;
    case 'price-review': return <PriceReviewPage />;
    case 'notifications': return <NotificationsPage />;
    case 'notes': return <NotesPage />;
    case 'backup': return <BackupPage />;
    case 'printing': return <PrintingPage />;
    case 'security': return <SecurityPage />;
    case 'settings': return <SettingsPage />;
    case 'advice': return <AdvicePage />;
    case 'growth-2027': return <Growth2027Page />;
  }
};

const ErpShell: React.FC = () => {
  const {
    currentUser,
    activePage,
    setActivePage,
    canAccessPage,
    logout,
    state,
    toggleLanguage,
    toast,
    t,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        {toast && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-black text-white text-xs font-semibold shadow-lg whitespace-nowrap">
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const allowedItems = ALL_NAV_ITEMS.filter((item) => canAccessPage(item.id));
  const filteredNav = allowedItems.filter((item) => {
    const q = navSearch.toLowerCase();
    return !q || item.fr.toLowerCase().includes(q) || item.darija.includes(navSearch);
  });
  const groups = Array.from(new Set(filteredNav.map((i) => i.group)));

  const unreadCount = state.notifications.filter(
    (n) => !n.read && (currentUser.role === 'owner' || n.roles.includes(currentUser.role))
  ).length;

  const mobileTabs = allowedItems.slice(0, 4);

  const navigate = (id: PageId) => {
    setActivePage(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-[#E8DDC8] dark:border-[#C9A86A]/20 flex items-center justify-between">
        <MotorxiaLogo compact />
        <button
          onClick={() => setDrawerOpen(false)}
          aria-label="Fermer menu"
          className="lg:hidden w-8 h-8 rounded-full bg-[#FFF9EE] border border-[#E8DDC8] text-[#111111] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Role summary */}
      <div className="px-4 py-3 border-b border-[#E8DDC8] dark:border-[#C9A86A]/20 bg-[#FFF9EE] dark:bg-white/5">
        <div className="text-xs font-bold text-[#111111] dark:text-white truncate">{currentUser.name}</div>
        <div className="text-[11px] text-[#9A7B4A] dark:text-[#E8C88A] font-medium">{currentUser.roleLabel}</div>
      </div>

      {/* Sidebar search */}
      <div className="px-3 pt-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8A6F3F] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder={t('Chercher une page...', 'قلب على صفحة...')}
            className="mx-input w-full ps-8 pe-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {groups.map((grp) => (
          <div key={grp}>
            <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8A6F3F] dark:text-[#C9A86A]/80">
              {grp}
            </div>
            <div className="space-y-0.5">
              {filteredNav
                .filter((i) => i.group === grp)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigate(item.id)}
                      className={`w-full px-3 py-2 rounded-[12px] text-xs font-medium flex items-center gap-2.5 transition-all whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-b from-[#C69A5B] to-[#9A7B4A] text-white shadow-sm'
                          : 'text-[#222222] dark:text-neutral-200 hover:bg-[#FFF6E6] dark:hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{state.settings.language === 'darija' ? item.darija : item.fr}</span>
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span className={`ms-auto text-[10px] font-bold tabular-nums ${active ? 'text-white' : 'text-[#9A7B4A]'}`}>
                          {unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-[#E8DDC8] dark:border-[#C9A86A]/20">
        <button
          onClick={logout}
          className="w-full py-2.5 rounded-[12px] border border-[#D9C9A3] dark:border-[#C9A86A]/30 text-xs font-semibold text-[#111111] dark:text-white hover:bg-[#FFF6E6] dark:hover:bg-white/10 inline-flex items-center justify-center gap-2"
        >
          <LogOut className="w-3.5 h-3.5" /> {t('Verrouiller (PIN)', 'سد التطبيق')}
        </button>
      </div>
    </div>
  );

  const activeMeta = ALL_NAV_ITEMS.find((i) => i.id === activePage);

  return (
    <div className="relative min-h-screen mx-canvas flex">
      <MoroccanSidePattern />

      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 z-30 bg-[#FFFDF8]/95 dark:bg-[#14120F] backdrop-blur-md border-e border-[#E8DDC8] dark:border-[#C9A86A]/20">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#FFFDF8] dark:bg-[#14120F] h-full shadow-2xl border-e border-[#E8DDC8] dark:border-[#C9A86A]/20">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:ps-64 flex flex-col min-w-0 relative z-10">
        {/* Compact Sticky Header */}
        <header className="no-print sticky top-0 z-20 h-14 px-4 sm:px-6 bg-[#FDF6E9]/90 dark:bg-[#14120F]/90 backdrop-blur-md border-b border-[#E8DDC8] dark:border-[#C9A86A]/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden w-9 h-9 rounded-full bg-[#FFFDF8] border border-[#E8DDC8] text-[#111111] shadow-sm flex items-center justify-center shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="lg:hidden shrink-0">
              <MotorxiaLogo compact />
            </div>
            <div className="min-w-0 hidden sm:block">
              <div className="text-sm font-serif font-bold text-black dark:text-white truncate">
                {activeMeta ? (state.settings.language === 'darija' ? activeMeta.darija : activeMeta.fr) : 'MOTORXIA'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={toggleLanguage}
              className="px-3 py-1.5 rounded-full bg-white dark:bg-white/10 border border-[#EEEEEE] dark:border-white/15 text-[11px] font-semibold text-black dark:text-white shadow-sm inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#8A6D2B]" />
              {state.settings.language === 'fr' ? 'FR' : 'دارجة'}
            </button>
            <button
              onClick={() => navigate('notifications')}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-full bg-white dark:bg-white/10 border border-[#EEEEEE] dark:border-white/15 text-black dark:text-white shadow-sm flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-black text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={logout}
              aria-label="Verrouiller"
              className="hidden sm:inline-flex w-9 h-9 rounded-full bg-white dark:bg-white/10 border border-[#EEEEEE] dark:border-white/15 text-black dark:text-white shadow-sm items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          <PageRenderer page={activePage} />
        </main>
      </div>

      {/* Compact Mobile Bottom Nav */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 safe-pb bg-white/95 dark:bg-[#141414]/95 backdrop-blur-md border-t border-[#EEEEEE] dark:border-white/10 grid grid-cols-5 items-center px-1">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium ${
                active ? 'text-black dark:text-white font-bold' : 'text-[#888888] dark:text-neutral-400'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-black dark:text-white' : ''}`} />
              <span className="truncate max-w-[64px]">
                {state.settings.language === 'darija' ? item.darija.split(' ')[0] : item.fr.split(' ')[0]}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium text-[#888888] dark:text-neutral-400"
        >
          <Menu className="w-4 h-4" />
          <span>{t('Menu', 'القائمة')}</span>
        </button>
      </nav>

      <PrintModal />

      {toast && (
        <div
          className={`no-print fixed bottom-18 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-semibold shadow-xl whitespace-nowrap ${
            toast.type === 'error'
              ? 'bg-[#D00] text-white'
              : 'bg-black text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ErpShell />
    </AppProvider>
  );
}
