import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AppState,
  BackupEntry,
  BusinessDocument,
  Language,
  PageId,
  PermissionMatrix,
  Product,
  TaskPermissionKey,
  TaskPermissionsMap,
  UserAccount,
  UserRole,
} from './types';
import { INITIAL_STATE } from './seedData';
import { nowTimestamp } from './components/Brand';
import { formatDocNumberDisplay } from './utils/docCounters';
import {
  S2_COMMANDES_KEY,
  S2_SYNC_INTERVAL_MS,
  buildIncomingOrderNotifications,
  pullNewSite1Orders,
} from './utils/site1OrdersSync';
import {
  DEFAULT_TASK_PERMISSIONS,
  buildActorLabel,
  canRoleAccessPageWithTasks,
  formatShortTime,
  getFirstTaskPage,
  getLegacyMatrixForRole,
  getRoleShortTitle,
  getTaskDef,
  hasTaskPermission,
  normalizeTaskPermissions,
} from './utils/permissions';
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
import {
  ROLES_STORAGE_KEY,
  ROLES_UPDATED_EVENT,
  StoredRolesState,
  canRoleDoAction,
  canRoleDoTask,
  canRoleViewPage,
  getFirstAccessiblePageForRole,
  getRoleDisplayName,
  loadRolesStore,
  resolveRoleForUser,
} from './utils/rolesStore';

const STORAGE_KEY = 'motorxia_erp_site2_v2_catalog';
const CAT3_MIGRATION_KEY = 'motorxia_cat3_cleanup_v1';

export interface FocusTarget {
  page: PageId;
  id?: string;
  query?: string;
  nonce: number;
}

interface AppContextValue {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  currentUser: UserAccount | null;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  focusTarget: FocusTarget | null;
  setFocusTarget: (target: { page: PageId; id?: string; query?: string } | null) => void;
  clearFocusTarget: () => void;
  loginWithPin: (pin: string, method?: 'PIN' | 'Empreinte') => { ok: boolean; error?: string };
  logout: () => void;
  canAccessPage: (page: PageId, user?: UserAccount | null) => boolean;
  canDo: (task: TaskPermissionKey, user?: UserAccount | null) => boolean;
  taskPermissions: TaskPermissionsMap;
  toggleTaskPermission: (task: TaskPermissionKey, role: UserRole) => void;
  resetTaskPermissionsToOwnerOnly: () => void;
  logTaskActivity: (action: string, details: string) => void;
  canSeeFinance: boolean; // Profit, purchase prices, expenses, net profit
  canSeeSalaries: boolean;
  isOwner: boolean;
  requireOwner: () => boolean;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error', durationMs?: number) => void;
  registerBackInterceptor: (fn: () => boolean) => () => void;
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
  hideNumbers: boolean;
  toggleHideNumbers: () => void;
  t: (fr: string, ar: string, en?: string) => string;
  getStockLevel: (p: Product) => { label: string; color: 'green' | 'yellow' | 'red' | 'blue'; total: number };
  resetDemoData: () => void;
  rolesStore: StoredRolesState;
  activeRoleName: string;
}

const AppContext = createContext<AppContextValue | null>(null);

export const canUserAccessPage = (
  user: UserAccount | null,
  page: PageId,
  _taskPermissions: TaskPermissionsMap = DEFAULT_TASK_PERMISSIONS,
  rolesStore?: StoredRolesState
): boolean => canRoleViewPage(user, page, rolesStore || loadRolesStore());

export const defaultLandingPage = (
  role: UserRole,
  _taskPermissions: TaskPermissionsMap = DEFAULT_TASK_PERMISSIONS,
  user?: UserAccount | null,
  rolesStore?: StoredRolesState
): PageId => {
  const store = rolesStore || loadRolesStore();
  if (role === 'owner') return 'dashboard';
  const dummyUser = user || ({ role, blocked: false } as UserAccount);
  return getFirstAccessiblePageForRole(dummyUser, store) || 'notifications';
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
        const taskPermissions = normalizeTaskPermissions(parsed.taskPermissions);
        const rawUsers = Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : INITIAL_STATE.users;
        const normalizedUsers: UserAccount[] = rawUsers.map((u) => ({
          ...u,
          blocked: u.role === 'owner' ? false : Boolean(u.blocked),
          permissions: getLegacyMatrixForRole(u.role, taskPermissions),
        }));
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
          taskPermissions,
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
  const [focusTarget, setFocusTargetRaw] = useState<FocusTarget | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [printDoc, setPrintDoc] = useState<BusinessDocument | null>(null);
  const [hideNumbers, setHideNumbers] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hideNumbers') === 'true';
    } catch {
      return false;
    }
  });

  const toggleHideNumbers = useCallback(() => {
    setHideNumbers((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hideNumbers', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const setFocusTarget = useCallback((target: { page: PageId; id?: string; query?: string } | null) => {
    setFocusTargetRaw(target ? { ...target, nonce: Date.now() } : null);
  }, []);

  const clearFocusTarget = useCallback(() => {
    setFocusTargetRaw(null);
  }, []);

  const [rolesStore, setRolesStore] = useState<StoredRolesState>(() => loadRolesStore());

  useEffect(() => {
    const onRolesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<StoredRolesState>).detail;
      if (detail && Array.isArray(detail.roles)) {
        setRolesStore(detail);
      } else {
        setRolesStore(loadRolesStore());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === ROLES_STORAGE_KEY) {
        setRolesStore(loadRolesStore());
      }
    };
    window.addEventListener(ROLES_UPDATED_EVENT, onRolesUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ROLES_UPDATED_EVENT, onRolesUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const language: Language = normalizeLanguage(state.settings.language);
  const currentUser = state.users.find((u) => u.id === currentUserId) || null;
  const activeRoleDef = currentUser ? resolveRoleForUser(currentUser, rolesStore) : null;
  const activeRoleName = currentUser ? getRoleDisplayName(currentUser, rolesStore, language) : '';
  const taskPermissions = normalizeTaskPermissions(state.taskPermissions);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Keep dark mode synced cleanly with Tailwind v4 @custom-variant dark and localStorage
  useEffect(() => {
    const html = document.documentElement;
    if (state.settings.darkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    try {
      localStorage.setItem('motorxia_erp_dark_mode', state.settings.darkMode ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [state.settings.darkMode]);

  // Keep document direction and lang synced across RTL (Darija, Arabic) and LTR languages
  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    saveLanguage(language);
  }, [language]);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info', durationMs = 3200) => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const t = (fr: string, ar: string, en?: string) => tr(language, fr, ar, en ?? fr);

  // Auto-sync incoming Site 1 orders from localStorage['s2_commandes'] every 5s & across tabs
  const languageForSyncRef = useRef<Language>(language);
  languageForSyncRef.current = language;
  const ordersForSyncRef = useRef(state.orders);
  ordersForSyncRef.current = state.orders;
  useEffect(() => {
    const chargerCommandesS2 = () => {
      const ts = nowTimestamp();
      const added = pullNewSite1Orders(ordersForSyncRef.current, ts);
      if (added.length === 0) return;

      const incomingNotifs = buildIncomingOrderNotifications(added, ts);
      const addedIds = new Set(added.map((o) => o.id));
      const notifIds = new Set(incomingNotifs.map((n) => n.id));
      setState((prev) => ({
        ...prev,
        orders: [...added, ...prev.orders.filter((o) => !addedIds.has(o.id))],
        notifications: [...incomingNotifs, ...prev.notifications.filter((n) => !notifIds.has(n.id))],
      }));
      showToast(
        tr(
          languageForSyncRef.current,
          `📥 ${added.length} nouvelle(s) commande(s) reçue(s) depuis Site 1`,
          `📥 وصلات ${added.length} كوموند جديدة من الموقع 1`,
          `📥 ${added.length} new order(s) received from Site 1`
        ),
        'success',
        4000
      );
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === S2_COMMANDES_KEY || e.key === null) {
        chargerCommandesS2();
      }
    };

    chargerCommandesS2();
    const intervalId = window.setInterval(chargerCommandesS2, S2_SYNC_INTERVAL_MS);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', handleStorage);
    };
  }, [showToast]);

  // Global History API navigation + double-back-to-exit refs
  const activePageRef = useRef<PageId>(activePage);
  const currentUserRef = useRef<UserAccount | null>(currentUser);
  const taskPermissionsRef = useRef<TaskPermissionsMap>(taskPermissions);
  const languageRef = useRef<Language>(language);
  const depthRef = useRef<number>(1);
  const lastBackPressRef = useRef<number>(0);
  const exitTimerRef = useRef<number | null>(null);
  const allowExitRef = useRef<boolean>(false);
  const backInterceptorsRef = useRef<Array<() => boolean>>([]);

  activePageRef.current = activePage;
  currentUserRef.current = currentUser;
  taskPermissionsRef.current = taskPermissions;
  languageRef.current = language;

  const registerBackInterceptor = useCallback((fn: () => boolean) => {
    backInterceptorsRef.current.push(fn);
    return () => {
      backInterceptorsRef.current = backInterceptorsRef.current.filter((item) => item !== fn);
    };
  }, []);

  const resetExitAttempt = useCallback(() => {
    lastBackPressRef.current = 0;
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  // Initialize root sentinel + initial page entry once (no duplicate entries in StrictMode)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    const initialState = window.history.state as { __sbsNav?: boolean; depth?: number; page?: PageId } | null;
    if (!initialState?.__sbsNav) {
      window.history.replaceState(
        { __sbsNav: true, isSentinel: true, page: activePageRef.current, depth: 0 },
        ''
      );
      window.history.pushState(
        { __sbsNav: true, isSentinel: false, page: activePageRef.current, depth: 1 },
        ''
      );
      depthRef.current = 1;
    } else if (typeof initialState.depth === 'number') {
      depthRef.current = Math.max(1, initialState.depth);
      if (initialState.page) {
        setActivePageRaw(initialState.page);
      }
    }

    const EXIT_WINDOW_MS = 2000;

    const handlePopState = (event: PopStateEvent) => {
      if (allowExitRef.current) return;

      const nextState = event.state as { __sbsNav?: boolean; isSentinel?: boolean; page?: PageId; depth?: number } | null;

      // 1) Let any open overlay (sidebar drawer, profile modal, print modal) consume back first
      for (let i = backInterceptorsRef.current.length - 1; i >= 0; i -= 1) {
        const consumed = backInterceptorsRef.current[i]();
        if (consumed) {
          resetExitAttempt();
          window.history.pushState(
            { __sbsNav: true, isSentinel: false, page: activePageRef.current, depth: Math.max(1, depthRef.current) },
            ''
          );
          return;
        }
      }

      // 2) Normal in-app back/forward navigation between pages
      if (nextState?.__sbsNav && !nextState.isSentinel && nextState.page) {
        const user = currentUserRef.current;
        if (user && canUserAccessPage(user, nextState.page, taskPermissionsRef.current)) {
          resetExitAttempt();
          depthRef.current = Math.max(1, nextState.depth ?? 1);
          setActivePageRaw(nextState.page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      // 3) Reached the root sentinel — if logged in on a non-home page, return home first
      const user = currentUserRef.current;
      if (user) {
        const home = defaultLandingPage(user.role, taskPermissionsRef.current, user);
        if (activePageRef.current !== home) {
          resetExitAttempt();
          depthRef.current = 1;
          setActivePageRaw(home);
          window.history.pushState(
            { __sbsNav: true, isSentinel: false, page: home, depth: 1 },
            ''
          );
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      // 4) Already at root/home (or LoginScreen): double-back within 2 seconds to exit
      const now = Date.now();
      if (lastBackPressRef.current > 0 && now - lastBackPressRef.current <= EXIT_WINDOW_MS) {
        resetExitAttempt();
        allowExitRef.current = true;
        if (nextState?.isSentinel || !nextState?.__sbsNav) {
          window.history.back();
        }
        return;
      }

      // First back click: stay inside the app and prompt user
      lastBackPressRef.current = now;
      depthRef.current = 1;
      window.history.pushState(
        { __sbsNav: true, isSentinel: false, page: activePageRef.current, depth: 1 },
        ''
      );
      showToast(
        tr(
          languageRef.current,
          'Cliquez à nouveau sur Retour pour quitter ↩️',
          'كليكي على رجوع عاود باش تخرج ↩️',
          'Press Back again to exit ↩️'
        ),
        'info',
        EXIT_WINDOW_MS
      );
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        lastBackPressRef.current = 0;
        exitTimerRef.current = null;
      }, EXIT_WINDOW_MS);
    };

    const handleBackspaceNav = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
        if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
          return;
        }
      }
      event.preventDefault();
      window.history.back();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleBackspaceNav);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleBackspaceNav);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [resetExitAttempt, showToast]);

  const setActivePage = (page: PageId) => {
    if (currentUser && !canUserAccessPage(currentUser, page, taskPermissions, rolesStore)) {
      showToast(
        tr(language, 'Accès refusé — permission non accordée', 'تم رفض الوصول — الصلاحية غير ممنوحة', 'Access denied — permission not granted'),
        'error'
      );
      return;
    }
    if (page === activePageRef.current) return;
    resetExitAttempt();
    setActivePageRaw(page);
    if (typeof window !== 'undefined' && window.history) {
      const nextDepth = Math.max(1, depthRef.current) + 1;
      depthRef.current = nextDepth;
      window.history.pushState(
        { __sbsNav: true, isSentinel: false, page, depth: nextDepth },
        ''
      );
    }
  };

  const loginWithPin = (pin: string, method: 'PIN' | 'Empreinte' = 'PIN') => {
    const cleanPin = pin.trim();
    const latestRoles = loadRolesStore();
    let user = state.users.find((u) => u.pin === cleanPin);
    if (!user) {
      const matchedRole = latestRoles.roles.find((r) => r.pin === cleanPin);
      if (matchedRole) {
        user =
          state.users.find((u) => latestRoles.userRoleAssignments[u.id] === matchedRole.id) ||
          (matchedRole.mappedUserRole
            ? state.users.find((u) => u.role === matchedRole.mappedUserRole)
            : undefined);
      }
    }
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
    const landing = defaultLandingPage(user.role, taskPermissions, user, latestRoles);
    const roleDisplayName = getRoleDisplayName(user, latestRoles, language);
    resetExitAttempt();
    allowExitRef.current = false;
    setCurrentUserId(user.id);
    setActivePageRaw(landing);
    if (typeof window !== 'undefined' && window.history) {
      depthRef.current = 1;
      window.history.replaceState(
        { __sbsNav: true, isSentinel: false, page: landing, depth: 1 },
        ''
      );
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === user!.id ? { ...u, lastLogin: ts, roleLabel: roleDisplayName } : u
      ),
      securityLogs: [
        {
          id: `sl-${Date.now()}`,
          timestamp: ts,
          user: user.name,
          role: user.role,
          action: `Connexion ${method}`,
          details: `Accès ${roleDisplayName}`,
        },
        ...prev.securityLogs.slice(0, 99),
      ],
    }));
    showToast(
      tr(
        language,
        `Bienvenue ${user.name} (${roleDisplayName})`,
        `مرحبًا ${user.name} (${roleDisplayName})`,
        `Welcome ${user.name} (${roleDisplayName})`
      ),
      'success'
    );
    return { ok: true };
  };

  const logout = () => {
    resetExitAttempt();
    allowExitRef.current = false;
    setCurrentUserId(null);
    setFocusTargetRaw(null);
    setPrintDoc(null);
    if (typeof window !== 'undefined' && window.history) {
      depthRef.current = 1;
      window.history.replaceState(
        { __sbsNav: true, isSentinel: false, page: 'dashboard', depth: 1 },
        ''
      );
    }
  };

  const addSecurityLog = (action: string, details: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: buildActorLabel(currentUser),
          role: currentUser.role,
          action,
          details,
        },
        ...prev.securityLogs.slice(0, 149),
      ],
    }));
  };

  const logTaskActivity = (action: string, details: string) => {
    if (!currentUser) return;
    const actor = buildActorLabel(currentUser);
    const shortTime = formatShortTime();
    setState((prev) => ({
      ...prev,
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: actor,
          role: currentUser.role,
          action,
          details: details.includes('à ') ? details : `${details} à ${shortTime}`,
        },
        ...prev.securityLogs.slice(0, 149),
      ],
    }));
  };

  const toggleTaskPermission = (task: TaskPermissionKey, role: UserRole) => {
    if (currentUser?.role !== 'owner') {
      showToast(
        tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
        'error'
      );
      return;
    }
    if (role === 'owner') return;
    const def = getTaskDef(task);
    const roleShort = getRoleShortTitle(role);
    const actor = buildActorLabel(currentUser);
    const shortTime = formatShortTime();
    let added = false;
    setState((prev) => {
      const currentMap = normalizeTaskPermissions(prev.taskPermissions);
      const list = new Set<UserRole>(currentMap[task]);
      if (list.has(role)) {
        list.delete(role);
        added = false;
      } else {
        list.add(role);
        added = true;
      }
      list.add('owner');
      const nextMap: TaskPermissionsMap = {
        ...currentMap,
        [task]: Array.from(list),
      };
      return {
        ...prev,
        taskPermissions: nextMap,
        users: prev.users.map((u) => ({
          ...u,
          permissions: getLegacyMatrixForRole(u.role, nextMap),
        })),
        securityLogs: [
          {
            id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowTimestamp(),
            user: actor,
            role: currentUser.role,
            action: 'Rôles & Permissions',
            details: added
              ? `${actor} a donné « ${def.label} » à ${roleShort} à ${shortTime}`
              : `${actor} a retiré « ${def.label} » à ${roleShort} à ${shortTime}`,
          },
          ...prev.securityLogs.slice(0, 149),
        ],
      };
    });
    showToast(
      added
        ? t(
            `${roleShort} peut maintenant faire : ${def.label}`,
            `يمكن لـ ${roleShort} الآن تنفيذ: ${def.arLabel}`,
            `${roleShort} can now do: ${def.enLabel}`
          )
        : t(
            `Tâche retirée de ${roleShort} : ${def.label}`,
            `تم سحب المهمة من ${roleShort}: ${def.arLabel}`,
            `Task removed from ${roleShort}: ${def.enLabel}`
          ),
      'info'
    );
  };

  const resetTaskPermissionsToOwnerOnly = () => {
    if (currentUser?.role !== 'owner') {
      showToast(
        tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
        'error'
      );
      return;
    }
    const actor = buildActorLabel(currentUser);
    const shortTime = formatShortTime();
    setState((prev) => ({
      ...prev,
      taskPermissions: DEFAULT_TASK_PERMISSIONS,
      users: prev.users.map((u) => ({
        ...u,
        permissions: getLegacyMatrixForRole(u.role, DEFAULT_TASK_PERMISSIONS),
      })),
      securityLogs: [
        {
          id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          user: actor,
          role: currentUser.role,
          action: 'Rôles & Permissions',
          details: `${actor} a réinitialisé toutes les tâches (Gérant seul) à ${shortTime}`,
        },
        ...prev.securityLogs.slice(0, 149),
      ],
    }));
    showToast(
      t(
        'Toutes les tâches sont réservées au Gérant seul',
        'تم قصر جميع المهام على المدير فقط',
        'All tasks reset to Manager only'
      ),
      'success'
    );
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
      Facture: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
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

  const isOwner = Boolean(activeRoleDef?.isOwner || currentUser?.role === 'owner');
  const requireOwner = () => {
    if (isOwner) return true;
    showToast(
      tr(language, 'Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
      'error'
    );
    return false;
  };
  const canDo = (task: TaskPermissionKey, u: UserAccount | null = currentUser) =>
    canRoleDoTask(u, task, rolesStore);
  const canSeeFinance = Boolean(
    isOwner || canRoleDoAction(currentUser, 'accounting', 'view', rolesStore)
  );
  const canSeeSalaries = Boolean(
    isOwner || canRoleDoAction(currentUser, 'workers', 'view', rolesStore)
  );

  return (
    <AppContext.Provider
      value={{
        state,
        setState,
        currentUser,
        activePage,
        setActivePage,
        focusTarget,
        setFocusTarget,
        clearFocusTarget,
        loginWithPin,
        logout,
        canAccessPage: (page, u = currentUser) =>
          canUserAccessPage(u, page, taskPermissions, rolesStore),
        canDo,
        taskPermissions,
        toggleTaskPermission,
        resetTaskPermissionsToOwnerOnly,
        logTaskActivity,
        canSeeFinance,
        canSeeSalaries,
        isOwner,
        requireOwner,
        toast,
        showToast,
        registerBackInterceptor,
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
        hideNumbers,
        toggleHideNumbers,
        t,
        getStockLevel,
        resetDemoData,
        rolesStore,
        activeRoleName,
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
