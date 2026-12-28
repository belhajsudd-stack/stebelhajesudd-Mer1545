import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Search,
  Sparkles,
  Pin,
  PinOff,
  MessageSquare,
} from 'lucide-react';
import { AppProvider, useApp } from './erp/store';
import { PageId } from './erp/types';
import { getRoleLabel, getRoleShortLabel, isRtlLanguage } from './erp/i18n';
import { LoginScreen } from './erp/components/LoginScreen';
import { LanguageSwitcher } from './erp/components/LanguageSwitcher';
import { MoroccanSidePattern } from './erp/components/Brand';
import { PrintModal } from './erp/components/PrintModal';
import { ProfileModal } from './erp/components/ProfileModal';
import { DashboardPage, ProductsPage, StockPage, SalesPage } from './erp/pages/DashboardAndOps';
import { OrdersPage, ClientsPage, WorkersPage, SuppliersPage, DistributorsPage } from './erp/pages/OrdersClientsPeople';
import { DocumentsPage, CaissePage, ReturnsPage, ExpensesPage, DebtsPage } from './erp/pages/DocumentsAndFinance';
import { DeliveryPage, ContractsPage, OffersPage, TargetsPage, ReportsPage, PriceReviewPage } from './erp/pages/CommercialAndGrowth';
import { NotificationsPage, NotesPage, BackupPage, PrintingPage, SecurityPage, SettingsPage, AdvicePage } from './erp/pages/SystemAndSettings';
import { Growth2027Page } from './erp/pages/Growth2027Page';

interface NavEntry {
  id: PageId;
  fr: string;
  ar: string;
  en: string;
  icon: React.FC<{ className?: string }>;
  group: string;
}

const GROUP_LABELS: Record<string, { fr: string; ar: string; en: string }> = {
  Opérations: { fr: 'Opérations', ar: 'العمليات', en: 'Operations' },
  Relations: { fr: 'Relations', ar: 'العلاقات', en: 'Relations' },
  Finance: { fr: 'Finance', ar: 'المالية', en: 'Finance' },
  Croissance: { fr: 'Croissance', ar: 'النمو', en: 'Growth' },
  Système: { fr: 'Système', ar: 'النظام', en: 'System' },
};

const ALL_NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', fr: 'Tableau de bord', ar: 'لوحة التحكم', en: 'Dashboard', icon: LayoutDashboard, group: 'Opérations' },
  { id: 'sales', fr: 'Ventes / Rapide', ar: 'المبيعات السريعة', en: 'Quick Sales', icon: ShoppingCart, group: 'Opérations' },
  { id: 'orders', fr: 'Commandes Site 1', ar: 'طلبات الموقع 1', en: 'Website Orders', icon: Inbox, group: 'Opérations' },
  { id: 'products', fr: 'Produits', ar: 'المنتجات', en: 'Products', icon: Package, group: 'Opérations' },
  { id: 'stock', fr: 'Stock (IN / OUT)', ar: 'المخزون (دخول/خروج)', en: 'Stock (IN / OUT)', icon: Boxes, group: 'Opérations' },

  { id: 'clients', fr: 'Clients', ar: 'العملاء', en: 'Clients', icon: Users, group: 'Relations' },
  { id: 'workers', fr: 'Employés / Paie', ar: 'الموظفون والرواتب', en: 'Employees / Payroll', icon: UserCheck, group: 'Relations' },
  { id: 'suppliers', fr: 'Fournisseurs', ar: 'المورّدون', en: 'Suppliers', icon: Building2, group: 'Relations' },
  { id: 'distributors', fr: 'Distributeurs', ar: 'الموزّعون', en: 'Distributors', icon: Truck, group: 'Relations' },

  { id: 'documents', fr: 'Documents', ar: 'المستندات والفواتير', en: 'Documents & Invoices', icon: FileText, group: 'Finance' },
  { id: 'caisse', fr: 'Caisse', ar: 'الصندوق', en: 'Cash Register', icon: Wallet, group: 'Finance' },
  { id: 'returns', fr: 'Retours', ar: 'المرتجعات', en: 'Returns', icon: RotateCcw, group: 'Finance' },
  { id: 'expenses', fr: 'Dépenses', ar: 'المصاريف', en: 'Expenses', icon: Receipt, group: 'Finance' },
  { id: 'debts', fr: 'Dettes & Plafond', ar: 'الديون والسقف', en: 'Debts & Credit Limit', icon: CreditCard, group: 'Finance' },

  { id: 'delivery', fr: 'Livraisons', ar: 'التوصيل', en: 'Deliveries', icon: MapPin, group: 'Croissance' },
  { id: 'contracts', fr: 'Contrats', ar: 'العقود', en: 'Contracts', icon: FileSignature, group: 'Croissance' },
  { id: 'offers', fr: 'Offres Site 1', ar: 'العروض الترويجية', en: 'Offers', icon: Tag, group: 'Croissance' },
  { id: 'targets', fr: 'Objectifs', ar: 'الأهداف', en: 'Targets', icon: Trophy, group: 'Croissance' },
  { id: 'reports', fr: 'Rapports', ar: 'التقارير', en: 'Reports', icon: BarChart3, group: 'Croissance' },
  { id: 'price-review', fr: 'Révision Prix', ar: 'مراجعة الأسعار', en: 'Price Review', icon: RefreshCw, group: 'Croissance' },
  { id: 'growth-2027', fr: 'Pro 2027 (IA)', ar: 'النمو والذكاء 2027', en: 'Pro 2027 (AI)', icon: Sparkles, group: 'Croissance' },

  { id: 'notifications', fr: 'Notifications', ar: 'الإشعارات', en: 'Notifications', icon: Bell, group: 'Système' },
  { id: 'notes', fr: 'Mes Notes', ar: 'ملاحظاتي', en: 'My Notes', icon: StickyNote, group: 'Système' },
  { id: 'backup', fr: 'Backup Auto', ar: 'النسخ الاحتياطي', en: 'Auto Backup', icon: Cloud, group: 'Système' },
  { id: 'printing', fr: 'Impression', ar: 'الطباعة', en: 'Printing', icon: Printer, group: 'Système' },
  { id: 'security', fr: 'Sécurité', ar: 'الأمان', en: 'Security', icon: Shield, group: 'Système' },
  { id: 'settings', fr: 'Paramètres', ar: 'الإعدادات', en: 'Settings', icon: Settings, group: 'Système' },
  { id: 'advice', fr: 'Conseils Société', ar: 'نصائح الشركة', en: 'Business Advice', icon: Lightbulb, group: 'Système' },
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
    language,
    toast,
    printDoc,
    setPrintDoc,
    registerBackInterceptor,
    t,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const navRef = useRef<HTMLElement | null>(null);
  const scrollSpeedRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  const stopAutoScroll = useCallback(() => {
    scrollSpeedRef.current = 0;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const startAutoScrollLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;
    const step = () => {
      const el = navRef.current;
      const speed = scrollSpeedRef.current;
      if (!el || speed === 0) {
        rafIdRef.current = null;
        return;
      }
      el.scrollTop += speed;
      rafIdRef.current = requestAnimationFrame(step);
    };
    rafIdRef.current = requestAnimationFrame(step);
  }, []);

  const handleNavMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const el = navRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const edge = 60;
      const y = e.clientY - rect.top;
      const distBottom = rect.height - y;

      if (y >= 0 && y < edge) {
        const intensity = 1 - y / edge;
        scrollSpeedRef.current = -(0.6 + intensity * 2.2);
        startAutoScrollLoop();
      } else if (distBottom >= 0 && distBottom < edge) {
        const intensity = 1 - distBottom / edge;
        scrollSpeedRef.current = 0.6 + intensity * 2.2;
        startAutoScrollLoop();
      } else {
        stopAutoScroll();
      }
    },
    [startAutoScrollLoop, stopAutoScroll]
  );

  useEffect(() => {
    return () => stopAutoScroll();
  }, [stopAutoScroll]);

  useEffect(() => {
    return registerBackInterceptor(() => {
      if (printDoc) {
        setPrintDoc(null);
        return true;
      }
      if (profileOpen) {
        setProfileOpen(false);
        return true;
      }
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      return false;
    });
  }, [registerBackInterceptor, printDoc, setPrintDoc, profileOpen, drawerOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        {toast && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#1A3A7A] text-white text-xs font-semibold shadow-lg max-w-[calc(100vw-24px)] text-center whitespace-normal">
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const isRtl = isRtlLanguage(language);
  const allowedItems = ALL_NAV_ITEMS.filter((item) => canAccessPage(item.id));
  const navLabel = (item: NavEntry) => t(item.fr, item.ar, item.en);
  const groupLabel = (grp: string) => {
    const entry = GROUP_LABELS[grp];
    if (!entry) return grp;
    return t(entry.fr, entry.ar, entry.en);
  };
  const filteredNav = allowedItems.filter((item) => {
    const q = navSearch.toLowerCase();
    return (
      !q ||
      navLabel(item).toLowerCase().includes(q) ||
      item.fr.toLowerCase().includes(q) ||
      item.en.toLowerCase().includes(q) ||
      item.ar.includes(navSearch)
    );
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

  const userInitials = currentUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleToggleMenu = () => {
    const isDesktop = window.innerWidth >= 1024;
    if (isDesktop && pinned) {
      setPinned(false);
      setDrawerOpen(false);
      return;
    }
    setDrawerOpen((open) => !open);
  };

  const handleCloseSidebar = () => {
    setDrawerOpen(false);
    setPinned(false);
  };

  const handleTogglePin = () => {
    setPinned((prev) => {
      const next = !prev;
      if (next) {
        setDrawerOpen(false);
      }
      return next;
    });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-transparent text-white">
      {/* Sidebar Top: ONE single centered transparent logo + STE BELHAJ SUD only */}
      <div className="relative px-6 pt-7 pb-5 bg-transparent border-b border-white/10 flex flex-col items-center text-center">
        <button
          onClick={handleTogglePin}
          aria-label={pinned ? t('Détacher le menu', 'إلغاء تثبيت القائمة', 'Unpin menu') : t('Épingler le menu', 'تثبيت القائمة', 'Pin menu')}
          title={pinned ? t('Détacher le menu', 'إلغاء تثبيت القائمة', 'Unpin menu') : t('Épingler le menu', 'تثبيت القائمة', 'Pin menu')}
          className="hidden lg:inline-flex absolute top-3.5 start-3.5 w-8 h-8 rounded-[10px] text-white/65 hover:text-white hover:bg-white/10 transition-colors items-center justify-center shrink-0 cursor-pointer"
        >
          {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
        </button>

        <button
          onClick={handleCloseSidebar}
          aria-label={t('Fermer le menu', 'إغلاق القائمة', 'Close menu')}
          title={t('Fermer le menu', 'إغلاق القائمة', 'Close menu')}
          className="absolute top-3.5 end-3.5 w-8 h-8 rounded-[10px] text-white/65 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex justify-center mt-1">
          <img
            src="/assets/ste-belhaj-sud-logo-on-dark.png"
            alt="STE BELHAJ SUD"
            className="mx-logo-img w-[104px] h-auto object-contain block"
          />
        </div>
        <div className="mt-3 text-[16px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
          STE BELHAJ SUD
        </div>
      </div>

      {/* Glass User Card */}
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => { setProfileOpen(true); setDrawerOpen(false); }}
          className="w-full flex items-center gap-3 p-3 rounded-[12px] bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-md border border-white/15 text-start transition-colors cursor-pointer"
        >
          <div className="w-9 h-9 rounded-full bg-[#FF7A00]/85 text-white text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden shadow-[0_4px_12px_rgba(255,122,0,0.28)]">
            {currentUser.photo ? (
              <img src={currentUser.photo} alt={currentUser.name} className="w-full h-full object-cover" />
            ) : (
              userInitials || 'SB'
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{currentUser.name}</div>
            <div className="text-xs text-white/70 truncate">
              {getRoleLabel(currentUser.role, currentUser.roleLabel, language)}
            </div>
          </div>
        </button>
      </div>

      {/* Glass Search Bar */}
      <div className="px-4 pt-4 pb-2">
        <div className="relative">
          <Search className="w-4 h-4 text-white/70 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder={t('Chercher une page...', 'ابحث عن صفحة...', 'Search a page...')}
            className="w-full bg-white/[0.08] backdrop-blur-md text-white placeholder:text-white/60 rounded-[12px] ps-10 pe-3.5 py-2.5 text-sm border border-white/15 focus:outline-none focus:bg-white/[0.14] focus:ring-2 focus:ring-[#FF7A00]/60 transition-all"
          />
        </div>
      </div>

      {/* Navigation Sections — scrollable with hidden scrollbar + smooth mouse-edge auto-scroll */}
      <nav
        ref={navRef}
        onMouseMove={handleNavMouseMove}
        onMouseLeave={stopAutoScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {groups.map((grp) => (
          <div key={grp}>
            <div className="px-3 mb-2 text-[11px] font-medium uppercase text-white/50">
              {groupLabel(grp)}
            </div>
            <div className="space-y-1">
              {filteredNav
                .filter((i) => i.group === grp)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigate(item.id)}
                      className={`w-full px-3.5 py-2.5 rounded-[12px] text-[14px] flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#FF7A00]/85 text-white font-bold shadow-[0_6px_18px_rgba(255,122,0,0.3)]'
                          : 'bg-transparent text-white font-medium hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0 text-white" />
                      <span className="truncate">{navLabel(item)}</span>
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span
                          className={`ms-auto text-xs font-bold tabular-nums px-2 py-0.5 rounded-full ${
                            active ? 'bg-white/25 text-white' : 'bg-[#FF7A00]/85 text-white'
                          }`}
                        >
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

      {/* Bottom Logout Button: glass outline, rounded */}
      <div className="p-4 border-t border-white/10">
        <button
          onClick={logout}
          className="w-full py-2.5 rounded-[12px] bg-transparent border border-white/30 text-sm font-medium text-white hover:bg-white/10 hover:border-white/50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('Déconnexion (PIN)', 'تسجيل الخروج (PIN)', 'Lock / Sign Out (PIN)')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-hidden mx-canvas flex">
      <MoroccanSidePattern />

      {/* Corporate White Top Header Bar — fixed 64px mobile / 72px desktop, white #FFFFFF, soft shadow, always on top */}
      <header
        dir="ltr"
        className="no-print fixed top-0 left-0 right-0 z-50 h-[64px] lg:h-[72px] px-2.5 sm:px-6 bg-[#FFFFFF] border-b border-[#E5EBF2] shadow-[0_2px_18px_rgba(15,42,74,0.07)] flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-1.5 sm:gap-4"
      >
        {/* Left side on desktop / Right side on mobile: Avatar + Language + Messages (desktop) + Bell */}
        <div className="order-2 lg:order-1 flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0 lg:justify-self-start">
          {/* User avatar */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            title={t('Mon Profil', 'ملفي الشخصي', 'My Profile')}
            className="order-3 lg:order-1 flex items-center gap-2.5 lg:pe-2.5 lg:border-e lg:border-[#E5EBF2] min-w-0 text-start cursor-pointer shrink-0"
          >
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#0F2A4A] text-white text-[11px] sm:text-xs font-bold flex items-center justify-center shrink-0 ring-2 ring-[#FF7A00]/25 overflow-hidden">
              {currentUser.photo ? (
                <img src={currentUser.photo} alt={currentUser.name} className="w-full h-full object-cover" />
              ) : (
                userInitials || 'SB'
              )}
            </div>
            <div className="hidden xl:flex flex-col leading-tight min-w-0">
              <span className="text-[14px] font-semibold text-[#0F2A4A] truncate max-w-[160px]">
                {currentUser.name}
              </span>
              <span className="text-[12px] text-[#64748B] truncate max-w-[160px]">
                {getRoleShortLabel(currentUser.role, currentUser.roleLabel, language)}
              </span>
            </div>
          </button>

          {/* Language switcher dropdown FR | AR | EN */}
          <div className="order-1 lg:order-2 shrink-0">
            <LanguageSwitcher align="left" />
          </div>

          {/* Messages icon */}
          <button
            onClick={() => navigate(canAccessPage('notes') ? 'notes' : 'notifications')}
            aria-label={t('Messages', 'الرسائل', 'Messages')}
            title={t('Messages', 'الرسائل', 'Messages')}
            className="hidden sm:inline-flex lg:order-3 w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/25 text-[#0F2A4A] items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-[18px] h-[18px]" />
          </button>

          {/* Notifications bell with orange dot */}
          <button
            onClick={() => navigate('notifications')}
            aria-label={t('Notifications', 'الإشعارات', 'Notifications')}
            title={t('Notifications', 'الإشعارات', 'Notifications')}
            className="order-2 lg:order-4 relative w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/25 text-[#0F2A4A] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Bell className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            {unreadCount > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 rounded-full bg-[#FF7A00] text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                {unreadCount}
              </span>
            ) : (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#FF7A00] ring-2 ring-white" />
            )}
          </button>
        </div>

        {/* Center on desktop / Left on mobile: Official transparent logo + STE BELHAJ SUD */}
        <div className="order-1 lg:order-2 flex items-center justify-start lg:justify-center gap-1.5 sm:gap-3 min-w-0 lg:justify-self-center">
          <img
            src="/assets/ste-belhaj-sud-logo.png"
            alt="STE BELHAJ SUD"
            className="mx-logo-img h-8 sm:h-[44px] w-auto object-contain block shrink-0"
          />
          <span className="text-[12px] sm:text-[18px] font-bold text-[#0F2A4A] truncate max-w-[118px] sm:max-w-none">
            STE BELHAJ SUD
          </span>
        </div>

        {/* Right side (desktop only; mobile uses bottom nav Menu button): Hamburger ☰ */}
        <div className="hidden lg:flex lg:order-3 items-center justify-self-end">
          <button
            onClick={handleToggleMenu}
            aria-label={drawerOpen || pinned ? t('Fermer le menu', 'إغلاق القائمة', 'Close menu') : t('Ouvrir le menu', 'فتح القائمة', 'Open menu')}
            title={drawerOpen || pinned ? t('Fermer le menu', 'إغلاق القائمة', 'Close menu') : t('Ouvrir le menu', 'فتح القائمة', 'Open menu')}
            className="w-[44px] h-[44px] rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/30 text-[#0F2A4A] shadow-[0_1px_4px_rgba(15,42,74,0.06)] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Menu className="w-6 h-6 stroke-[2.2]" />
          </button>
        </div>
      </header>

      {/* Overlay Backdrop below header when sliding open */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
        className={`no-print fixed top-[64px] lg:top-[72px] left-0 right-0 bottom-0 z-30 bg-[#0F172A]/35 backdrop-blur-[2px] transition-opacity duration-200 ease-out ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Collapsible Glass Sliding Sidebar — opens from start side BELOW header (RTL-aware) */}
      <aside
        aria-hidden={!drawerOpen && !pinned}
        className={`no-print fixed top-[64px] lg:top-[72px] start-0 bottom-0 z-40 w-[280px] max-w-[85vw] h-[calc(100vh-64px)] lg:h-[calc(100vh-72px)] bg-[#0F2A4A]/55 backdrop-blur-[25px] border-e border-white/15 overflow-hidden transition-transform duration-200 ease-out ${
          pinned
            ? 'rounded-ee-2xl lg:rounded-ee-none shadow-[8px_4px_32px_rgba(15,42,74,0.22)] lg:shadow-[4px_0_24px_rgba(15,42,74,0.14)]'
            : 'rounded-ee-2xl shadow-[8px_4px_32px_rgba(15,42,74,0.22)]'
        } ${
          drawerOpen
            ? 'translate-x-0 pointer-events-auto'
            : pinned
            ? `${isRtl ? 'translate-x-full' : '-translate-x-full'} lg:translate-x-0 pointer-events-none lg:pointer-events-auto`
            : `${isRtl ? 'translate-x-full' : '-translate-x-full'} pointer-events-none`
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-hidden relative z-10 pt-[64px] lg:pt-[72px] transition-[padding] duration-200 ease-out ${
          pinned ? 'lg:ps-[280px]' : ''
        }`}
      >
        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-10 min-w-0">
          <PageRenderer page={activePage} />
        </main>
      </div>

      {/* Compact Mobile Bottom Nav */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 safe-pb bg-white/95 dark:bg-[#0D1E40]/95 backdrop-blur-md border-t border-[#D6E2F0] dark:border-white/10 grid grid-cols-5 items-center px-0.5">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`min-w-0 overflow-hidden flex flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-[10px] leading-tight font-medium ${
                active ? 'text-[#FF7A00] font-bold' : 'text-[#64748B] dark:text-white/70'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF7A00]' : 'text-[#1A3A7A] dark:text-white/70'}`} />
              <span className="truncate max-w-full">
                {navLabel(item).split(' ')[0]}
              </span>
            </button>
          );
        })}
        <button
          onClick={handleToggleMenu}
          className="min-w-0 overflow-hidden flex flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-[10px] leading-tight font-medium text-[#64748B] dark:text-white/70"
        >
          <Menu className="w-4 h-4 shrink-0 text-[#1A3A7A] dark:text-white/70" />
          <span className="truncate max-w-full">{t('Menu', 'القائمة', 'Menu')}</span>
        </button>
      </nav>

      <PrintModal />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />

      {toast && (
        <div
          className={`no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-semibold shadow-xl max-w-[calc(100vw-24px)] text-center whitespace-normal ${
            toast.type === 'error'
              ? 'bg-[#FF7A00] text-white'
              : 'bg-[#1A3A7A] text-white'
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
