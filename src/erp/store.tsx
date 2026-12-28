import React, { createContext, useContext, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AppState,
  BackupEntry,
  BusinessDocument,
  Language,
  PageId,
  PermissionMatrix,
  Product,
  UserAccount,
  UserRole,
} from './types';
import { INITIAL_STATE } from './seedData';
import { nowTimestamp } from './components/Brand';
import {
  getSavedLanguage,
  isRtlLanguage,
  LANGUAGE_OPTIONS,
  normalizeLanguage,
  saveLanguage,
  tr,
  translateTerm,
  getRoleLabel,
} from './i18n';
import {
  buildCatalogue3Products,
  cleanCatalogText,
  isBadImportedProductName,
} from './utils/localCatalogParser';

const STORAGE_KEY = 'motorxia_erp_site2_v2_catalog';
const CAT3_MIGRATION_KEY = 'motorxia_cat3_cleanup_v1';

interface AppContextValue {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  currentUser: UserAccount | null;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  loginWithPin: (pin: string, method?: 'PIN' | 'Empreinte') => { ok: boolean; error?: string };
  logout: () => void;
  canAccessPage: (page: PageId, user?: UserAccount | null) => boolean;
  canSeeFinance: boolean; // Profit, purchase prices, expenses, net profit
  canSeeSalaries: boolean;
  isOwner: boolean;
  requireOwner: () => boolean;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
  printDoc: BusinessDocument | null;
  setPrintDoc: (doc: BusinessDocument | null) => void;
  addSecurityLog: (action: string, details: string) => void;
  triggerBackup: (destination: BackupEntry['destination'], trigger: BackupEntry['trigger']) => void;
  exportFullExcel: () => void;
  exportReportExcel: (rows: Record<string, string | number>[], sheetName: string) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  toggleDarkMode: () => void;
  t: (fr: string, ar: string, en?: string) => string;
  getStockLevel: (p: Product) => { label: string; color: 'green' | 'yellow' | 'red' | 'blue'; total: number };
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const canUserAccessPage = (user: UserAccount | null, page: PageId): boolean => {
  if (!user || user.blocked) return false;
  if (user.role === 'owner') return true;
  if (page === 'settings' || page === 'advice' || page === 'growth-2027' || page === 'backup') {
    return false;
  }

  // Strictly enforce explicit permission flags for controlled areas
  if (page === 'dashboard') return Boolean(user.permissions.dashboard);
  if (page === 'products') return Boolean(user.permissions.products);
  if (page === 'stock') return Boolean(user.permissions.stock);
  if (page === 'orders') return Boolean(user.permissions.orders);
  if (page === 'clients') return Boolean(user.permissions.clients);
  if (page === 'caisse' || page === 'expenses' || page === 'debts' || page === 'reports') {
    return Boolean(user.permissions.money);
  }
  if (page === 'workers') {
    // Workers can open their own read-only profile sheet; salary figures are gated separately
    return user.role === 'worker' || Boolean(user.permissions.salary);
  }

  switch (user.role) {
    case 'driver':
      return ['delivery', 'notifications', 'notes', 'security'].includes(page);
    case 'warehouse':
      return ['notifications', 'notes', 'security'].includes(page);
    case 'worker':
      return ['notifications', 'notes', 'security'].includes(page);
    case 'commercial':
      return ['sales', 'targets', 'delivery', 'notifications', 'notes', 'security'].includes(page);
    case 'secretary':
      return [
        'sales',
        'documents',
        'returns',
        'delivery',
        'printing',
        'notifications',
        'notes',
        'security',
      ].includes(page);
    default:
      return false;
  }
};

export const defaultLandingPage = (role: UserRole): PageId => {
  switch (role) {
    case 'owner': return 'dashboard';
    case 'secretary': return 'orders';
    case 'commercial': return 'targets';
    case 'driver': return 'delivery';
    case 'warehouse': return 'stock';
    case 'worker': return 'workers';
  }
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => {
    const savedLang = getSavedLanguage();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AppState>;
        const rawSettings = {
          ...INITIAL_STATE.settings,
          ...(parsed.settings || {}),
          language: savedLang || normalizeLanguage(parsed.settings?.language),
        };
        const mergedSettings = {
          ...rawSettings,
          name:
            !rawSettings.name || /motorxia/i.test(rawSettings.name.trim())
              ? 'STE BELHAJ SUD'
              : rawSettings.name,
          driveFolder:
            !rawSettings.driveFolder || /motorxia/i.test(rawSettings.driveFolder.trim())
              ? 'STE BELHAJ SUD - Backup'
              : rawSettings.driveFolder,
        };
        const rawUsers = Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : INITIAL_STATE.users;
        const normalizedUsers: UserAccount[] = rawUsers.map((u) => {
          if (u.role === 'owner') {
            return {
              ...u,
              blocked: false,
              permissions: {
                dashboard: true,
                products: true,
                stock: true,
                orders: true,
                clients: true,
                money: true,
                salary: true,
                settings: true,
              },
            };
          }
          return {
            ...u,
            permissions: {
              ...u.permissions,
              settings: false,
            },
          };
        });
        const rawProducts = Array.isArray(parsed.products) ? parsed.products : INITIAL_STATE.products;
        // Always purge corrupted OCR products like "MOTORXIA W-40 CH-4/5J"
        const removedBadIds = new Set<string>();
        let cleanedProducts: Product[] = rawProducts.filter((p) => {
          if (isBadImportedProductName(p.name) || p.id === 'cat-prime-sae40') {
            removedBadIds.add(p.id);
            return false;
          }
          return true;
        });

        const migrationDone = (() => {
          try {
            return localStorage.getItem(CAT3_MIGRATION_KEY) === 'done';
          } catch {
            return false;
          }
        })();

        if (!migrationDone) {
          const seedMap = new Map(INITIAL_STATE.products.map((sp) => [sp.id, sp]));
          cleanedProducts = cleanedProducts.map((p) => {
            const seed = seedMap.get(p.id);
            if (seed) {
              // Preserve user-entered price/stock/barcode/images while updating clean name, single grade & clean French description
              return {
                ...p,
                name: seed.name,
                category: seed.category,
                gradeType: seed.gradeType,
                viscosityGrades: seed.viscosityGrades,
                specs: seed.specs,
                description: seed.description,
              };
            }
            const cleanName = cleanCatalogText(p.name || '');
            const cleanDesc = cleanCatalogText(p.description || '');
            const singleGrade = p.viscosityGrades && p.viscosityGrades.includes(',')
              ? p.viscosityGrades.split(',')[0].trim()
              : p.viscosityGrades;
            return {
              ...p,
              name: cleanName || p.name,
              description: cleanDesc,
              viscosityGrades: singleGrade,
            };
          });

          // Insert clean catalogue-3.pdf separate products if missing
          const existingIds = new Set(cleanedProducts.map((p) => p.id));
          const cat3ToAdd = buildCatalogue3Products().filter((p) => !existingIds.has(p.id));
          if (cat3ToAdd.length > 0) {
            cleanedProducts = [...cleanedProducts, ...cat3ToAdd];
          }

          try {
            localStorage.setItem(CAT3_MIGRATION_KEY, 'done');
          } catch {
            // ignore storage errors
          }
        }

        const cleanedMovements = Array.isArray(parsed.stockMovements)
          ? parsed.stockMovements.filter(
              (m) => !removedBadIds.has(m.productId) && !isBadImportedProductName(m.productName)
            )
          : INITIAL_STATE.stockMovements;

        return {
          ...INITIAL_STATE,
          ...parsed,
          products: cleanedProducts,
          stockMovements: cleanedMovements,
          users: normalizedUsers,
          settings: mergedSettings,
        };
      }
    } catch {
      // Fallback to initial demo state
    }
    return {
      ...INITIAL_STATE,
      settings: {
        ...INITIAL_STATE.settings,
        language: savedLang,
      },
    };
  });

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [activePage, setActivePageRaw] = useState<PageId>('dashboard');
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [printDoc, setPrintDoc] = useState<BusinessDocument | null>(null);

  const language: Language = normalizeLanguage(state.settings.language);
  const currentUser = state.users.find((u) => u.id === currentUserId) || null;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Keep dark mode synced cleanly with Tailwind v4 @custom-variant dark
  useEffect(() => {
    const html = document.documentElement;
    if (state.settings.darkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [state.settings.darkMode]);

  // Keep document direction and lang synced across RTL (Darija, Arabic) and LTR languages
  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    saveLanguage(language);
  }, [language]);

  const showToast = (message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  };

  const t = (fr: string, ar: string, en?: string) => tr(language, fr, ar, en ?? fr);

  const setActivePage = (page: PageId) => {
    if (currentUser && !canUserAccessPage(currentUser, page)) {
      showToast(
        tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
        'error'
      );
      return;
    }
    setActivePageRaw(page);
  };

  const loginWithPin = (pin: string, method: 'PIN' | 'Empreinte' = 'PIN') => {
    const user = state.users.find((u) => u.pin === pin);
    if (!user) {
      return {
        ok: false,
        error: tr(language, 'Code PIN incorrect', 'رمز PIN غير صحيح', 'Incorrect PIN code'),
      };
    }
    if (user.blocked) {
      return {
        ok: false,
        error: tr(
          language,
          'Compte bloqué — contactez le propriétaire',
          'الحساب محظور — تواصل مع المالك',
          'Account blocked — contact the owner'
        ),
      };
    }
    const ts = nowTimestamp();
    setCurrentUserId(user.id);
    setActivePageRaw(defaultLandingPage(user.role));
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === user.id ? { ...u, lastLogin: ts } : u)),
      securityLogs: [
        {
          id: `sl-${Date.now()}`,
          timestamp: ts,
          user: user.name,
          role: user.role,
          action: `Connexion ${method}`,
          details: `Accès ${user.roleLabel}`,
        },
        ...prev.securityLogs.slice(0, 99),
      ],
    }));
    const roleTranslated = getRoleLabel(user.role, user.roleLabel, language);
    showToast(
      tr(
        language,
        `Bienvenue ${user.name} (${roleTranslated})`,
        `مرحبًا ${user.name} (${roleTranslated})`,
        `Welcome ${user.name} (${roleTranslated})`
      ),
      'success'
    );
    return { ok: true };
  };

  const logout = () => {
    setCurrentUserId(null);
    setPrintDoc(null);
  };

  const addSecurityLog = (action: string, details: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: currentUser.name,
          role: currentUser.role,
          action,
          details,
        },
        ...prev.securityLogs.slice(0, 99),
      ],
    }));
  };

  const triggerBackup = (destination: BackupEntry['destination'], trigger: BackupEntry['trigger']) => {
    const ts = nowTimestamp();
    const d = ts.slice(0, 10).split('-').reverse().join('-');
    const timeShort = ts.slice(11, 16);
    const sizeKb = Math.max(120, Math.round(JSON.stringify(state).length / 1024));
    const entry: BackupEntry = {
      id: `bk-${Date.now()}`,
      label: `Backup ${d} (${timeShort})`,
      date: ts,
      destination,
      trigger,
      sizeKb,
    };
    setState((prev) => ({
      ...prev,
      backups: [entry, ...prev.backups].slice(0, 30),
      settings: {
        ...prev.settings,
        lastBackupLabel: `Aujourd'hui ${timeShort}, sauvegardé (${destination})`,
      },
    }));
    const destLabel = translateTerm(destination, language);
    showToast(
      tr(
        language,
        `Sauvegarde enregistrée → ${destLabel}`,
        `تم حفظ النسخة الاحتياطية ← ${destLabel}`,
        `Backup saved → ${destLabel}`
      ),
      'success'
    );
  };

  const exportFullExcel = () => {
    const wb = XLSX.utils.book_new();
    const prodRows = state.products.map((p) => ({
      SKU: p.sku,
      Produit: p.name,
      Taille: p.size,
      Achat_DH: p.purchasePrice,
      Vente_DH: p.salePrice,
      Magasin: p.stockShop,
      Depot: p.stockWarehouse,
      Statut: p.status,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'Produits');

    const salesRows = state.sales.map((s) => ({
      Facture: s.invoiceNumber,
      Date: s.date,
      Client: s.clientName,
      Ville: s.city,
      Paiement: s.payment,
      Total_DH: s.total,
      Profit_DH: s.profit,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), 'Ventes');

    const clientRows = state.clients.map((c) => ({
      Client: c.name,
      Ville: c.city,
      Telephone: c.phone,
      Plafond_DH: c.creditLimit,
      Dette_DH: c.debt,
      Total_Achats_DH: c.totalSpent,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(clientRows), 'Clients_Dettes');

    const stockRows = state.stockMovements.map((m) => ({
      DateHeure: m.timestamp,
      Type: m.type,
      Produit: m.productName,
      Qte: m.qty,
      Prix_DH: m.unitPrice,
      Qui: m.who,
      Tiers: m.party,
      Lieu: m.location,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stockRows), 'Mouvements_Stock');

    XLSX.writeFile(wb, `STE-BELHAJ-SUD-Backup-${nowTimestamp().slice(0, 10)}.xlsx`);
    showToast(
      tr(
        language,
        'Export Excel complet téléchargé',
        'تم تحميل ملف إكسل الكامل',
        'Full Excel export downloaded'
      ),
      'success'
    );
  };

  const exportReportExcel = (rows: Record<string, string | number>[], sheetName: string) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName.slice(0, 30));
    XLSX.writeFile(wb, `STE-BELHAJ-SUD-${sheetName}-${nowTimestamp().slice(0, 10)}.xlsx`);
    showToast(
      tr(
        language,
        `Fichier Excel "${sheetName}" exporté`,
        `تم تصدير ملف إكسل "${sheetName}"`,
        `Excel file "${sheetName}" exported`
      ),
      'success'
    );
  };

  const setLanguage = (nextLang: Language) => {
    const clean = normalizeLanguage(nextLang);
    saveLanguage(clean);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: clean,
      },
    }));
  };

  const toggleLanguage = () => {
    const idx = LANGUAGE_OPTIONS.findIndex((o) => o.code === language);
    const next = LANGUAGE_OPTIONS[(idx + 1) % LANGUAGE_OPTIONS.length].code;
    setLanguage(next);
  };

  const toggleDarkMode = () => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        darkMode: !prev.settings.darkMode,
      },
    }));
  };

  const getStockLevel = (p: Product) => {
    const total = p.stockShop + p.stockWarehouse;
    if (p.isNew && total > 0 && p.soldThisMonth === 0) {
      return { label: translateTerm('Nouveau', language), color: 'blue' as const, total };
    }
    if (total === 0) return { label: translateTerm('Rupture', language), color: 'red' as const, total };
    if (total < state.settings.stockLowThreshold) return { label: translateTerm('Faible', language), color: 'yellow' as const, total };
    return { label: translateTerm('Bon', language), color: 'green' as const, total };
  };

  const resetDemoData = () => {
    const currentLang = language;
    const resetState: AppState = {
      ...INITIAL_STATE,
      settings: {
        ...INITIAL_STATE.settings,
        language: currentLang,
      },
    };
    setState(resetState);
    localStorage.removeItem(STORAGE_KEY);
    saveLanguage(currentLang);
    showToast(
      tr(
        currentLang,
        'Données de démonstration réinitialisées',
        'تمت إعادة تعيين البيانات التجريبية',
        'Demo data reset'
      ),
      'info'
    );
  };

  const isOwner = currentUser?.role === 'owner';
  const requireOwner = () => {
    if (isOwner) return true;
    showToast(
      tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
      'error'
    );
    return false;
  };
  const canSeeFinance = Boolean(isOwner || currentUser?.permissions.money);
  const canSeeSalaries = Boolean(isOwner || currentUser?.permissions.salary);

  return (
    <AppContext.Provider
      value={{
        state,
        setState,
        currentUser,
        activePage,
        setActivePage,
        loginWithPin,
        logout,
        canAccessPage: (page, u = currentUser) => canUserAccessPage(u, page),
        canSeeFinance,
        canSeeSalaries,
        isOwner,
        requireOwner,
        toast,
        showToast,
        printDoc,
        setPrintDoc,
        addSecurityLog,
        triggerBackup,
        exportFullExcel,
        exportReportExcel,
        language,
        setLanguage,
        toggleLanguage,
        toggleDarkMode,
        t,
        getStockLevel,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
