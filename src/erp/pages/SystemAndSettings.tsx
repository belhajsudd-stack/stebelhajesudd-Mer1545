import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  MessageCircle,
  Plus,
  Trash2,
  Check,
  Cloud,
  Download,
  RotateCcw,
  Printer,
  Shield,
  Lock,
  Unlock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Globe,
  Lightbulb,
  Camera,
  Pencil,
  Eye,
  Pin,
  PinOff,
  Search,
  Save,
  HardDrive,
  Laptop,
  LogOut,
  FileText,
  Receipt,
  CheckCheck,
  CreditCard,
  Trophy,
  Package,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import {
  AdviceItem,
  AppState,
  BackupEntry,
  BusinessDocument,
  ConnectedDevice,
  NoteColor,
  NoteItem,
  NotificationCategory,
  NotificationItem,
  PageId,
  PermissionMatrix,
  SecurityLog,
  UserAccount,
  UserRole,
} from '../types';
import { nowTimestamp, todayDate } from '../components/Brand';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { OFFICIAL_LETTERHEAD_URL, getCompanyInfo } from '../utils/companyInfo';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { PrintLayout, PrintLayoutSheet, paginatePrintRows } from '../components/PrintLayout';
import { OfficialDocumentSheet } from '../components/OfficialDocumentSheet';
import { OfficialFooterText } from '../components/OfficialFooterText';
import { computeDocumentFinancials } from '../utils/documentTotals';
import {
  amountToFrenchDH,
  formatAmount2,
  formatInvoiceDate,
  formatOfficialDocNumber,
  getDocumentClosingSentence,
  getDocumentTitleLabel,
} from '../utils/frenchNumbers';
import { LANGUAGE_OPTIONS, getRoleLabel, translateTerm } from '../i18n';
import { RolesPermissionsSection } from '../components/RolesPermissionsSection';
import { DataTransferPanel } from '../components/DataTransferPanel';
import { DeliveryPricingSection } from '../components/DeliveryPricingSection';
import { ProductTrashSection, getTotalUnifiedTrashCount } from '../components/ProductTrashSection';
import { TRASH_UPDATED_EVENT } from '../utils/productTrash';
import { GlobalSelectionBar, SelectCheckbox, getSelectionGestureProps } from '../components/GlobalSelectionBar';
import { GLOBAL_TRASH_EVENT, exportRowsToCsv, moveItemsToGlobalTrash } from '../utils/globalTrash';
import { getAssignedTasksForRole, getLegacyMatrixForRole } from '../utils/permissions';

/* ---------------- SHARED HELPERS ---------------- */
const normalizeSearch = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const findMatchingProduct = (state: AppState, text: string) => {
  const norm = normalizeSearch(text);
  const gradeMatch = text.match(/\b(\d{1,2}W-?\d{2}|SAE\s?\d{2})\b/i);
  const sizeMatch = text.match(/\((\s*[\d.]+\s*(?:L|KG|GM|ML)\s*)\)|\b(\d+(?:\.\d+)?\s*(?:L|KG|GM|ML))\b/i);
  const gradeNorm = gradeMatch ? normalizeSearch(gradeMatch[1]).replace(/[\s-]+/g, '') : '';
  const sizeRaw = sizeMatch ? sizeMatch[1] || sizeMatch[2] || '' : '';
  const sizeNorm = normalizeSearch(sizeRaw).replace(/[\s-]+/g, '');

  if (gradeNorm) {
    const exactBoth = state.products.find((p) => {
      const pName = normalizeSearch(`${p.name} ${p.viscosityGrades || ''} ${p.sku}`).replace(/[\s-]+/g, '');
      const pSize = normalizeSearch(p.size).replace(/[\s-]+/g, '');
      return pName.includes(gradeNorm) && (!sizeNorm || pSize === sizeNorm || pName.includes(sizeNorm));
    });
    if (exactBoth) return exactBoth;

    const gradeOnly = state.products.find((p) => {
      const pName = normalizeSearch(`${p.name} ${p.viscosityGrades || ''} ${p.sku}`).replace(/[\s-]+/g, '');
      return pName.includes(gradeNorm);
    });
    if (gradeOnly) return gradeOnly;
  }

  return (
    state.products.find(
      (p) =>
        (p.id && norm.includes(normalizeSearch(p.id))) ||
        (p.sku && p.sku.length >= 4 && norm.includes(normalizeSearch(p.sku))) ||
        (p.name && norm.includes(normalizeSearch(p.name)))
    ) || null
  );
};

const isRelevantBusinessNotification = (n: NotificationItem, role?: UserRole): boolean => {
  const norm = normalizeSearch(`${n.title} ${n.message}`);
  const blockedKeywords = [
    'notification de test',
    'message test',
    'test systeme',
    'debug',
    'cache vide',
    'log technique',
    'entre employes',
    'discussion interne',
    'ping serveur',
  ];
  if (blockedKeywords.some((kw) => norm.includes(kw))) return false;
  if (/\btest\b/.test(norm) && n.category === 'Système') return false;

  if (!role || role === 'owner') {
    if (n.category === 'Système') {
      return (
        norm.includes('caisse') ||
        norm.includes('cloture') ||
        norm.includes('manquante') ||
        norm.includes('ecart') ||
        norm.includes('dette') ||
        norm.includes('retard') ||
        norm.includes('plafond') ||
        norm.includes('contrat') ||
        norm.includes('rupture') ||
        norm.includes('stock') ||
        norm.includes('commande') ||
        norm.includes('objectif') ||
        norm.includes('livraison')
      );
    }
    return true;
  }
  return n.roles.includes(role);
};

const resolveNotificationTarget = (
  n: NotificationItem,
  state: AppState,
  canAccessPage: (page: PageId) => boolean
): { page: PageId; id?: string; query?: string } | null => {
  const text = `${n.title} ${n.message}`;
  const norm = normalizeSearch(text);
  const pickFirstAllowed = (pages: PageId[]): PageId | null =>
    pages.find((p) => canAccessPage(p)) || null;

  if (n.targetPage && canAccessPage(n.targetPage)) {
    return { page: n.targetPage, id: n.targetId, query: n.targetQuery };
  }

  switch (n.category) {
    case 'Stock': {
      const page = pickFirstAllowed(['products', 'stock', 'dashboard']);
      if (!page) return null;
      const product = findMatchingProduct(state, text);
      const gradeMatch = text.match(/\b(\d{1,2}W-?\d{2}|SAE\s?\d{2})\b/i);
      return {
        page,
        id: product?.id,
        query: n.targetQuery || product?.name || (gradeMatch ? gradeMatch[1] : n.title),
      };
    }
    case 'Produit': {
      const page = pickFirstAllowed(['products', 'stock', 'dashboard']);
      if (!page) return null;
      const product = findMatchingProduct(state, text);
      return { page, id: product?.id, query: product?.name };
    }
    case 'Commande': {
      const page = pickFirstAllowed(['orders', 'sales', 'dashboard']);
      if (!page) return null;
      const order =
        state.orders.find((o) => norm.includes(normalizeSearch(o.id))) ||
        state.orders.find((o) => o.clientName && norm.includes(normalizeSearch(o.clientName))) ||
        null;
      return { page, id: order?.id, query: order?.clientName || n.title };
    }
    case 'Dette': {
      const page = pickFirstAllowed(['clients', 'debts', 'dashboard']);
      if (!page) return null;
      const client =
        state.clients.find((c) => norm.includes(normalizeSearch(c.id))) ||
        state.clients.find((c) => c.name && norm.includes(normalizeSearch(c.name))) ||
        null;
      return { page, id: client?.id, query: client?.name || n.title };
    }
    case 'Objectif': {
      const page = pickFirstAllowed(['targets', 'dashboard']);
      if (!page) return null;
      const target =
        state.targets.find((tg) => tg.commercialName && norm.includes(normalizeSearch(tg.commercialName))) || null;
      return { page, id: target?.id, query: target?.commercialName || n.title };
    }
    case 'Livraison': {
      const page = pickFirstAllowed(['delivery', 'orders', 'dashboard']);
      if (!page) return null;
      const delivery =
        state.deliveries.find(
          (d) =>
            d.bonNumber &&
            (norm.includes(normalizeSearch(d.bonNumber)) ||
              norm.includes(normalizeSearch(formatDocNumberDisplay('Bon Livraison', d.bonNumber))))
        ) ||
        state.deliveries.find((d) => d.clientName && norm.includes(normalizeSearch(d.clientName))) ||
        state.deliveries.find((d) => d.driverName && norm.includes(normalizeSearch(d.driverName))) ||
        null;
      return { page, id: delivery?.id, query: delivery?.clientName || delivery?.driverName || n.title };
    }
    case 'Employé': {
      const page = pickFirstAllowed(['workers', 'dashboard']);
      if (!page) return null;
      const worker = state.workers.find((w) => w.name && norm.includes(normalizeSearch(w.name))) || null;
      return { page, id: worker?.id, query: worker?.name || n.title };
    }
    case 'Fournisseur': {
      const page = pickFirstAllowed(['suppliers', 'dashboard']);
      if (!page) return null;
      const supplier = state.suppliers.find((s) => s.name && norm.includes(normalizeSearch(s.name))) || null;
      return { page, id: supplier?.id, query: supplier?.name || n.title };
    }
    case 'Retour': {
      const page = pickFirstAllowed(['returns', 'orders', 'dashboard']);
      return page ? { page } : null;
    }
    case 'Système': {
      if (norm.includes('caisse') || norm.includes('cloture') || norm.includes('ecart') || norm.includes('manquante')) {
        const page = pickFirstAllowed(['caisse', 'dashboard']);
        return page ? { page } : null;
      }
      if (norm.includes('dette') || norm.includes('plafond') || norm.includes('retard')) {
        const page = pickFirstAllowed(['clients', 'debts', 'dashboard']);
        return page ? { page } : null;
      }
      if (norm.includes('contrat')) {
        const page = pickFirstAllowed(['workers', 'contracts', 'dashboard']);
        return page ? { page } : null;
      }
      if (norm.includes('rupture') || norm.includes('stock')) {
        const page = pickFirstAllowed(['products', 'stock', 'dashboard']);
        return page ? { page } : null;
      }
      if (norm.includes('sauvegarde') || norm.includes('backup')) {
        const page = pickFirstAllowed(['backup', 'dashboard']);
        return page ? { page } : null;
      }
      const page = pickFirstAllowed(['dashboard']);
      return page ? { page } : null;
    }
    default: {
      const page = pickFirstAllowed(['dashboard']);
      return page ? { page } : null;
    }
  }
};

const getNotifIcon = (cat: NotificationCategory, read: boolean) => {
  const cls = `w-4 h-4 shrink-0 ${read ? 'text-[#5A6B7A]' : 'text-[#FF7A00]'}`;
  switch (cat) {
    case 'Stock':
    case 'Produit':
      return <Package className={cls} />;
    case 'Dette':
      return <CreditCard className={cls} />;
    case 'Objectif':
      return <Trophy className={cls} />;
    default:
      return <Bell className={cls} />;
  }
};

const DEFAULT_DEVICES: ConnectedDevice[] = [
  {
    id: 'dev-1',
    device: 'PC Bureau (Session actuelle)',
    browser: 'Chrome / Edge',
    lastLogin: `${todayDate()} 08:30`,
    location: 'Agadir — Siège',
    isCurrent: true,
  },
  {
    id: 'dev-2',
    device: 'Smartphone Gérant',
    browser: 'Safari Mobile',
    lastLogin: `${todayDate()} 07:45`,
    location: 'Agadir — Dépôt',
    isCurrent: false,
  },
  {
    id: 'dev-3',
    device: 'Tablette Boutique',
    browser: 'Chrome Android',
    lastLogin: 'Hier 18:10',
    location: 'Marrakech',
    isCurrent: false,
  },
];

const DEFAULT_ADVICE_ITEMS: AdviceItem[] = [
  {
    id: 'adv-1',
    title: 'Email société dédié',
    text: 'Utilisez un email société dédié (BELHAJSUDD@GMAIL.COM), jamais votre email personnel.',
    kind: 'do',
    date: '2026-12-22',
  },
  {
    id: 'adv-2',
    title: 'Sauvegarde Google Drive',
    text: 'Liez Google Drive à l’email société pour les sauvegardes automatiques (dossier STE BELHAJ SUD - Backup).',
    kind: 'do',
    date: '2026-12-22',
  },
  {
    id: 'adv-3',
    title: 'Téléphone et WhatsApp pro',
    text: 'Utilisez une ligne téléphonique et WhatsApp dédiée à l’entreprise (05 28 26 79 86 / 0661054777).',
    kind: 'do',
    date: '2026-12-22',
  },
  {
    id: 'adv-4',
    title: 'Mentions légales sur factures',
    text: 'Affichez sur chaque facture : logo STE BELHAJ SUD, adresse Agadir (Hay TILILA N°1207, TIKIOUINE), téléphone, ICE, RC, IF, Patente et RIB pro.',
    kind: 'do',
    date: '2026-12-22',
  },
  {
    id: 'adv-5',
    title: 'Éviter les codes PIN personnels',
    text: 'Ne mettez jamais vos codes PIN personnels ou mots de passe privés sur des appareils partagés.',
    kind: 'avoid',
    date: '2026-12-22',
  },
  {
    id: 'adv-6',
    title: 'Éviter les comptes personnels',
    text: 'N’utilisez pas votre email personnel ou votre Drive familial pour les sauvegardes de l’entreprise.',
    kind: 'avoid',
    date: '2026-12-22',
  },
  {
    id: 'adv-7',
    title: 'Éviter le RIB personnel',
    text: 'N’utilisez pas votre RIB personnel ni votre numéro privé sur les factures clients.',
    kind: 'avoid',
    date: '2026-12-22',
  },
];

const NOTE_COLOR_META: Record<NoteColor, { label: string; arLabel: string; cardCls: string; borderCls: string; swatchCls: string; printBg: string }> = {
  white: {
    label: 'Blanc',
    arLabel: 'أبيض',
    cardCls: 'bg-white',
    borderCls: 'border-[#E2EAF4]',
    swatchCls: 'bg-white border border-[#0F2A4A]/30',
    printBg: 'transparent',
  },
  navy: {
    label: 'Bleu nuit',
    arLabel: 'أزرق داكن',
    cardCls: 'bg-[#F2F6FC]',
    borderCls: 'border-[#0F2A4A]',
    swatchCls: 'bg-[#0F2A4A]',
    printBg: 'rgba(15, 42, 74, 0.06)',
  },
  orange: {
    label: 'Orange',
    arLabel: 'برتقالي',
    cardCls: 'bg-[#FFF4E8]',
    borderCls: 'border-[#FF7A00]',
    swatchCls: 'bg-[#FF7A00]',
    printBg: 'rgba(255, 122, 0, 0.07)',
  },
  gray: {
    label: 'Gris clair',
    arLabel: 'رمادي فاتح',
    cardCls: 'bg-[#F8FAFD]',
    borderCls: 'border-[#94A3B8]',
    swatchCls: 'bg-[#64748B]',
    printBg: 'rgba(100, 116, 139, 0.08)',
  },
};

/* ---------------- 1. NOTIFICATIONS ---------------- */
type NotifFilter = 'ALL' | 'UNREAD' | 'Stock' | 'Dette' | 'Objectif';

export const NotificationsPage: React.FC = () => {
  const { state, setState, currentUser, canAccessPage, setActivePage, setFocusTarget, showToast, t, language } = useApp();
  const [filter, setFilter] = useState<NotifFilter>('ALL');
  const [editing, setEditing] = useState<NotificationItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<NotificationItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSingle, setPrintSingle] = useState<NotificationItem | null>(null);
  const [selectedNotifIds, setSelectedNotifIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedNotifIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.notifications.map((n) => n.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.notifications]);

  const toggleNotifSelection = (id: string) => {
    setSelectedNotifIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedNotifObjs = state.notifications.filter((n) => selectedNotifIds.includes(n.id));

  const handleBulkDeleteNotifs = () => {
    if (selectedNotifObjs.length === 0) return;
    const ids = new Set(selectedNotifIds);
    moveItemsToGlobalTrash(
      selectedNotifObjs.map((n) => ({
        id: n.id,
        nom: n.title,
        type: 'Notification',
        page: 'Notifications',
        data: n,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => !ids.has(n.id)),
    }));
    setSelectedNotifIds([]);
    showToast(
      t(
        `✅ ${selectedNotifObjs.length} notification(s) déplacée(s) vers la Corbeille`,
        `✅ تمسحو ${selectedNotifObjs.length} إشعار و مشاو لـ Corbeille`,
        `✅ ${selectedNotifObjs.length} notification(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportNotifs = () => {
    if (selectedNotifObjs.length === 0) return;
    exportRowsToCsv(
      'notifications-belhaj-sud',
      ['ID', 'Titre', 'Message', 'Catégorie', 'Date', 'Heure', 'Lu'],
      selectedNotifObjs.map((n) => [
        n.id,
        n.title,
        n.message,
        n.category,
        n.date || '',
        n.time,
        n.read ? 'Oui' : 'Non',
      ])
    );
    showToast(
      t(
        `📤 ${selectedNotifObjs.length} notification(s) exportée(s) en CSV`,
        `📤 تم تصدير ${selectedNotifObjs.length} إشعار فـ Excel/CSV`,
        `📤 ${selectedNotifObjs.length} notification(s) exported to CSV`
      ),
      'success'
    );
  };

  const [draft, setDraft] = useState<{
    title: string;
    message: string;
    category: NotificationCategory;
    severity: 'info' | 'warning' | 'alert';
    createdBy: string;
    read: boolean;
  }>({
    title: '',
    message: '',
    category: 'Stock',
    severity: 'info',
    createdBy: currentUser?.name || 'Propriétaire',
    read: false,
  });

  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const roleNotes = useMemo(() => {
    const seen = new Set<string>();
    const list: NotificationItem[] = [];
    for (const n of state.notifications) {
      if (!isRelevantBusinessNotification(n, currentUser?.role)) continue;
      const key = `${normalizeSearch(n.title)}|${normalizeSearch(n.message)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(n);
    }
    return list;
  }, [state.notifications, currentUser?.role]);

  const unreadCount = roleNotes.filter((n) => !n.read).length;

  const filtered = roleNotes.filter((n) => {
    if (filter === 'ALL') return true;
    if (filter === 'UNREAD') return !n.read;
    return n.category === filter;
  });

  const openAdd = () => {
    setEditing(null);
    setDraft({
      title: '',
      message: '',
      category: 'Stock',
      severity: 'info',
      createdBy: currentUser?.name || 'Propriétaire',
      read: false,
    });
    setFormOpen(true);
  };

  const openEdit = (n: NotificationItem) => {
    setEditing(n);
    setDraft({
      title: n.title,
      message: n.message,
      category: n.category,
      severity: n.severity,
      createdBy: n.createdBy || 'Système',
      read: n.read,
    });
    setFormOpen(true);
  };

  const saveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    if (editing) {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((x) =>
          x.id === editing.id
            ? {
                ...x,
                title: draft.title.trim(),
                message: draft.message.trim(),
                category: draft.category,
                severity: draft.severity,
                createdBy: draft.createdBy.trim() || 'Système',
                read: draft.read,
              }
            : x
        ),
      }));
      showToast(t('Notification modifiée', 'تم تعديل الإشعار', 'Notification updated'), 'success');
    } else {
      const now = nowTimestamp();
      const newItem: NotificationItem = {
        id: `n-${Date.now()}`,
        title: draft.title.trim(),
        message: draft.message.trim(),
        category: draft.category,
        severity: draft.severity,
        date: now.slice(0, 10),
        time: now.slice(11, 16),
        createdBy: draft.createdBy.trim() || currentUser?.name || 'Propriétaire',
        read: draft.read,
        roles: ['owner', 'secretary', 'commercial', 'driver', 'warehouse', 'worker'],
      };
      setState((prev) => ({ ...prev, notifications: [newItem, ...prev.notifications] }));
      showToast(t('Notification ajoutée', 'تمت إضافة الإشعار', 'Notification added'), 'success');
    }
    setFormOpen(false);
    setEditing(null);
  };

  const toggleRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: !n.read } : n)),
    }));
  };

  const markAllRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        !currentUser || currentUser.role === 'owner' || n.roles.includes(currentUser.role)
          ? { ...n, read: true }
          : n
      ),
    }));
    showToast(t('Toutes les notifications sont marquées lues', 'تم تحديد جميع الإشعارات كمقروءة', 'All notifications marked as read'), 'success');
  };

  const deleteOne = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => n.id !== id),
    }));
    setDeleteTarget(null);
    showToast(t('Notification supprimée', 'تم حذف الإشعار', 'Notification deleted'), 'info');
  };

  const clearAll = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter(
        (n) => currentUser && currentUser.role !== 'owner' && !n.roles.includes(currentUser.role)
      ),
    }));
    setClearAllOpen(false);
    showToast(t('Toutes les notifications ont été effacées', 'تم مسح جميع الإشعارات', 'All notifications cleared'), 'info');
  };

  const handleOpenLink = (n: NotificationItem) => {
    if (!n.read) {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
      }));
    }
    const target = resolveNotificationTarget(n, state, canAccessPage);
    if (!target) {
      showToast(t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'), 'error');
      return;
    }
    setDetailItem(null);
    setFocusTarget({ page: target.page, id: target.id, query: target.query });
    setActivePage(target.page);
  };

  const filters: { id: NotifFilter; label: string; ar: string; count?: number }[] = [
    { id: 'ALL', label: 'Toutes', ar: 'الكل', count: roleNotes.length },
    { id: 'UNREAD', label: 'Non lues', ar: 'غير مقروءة', count: unreadCount },
    { id: 'Stock', label: 'Stock', ar: 'المخزون' },
    { id: 'Dette', label: 'Dettes', ar: 'الديون' },
    { id: 'Objectif', label: 'Objectifs', ar: 'الأهداف' },
  ];

  const printableRows = printSingle ? [printSingle] : filtered;
  const printPages = paginatePrintRows(printableRows, {
    firstPageBudget: 540,
    contPageBudget: 620,
    signaturesHeight: 72,
    estimateRowHeight: () => 34,
  });

  const waAlertText = t(
    'Alertes STE BELHAJ SUD : vérifiez stock faible, commandes et dettes.',
    'تنبيهات STE BELHAJ SUD: يرجى مراجعة المخزون المنخفض والطلبات والديون.',
    'STE BELHAJ SUD Alerts: please check low stock, orders and debts.'
  );

  return (
    <div className="space-y-5 text-[13px] leading-[1.5] text-[#000000]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#FF7A00] shrink-0" />
            <span>{t('Notifications', 'الإشعارات', 'Notifications')}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-xs font-bold tabular-nums">
              {unreadCount}
            </span>
          </h1>
          <p className="text-[13px] text-[#5A6B7A]">
            {t(
              `Alertes filtrées selon votre rôle (${currentUser?.roleLabel || ''})`,
              `تنبيهات مصفّاة حسب دورك (${currentUser ? getRoleLabel(currentUser.role, currentUser.roleLabel, language) : ''})`,
              `Alerts filtered by your role (${currentUser ? getRoleLabel(currentUser.role, currentUser.roleLabel, language) : ''})`
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={markAllRead}
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-[#0F2A4A]" />
            <span>{t('Tout marquer comme lu', 'تحديد الكل كمقروء', 'Mark All Read')}</span>
          </button>
          <button
            type="button"
            onClick={() => setClearAllOpen(true)}
            disabled={roleNotes.length === 0}
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('Effacer tout', 'مسح الكل', 'Clear All')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintSingle(null);
              setPrintOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('Imprimer', 'طباعة', 'Print')}</span>
          </button>
          <a
            href={`https://wa.me/${state.settings.alertPhone}?text=${encodeURIComponent(waAlertText)}`}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="hidden sm:inline">WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3.5 py-1.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              filter === f.id
                ? 'mx-btn-primary'
                : 'bg-white border border-[#D6E2F0] text-[#0F2A4A] hover:bg-[#F2F6FC]'
            }`}
          >
            <span>{t(f.label, f.ar, f.label)}</span>
            {typeof f.count === 'number' && (
              <span
                className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
                  filter === f.id ? 'bg-white/25 text-white' : 'bg-[#F2F6FC] text-[#0F2A4A]'
                }`}
              >
                {f.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="mx-card overflow-hidden bg-white border border-[#E2EAF4]">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                {selectedNotifIds.length > 0 && (
                  <th className="py-2.5 px-2 text-center w-10 text-white">
                    <SelectCheckbox
                      checked={filtered.length > 0 && filtered.every((n) => selectedNotifIds.includes(n.id))}
                      onToggle={() => {
                        const allSel = filtered.length > 0 && filtered.every((n) => selectedNotifIds.includes(n.id));
                        setSelectedNotifIds(allSel ? [] : filtered.map((n) => n.id));
                      }}
                      label={t('Tout sélectionner', 'تحديد الكل', 'Select all')}
                    />
                  </th>
                )}
                <th className="py-2.5 px-3 text-center font-semibold w-14 text-white">{t('Icône', 'أيقونة', 'Icon')}</th>
                <th className="py-2.5 px-3 text-start font-semibold text-white">{t('Titre', 'العنوان', 'Title')}</th>
                <th className="py-2.5 px-3 text-start font-semibold text-white">{t('Message', 'الرسالة', 'Message')}</th>
                <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap text-white">{t('Date + Heure', 'التاريخ والوقت', 'Date + Time')}</th>
                <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap text-white">{t('Par qui', 'بواسطة', 'By')}</th>
                <th className="py-2.5 px-3 text-center font-semibold whitespace-nowrap text-white">{t('Statut', 'الحالة', 'Status')}</th>
                <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap text-white">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-[13px] text-[#5A6B7A]">
                    {t('Aucune notification dans cette catégorie.', 'لا توجد إشعارات في هذه الفئة.', 'No notifications in this category.')}
                  </td>
                </tr>
              ) : (
                filtered.map((n) => (
                  <tr
                    key={n.id}
                    {...getSelectionGestureProps({
                      onToggle: () => toggleNotifSelection(n.id),
                      hasSelection: selectedNotifIds.length > 0,
                    })}
                    onClick={() => handleOpenLink(n)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenLink(n);
                      }
                    }}
                    className={`border-b border-[#E2EAF4] last:border-0 cursor-pointer transition-colors ${
                      selectedNotifIds.includes(n.id)
                        ? 'bg-[#FFF4E8] ring-1 ring-inset ring-[#FF7A00]'
                        : !n.read
                          ? 'bg-[#FFF4E8] hover:bg-[#FFECD6]'
                          : 'bg-white hover:bg-[#F2F6FC]'
                    }`}
                  >
                    {selectedNotifIds.length > 0 && (
                      <td className="py-2.5 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                        <SelectCheckbox
                          checked={selectedNotifIds.includes(n.id)}
                          onToggle={() => toggleNotifSelection(n.id)}
                          label={`Sélectionner ${n.title}`}
                        />
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-center">
                      <div className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-[#D6E2F0]">
                        {getNotifIcon(n.category, n.read)}
                        {!n.read && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-1 -end-1 w-2.5 h-2.5 rounded-full bg-[#FF7A00] ring-2 ring-white"
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 min-w-[180px]">
                      <div className={`text-[13px] text-[#0F2A4A] ${n.read ? 'font-medium' : 'font-bold'}`}>
                        {n.title}
                      </div>
                      <div className="text-[11px] text-[#5A6B7A]">{translateTerm(n.category, language)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[#000000] max-w-[300px] break-words">
                      <div>{n.message}</div>
                      <div className="text-[11px] font-semibold text-[#FF7A00] mt-0.5">
                        {t('Cliquer pour voir →', 'اضغط للعرض ←', 'Click to view →')}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#5A6B7A] whitespace-nowrap tabular-nums">
                      {n.date ? `${n.date} · ` : ''}
                      {n.time}
                    </td>
                    <td className="py-2.5 px-3 text-[#000000] whitespace-nowrap">
                      {n.createdBy || 'Système'}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          n.read
                            ? 'bg-[#F2F6FC] text-[#5A6B7A] border border-[#D6E2F0]'
                            : 'bg-[#FF7A00] text-white'
                        }`}
                      >
                        {n.read ? t('Lu', 'مقروء', 'Read') : t('Non lu', 'غير مقروء', 'Unread')}
                      </span>
                    </td>
                    <td
                      className="py-2.5 px-3 text-end whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenLink(n)}
                          title={t('Voir', 'عرض', 'View')}
                          className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{t('Voir', 'عرض', 'View')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(n)}
                          title={t('Supprimer', 'حذف', 'Delete')}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <ModalPortal
          onClose={() => setFormOpen(false)}
          ariaLabel={editing ? 'Modifier notification' : 'Ajouter notification'}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveForm}
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-white w-full max-w-lg p-5 space-y-4 text-[13px] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {editing ? t('Modifier la notification', 'تعديل الإشعار', 'Edit Notification') : t('Nouvelle notification', 'إشعار جديد', 'New Notification')}
              </h3>
              <ModalCloseButton onClick={() => setFormOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#0F2A4A]">{t('Titre', 'العنوان', 'Title')}</span>
                <input
                  required
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="mx-input w-full px-3 py-2 text-[13px]"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#0F2A4A]">{t('Message', 'الرسالة', 'Message')}</span>
                <textarea
                  rows={3}
                  value={draft.message}
                  onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                  className="mx-input w-full px-3 py-2 text-[13px]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#0F2A4A]">{t('Catégorie', 'الفئة', 'Category')}</span>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as NotificationCategory })}
                  className="mx-input w-full px-3 py-2 text-[13px]"
                >
                  {(['Stock', 'Dette', 'Objectif', 'Commande', 'Livraison', 'Employé', 'Fournisseur', 'Produit', 'Retour', 'Système'] as NotificationCategory[]).map((c) => (
                    <option key={c} value={c}>{translateTerm(c, language)}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#0F2A4A]">{t('Par qui', 'بواسطة', 'By')}</span>
                <input
                  value={draft.createdBy}
                  onChange={(e) => setDraft({ ...draft, createdBy: e.target.value })}
                  className="mx-input w-full px-3 py-2 text-[13px]"
                />
              </label>
              <label className="flex items-center gap-2 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={draft.read}
                  onChange={(e) => setDraft({ ...draft, read: e.target.checked })}
                  className="w-4 h-4 accent-[#FF7A00]"
                />
                <span className="font-semibold text-[#0F2A4A]">{t('Marquée comme lue', 'محددة كمقروءة', 'Marked as read')}</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">
                {t('Enregistrer', 'حفظ', 'Save')}
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Details Modal */}
      {detailItem && (
        <ModalPortal
          onClose={() => setDetailItem(null)}
          ariaLabel={detailItem.title}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-white w-full max-w-md p-5 space-y-4 text-[13px] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A] flex items-center gap-2">
                {getNotifIcon(detailItem.category, detailItem.read)}
                <span>{t('Détails notification', 'تفاصيل الإشعار', 'Notification Details')}</span>
              </h3>
              <ModalCloseButton onClick={() => setDetailItem(null)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <div className="space-y-2">
              <div className="font-bold text-[15px] text-[#0F2A4A]">{detailItem.title}</div>
              <p className="text-[13px] text-[#000000]">{detailItem.message}</p>
              <div className="rounded-xl bg-[#F2F6FC] p-3 border border-[#E2EAF4] space-y-1 text-xs">
                <div><strong>{t('Catégorie', 'الفئة', 'Category')} :</strong> {translateTerm(detailItem.category, language)}</div>
                <div><strong>{t('Date + Heure', 'التاريخ والوقت', 'Date + Time')} :</strong> {detailItem.date ? `${detailItem.date} · ` : ''}{detailItem.time}</div>
                <div><strong>{t('Par qui', 'بواسطة', 'By')} :</strong> {detailItem.createdBy || 'Système'}</div>
                <div><strong>{t('Statut', 'الحالة', 'Status')} :</strong> {detailItem.read ? t('Lu', 'مقروء', 'Read') : t('Non lu', 'غير مقروء', 'Unread')}</div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => handleOpenLink(detailItem)}
                className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer"
              >
                {t('Ouvrir la page liée', 'فتح الصفحة المرتبطة', 'Open Linked Page')}
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleRead(detailItem.id);
                  setDetailItem({ ...detailItem, read: !detailItem.read });
                }}
                className="mx-btn-primary px-4 py-2 font-semibold cursor-pointer"
              >
                {detailItem.read ? t('Marquer non lu', 'غير مقروء', 'Mark unread') : t('Marquer lu', 'تحديد كمقروء', 'Mark read')}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Official PrintLayout */}
      <PrintLayout
        isOpen={printOpen}
        onClose={() => {
          setPrintOpen(false);
          setPrintSingle(null);
        }}
        title={printSingle ? `Notification — ${printSingle.title}` : 'Liste des Notifications'}
        pageCountLabel={`${printPages.length} page${printPages.length > 1 ? 's' : ''}`}
      >
        {printPages.map((pg, idx) => (
          <PrintLayoutSheet
            key={idx}
            company={company}
            pageNumber={idx + 1}
            totalPages={printPages.length}
            headerLeft="NOTIFICATIONS & ALERTES"
            title={idx === 0 ? 'RAPPORT DES NOTIFICATIONS' : undefined}
            subtitle={idx === 0 ? `${printableRows.length} notification(s) · ${unreadCount} non lue(s)` : undefined}
            showSignatures={pg.showSignatures}
          >
            {pg.rows.length > 0 && (
              <table className="w-full border-collapse text-[10.5px]">
                <thead>
                  <tr className="bg-[#0F2A4A] text-white">
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Titre</th>
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Message</th>
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Date / Heure</th>
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Par qui</th>
                    <th className="py-1.5 px-2 text-center border border-[#0F2A4A]">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((n, rIdx) => (
                    <tr
                      key={n.id}
                      style={{ backgroundColor: rIdx % 2 === 0 ? 'transparent' : 'rgba(242, 246, 252, 0.55)' }}
                    >
                      <td className="py-1.5 px-2 border border-[#CBD5E1] font-bold text-[#0F2A4A]">{n.title}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1]">{n.message}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] whitespace-nowrap tabular-nums">{n.date ? `${n.date} ` : ''}{n.time}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] whitespace-nowrap">{n.createdBy || 'Système'}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] text-center font-bold">{n.read ? 'Lu' : 'Non lu'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PrintLayoutSheet>
        ))}
      </PrintLayout>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title={t('Supprimer cette notification ?', 'حذف هذا الإشعار؟', 'Delete this notification?')}
        message={deleteTarget?.title || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Supprimer', 'نعم، حذف', 'Yes, Delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteOne(deleteTarget.id)}
      />

      <ConfirmActionModal
        open={clearAllOpen}
        variant="danger"
        title={t('Effacer toutes les notifications ?', 'مسح جميع الإشعارات؟', 'Clear all notifications?')}
        message={t(`Cette action supprimera ${roleNotes.length} notification(s).`, `سيؤدي هذا إلى حذف ${roleNotes.length} إشعارًا.`, `This will delete ${roleNotes.length} notification(s).`)}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Tout effacer', 'نعم، مسح الكل', 'Yes, Clear All')}
        onCancel={() => setClearAllOpen(false)}
        onConfirm={clearAll}
      />

      <GlobalSelectionBar
        items={selectedNotifObjs.map((n) => ({ id: n.id, nom: n.title }))}
        pageLabel="Notifications"
        typeLabel="Notification"
        canDelete={true}
        onDeleteConfirm={handleBulkDeleteNotifs}
        onExport={handleBulkExportNotifs}
        onClear={() => setSelectedNotifIds([])}
      />
    </div>
  );
};

/* ---------------- 2. MY NOTES ---------------- */
export const NotesPage: React.FC = () => {
  const { state, setState, currentUser, focusTarget, clearFocusTarget, showToast, t } = useApp();
  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState<'ALL' | NoteColor>('ALL');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<NoteItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSingle, setPrintSingle] = useState<NoteItem | null>(null);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedNoteIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.notes.map((n) => n.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.notes]);

  const toggleNoteSelection = (id: string) => {
    setSelectedNoteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedNoteObjs = state.notes.filter((n) => selectedNoteIds.includes(n.id));

  const handleBulkDeleteNotes = () => {
    if (selectedNoteObjs.length === 0) return;
    const ids = new Set(selectedNoteIds);
    moveItemsToGlobalTrash(
      selectedNoteObjs.map((n) => ({
        id: n.id,
        nom: n.title || n.text.slice(0, 40) || 'Note',
        type: 'Note',
        page: 'Notes',
        data: n,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => !ids.has(n.id)),
    }));
    setSelectedNoteIds([]);
    showToast(
      t(
        `✅ ${selectedNoteObjs.length} note(s) déplacée(s) vers la Corbeille`,
        `✅ تمسحو ${selectedNoteObjs.length} ملاحظة و مشاو لـ Corbeille`,
        `✅ ${selectedNoteObjs.length} note(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportNotes = () => {
    if (selectedNoteObjs.length === 0) return;
    exportRowsToCsv(
      'notes-belhaj-sud',
      ['ID', 'Titre', 'Texte', 'Date Rappel', 'Épinglée', 'Terminée'],
      selectedNoteObjs.map((n) => [
        n.id,
        n.title || '',
        n.text,
        n.reminderDate || '',
        n.pinned ? 'Oui' : 'Non',
        n.done ? 'Oui' : 'Non',
      ])
    );
    showToast(
      t(
        `📤 ${selectedNoteObjs.length} note(s) exportée(s) en CSV`,
        `📤 تم تصدير ${selectedNoteObjs.length} ملاحظة فـ Excel/CSV`,
        `📤 ${selectedNoteObjs.length} note(s) exported to CSV`
      ),
      'success'
    );
  };

  const [draft, setDraft] = useState<{
    title: string;
    text: string;
    color: NoteColor;
    reminderDate: string;
    pinned: boolean;
  }>({
    title: '',
    text: '',
    color: 'white',
    reminderDate: todayDate(),
    pinned: false,
  });

  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'notes' || focusTarget.query !== '__QUICK_ADD__') return;
    clearFocusTarget();
    openAdd();
  }, [focusTarget, clearFocusTarget]);

  const openAdd = () => {
    setEditing(null);
    setDraft({
      title: '',
      text: '',
      color: 'white',
      reminderDate: todayDate(),
      pinned: false,
    });
    setFormOpen(true);
  };

  const openEdit = (n: NoteItem) => {
    setEditing(n);
    setDraft({
      title: n.title || '',
      text: n.text,
      color: n.color || 'white',
      reminderDate: n.reminderDate || todayDate(),
      pinned: Boolean(n.pinned),
    });
    setFormOpen(true);
  };

  const saveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.text.trim() && !draft.title.trim()) return;
    if (editing) {
      setState((prev) => ({
        ...prev,
        notes: prev.notes.map((x) =>
          x.id === editing.id
            ? {
                ...x,
                title: draft.title.trim() || undefined,
                text: draft.text.trim(),
                color: draft.color,
                reminderDate: draft.reminderDate,
                pinned: draft.pinned,
              }
            : x
        ),
      }));
      showToast(t('Note modifiée', 'تم تعديل الملاحظة', 'Note updated'), 'success');
    } else {
      const next: NoteItem = {
        id: `nt-${Date.now()}`,
        title: draft.title.trim() || undefined,
        text: draft.text.trim(),
        color: draft.color,
        reminderDate: draft.reminderDate,
        pinned: draft.pinned,
        done: false,
        ownerId: currentUser?.id || 'u-owner',
        createdAt: nowTimestamp(),
      };
      setState((prev) => ({ ...prev, notes: [next, ...prev.notes] }));
      showToast(t('Note ajoutée', 'تمت إضافة الملاحظة', 'Note added'), 'success');
    }
    setFormOpen(false);
    setEditing(null);
  };

  const togglePin = (id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((x) => (x.id === id ? { ...x, pinned: !x.pinned } : x)),
    }));
  };

  const toggleDone = (id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((x) => (x.id === id ? { ...x, done: !x.done } : x)),
    }));
  };

  const deleteOne = (id: string) => {
    setState((prev) => ({ ...prev, notes: prev.notes.filter((x) => x.id !== id) }));
    setDeleteTarget(null);
    showToast(t('Note supprimée', 'تم حذف الملاحظة', 'Note deleted'), 'info');
  };

  const filteredNotes = useMemo(() => {
    const q = normalizeSearch(search);
    const list = state.notes.filter((n) => {
      const c = n.color || 'white';
      if (colorFilter !== 'ALL' && c !== colorFilter) return false;
      if (!q) return true;
      return normalizeSearch(`${n.title || ''} ${n.text} ${n.reminderDate}`).includes(q);
    });
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      const da = a.reminderDate || a.createdAt || '';
      const db = b.reminderDate || b.createdAt || '';
      return sortOrder === 'newest' ? db.localeCompare(da) : da.localeCompare(db);
    });
  }, [state.notes, search, colorFilter, sortOrder]);

  const printableNotes = printSingle ? [printSingle] : filteredNotes;
  const printPages = paginatePrintRows(printableNotes, {
    firstPageBudget: 540,
    contPageBudget: 620,
    signaturesHeight: 72,
    estimateRowHeight: () => 68,
  });

  return (
    <div className="space-y-5 text-[13px] leading-[1.5] text-[#000000]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5]">
            {t('Mes Notes', 'ملاحظاتي', 'My Notes')}
          </h1>
          <p className="text-[13px] text-[#5A6B7A]">
            {t('Organisez vos rappels, tâches et notes épinglées', 'نظّم ملاحظاتك وتذكيراتك والملاحظات المثبتة', 'Organize your reminders, tasks and pinned notes')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPrintSingle(null);
              setPrintOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('Imprimer', 'طباعة', 'Print')}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="mx-btn-primary px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Nouvelle note', 'ملاحظة جديدة', 'New Note')}</span>
          </button>
        </div>
      </div>

      {/* Search + Color Filter + Sort */}
      <div className="mx-card p-4 bg-white border border-[#E2EAF4] flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#5A6B7A] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Rechercher une note...', 'ابحث في الملاحظات...', 'Search notes...')}
            className="mx-input w-full ps-9 pe-3 py-2 text-[13px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColorFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              colorFilter === 'ALL'
                ? 'mx-btn-primary'
                : 'bg-white border border-[#D6E2F0] text-[#0F2A4A]'
            }`}
          >
            {t('Toutes', 'الكل', 'All')}
          </button>
          {(['white', 'navy', 'orange', 'gray'] as NoteColor[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColorFilter(c)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                colorFilter === c
                  ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#0F2A4A]'
                  : 'border-[#D6E2F0] bg-white text-[#0F2A4A]'
              }`}
            >
              <span className={`w-3 h-3 rounded-full ${NOTE_COLOR_META[c].swatchCls}`} />
              <span>{t(NOTE_COLOR_META[c].label, NOTE_COLOR_META[c].arLabel, NOTE_COLOR_META[c].label)}</span>
            </button>
          ))}
        </div>

        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
          className="mx-input px-3 py-2 text-[13px]"
        >
          <option value="newest">{t('Plus récentes', 'الأحدث أولًا', 'Newest first')}</option>
          <option value="oldest">{t('Plus anciennes', 'الأقدم أولًا', 'Oldest first')}</option>
        </select>
      </div>

      {/* Cards Grid */}
      {filteredNotes.length === 0 ? (
        <div className="mx-card p-8 bg-white border border-[#E2EAF4] text-center text-[13px] text-[#5A6B7A]">
          {t('Aucune note trouvée.', 'لا توجد ملاحظات.', 'No notes found.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredNotes.map((n) => {
            const meta = NOTE_COLOR_META[n.color || 'white'];
            return (
              <div
                key={n.id}
                {...getSelectionGestureProps({
                  onToggle: () => toggleNoteSelection(n.id),
                  hasSelection: selectedNoteIds.length > 0,
                })}
                className={`mx-card p-4 flex flex-col justify-between gap-3 border transition-all ${meta.cardCls} ${
                  selectedNoteIds.includes(n.id)
                    ? '!border-[#FF7A00] !ring-2 !ring-[#FF7A00]'
                    : meta.borderCls
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    {selectedNoteIds.length > 0 && (
                      <div className="pt-0.5 shrink-0">
                        <SelectCheckbox
                          checked={selectedNoteIds.includes(n.id)}
                          onToggle={() => toggleNoteSelection(n.id)}
                          label={`Sélectionner ${n.title || 'note'}`}
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleDone(n.id)}
                      className="flex items-start gap-2.5 text-start flex-1 min-w-0 cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          n.done ? 'bg-[#FF7A00] border-[#FF7A00] text-white' : 'border-[#0F2A4A]/40 bg-white'
                        }`}
                      >
                        {n.done && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={`text-[15px] font-bold text-[#0F2A4A] break-words ${n.done ? 'line-through opacity-65' : ''}`}>
                          {n.title || t('Note sans titre', 'ملاحظة بدون عنوان', 'Untitled note')}
                        </div>
                      </div>
                    </button>
                    {n.pinned && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                        <Pin className="w-2.5 h-2.5" /> {t('Épinglée', 'مثبتة', 'Pinned')}
                      </span>
                    )}
                  </div>

                  <p className={`text-[13px] text-[#000000] whitespace-pre-line break-words ${n.done ? 'line-through opacity-65' : ''}`}>
                    {n.text}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6B7A] pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${meta.swatchCls}`} />
                      {t(meta.label, meta.arLabel, meta.label)}
                    </span>
                    <span className="tabular-nums">{n.reminderDate}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2.5 border-t border-[#E2EAF4]">
                  <button
                    type="button"
                    onClick={() => openEdit(n)}
                    className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" /> {t('Modifier', 'تعديل', 'Edit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePin(n.id)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      n.pinned
                        ? 'border-[#FF7A00] bg-[#FF7A00] text-white'
                        : 'border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A]'
                    }`}
                  >
                    {n.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                    {t('Épingler', 'تثبيت', 'Pin')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(n)}
                    className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrintSingle(n);
                      setPrintOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Note Form Modal */}
      {formOpen && (
        <ModalPortal
          onClose={() => setFormOpen(false)}
          ariaLabel={editing ? 'Modifier note' : 'Nouvelle note'}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveNote}
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-white w-full max-w-lg p-5 space-y-4 text-[13px] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {editing ? t('Modifier la note', 'تعديل الملاحظة', 'Edit Note') : t('Nouvelle note', 'ملاحظة جديدة', 'New Note')}
              </h3>
              <ModalCloseButton onClick={() => setFormOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A]">{t('Titre', 'العنوان', 'Title')}</span>
                <input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder={t('Ex. : Rappel client', 'مثال: تذكير عميل', 'E.g.: Client reminder')}
                  className="mx-input w-full px-3 py-2 text-[13px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A]">{t('Texte', 'النص', 'Text')}</span>
                <textarea
                  required
                  rows={4}
                  value={draft.text}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                  placeholder={t('Écrire votre note...', 'اكتب ملاحظتك...', 'Write your note...')}
                  className="mx-input w-full px-3 py-2 text-[13px]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-[#0F2A4A]">{t('Date', 'التاريخ', 'Date')}</span>
                  <input
                    type="date"
                    value={draft.reminderDate}
                    onChange={(e) => setDraft({ ...draft, reminderDate: e.target.value })}
                    className="mx-input w-full px-3 py-2 text-[13px] tabular-nums"
                  />
                </label>

                <div className="space-y-1">
                  <span className="font-semibold text-[#0F2A4A] block">{t('Couleur', 'اللون', 'Color')}</span>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {(['white', 'navy', 'orange', 'gray'] as NoteColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setDraft({ ...draft, color: c })}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          draft.color === c ? 'border-[#FF7A00] ring-2 ring-[#FF7A00]/30' : 'border-[#D6E2F0]'
                        }`}
                      >
                        <span className={`w-3 h-3 rounded-full ${NOTE_COLOR_META[c].swatchCls}`} />
                        <span>{t(NOTE_COLOR_META[c].label, NOTE_COLOR_META[c].arLabel, NOTE_COLOR_META[c].label)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.pinned}
                  onChange={(e) => setDraft({ ...draft, pinned: e.target.checked })}
                  className="w-4 h-4 accent-[#FF7A00]"
                />
                <span className="font-semibold text-[#0F2A4A]">{t('Épingler en haut', 'تثبيت في الأعلى', 'Pin to top')}</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">
                {t('Enregistrer', 'حفظ', 'Save')}
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* PrintLayout */}
      <PrintLayout
        isOpen={printOpen}
        onClose={() => {
          setPrintOpen(false);
          setPrintSingle(null);
        }}
        title={printSingle ? `Note — ${printSingle.title || printSingle.reminderDate}` : 'Mes Notes'}
        pageCountLabel={`${printPages.length} page${printPages.length > 1 ? 's' : ''}`}
      >
        {printPages.map((pg, idx) => (
          <PrintLayoutSheet
            key={idx}
            company={company}
            pageNumber={idx + 1}
            totalPages={printPages.length}
            headerLeft="MES NOTES & RAPPELS"
            title={idx === 0 ? 'NOTES & RAPPELS' : undefined}
            subtitle={idx === 0 ? `${printableNotes.length} note(s)` : undefined}
            showSignatures={pg.showSignatures}
          >
            <div className="space-y-2.5 text-[11.5px]">
              {pg.rows.map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-lg border border-[#CBD5E1]"
                  style={{ backgroundColor: NOTE_COLOR_META[n.color || 'white'].printBg }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <strong className="text-[#0F2A4A]">
                      {n.pinned ? '[ÉPINGLÉE] ' : ''}
                      {n.title || 'Note'}
                    </strong>
                    <span className="text-[10.5px] text-[#000000] tabular-nums">{n.reminderDate}</span>
                  </div>
                  <div className="whitespace-pre-line text-[#000000]">{n.text}</div>
                </div>
              ))}
            </div>
          </PrintLayoutSheet>
        ))}
      </PrintLayout>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title={t('Supprimer cette note ?', 'حذف هذه الملاحظة؟', 'Delete this note?')}
        message={deleteTarget?.title || deleteTarget?.text || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Supprimer', 'نعم، حذف', 'Yes, Delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteOne(deleteTarget.id)}
      />

      <GlobalSelectionBar
        items={selectedNoteObjs.map((n) => ({
          id: n.id,
          nom: n.title || n.text.slice(0, 40) || 'Note',
        }))}
        pageLabel="Notes"
        typeLabel="Note"
        canDelete={true}
        onDeleteConfirm={handleBulkDeleteNotes}
        onExport={handleBulkExportNotes}
        onClear={() => setSelectedNoteIds([])}
      />
    </div>
  );
};

/* ---------------- 3. BACKUP ---------------- */
const formatBackupDateTime = (raw: string): { date: string; time: string; combined: string } => {
  const clean = (raw || '').trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{2}:\d{2}))?/);
  if (isoMatch) {
    const d = `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
    const tm = isoMatch[4] || '00:00';
    return { date: d, time: tm, combined: `${d} à ${tm}` };
  }
  const frMatch = clean.match(/^(\d{2}[-/]\d{2}[-/]\d{4})(?:[T\s]+(\d{2}:\d{2}))?/);
  if (frMatch) {
    const d = frMatch[1].replace(/\//g, '-');
    const tm = frMatch[2] || '00:00';
    return { date: d, time: tm, combined: `${d} à ${tm}` };
  }
  return { date: clean || '—', time: '', combined: clean || '—' };
};

export const BackupPage: React.FC = () => {
  const { state, setState, currentUser, triggerBackup, exportFullExcel, showToast, t, language } = useApp();
  const [selectedBackupId, setSelectedBackupId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<BackupEntry | null>(null);
  const [restoreConfirmTarget, setRestoreConfirmTarget] = useState<BackupEntry | null>(null);
  const [editTarget, setEditTarget] = useState<BackupEntry | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editDest, setEditDest] = useState<BackupEntry['destination']>('Google Drive');
  const [deleteTarget, setDeleteTarget] = useState<BackupEntry | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSingle, setPrintSingle] = useState<BackupEntry | null>(null);

  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const latestBackup = state.backups[0] || null;
  const autoEnabled = state.settings.autoBackupEnabled ?? true;
  const autoFreq = state.settings.autoBackupFrequency ?? 'daily';

  const contentCounts = {
    products: state.products.length,
    sales: state.sales.length,
    clients: state.clients.length,
    workers: state.workers.length,
  };

  const downloadJsonBackup = (entry?: BackupEntry) => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const suffix = entry ? entry.date.slice(0, 10) : todayDate();
    a.download = `STE-BELHAJ-SUD-Backup-${suffix}.json`;
    a.click();
    showToast(t('Fichier de sauvegarde JSON téléchargé', 'تم تحميل ملف النسخة الاحتياطية JSON', 'JSON backup file downloaded'), 'success');
  };

  const confirmRestoreBackup = (entry: BackupEntry) => {
    setRestoreConfirmTarget(null);
    setDetailTarget(null);
    showToast(
      t(`Version "${entry.label}" restaurée avec succès`, `تمت استعادة النسخة "${entry.label}" بنجاح`, `Version "${entry.label}" restored`),
      'success'
    );
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editLabel.trim()) return;
    setState((prev) => ({
      ...prev,
      backups: prev.backups.map((b) =>
        b.id === editTarget.id ? { ...b, label: editLabel.trim(), destination: editDest } : b
      ),
    }));
    setEditTarget(null);
    showToast(t('Sauvegarde mise à jour', 'تم تحديث النسخة الاحتياطية', 'Backup updated'), 'success');
  };

  const deleteOne = (id: string) => {
    setState((prev) => ({ ...prev, backups: prev.backups.filter((b) => b.id !== id) }));
    if (selectedBackupId === id) setSelectedBackupId(null);
    if (detailTarget?.id === id) setDetailTarget(null);
    setDeleteTarget(null);
    showToast(t('Sauvegarde supprimée', 'تم حذف النسخة الاحتياطية', 'Backup deleted'), 'info');
  };

  const openBackupDetail = (entry: BackupEntry) => {
    setSelectedBackupId(entry.id);
    setDetailTarget(entry);
  };

  const openBackupPrint = (entry: BackupEntry) => {
    setSelectedBackupId(entry.id);
    setPrintSingle(entry);
    setPrintOpen(true);
  };

  const printableRows = printSingle ? [printSingle] : state.backups;
  const printPages = paginatePrintRows(printableRows, {
    firstPageBudget: 540,
    contPageBudget: 620,
    signaturesHeight: 72,
    estimateRowHeight: () => 28,
  });

  const detailDt = detailTarget ? formatBackupDateTime(detailTarget.date) : null;
  const restoreDt = restoreConfirmTarget ? formatBackupDateTime(restoreConfirmTarget.date) : null;
  const singleDt = printSingle ? formatBackupDateTime(printSingle.date) : null;

  return (
    <div className="space-y-5 text-[13px] leading-[1.5] text-[#000000]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5]">
            {t('Sauvegarde', 'النسخ الاحتياطي', 'Backup')}
          </h1>
          <p className="text-[13px] text-[#5A6B7A]">
            {t(
              'Sauvegardes locales, Google Drive, Email et export Excel complet',
              'النسخ الاحتياطي المحلي وجوجل درايف والبريد وتصدير Excel',
              'Local, Google Drive, Email backups and full Excel export'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => triggerBackup('Google Drive', 'Manuel')}
            className="mx-btn-primary px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Sauvegarder maintenant', 'نسخ احتياطي الآن', 'Backup Now')}</span>
          </button>
        </div>
      </div>

      {/* Latest Backup Info */}
      <div className="mx-card p-5 bg-[#0F2A4A] text-white border border-[#0F2A4A] grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2 space-y-1">
          <div className="text-xs text-white/75 flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-[#FF7A00]" />
            <span>{t('Dernière sauvegarde', 'آخر نسخة احتياطية', 'Latest Backup')}</span>
          </div>
          <div className="text-[18px] font-bold">
            {latestBackup ? latestBackup.date : state.settings.lastBackupLabel}
          </div>
          <div className="text-xs text-white/80">
            {state.settings.lastBackupLabel}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs text-white/75">{t('Taille', 'الحجم', 'Size')}</div>
          <div className="text-[18px] font-bold tabular-nums">
            {latestBackup ? `${latestBackup.sizeKb} KB` : '—'}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs text-white/75">{t('Par qui', 'بواسطة', 'By')}</div>
          <div className="text-[16px] font-bold truncate">
            {latestBackup?.createdBy || currentUser?.name || 'Système'}
          </div>
        </div>
      </div>

      {/* Auto Backup Options + Excel Export */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 mx-card p-5 bg-white border border-[#E2EAF4] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-[#0F2A4A]">{t('Sauvegarde automatique', 'النسخ الاحتياطي التلقائي', 'Auto Backup')}</h2>
            <p className="text-xs text-[#5A6B7A]">
              {state.settings.driveFolder} · {state.settings.email}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl border border-[#D6E2F0] overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setState((p) => ({ ...p, settings: { ...p.settings, autoBackupEnabled: true } }))
                }
                className={`px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  autoEnabled ? 'bg-[#FF7A00] text-white' : 'bg-white text-[#0F2A4A]'
                }`}
              >
                {t('Oui', 'نعم', 'Yes')}
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((p) => ({ ...p, settings: { ...p.settings, autoBackupEnabled: false } }))
                }
                className={`px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  !autoEnabled ? 'bg-[#0F2A4A] text-white' : 'bg-white text-[#0F2A4A]'
                }`}
              >
                {t('Non', 'لا', 'No')}
              </button>
            </div>

            <select
              value={autoFreq}
              onChange={(e) =>
                setState((p) => ({
                  ...p,
                  settings: { ...p.settings, autoBackupFrequency: e.target.value as 'daily' | 'weekly' },
                }))
              }
              className="mx-input px-3 py-2 text-[13px]"
            >
              <option value="daily">{t('Chaque jour', 'كل يوم', 'Daily')}</option>
              <option value="weekly">{t('Semaine', 'أسبوعيًا', 'Weekly')}</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={exportFullExcel}
          className="mx-card p-5 bg-white border border-[#E2EAF4] hover:border-[#FF7A00] text-start flex items-center gap-3 cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] flex items-center justify-center shrink-0">
            <Cloud className="w-5 h-5 text-[#0F2A4A]" />
          </div>
          <div>
            <div className="font-bold text-[#0F2A4A]">{t('Export Excel (.xlsx)', 'تصدير Excel (.xlsx)', 'Excel Export (.xlsx)')}</div>
            <div className="text-xs text-[#5A6B7A]">{t('Produits, ventes, clients, stock', 'المنتجات، المبيعات، العملاء، المخزون', 'Products, sales, clients, stock')}</div>
          </div>
        </button>
      </div>

      {/* History Table */}
      <div className="mx-card overflow-hidden bg-white border border-[#E2EAF4]">
        <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-[#0F2A4A]">
            {t(`Historique des sauvegardes (${state.backups.length}/30)`, `سجل النسخ الاحتياطية (${state.backups.length}/30)`, `Backup History (${state.backups.length}/30)`)}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-2.5 px-4 text-start font-semibold text-white">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2.5 px-4 text-start font-semibold text-white">{t('Description', 'الوصف', 'Label')}</th>
                <th className="py-2.5 px-4 text-end font-semibold text-white">{t('Taille', 'الحجم', 'Size')}</th>
                <th className="py-2.5 px-4 text-center font-semibold text-white">{t('Type', 'النوع', 'Type')}</th>
                <th className="py-2.5 px-4 text-center font-semibold text-white">{t('Statut', 'الحالة', 'Status')}</th>
                <th className="py-2.5 px-4 text-end font-semibold text-white">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {state.backups.map((b, idx) => {
                const isAuto = b.trigger !== 'Manuel';
                const isSelected = selectedBackupId === b.id;
                return (
                  <tr
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openBackupDetail(b)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openBackupDetail(b);
                      }
                    }}
                    className={`border-b border-[#E2EAF4] last:border-0 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#FFF4E8] hover:bg-[#FFECD6]'
                        : idx % 2 === 0
                          ? 'bg-white hover:bg-[#F2F6FC]'
                          : 'bg-[#F2F6FC] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <td className="py-2.5 px-4 tabular-nums whitespace-nowrap text-[#5A6B7A]">{b.date}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-[#0F2A4A]">{b.label}</div>
                      <div className="text-[11px] text-[#5A6B7A]">{translateTerm(b.destination, language)}</div>
                    </td>
                    <td className="py-2.5 px-4 text-end tabular-nums font-semibold whitespace-nowrap">{b.sizeKb} KB</td>
                    <td className="py-2.5 px-4 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${isAuto ? 'bg-[#0F2A4A] text-white' : 'bg-[#FF7A00] text-white'}`}>
                        {isAuto ? t('Auto', 'تلقائي', 'Auto') : t('Manuel', 'يدوي', 'Manual')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-center whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-[#0F2A4A] text-[11px] font-bold">
                        {b.status || 'OK'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => downloadJsonBackup(b)}
                          title={t('Télécharger', 'تحميل', 'Download')}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBackupId(b.id);
                            setRestoreConfirmTarget(b);
                          }}
                          title={t('Restaurer', 'استعادة', 'Restore')}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditTarget(b);
                            setEditLabel(b.label);
                            setEditDest(b.destination);
                          }}
                          title={t('Modifier', 'تعديل', 'Edit')}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(b)}
                          title={t('Supprimer', 'حذف', 'Delete')}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openBackupPrint(b)}
                          title={t('Imprimer', 'طباعة', 'Print')}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backup Details Modal */}
      {detailTarget && detailDt && (
        <ModalPortal
          onClose={() => setDetailTarget(null)}
          ariaLabel={t('Détails de la sauvegarde', 'تفاصيل النسخة الاحتياطية', 'Backup Details')}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-xl p-5 space-y-4 shadow-2xl text-[13px]">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <div>
                <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                  {detailTarget.label}
                </h3>
                <p className="text-xs text-[#5A6B7A]">
                  {t('Détails de la sauvegarde', 'تفاصيل النسخة الاحتياطية', 'Backup Details')}
                </p>
              </div>
              <ModalCloseButton onClick={() => setDetailTarget(null)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#F2F6FC] border border-[#E2EAF4]">
                <div className="text-[11px] text-[#5A6B7A]">{t('Date exacte', 'التاريخ والوقت', 'Exact Date')}</div>
                <div className="font-bold text-[#0F2A4A] tabular-nums mt-0.5">{detailDt.combined}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F2F6FC] border border-[#E2EAF4]">
                <div className="text-[11px] text-[#5A6B7A]">{t('Taille', 'الحجم', 'Size')}</div>
                <div className="font-bold text-[#0F2A4A] tabular-nums mt-0.5">{detailTarget.sizeKb} KB</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F2F6FC] border border-[#E2EAF4]">
                <div className="text-[11px] text-[#5A6B7A]">{t('Type', 'النوع', 'Type')}</div>
                <div className="font-bold text-[#0F2A4A] mt-0.5">
                  {detailTarget.trigger === 'Manuel' ? t('Manuel', 'يدوي', 'Manual') : t('Auto', 'تلقائي', 'Auto')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F2F6FC] border border-[#E2EAF4]">
                <div className="text-[11px] text-[#5A6B7A]">{t('Par qui', 'بواسطة', 'By')}</div>
                <div className="font-bold text-[#0F2A4A] mt-0.5 truncate">
                  {detailTarget.createdBy || currentUser?.name || 'Système'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-bold text-[#0F2A4A]">
                {t('Contenu de cette sauvegarde', 'محتوى هذه النسخة الاحتياطية', 'Backup Contents')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-white border border-[#D6E2F0] text-center">
                  <div className="text-[18px] font-bold text-[#0F2A4A] tabular-nums">{contentCounts.products}</div>
                  <div className="text-[11px] text-[#5A6B7A]">{t('Produits', 'المنتجات', 'Products')}</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#D6E2F0] text-center">
                  <div className="text-[18px] font-bold text-[#0F2A4A] tabular-nums">{contentCounts.sales}</div>
                  <div className="text-[11px] text-[#5A6B7A]">{t('Ventes', 'المبيعات', 'Sales')}</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#D6E2F0] text-center">
                  <div className="text-[18px] font-bold text-[#0F2A4A] tabular-nums">{contentCounts.clients}</div>
                  <div className="text-[11px] text-[#5A6B7A]">{t('Clients', 'العملاء', 'Clients')}</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#D6E2F0] text-center">
                  <div className="text-[18px] font-bold text-[#0F2A4A] tabular-nums">{contentCounts.workers}</div>
                  <div className="text-[11px] text-[#5A6B7A]">{t('Employés', 'الموظفون', 'Employees')}</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => setRestoreConfirmTarget(detailTarget)}
                className="mx-btn-primary px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('Restaurer cette sauvegarde', 'استعادة هذه النسخة', 'Restore this backup')}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonBackup(detailTarget)}
                className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t('Télécharger', 'تحميل', 'Download')}</span>
              </button>
              <button
                type="button"
                onClick={() => openBackupPrint(detailTarget)}
                className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t('Imprimer la fiche', 'طباعة البطاقة', 'Print sheet')}</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Edit Backup Modal */}
      {editTarget && (
        <ModalPortal
          onClose={() => setEditTarget(null)}
          ariaLabel="Modifier sauvegarde"
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form onSubmit={saveEdit} onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">{t('Modifier la sauvegarde', 'تعديل النسخة الاحتياطية', 'Edit Backup')}</h3>
              <ModalCloseButton onClick={() => setEditTarget(null)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Libellé', 'الاسم', 'Label')}</span>
              <input required value={editLabel} onChange={(e) => setEditLabel(e.target.value)} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Destination', 'الوجهة', 'Destination')}</span>
              <select value={editDest} onChange={(e) => setEditDest(e.target.value as BackupEntry['destination'])} className="mx-input w-full px-3 py-2 text-[13px]">
                <option value="Google Drive">Google Drive</option>
                <option value="Email Entreprise">Email Entreprise</option>
                <option value="Cloud Auto">Cloud Auto</option>
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* PrintLayout */}
      <PrintLayout
        isOpen={printOpen}
        onClose={() => {
          setPrintOpen(false);
          setPrintSingle(null);
        }}
        title={printSingle ? `Fiche Sauvegarde — ${printSingle.label}` : 'Historique des Sauvegardes'}
        pageCountLabel={`${printSingle ? 1 : printPages.length} page${!printSingle && printPages.length > 1 ? 's' : ''}`}
      >
        {printSingle && singleDt ? (
          <PrintLayoutSheet
            company={company}
            pageNumber={1}
            totalPages={1}
            headerLeft="FICHE DE SAUVEGARDE"
            title={printSingle.label.toUpperCase()}
            subtitle={`Date exacte : ${singleDt.combined}`}
            showSignatures={true}
          >
            <table className="w-full border-collapse text-[12px] mb-4">
              <thead>
                <tr className="bg-[#0F2A4A] text-white">
                  <th className="py-2 px-3 text-start border border-[#0F2A4A] text-white">Information</th>
                  <th className="py-2 px-3 text-start border border-[#0F2A4A] text-white">Détail</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ backgroundColor: 'transparent' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-semibold">Date exacte</td>
                  <td className="py-2 px-3 border border-[#CBD5E1] tabular-nums">{singleDt.combined}</td>
                </tr>
                <tr style={{ backgroundColor: 'rgba(242, 246, 252, 0.55)' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-semibold">Taille</td>
                  <td className="py-2 px-3 border border-[#CBD5E1] tabular-nums">{printSingle.sizeKb} KB</td>
                </tr>
                <tr style={{ backgroundColor: 'transparent' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-semibold">Type</td>
                  <td className="py-2 px-3 border border-[#CBD5E1]">{printSingle.trigger === 'Manuel' ? 'Manuel' : 'Auto'}</td>
                </tr>
                <tr style={{ backgroundColor: 'rgba(242, 246, 252, 0.55)' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-semibold">Par qui</td>
                  <td className="py-2 px-3 border border-[#CBD5E1]">{printSingle.createdBy || currentUser?.name || 'Système'}</td>
                </tr>
                <tr style={{ backgroundColor: 'transparent' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-semibold">Destination</td>
                  <td className="py-2 px-3 border border-[#CBD5E1]">{printSingle.destination}</td>
                </tr>
                <tr style={{ backgroundColor: 'rgba(242, 246, 252, 0.55)' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-semibold">Statut</td>
                  <td className="py-2 px-3 border border-[#CBD5E1] font-bold">{printSingle.status || 'OK'}</td>
                </tr>
              </tbody>
            </table>

            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#0F2A4A] text-white">
                  <th className="py-2 px-3 text-center border border-[#0F2A4A] text-white">Produits</th>
                  <th className="py-2 px-3 text-center border border-[#0F2A4A] text-white">Ventes</th>
                  <th className="py-2 px-3 text-center border border-[#0F2A4A] text-white">Clients</th>
                  <th className="py-2 px-3 text-center border border-[#0F2A4A] text-white">Employés</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ backgroundColor: 'transparent' }}>
                  <td className="py-2 px-3 border border-[#CBD5E1] text-center font-bold tabular-nums">{contentCounts.products}</td>
                  <td className="py-2 px-3 border border-[#CBD5E1] text-center font-bold tabular-nums">{contentCounts.sales}</td>
                  <td className="py-2 px-3 border border-[#CBD5E1] text-center font-bold tabular-nums">{contentCounts.clients}</td>
                  <td className="py-2 px-3 border border-[#CBD5E1] text-center font-bold tabular-nums">{contentCounts.workers}</td>
                </tr>
              </tbody>
            </table>
          </PrintLayoutSheet>
        ) : (
          printPages.map((pg, idx) => (
            <PrintLayoutSheet
              key={idx}
              company={company}
              pageNumber={idx + 1}
              totalPages={printPages.length}
              headerLeft="RAPPORT DE SAUVEGARDES"
              title={idx === 0 ? 'HISTORIQUE DES SAUVEGARDES' : undefined}
              subtitle={idx === 0 ? `Dernière : ${state.settings.lastBackupLabel}` : undefined}
              showSignatures={pg.showSignatures}
            >
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#0F2A4A] text-white">
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A] text-white">Date</th>
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A] text-white">Description</th>
                    <th className="py-1.5 px-2 text-center border border-[#0F2A4A] text-white">Type</th>
                    <th className="py-1.5 px-2 text-end border border-[#0F2A4A] text-white">Taille</th>
                    <th className="py-1.5 px-2 text-center border border-[#0F2A4A] text-white">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((b, rIdx) => (
                    <tr key={b.id} style={{ backgroundColor: rIdx % 2 === 0 ? 'transparent' : 'rgba(242, 246, 252, 0.55)' }}>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] tabular-nums">{b.date}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1]">{b.label} ({b.destination})</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] text-center">{b.trigger === 'Manuel' ? 'Manuel' : 'Auto'}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] text-end tabular-nums">{b.sizeKb} KB</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] text-center font-bold">{b.status || 'OK'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </PrintLayoutSheet>
          ))
        )}
      </PrintLayout>

      <ConfirmActionModal
        open={Boolean(restoreConfirmTarget)}
        variant="primary"
        title={t('Confirmer la restauration', 'تأكيد الاستعادة', 'Confirm Restore')}
        message={
          restoreDt
            ? t(
                `Êtes-vous sûr de vouloir restaurer la sauvegarde du ${restoreDt.combined} ? Les données actuelles seront remplacées.`,
                `هل أنت متأكد من استعادة النسخة الاحتياطية بتاريخ ${restoreDt.combined}؟ سيتم استبدال البيانات الحالية.`,
                `Are you sure you want to restore the backup from ${restoreDt.combined}? Current data will be replaced.`
              )
            : ''
        }
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Restaurer', 'استعادة', 'Restore')}
        onCancel={() => setRestoreConfirmTarget(null)}
        onConfirm={() => restoreConfirmTarget && confirmRestoreBackup(restoreConfirmTarget)}
      />

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title={t('Supprimer cette sauvegarde ?', 'حذف هذه النسخة الاحتياطية؟', 'Delete this backup?')}
        message={deleteTarget?.label || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Supprimer', 'نعم، حذف', 'Yes, Delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteOne(deleteTarget.id)}
      />
    </div>
  );
};

/* ---------------- 4. PRINTING ---------------- */
const YesNoToggle: React.FC<{
  value: boolean;
  onChange: (next: boolean) => void;
  yesLabel: string;
  noLabel: string;
}> = ({ value, onChange, yesLabel, noLabel }) => (
  <div className="grid grid-cols-2 gap-1.5 w-full">
    <button
      type="button"
      onClick={() => onChange(true)}
      className={`h-8 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
        value
          ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
          : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
      }`}
    >
      {yesLabel}
    </button>
    <button
      type="button"
      onClick={() => onChange(false)}
      className={`h-8 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
        !value
          ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
          : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
      }`}
    >
      {noLabel}
    </button>
  </div>
);

export const PrintingPage: React.FC = () => {
  const { state, setState, isOwner, requireOwner, setPrintDoc, showToast, t, language } = useApp();
  const s = state.settings;
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const [testPrintOpen, setTestPrintOpen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [previewModalDoc, setPreviewModalDoc] = useState<BusinessDocument | null>(null);

  const isTicket = s.printerType === 'Thermal 80mm' || s.printerType === 'Thermal 58mm';
  const showHeader = s.printShowHeader ?? true;
  const showFooter = s.printShowFooter ?? true;
  const showLogo = s.printShowLogo ?? true;
  const showTotals = s.printShowTotals ?? true;
  const showSignatures = s.printShowSignatures ?? true;
  const showLegalInfo = s.printShowLegalInfo ?? true;
  const printLang: 'fr' | 'ar' | 'both' = s.printLanguage ?? 'both';
  const printMargin: 'normal' | 'small' | 'large' = s.printMargin ?? 'normal';
  const printQuality: 'normal' | 'high' = s.printQuality ?? 'high';

  const fallbackDoc: BusinessDocument = useMemo(
    () => ({
      id: 'test-doc',
      number: 'FAC 0000307 / 2026',
      type: 'Facture',
      date: todayDate(),
      partyName: state.clients[0]?.name || 'Garage Atlas Marrakech',
      partyType: 'Client',
      city: state.clients[0]?.city || 'Agadir',
      address: state.clients[0]?.address || 'Zone Industrielle',
      phone: state.clients[0]?.phone || '06 61 44 77 10',
      items: [
        { productId: 'p1', name: 'MOTORXIA 10W-40 (5L)', qty: 4, unitPrice: 250 },
        { productId: 'p2', name: 'MOTORXIA 5W-30 (1L)', qty: 6, unitPrice: 120 },
      ],
      subtotal: 1720,
      deliveryFee: 0,
      tvaRate: s.tvaRate || 20,
      tvaAmount: Math.round(1720 * ((s.tvaRate || 20) / 100) * 100) / 100,
      total: 1720 + Math.round(1720 * ((s.tvaRate || 20) / 100) * 100) / 100,
      payment: 'Virement',
      createdBy: 'Gérant',
    }),
    [state.clients, s.tvaRate]
  );

  const previewDoc: BusinessDocument = useMemo(() => {
    if (selectedDocId) {
      const found = state.documents.find((d) => d.id === selectedDocId);
      if (found) return found;
    }
    return state.documents[0] || fallbackDoc;
  }, [selectedDocId, state.documents, fallbackDoc]);

  const getComputedDoc = (doc: BusinessDocument) => {
    const fin = computeDocumentFinancials(doc, state.products);
    const effectiveTvaRate = fin.tvaRate > 0 ? fin.tvaRate : (s.tvaRate || 20);
    const itemsSum = Math.round(
      fin.items.reduce((acc, it) => acc + Math.round(it.qty * it.unitPrice * 100) / 100, 0) * 100
    ) / 100;
    const subtotal = itemsSum > 0 ? itemsSum : fin.subtotal;
    const deliveryFee = fin.deliveryFee;
    const tvaAmount =
      doc.type === 'Facture' || fin.tvaRate > 0
        ? Math.round((subtotal * effectiveTvaRate) / 100 * 100) / 100
        : fin.tvaAmount;
    const total = Math.round((subtotal + deliveryFee + tvaAmount) * 100) / 100;
    return {
      ...fin,
      subtotal,
      deliveryFee,
      tvaRate: effectiveTvaRate,
      tvaAmount,
      total,
    };
  };

  const buildEnrichedDoc = (doc: BusinessDocument): BusinessDocument => {
    const fin = getComputedDoc(doc);
    return {
      ...doc,
      items: fin.items.map((it) => ({
        productId: it.productId,
        name: it.name,
        qty: it.qty,
        unitPrice: it.unitPrice,
      })),
      subtotal: fin.subtotal,
      deliveryFee: fin.deliveryFee,
      tvaRate: fin.tvaRate,
      tvaAmount: fin.tvaAmount,
      total: fin.total,
    };
  };

  const findClientForDoc = (doc: BusinessDocument) =>
    state.clients.find(
      (c) =>
        (doc.partyName && c.name.trim().toLowerCase() === doc.partyName.trim().toLowerCase()) ||
        (doc.phone && c.phone && c.phone.replace(/\s+/g, '') === doc.phone.replace(/\s+/g, ''))
    );

  const marginPaddingClass =
    printMargin === 'small'
      ? isTicket
        ? 'p-2'
        : 'p-4'
      : printMargin === 'large'
        ? isTicket
          ? 'p-5'
          : 'p-9'
        : isTicket
          ? 'p-3.5'
          : 'p-6';

  const qualityClass = printQuality === 'high' ? 'antialiased contrast-[1.03]' : 'opacity-95';

  const updateSetting = <K extends keyof typeof s>(key: K, value: (typeof s)[K]) => {
    if (!requireOwner()) return;
    setState((p) => ({ ...p, settings: { ...p.settings, [key]: value } }));
  };

  const savePrintSettings = () => {
    if (!requireOwner()) return;
    try {
      localStorage.setItem(
        'printerSettings',
        JSON.stringify({
          imprimante: s.printerName || "Utiliser l'imprimante par défaut de Windows",
          copies: String(s.printCopies || 1),
          format: isTicket ? 'ticket' : 'a4',
          orientation: 'portrait',
          showHeader,
          showFooter,
          showLogo,
          showTotals,
          showSignatures,
          showLegalInfo,
          printLanguage: printLang,
          printMargin,
          printQuality,
        })
      );
    } catch {
      // ignore storage errors
    }
    showToast(t('Paramètres d’impression enregistrés', 'تم حفظ إعدادات الطباعة', 'Print settings saved'), 'success');
  };

  const renderLiveSheet = (doc: BusinessDocument, isModal = false) => {
    const fin = getComputedDoc(doc);
    const matchedClient = findClientForDoc(doc);
    const docNum = formatOfficialDocNumber(doc);
    const docTitle = getDocumentTitleLabel(doc.type);
    const docDate = formatInvoiceDate(doc.date) || doc.date;
    const isZero = fin.total <= 0;
    const showFr = printLang === 'fr' || printLang === 'both';
    const showAr = printLang === 'ar' || printLang === 'both';
    const clientName = matchedClient?.name || doc.partyName || 'Client';
    const clientAddress = doc.address || matchedClient?.address || doc.city || matchedClient?.city || '—';
    const clientPhone = doc.phone || matchedClient?.phone || '—';

    if (isTicket) {
      return (
        <div
          className={`mx-auto bg-white border border-[#E2EAF4] rounded-[12px] shadow-[0_12px_32px_rgba(15,42,74,0.14)] text-[#000000] ${
            isModal ? 'w-full max-w-[330px]' : 'w-full max-w-[304px]'
          } ${marginPaddingClass} ${qualityClass}`}
        >
          {showHeader && (
            <div className="text-center border-b border-dashed border-[#0F2A4A]/40 pb-2.5 mb-2.5 space-y-1">
              {showLogo && (
                <img
                  src={company.logoUrl || OFFICIAL_LETTERHEAD_URL}
                  alt={company.name}
                  className="h-10 mx-auto object-contain"
                />
              )}
              <div className="font-bold text-[12px] text-[#0F2A4A]">{company.name}</div>
              {showFr && <div className="text-[10px] text-[#5A6B7A]">{company.address}</div>}
              <div className="text-[10px] text-[#5A6B7A]">Tél : {company.phone}</div>
            </div>
          )}

          <div className="text-[10px] space-y-0.5 border-b border-dashed border-[#CBD5E1] pb-2 mb-2">
            <div className="font-bold text-[#0F2A4A] text-[11px]">
              {showFr ? docTitle : ''} {showFr && showAr ? ' / ' : ''}
              {showAr ? translateTerm(doc.type, 'ar') : ''}
            </div>
            <div>N° : <span className="font-bold">{docNum}</span></div>
            <div>Date : {docDate}</div>
            <div>Client : <span className="font-bold">{clientName}</span></div>
            <div>Tél : {clientPhone}</div>
            <div>Adresse : {clientAddress}</div>
          </div>

          <div className="space-y-1.5 border-b border-dashed border-[#CBD5E1] pb-2 mb-2 text-[10px]">
            {fin.items.length === 0 ? (
              <div className="text-center text-[#DC2626] font-bold py-2">
                Aucune ligne produit
              </div>
            ) : (
              fin.items.map((it, idx) => (
                <div key={`${it.productId}-${idx}`} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#000000] break-words">{it.name}</div>
                    <div className="text-[#5A6B7A]">
                      {it.qty} × {formatAmount2(it.unitPrice)} DH
                    </div>
                  </div>
                  <div className="font-bold tabular-nums shrink-0">{formatAmount2(it.lineTotal)} DH</div>
                </div>
              ))
            )}
          </div>

          {showTotals && (
            <div className="space-y-1 text-[10px] border-b border-dashed border-[#CBD5E1] pb-2 mb-2">
              <div className="flex justify-between">
                <span>Total H.T</span>
                <span className="tabular-nums font-semibold">{formatAmount2(fin.subtotal)} DH</span>
              </div>
              <div className="flex justify-between">
                <span>T.V.A ({fin.tvaRate}%)</span>
                <span className="tabular-nums font-semibold">{formatAmount2(fin.tvaAmount)} DH</span>
              </div>
              {fin.deliveryFee > 0 && (
                <div className="flex justify-between">
                  <span>Livraison</span>
                  <span className="tabular-nums font-semibold">{formatAmount2(fin.deliveryFee)} DH</span>
                </div>
              )}
              <div className="flex justify-between text-[12px] font-bold text-[#0F2A4A] pt-1 border-t border-[#0F2A4A]/20">
                <span>TOTAL T.T.C</span>
                <span className={`tabular-nums ${isZero ? 'text-[#DC2626]' : ''}`}>
                  {formatAmount2(fin.total)} DH
                </span>
              </div>
            </div>
          )}

          <div className="text-[10px] space-y-1 mb-2">
            <div>Paiement : <strong>{doc.payment || 'Espèces'}</strong></div>
            {showTotals && !isZero && (
              <div className="text-[9px] text-[#5A6B7A] leading-snug">
                {getDocumentClosingSentence(doc.type)} : {amountToFrenchDH(fin.total)}.
              </div>
            )}
          </div>

          {showSignatures && (
            <div className="grid grid-cols-2 gap-2 pt-2 pb-1 text-[9px] text-center border-t border-dashed border-[#CBD5E1]">
              <div>
                <div className="font-bold text-[#0F2A4A]">Signature Client</div>
                <div className="h-8" />
              </div>
              <div>
                <div className="font-bold text-[#0F2A4A]">Cachet Société</div>
                <div className="h-8" />
              </div>
            </div>
          )}

          {showLegalInfo && (
            <div className="text-[9px] text-[#5A6B7A] text-center pt-1.5 border-t border-dashed border-[#CBD5E1] space-y-0.5">
              <div>ICE: {company.ice} · R.C: {company.rc}</div>
              <div>Patent: {company.patente} · I.F: {company.ifNumber}</div>
              <div className="break-all">RIB: {company.rib}</div>
            </div>
          )}

          {showFooter && (
            <div className="text-[9px] text-center text-[#0F2A4A] font-semibold pt-2 mt-2 border-t border-dashed border-[#0F2A4A]/40">
              {showFr ? 'Merci de votre confiance' : ''}
              {showFr && showAr ? ' — ' : ''}
              {showAr ? 'شكراً لثقتكم' : ''}
            </div>
          )}
        </div>
      );
    }

    // A4 Sheet Preview
    return (
      <div
        className={`mx-auto bg-white border border-[#D6E2F0] rounded-lg shadow-[0_14px_38px_rgba(15,42,74,0.16)] text-[#000000] flex flex-col justify-between ${
          isModal ? 'w-full max-w-[794px] min-h-[760px]' : 'w-full min-h-[600px]'
        } ${marginPaddingClass} ${qualityClass}`}
      >
        <div className="space-y-4">
          {/* Official Header */}
          {showHeader && (
            <div className="border-b-2 border-[#0F2A4A] pb-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {showLogo && (
                  <img
                    src={company.logoUrl || OFFICIAL_LETTERHEAD_URL}
                    alt={company.name}
                    className="h-14 w-auto object-contain shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[16px] font-bold text-[#0F2A4A] leading-tight">
                    {company.name}
                  </div>
                  {showFr && (
                    <div className="text-[11px] text-[#5A6B7A] truncate">{company.address}</div>
                  )}
                  {showAr && (
                    <div className="text-[11px] text-[#0F2A4A] font-semibold">
                      شركة بلحاج سود للتجارة
                    </div>
                  )}
                  <div className="text-[11px] text-[#5A6B7A]">
                    Tél : {company.phone} · Email : {company.email}
                  </div>
                </div>
              </div>
              <div className="text-end shrink-0">
                <div className="text-[14px] font-bold text-[#0F2A4A] uppercase">
                  {showFr ? docTitle : ''}
                </div>
                {showAr && (
                  <div className="text-[13px] font-bold text-[#FF7A00]">
                    {translateTerm(doc.type, 'ar')}
                  </div>
                )}
                <div className="text-[11px] font-bold text-[#000000] tabular-nums mt-0.5">
                  N° {docNum}
                </div>
                <div className="text-[11px] text-[#5A6B7A] tabular-nums">
                  {showFr ? 'Date' : 'التاريخ'} : {docDate}
                </div>
              </div>
            </div>
          )}

          {/* Client Info Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
            <div className="p-3 rounded-lg bg-[#F2F6FC] border border-[#D6E2F0] space-y-0.5">
              <div className="text-[10px] font-bold uppercase text-[#5A6B7A]">
                {showFr ? 'Client' : ''}
                {showFr && showAr ? ' / ' : ''}
                {showAr ? 'العميل' : ''}
              </div>
              <div className="font-bold text-[#0F2A4A] text-[13px]">{clientName}</div>
              <div className="text-[#000000]">{clientAddress}</div>
              <div className="text-[#5A6B7A]">Tél : {clientPhone}</div>
            </div>
            <div className="p-3 rounded-lg bg-white border border-[#D6E2F0] space-y-0.5">
              <div className="text-[10px] font-bold uppercase text-[#5A6B7A]">
                {showFr ? 'Informations document' : ''}
                {showFr && showAr ? ' / ' : ''}
                {showAr ? 'بيانات الوثيقة' : ''}
              </div>
              <div>
                <span className="text-[#5A6B7A]">N° : </span>
                <strong className="text-[#0F2A4A] tabular-nums">{docNum}</strong>
              </div>
              <div>
                <span className="text-[#5A6B7A]">Date : </span>
                <strong className="tabular-nums">{docDate}</strong>
              </div>
              <div>
                <span className="text-[#5A6B7A]">Paiement : </span>
                <strong className="text-[#0F2A4A]">{doc.payment || 'Espèces'}</strong>
              </div>
            </div>
          </div>

          {/* Line-by-line Products Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#0F2A4A]">
                  <th className="py-2 px-3 text-start font-semibold text-white border border-[#0F2A4A]">
                    {showFr ? 'Désignation' : ''}
                    {showFr && showAr ? ' / ' : ''}
                    {showAr ? 'المنتج' : ''}
                  </th>
                  <th className="py-2 px-3 text-end font-semibold text-white border border-[#0F2A4A] w-20">
                    {showFr ? 'Qté' : 'الكمية'}
                  </th>
                  <th className="py-2 px-3 text-end font-semibold text-white border border-[#0F2A4A] w-28">
                    {showFr ? 'Prix unit.' : 'ثمن الوحدة'}
                  </th>
                  <th className="py-2 px-3 text-end font-semibold text-white border border-[#0F2A4A] w-32">
                    {showFr ? 'Total' : 'المجموع'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {fin.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-6 px-3 text-center text-[#DC2626] font-bold border border-[#CBD5E1]"
                    >
                      Aucune ligne produit dans ce document.
                    </td>
                  </tr>
                ) : (
                  fin.items.map((it, idx) => (
                    <tr
                      key={`${it.productId}-${idx}`}
                      className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFD]'}
                    >
                      <td className="py-2 px-3 border border-[#CBD5E1] font-medium text-[#0F2A4A]">
                        {it.name}
                      </td>
                      <td className="py-2 px-3 border border-[#CBD5E1] text-end tabular-nums">
                        {it.qty}
                      </td>
                      <td className="py-2 px-3 border border-[#CBD5E1] text-end tabular-nums">
                        {formatAmount2(it.unitPrice)} DH
                      </td>
                      <td className="py-2 px-3 border border-[#CBD5E1] text-end tabular-nums font-bold">
                        {formatAmount2(it.lineTotal)} DH
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Totals & Amount in Words */}
          {showTotals && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start pt-1">
              <div className="sm:col-span-7 space-y-1.5 text-[11px]">
                <div className="font-semibold text-[#0F2A4A]">
                  {getDocumentClosingSentence(doc.type)} :
                </div>
                <div className="p-2.5 rounded-lg bg-[#F2F6FC] border border-[#D6E2F0] font-bold text-[#0F2A4A] capitalize">
                  {amountToFrenchDH(fin.total)}
                </div>
                <div className="text-[#5A6B7A]">
                  Mode de paiement : <strong className="text-[#000000]">{doc.payment || 'Espèces'}</strong>
                </div>
              </div>

              <div className="sm:col-span-5">
                <table className="w-full border-collapse text-[12px]">
                  <tbody>
                    <tr className="bg-white">
                      <td className="py-1.5 px-3 border border-[#CBD5E1] text-[#5A6B7A] font-semibold">
                        Total H.T
                      </td>
                      <td className="py-1.5 px-3 border border-[#CBD5E1] text-end tabular-nums font-bold">
                        {formatAmount2(fin.subtotal)} DH
                      </td>
                    </tr>
                    <tr className="bg-[#F8FAFD]">
                      <td className="py-1.5 px-3 border border-[#CBD5E1] text-[#5A6B7A] font-semibold">
                        T.V.A {fin.tvaRate}%
                      </td>
                      <td className="py-1.5 px-3 border border-[#CBD5E1] text-end tabular-nums font-bold">
                        {formatAmount2(fin.tvaAmount)} DH
                      </td>
                    </tr>
                    {fin.deliveryFee > 0 && (
                      <tr className="bg-white">
                        <td className="py-1.5 px-3 border border-[#CBD5E1] text-[#5A6B7A] font-semibold">
                          Livraison
                        </td>
                        <td className="py-1.5 px-3 border border-[#CBD5E1] text-end tabular-nums font-bold">
                          {formatAmount2(fin.deliveryFee)} DH
                        </td>
                      </tr>
                    )}
                    <tr className={isZero ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#0F2A4A] text-white'}>
                      <td className="py-2 px-3 border border-[#0F2A4A] font-bold">
                        Total T.T.C
                      </td>
                      <td className="py-2 px-3 border border-[#0F2A4A] text-end tabular-nums font-bold text-[13px]">
                        {formatAmount2(fin.total)} DH
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Signatures */}
          {showSignatures && (
            <div className="grid grid-cols-2 gap-6 pt-4 text-[11px] text-center">
              <div className="border-t border-dashed border-[#CBD5E1] pt-2">
                <div className="font-bold text-[#0F2A4A]">
                  {showFr ? 'Signature Client' : ''}
                  {showFr && showAr ? ' / ' : ''}
                  {showAr ? 'توقيع العميل' : ''}
                </div>
                <div className="h-12" />
              </div>
              <div className="border-t border-dashed border-[#CBD5E1] pt-2">
                <div className="font-bold text-[#0F2A4A]">
                  {showFr ? 'Cachet & Signature Société' : ''}
                  {showFr && showAr ? ' / ' : ''}
                  {showAr ? 'ختم وتوقيع الشركة' : ''}
                </div>
                <div className="h-12" />
              </div>
            </div>
          )}
        </div>

        {/* Legal Info + Official Footer Decoration */}
        <div className="mt-6 pt-3 border-t-2 border-[#0F2A4A] space-y-1 text-center text-[10px]">
          {showLegalInfo && (
            <div className="text-[#5A6B7A] font-medium">
              R.C : {company.rc} · Patent : {company.patente} · I.F : {company.ifNumber} · ICE : {company.ice} · RIB : {company.rib}
            </div>
          )}
          {showFooter && (
            <div className="pt-1 text-[10px]">
              <OfficialFooterText info={company} />
            </div>
          )}
        </div>
      </div>
    );
  };

  const modalFin = previewModalDoc ? getComputedDoc(previewModalDoc) : null;
  const modalIsZero = modalFin ? modalFin.total <= 0 : false;

  return (
    <div className="space-y-4 text-[13px] leading-[1.5] text-[#000000]">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-[#0F2A4A] leading-tight">
            {t('Impression', 'الطباعة', 'Printing')}
          </h1>
          <p className="text-[13px] text-[#5A6B7A] mt-0.5">
            {t('Format A4 / Ticket 80mm, copies, entête, pied de page et aperçu en direct', 'مقاس A4 / تذكرة 80mm، عدد النسخ، الترويسة، التذييل والمعاينة المباشرة', 'A4 / 80mm Ticket format, copies, header, footer and live preview')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setTestPrintOpen(true)}
            className="h-9 px-4 rounded-[8px] border border-[#0F2A4A] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>{t('Imprimer test', 'طباعة تجريبية', 'Test Print')}</span>
          </button>
          <button
            type="button"
            onClick={savePrintSettings}
            className="h-9 px-4 rounded-[8px] border border-[#FF7A00] bg-[#FF7A00] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{t('Enregistrer les paramètres', 'حفظ الإعدادات', 'Save Settings')}</span>
          </button>
        </div>
      </div>

      {!isOwner && (
        <div className="rounded-[12px] px-4 py-3 bg-[#FFF4E8] border border-[#FF7A00] text-[13px] font-semibold text-[#0F2A4A] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
          <span>{t('Seul le Propriétaire peut modifier.', 'المالك فقط يمكنه التعديل.', 'Only the Owner can edit.')}</span>
        </div>
      )}

      {/* Equal-Height 2-Column Enterprise Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left Card: Print Settings */}
        <div className="xl:col-span-5 bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 flex flex-col gap-3">
          <h2 className="text-[16px] font-bold text-[#0F2A4A] pb-2 border-b border-[#E2EAF4]">
            {t('Paramètres d’impression', 'إعدادات الطباعة', 'Print Settings')}
          </h2>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-[#475569] block">
              {t('Choisir imprimante', 'اختيار الطابعة', 'Select Printer')}
            </span>
            <input
              value={s.printerName}
              readOnly={!isOwner}
              onChange={(e) => setState((p) => ({ ...p, settings: { ...p.settings, printerName: e.target.value } }))}
              className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[13px] font-medium text-[#475569] block">
              {t('Format papier', 'مقاس الورق', 'Paper Format')}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { value: 'A4' as const, label: 'A4', icon: FileText },
                { value: 'Thermal 80mm' as const, label: 'Ticket 80mm', icon: Receipt },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = opt.value === 'A4' ? !isTicket : isTicket;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateSetting('printerType', opt.value)}
                    className={`h-8 px-2.5 rounded-[8px] border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                        : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[13px] font-medium text-[#475569] block">
              {t('Nombre de copies', 'عدد النسخ', 'Copies')}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {([1, 2] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => updateSetting('printCopies', cnt)}
                  className={`h-8 px-2.5 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
                    s.printCopies === cnt
                      ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                      : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                  }`}
                >
                  {cnt === 1 ? t('1 copie', 'نسخة واحدة', '1 copy') : t('2 copies', 'نسختان', '2 copies')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Entête officiel', 'الترويسة', 'Header')}
              </span>
              <YesNoToggle
                value={showHeader}
                onChange={(v) => updateSetting('printShowHeader', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Pied de page', 'التذييل', 'Footer')}
              </span>
              <YesNoToggle
                value={showFooter}
                onChange={(v) => updateSetting('printShowFooter', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[13px] font-medium text-[#475569] block">
              {t('Imprimer automatiquement après chaque vente', 'الطباعة التلقائية بعد كل بيع', 'Auto-print after each sale')}
            </span>
            <YesNoToggle
              value={s.autoPrintOnSale}
              onChange={(v) => updateSetting('autoPrintOnSale', v)}
              yesLabel={t('Oui', 'نعم', 'Yes')}
              noLabel={t('Non', 'لا', 'No')}
            />
          </div>

          <div className="pt-3 border-t border-[#E2EAF4] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Logo STE BELHAJ SUD', 'شعار الشركة', 'Company Logo')}
              </span>
              <YesNoToggle
                value={showLogo}
                onChange={(v) => updateSetting('printShowLogo', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Totaux H.T / T.V.A / T.T.C', 'المجاميع', 'Totals')}
              </span>
              <YesNoToggle
                value={showTotals}
                onChange={(v) => updateSetting('printShowTotals', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Signatures', 'التوقيعات', 'Signatures')}
              </span>
              <YesNoToggle
                value={showSignatures}
                onChange={(v) => updateSetting('printShowSignatures', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('RIB / ICE / R.C / Patent', 'البيانات القانونية', 'Legal Info')}
              </span>
              <YesNoToggle
                value={showLegalInfo}
                onChange={(v) => updateSetting('printShowLegalInfo', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[13px] font-medium text-[#475569] block">
              {t("Langue d'impression", 'لغة الطباعة', 'Print Language')}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'fr', label: 'Français' },
                  { id: 'ar', label: 'Arabe' },
                  { id: 'both', label: 'Les deux' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSetting('printLanguage', opt.id)}
                  className={`h-8 px-2 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
                    printLang === opt.id
                      ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                      : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Marge', 'الهامش', 'Margin')}
              </span>
              <select
                value={printMargin}
                onChange={(e) => updateSetting('printMargin', e.target.value as 'normal' | 'small' | 'large')}
                className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              >
                <option value="normal">{t('Normale', 'عادية', 'Normal')}</option>
                <option value="small">{t('Petite', 'صغيرة', 'Small')}</option>
                <option value="large">{t('Grande', 'كبيرة', 'Large')}</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t('Qualité', 'الجودة', 'Quality')}
              </span>
              <select
                value={printQuality}
                onChange={(e) => updateSetting('printQuality', e.target.value as 'normal' | 'high')}
                className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              >
                <option value="normal">{t('Normale', 'عادية', 'Normal')}</option>
                <option value="high">{t('Haute', 'عالية', 'High')}</option>
              </select>
            </label>
          </div>
        </div>

        {/* Right Card: Live Preview (Exact same height, padding, radius, shadow) */}
        <div className="xl:col-span-7 bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
            <div className="flex items-center gap-2 text-[16px] font-bold text-[#0F2A4A]">
              <Eye className="w-4 h-4 text-[#FF7A00] shrink-0" />
              <span>
                {isTicket
                  ? t('Aperçu en direct du Ticket 80mm', 'معاينة مباشرة للتذكرة 80mm', 'Live 80mm Ticket Preview')
                  : t('Aperçu en direct de la facture A4', 'معاينة مباشرة للفاتورة A4', 'Live A4 Invoice Preview')}
              </span>
            </div>
            <span className="text-[12px] font-semibold text-[#5A6B7A] bg-[#F2F6FC] border border-[#E2EAF4] px-2.5 py-1 rounded-[8px] whitespace-nowrap">
              {isTicket ? 'Ticket 80mm' : 'A4'} · {s.printCopies} {s.printCopies > 1 ? 'copies' : 'copie'}
            </span>
          </div>

          <div className="flex-1 rounded-[10px] bg-[#F2F6FC] border border-[#E2EAF4] p-5 flex items-center justify-center overflow-auto">
            {renderLiveSheet(previewDoc, false)}
          </div>
        </div>
      </div>

      {/* Full-Width Printable Documents Table Card */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between">
          <h2 className="text-[16px] font-bold text-[#0F2A4A]">
            {t('Documents récents à tester', 'وثائق جاهزة للاختبار', 'Recent Test Documents')}
          </h2>
          <span className="text-[12px] font-medium text-[#5A6B7A] tabular-nums">
            {Math.min(state.documents.length, 8)} {t('documents', 'وثائق', 'documents')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-2.5 px-5 text-start text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Document', 'الوثيقة', 'Document')}
                </th>
                <th className="py-2.5 px-5 text-end text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Montant', 'المبلغ', 'Total')}
                </th>
                <th className="py-2.5 px-5 text-end text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Action', 'إجراء', 'Action')}
                </th>
              </tr>
            </thead>
            <tbody>
              {state.documents.slice(0, 8).map((doc, idx) => {
                const fin = getComputedDoc(doc);
                const isSelected = previewDoc.id === doc.id;
                const isZeroRow = fin.total <= 0;
                return (
                  <tr
                    key={doc.id}
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`border-b border-[#E2EAF4] last:border-0 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#FFF4E8]'
                        : idx % 2 === 0
                          ? 'bg-white hover:bg-[#F2F6FC]'
                          : 'bg-[#F2F6FC] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <td className="py-3 px-5 font-semibold text-[#0F2A4A] whitespace-nowrap">
                      {translateTerm(doc.type, language)} {formatOfficialDocNumber(doc)}
                    </td>
                    <td
                      className={`py-3 px-5 text-end tabular-nums font-bold whitespace-nowrap ${
                        isZeroRow ? 'text-[#DC2626]' : 'text-[#0F2A4A]'
                      }`}
                    >
                      {formatAmount2(fin.total)} DH
                    </td>
                    <td className="py-3 px-5 text-end whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocId(doc.id);
                          setPreviewModalDoc(doc);
                        }}
                        className="h-7 px-3 rounded-[8px] bg-[#0F2A4A] hover:bg-[#0F2A4A]/90 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('Imprimer', 'طباعة', 'Print')}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Large Pre-Print Preview Modal */}
      {previewModalDoc && modalFin && (
        <ModalPortal
          onClose={() => setPreviewModalDoc(null)}
          ariaLabel={t('Aperçu avant impression', 'معاينة قبل الطباعة', 'Pre-print Preview')}
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-[#F2F6FC] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-[#D6E2F0]"
          >
            <div className="px-5 py-3.5 bg-white border-b border-[#E2EAF4] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                  {translateTerm(previewModalDoc.type, language)} {formatOfficialDocNumber(previewModalDoc)}
                </h3>
                <p className="text-xs text-[#5A6B7A]">
                  {isTicket ? 'Ticket 80mm' : 'Format A4'} · {s.printCopies} {s.printCopies > 1 ? 'copies' : 'copie'} · {s.printerName}
                </p>
              </div>
              <ModalCloseButton onClick={() => setPreviewModalDoc(null)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            {modalIsZero && (
              <div className="px-5 py-3 bg-[#FEE2E2] border-b border-[#DC2626]/30 text-[#991B1B] text-[13px] font-bold flex items-center gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Attention : montant 0 DH, vérifiez les lignes</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {renderLiveSheet(previewModalDoc, true)}
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-[#E2EAF4] flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewModalDoc(null)}
                className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{t('Annuler', 'إلغاء', 'Cancel')}</span>
              </button>
              <button
                type="button"
                disabled={modalIsZero}
                onClick={() => {
                  if (modalIsZero) return;
                  const enriched = buildEnrichedDoc(previewModalDoc);
                  setPreviewModalDoc(null);
                  setPrintDoc(enriched);
                }}
                className="mx-btn-primary px-5 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" />
                <span>{t('Confirmer et Imprimer', 'تأكيد والطباعة', 'Confirm & Print')}</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Test Print Modal */}
      <PrintLayout
        isOpen={testPrintOpen}
        onClose={() => setTestPrintOpen(false)}
        title="Page de test d'impression"
        pageCountLabel="Page 1 / 1"
      >
        <PrintLayoutSheet
          company={company}
          pageNumber={1}
          totalPages={1}
          headerLeft="TEST D'IMPRESSION OFFICIEL"
          title="PAGE DE TEST D'IMPRESSION"
          subtitle={`Imprimante : ${s.printerName} · Format : ${isTicket ? 'Ticket 80mm' : 'A4'} · Copies : ${s.printCopies}`}
          showSignatures={showSignatures}
        >
          <div className="space-y-3 text-[12px]">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#0F2A4A]">
                  <th className="py-1.5 px-3 text-start border border-[#0F2A4A] text-white">Paramètre</th>
                  <th className="py-1.5 px-3 text-start border border-[#0F2A4A] text-white">Valeur</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-transparent">
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">Imprimante</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1]">{s.printerName}</td>
                </tr>
                <tr style={{ backgroundColor: 'rgba(242,246,252,0.6)' }}>
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">Format</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1]">{isTicket ? 'Ticket 80mm' : 'A4'}</td>
                </tr>
                <tr className="bg-transparent">
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">Nombre de copies</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1] tabular-nums">{s.printCopies}</td>
                </tr>
                <tr style={{ backgroundColor: 'rgba(242,246,252,0.6)' }}>
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">Entête / Pied / Logo</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1]">
                    {showHeader ? 'Oui' : 'Non'} / {showFooter ? 'Oui' : 'Non'} / {showLogo ? 'Oui' : 'Non'}
                  </td>
                </tr>
                <tr className="bg-transparent">
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">Totaux / Signatures / Infos légales</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1]">
                    {showTotals ? 'Oui' : 'Non'} / {showSignatures ? 'Oui' : 'Non'} / {showLegalInfo ? 'Oui' : 'Non'}
                  </td>
                </tr>
                <tr style={{ backgroundColor: 'rgba(242,246,252,0.6)' }}>
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">Langue / Marge / Qualité</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1]">
                    {printLang === 'both' ? 'Les deux' : printLang === 'ar' ? 'Arabe' : 'Français'} / {printMargin} / {printQuality}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </PrintLayoutSheet>
      </PrintLayout>
    </div>
  );
};

/* ---------------- 5. SECURITY ---------------- */
export const SecurityPage: React.FC = () => {
  const { state, setState, currentUser, requireOwner, addSecurityLog, showToast, t } = useApp();
  const [pwOpen, setPwOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [editDevice, setEditDevice] = useState<ConnectedDevice | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [deleteLogTarget, setDeleteLogTarget] = useState<SecurityLog | null>(null);
  const [deleteDevTarget, setDeleteDevTarget] = useState<ConnectedDevice | null>(null);
  const [editLogTarget, setEditLogTarget] = useState<SecurityLog | null>(null);
  const [editLogDetails, setEditLogDetails] = useState('');
  const [printOpen, setPrintOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'all' | 'devices' | 'logs'>('all');
  const [devDraft, setDevDraft] = useState({ device: '', browser: '', location: 'Agadir' });

  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const devices = state.connectedDevices && state.connectedDevices.length > 0 ? state.connectedDevices : DEFAULT_DEVICES;

  const ensureDevices = (prev: AppState): ConnectedDevice[] =>
    prev.connectedDevices && prev.connectedDevices.length > 0 ? prev.connectedDevices : DEFAULT_DEVICES;

  const savePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim() || newPassword !== confirmPassword) {
      showToast(t('Les mots de passe ne correspondent pas', 'كلمتا المرور غير متطابقتين', 'Passwords do not match'), 'error');
      return;
    }
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === currentUser.id ? { ...u, password: newPassword.trim() } : u)),
      settings: { ...prev.settings, lastPasswordChange: nowTimestamp() },
    }));
    addSecurityLog('Mot de passe modifié', `Compte ${currentUser.name}`);
    setNewPassword('');
    setConfirmPassword('');
    setPwOpen(false);
    showToast(t('Mot de passe mis à jour', 'تم تحديث كلمة المرور', 'Password updated'), 'success');
  };

  const savePin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPin.replace(/\D/g, '');
    if (clean.length !== 4) {
      showToast(t('Entrez un code PIN de 4 chiffres', 'أدخل رمز PIN من 4 أرقام', 'Enter a 4-digit PIN'), 'error');
      return;
    }
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === currentUser.id ? { ...u, pin: clean } : u)),
    }));
    addSecurityLog('PIN modifié', `Nouveau PIN défini pour ${currentUser.name}`);
    setNewPin('');
    setPinOpen(false);
    showToast(t('Code PIN modifié avec succès', 'تم تغيير رمز PIN بنجاح', 'PIN changed successfully'), 'success');
  };

  const saveDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!devDraft.device.trim()) return;
    setState((prev) => {
      const list = ensureDevices(prev);
      if (editDevice) {
        return {
          ...prev,
          connectedDevices: list.map((d) =>
            d.id === editDevice.id
              ? { ...d, device: devDraft.device.trim(), browser: devDraft.browser.trim(), location: devDraft.location.trim() }
              : d
          ),
        };
      }
      return {
        ...prev,
        connectedDevices: [
          {
            id: `dev-${Date.now()}`,
            device: devDraft.device.trim(),
            browser: devDraft.browser.trim() || 'Chrome',
            lastLogin: nowTimestamp().slice(0, 16),
            location: devDraft.location.trim() || 'Agadir',
            isCurrent: false,
          },
          ...list,
        ],
      };
    });
    setDeviceModalOpen(false);
    setEditDevice(null);
    showToast(t('Appareil enregistré', 'تم حفظ الجهاز', 'Device saved'), 'success');
  };

  const disconnectDevice = (dev: ConnectedDevice) => {
    setState((prev) => ({
      ...prev,
      connectedDevices: ensureDevices(prev).filter((d) => d.id !== dev.id),
    }));
    addSecurityLog('Appareil déconnecté', `${dev.device} (${dev.location})`);
    setDeleteDevTarget(null);
    showToast(t(`Appareil "${dev.device}" déconnecté`, `تم فصل الجهاز "${dev.device}"`, `Device "${dev.device}" disconnected`), 'info');
  };

  const disconnectAll = () => {
    setState((prev) => ({
      ...prev,
      connectedDevices: ensureDevices(prev).filter((d) => d.isCurrent),
    }));
    addSecurityLog('Déconnexion globale', 'Tous les autres appareils ont été déconnectés');
    setLogoutAllOpen(false);
    showToast(t('Tous les autres appareils ont été déconnectés', 'تم فصل جميع الأجهزة الأخرى', 'All other devices disconnected'), 'success');
  };

  const logPages = paginatePrintRows(state.securityLogs, {
    firstPageBudget: 540,
    contPageBudget: 620,
    signaturesHeight: 72,
    estimateRowHeight: () => 26,
  });

  return (
    <div className="space-y-5 text-[13px] leading-[1.5] text-[#000000]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5]">
            {t('Sécurité', 'الأمان', 'Security')}
          </h1>
          <p className="text-[13px] text-[#5A6B7A]">
            {t('Mot de passe, PIN, 2FA, appareils connectés et historique des connexions', 'كلمة المرور، PIN، 2FA، الأجهزة المتصلة وسجل الدخول', 'Password, PIN, 2FA, connected devices and login history')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPwOpen(true)}
            className="px-3 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold cursor-pointer"
          >
            {t('Changer mot de passe', 'تغيير كلمة المرور', 'Change Password')}
          </button>
          <button
            type="button"
            onClick={() => setPinOpen(true)}
            className="px-3 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold cursor-pointer"
          >
            {t('Changer PIN', 'تغيير PIN', 'Change PIN')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!requireOwner()) return;
              const nextVal = !state.settings.twoFactorEnabled;
              setState((p) => ({ ...p, settings: { ...p.settings, twoFactorEnabled: nextVal } }));
              addSecurityLog('2FA modifié', nextVal ? 'Activé' : 'Désactivé');
              showToast(nextVal ? t('2FA activée', 'تم تفعيل 2FA', '2FA enabled') : t('2FA désactivée', 'تم تعطيل 2FA', '2FA disabled'), 'success');
            }}
            className={`px-3 py-2 rounded-xl text-[13px] font-semibold cursor-pointer ${
              state.settings.twoFactorEnabled ? 'bg-[#0F2A4A] text-white' : 'mx-btn-primary'
            }`}
          >
            {state.settings.twoFactorEnabled ? t('2FA Active', '2FA مفعّل', '2FA Active') : t('Activer 2FA', 'تفعيل 2FA', 'Enable 2FA')}
          </button>
          <button
            type="button"
            onClick={() => setLogoutAllOpen(true)}
            className="px-3 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('Déconnecter tous', 'فصل جميع الأجهزة', 'Disconnect All')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintMode('all');
              setPrintOpen(true);
            }}
            className="px-3 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('Imprimer', 'طباعة', 'Print')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditDevice(null);
              setDevDraft({ device: '', browser: 'Chrome', location: 'Agadir' });
              setDeviceModalOpen(true);
            }}
            className="mx-btn-primary px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Ajouter', 'إضافة', 'Add')}</span>
          </button>
        </div>
      </div>

      {/* Info Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="mx-card p-4 bg-white border border-[#E2EAF4] space-y-1">
          <div className="text-xs text-[#5A6B7A] flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-[#FF7A00]" /> {t('Dernier changement mot de passe', 'آخر تغيير لكلمة المرور', 'Last Password Change')}</div>
          <div className="font-bold text-[#0F2A4A] tabular-nums">{state.settings.lastPasswordChange || '2026-12-22 08:12'}</div>
        </div>
        <div className="mx-card p-4 bg-white border border-[#E2EAF4] space-y-1">
          <div className="text-xs text-[#5A6B7A] flex items-center gap-1.5"><KeyRound className="w-3.5 h-3.5 text-[#0F2A4A]" /> {t('Code PIN', 'رمز PIN', 'PIN Code')}</div>
          <div className="font-bold text-[#0F2A4A] tabular-nums">•••• ({t('Actif', 'نشط', 'Active')})</div>
        </div>
        <div className="mx-card p-4 bg-white border border-[#E2EAF4] space-y-1">
          <div className="text-xs text-[#5A6B7A] flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-[#FF7A00]" /> {t('Session active', 'الجلسة النشطة', 'Active Session')}</div>
          <div className="font-bold text-[#0F2A4A] truncate">{currentUser?.name || 'Propriétaire'}</div>
        </div>
        <div className="mx-card p-4 bg-white border border-[#E2EAF4] space-y-1">
          <div className="text-xs text-[#5A6B7A] flex items-center gap-1.5"><Laptop className="w-3.5 h-3.5 text-[#0F2A4A]" /> {t('Appareils connectés', 'الأجهزة المتصلة', 'Connected Devices')}</div>
          <div className="font-bold text-[18px] text-[#0F2A4A] tabular-nums">{devices.length}</div>
        </div>
      </div>

      {/* Connected Devices Table */}
      <div className="mx-card overflow-hidden bg-white border border-[#E2EAF4]">
        <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[#0F2A4A]">{t('Appareils connectés', 'الأجهزة المتصلة', 'Connected Devices')}</h2>
          <button
            type="button"
            onClick={() => {
              setPrintMode('devices');
              setPrintOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> {t('Imprimer', 'طباعة', 'Print')}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                <th className="py-2.5 px-4 text-start font-semibold">{t('Appareil', 'الجهاز', 'Device')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Navigateur', 'المتصفح', 'Browser')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Dernière connexion', 'آخر دخول', 'Last Login')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Lieu', 'الموقع', 'Location')}</th>
                <th className="py-2.5 px-4 text-end font-semibold">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d, idx) => (
                <tr key={d.id} className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}>
                  <td className="py-2.5 px-4 font-semibold text-[#0F2A4A]">
                    {d.device}
                    {d.isCurrent && <span className="ms-2 px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-bold">{t('Actuel', 'الحالي', 'Current')}</span>}
                  </td>
                  <td className="py-2.5 px-4 text-[#000000]">{d.browser}</td>
                  <td className="py-2.5 px-4 text-[#5A6B7A] tabular-nums whitespace-nowrap">{d.lastLogin}</td>
                  <td className="py-2.5 px-4 text-[#000000]">{d.location}</td>
                  <td className="py-2.5 px-4 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditDevice(d);
                          setDevDraft({ device: d.device, browser: d.browser, location: d.location });
                          setDeviceModalOpen(true);
                        }}
                        className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteDevTarget(d)}
                        disabled={d.isCurrent}
                        className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs font-semibold cursor-pointer disabled:opacity-40"
                      >
                        {t('Déconnecter', 'فصل', 'Disconnect')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrintMode('devices');
                          setPrintOpen(true);
                        }}
                        className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Login History Table */}
      <div className="mx-card overflow-hidden bg-white border border-[#E2EAF4]">
        <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[#0F2A4A]">{t('Historique des connexions', 'سجل تسجيل الدخول', 'Login History')}</h2>
          <button
            type="button"
            onClick={() => {
              setPrintMode('logs');
              setPrintOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> {t('Imprimer', 'طباعة', 'Print')}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                <th className="py-2.5 px-4 text-start font-semibold">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Heure', 'الوقت', 'Time')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Appareil / Utilisateur', 'الجهاز / المستخدم', 'Device / User')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Détails', 'التفاصيل', 'Details')}</th>
                <th className="py-2.5 px-4 text-center font-semibold">{t('Statut', 'الحالة', 'Status')}</th>
                <th className="py-2.5 px-4 text-end font-semibold">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {state.securityLogs.map((l, idx) => {
                const [datePart, timePart] = l.timestamp.split(' ');
                const status = l.status || 'Réussi';
                return (
                  <tr key={l.id} className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}>
                    <td className="py-2.5 px-4 tabular-nums whitespace-nowrap text-[#5A6B7A]">{datePart || l.timestamp}</td>
                    <td className="py-2.5 px-4 tabular-nums whitespace-nowrap text-[#5A6B7A]">{timePart || '—'}</td>
                    <td className="py-2.5 px-4 font-semibold text-[#0F2A4A]">
                      {l.device || l.user}
                      <div className="text-[11px] font-normal text-[#5A6B7A]">{l.action}</div>
                    </td>
                    <td className="py-2.5 px-4 text-[#000000]">{l.details}</td>
                    <td className="py-2.5 px-4 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${status === 'Réussi' ? 'bg-[#0F2A4A] text-white' : 'bg-[#FF7A00] text-white'}`}>
                        {status === 'Réussi' ? t('Réussi', 'ناجح', 'Success') : t('Échoué', 'فاشل', 'Failed')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditLogTarget(l);
                            setEditLogDetails(l.details);
                          }}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteLogTarget(l)}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPrintMode('logs');
                            setPrintOpen(true);
                          }}
                          className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Password Modal */}
      {pwOpen && (
        <ModalPortal onClose={() => setPwOpen(false)} ariaLabel="Changer mot de passe" overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={savePassword} onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">{t('Changer mot de passe', 'تغيير كلمة المرور', 'Change Password')}</h3>
              <ModalCloseButton onClick={() => setPwOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Nouveau mot de passe', 'كلمة المرور الجديدة', 'New Password')}</span>
              <input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Confirmer mot de passe', 'تأكيد كلمة المرور', 'Confirm Password')}</span>
              <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPwOpen(false)} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* PIN Modal */}
      {pinOpen && (
        <ModalPortal onClose={() => setPinOpen(false)} ariaLabel="Changer PIN" overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={savePin} onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">{t('Changer code PIN', 'تغيير رمز PIN', 'Change PIN')}</h3>
              <ModalCloseButton onClick={() => setPinOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Nouveau PIN (4 chiffres)', 'رمز PIN جديد (4 أرقام)', 'New PIN (4 digits)')}</span>
              <input maxLength={4} required value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))} className="mx-input w-full px-3 py-2 text-[18px] text-center tracking-widest tabular-nums" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPinOpen(false)} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Device Add/Edit Modal */}
      {deviceModalOpen && (
        <ModalPortal onClose={() => setDeviceModalOpen(false)} ariaLabel="Appareil" overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveDevice} onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">{editDevice ? t('Modifier appareil', 'تعديل الجهاز', 'Edit Device') : t('Ajouter appareil', 'إضافة جهاز', 'Add Device')}</h3>
              <ModalCloseButton onClick={() => setDeviceModalOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Appareil', 'الجهاز', 'Device')}</span>
              <input required value={devDraft.device} onChange={(e) => setDevDraft({ ...devDraft, device: e.target.value })} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Navigateur', 'المتصفح', 'Browser')}</span>
              <input value={devDraft.browser} onChange={(e) => setDevDraft({ ...devDraft, browser: e.target.value })} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Lieu', 'الموقع', 'Location')}</span>
              <input value={devDraft.location} onChange={(e) => setDevDraft({ ...devDraft, location: e.target.value })} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeviceModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Edit Security Log Modal */}
      {editLogTarget && (
        <ModalPortal onClose={() => setEditLogTarget(null)} ariaLabel="Modifier entrée" overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setState((prev) => ({
                ...prev,
                securityLogs: prev.securityLogs.map((l) => (l.id === editLogTarget.id ? { ...l, details: editLogDetails.trim() } : l)),
              }));
              setEditLogTarget(null);
              showToast(t('Entrée mise à jour', 'تم تحديث السجل', 'Log updated'), 'success');
            }}
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-white w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">{t('Modifier le journal', 'تعديل السجل', 'Edit Log')}</h3>
              <ModalCloseButton onClick={() => setEditLogTarget(null)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A]">{t('Détails', 'التفاصيل', 'Details')}</span>
              <textarea rows={3} value={editLogDetails} onChange={(e) => setEditLogDetails(e.target.value)} className="mx-input w-full px-3 py-2 text-[13px]" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditLogTarget(null)} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* PrintLayout */}
      <PrintLayout isOpen={printOpen} onClose={() => setPrintOpen(false)} title="Rapport de Sécurité" pageCountLabel={`${printMode === 'devices' ? 1 : logPages.length} page(s)`}>
        {printMode === 'devices' ? (
          <PrintLayoutSheet company={company} pageNumber={1} totalPages={1} headerLeft="APPAREILS CONNECTÉS" title="LISTE DES APPAREILS CONNECTÉS" showSignatures>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#0F2A4A] text-white">
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Appareil</th>
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Navigateur</th>
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Dernière connexion</th>
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Lieu</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((d, idx) => (
                  <tr key={d.id} style={{ backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(242,246,252,0.55)' }}>
                    <td className="py-1.5 px-2 border border-[#CBD5E1] font-bold">{d.device}</td>
                    <td className="py-1.5 px-2 border border-[#CBD5E1]">{d.browser}</td>
                    <td className="py-1.5 px-2 border border-[#CBD5E1] tabular-nums">{d.lastLogin}</td>
                    <td className="py-1.5 px-2 border border-[#CBD5E1]">{d.location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PrintLayoutSheet>
        ) : (
          logPages.map((pg, idx) => (
            <PrintLayoutSheet
              key={idx}
              company={company}
              pageNumber={idx + 1}
              totalPages={logPages.length}
              headerLeft="JOURNAL DE SÉCURITÉ"
              title={idx === 0 ? 'RAPPORT DE SÉCURITÉ & CONNEXIONS' : undefined}
              showSignatures={pg.showSignatures}
            >
              <table className="w-full border-collapse text-[10.5px]">
                <thead>
                  <tr className="bg-[#0F2A4A] text-white">
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Date / Heure</th>
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Appareil / Utilisateur</th>
                    <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Détails</th>
                    <th className="py-1.5 px-2 text-center border border-[#0F2A4A]">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((l, rIdx) => (
                    <tr key={l.id} style={{ backgroundColor: rIdx % 2 === 0 ? 'transparent' : 'rgba(242,246,252,0.55)' }}>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] tabular-nums whitespace-nowrap">{l.timestamp}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] font-bold">{l.device || l.user}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1]">{l.details}</td>
                      <td className="py-1.5 px-2 border border-[#CBD5E1] text-center font-bold">{l.status || 'Réussi'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </PrintLayoutSheet>
          ))
        )}
      </PrintLayout>

      <ConfirmActionModal
        open={logoutAllOpen}
        variant="danger"
        title={t('Déconnecter tous les appareils ?', 'فصل جميع الأجهزة؟', 'Disconnect all devices?')}
        message={t('Seule votre session actuelle restera active.', 'ستبقى جلستك الحالية فقط نشطة.', 'Only your current session will remain active.')}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Déconnecter', 'نعم، فصل الكل', 'Yes, Disconnect All')}
        onCancel={() => setLogoutAllOpen(false)}
        onConfirm={disconnectAll}
      />

      <ConfirmActionModal
        open={Boolean(deleteDevTarget)}
        variant="danger"
        title={t('Déconnecter cet appareil ?', 'فصل هذا الجهاز؟', 'Disconnect this device?')}
        message={deleteDevTarget?.device || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Déconnecter', 'نعم، فصل', 'Yes, Disconnect')}
        onCancel={() => setDeleteDevTarget(null)}
        onConfirm={() => deleteDevTarget && disconnectDevice(deleteDevTarget)}
      />

      <ConfirmActionModal
        open={Boolean(deleteLogTarget)}
        variant="danger"
        title={t('Supprimer cette entrée ?', 'حذف هذا السجل؟', 'Delete this log entry?')}
        message={deleteLogTarget?.details || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Supprimer', 'نعم، حذف', 'Yes, Delete')}
        onCancel={() => setDeleteLogTarget(null)}
        onConfirm={() => {
          if (deleteLogTarget) {
            setState((prev) => ({ ...prev, securityLogs: prev.securityLogs.filter((x) => x.id !== deleteLogTarget.id) }));
            setDeleteLogTarget(null);
            showToast(t('Entrée supprimée', 'تم حذف السجل', 'Log deleted'), 'info');
          }
        }}
      />
    </div>
  );
};

/* ---------------- 6. SETTINGS (OWNER ONLY) ---------------- */
export const SettingsPage: React.FC = () => {
  const { state, setState, setActivePage, focusTarget, clearFocusTarget, language, setLanguage, isOwner, taskPermissions, triggerBackup, addSecurityLog, showToast, resetDemoData, t } = useApp();
  const s = state.settings;
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const [settingsTab, setSettingsTab] = useState<'general' | 'roles' | 'company' | 'trash'>('general');
  const [trashCount, setTrashCount] = useState<number>(() => getTotalUnifiedTrashCount());
  const [newPins, setNewPins] = useState<Record<string, string>>({});

  useEffect(() => {
    const syncTrashCount = () => setTrashCount(getTotalUnifiedTrashCount());
    window.addEventListener(TRASH_UPDATED_EVENT, syncTrashCount);
    window.addEventListener(GLOBAL_TRASH_EVENT, syncTrashCount);
    window.addEventListener('storage', syncTrashCount);
    return () => {
      window.removeEventListener(TRASH_UPDATED_EVENT, syncTrashCount);
      window.removeEventListener(GLOBAL_TRASH_EVENT, syncTrashCount);
      window.removeEventListener('storage', syncTrashCount);
    };
  }, []);

  useEffect(() => {
    if (focusTarget?.page === 'settings' && focusTarget.query === 'trash') {
      setSettingsTab('trash');
      clearFocusTarget();
    }
  }, [focusTarget, clearFocusTarget]);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserAccount | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    role: UserRole;
    roleLabel: string;
    phone: string;
    email: string;
    password: string;
    pin: string;
    city: string;
    photo?: string;
    blocked: boolean;
    permissions: PermissionMatrix;
    salaryMode: 'Mensuel' | 'Journalier';
    baseRate: number;
    hasWorker: boolean;
  } | null>(null);
  const [editInitialJson, setEditInitialJson] = useState<string>('');
  const [confirmDiscardUser, setConfirmDiscardUser] = useState<boolean>(false);

  const isEditDraftDirty = Boolean(editDraft && editInitialJson && JSON.stringify(editDraft) !== editInitialJson);
  const requestCloseEditUser = () => {
    if (isEditDraftDirty) setConfirmDiscardUser(true);
    else {
      setEditingUser(null);
      setEditDraft(null);
      setEditInitialJson('');
    }
  };

  if (!isOwner) {
    return (
      <div className="mx-card p-8 text-center space-y-2 bg-white border border-[#E2EAF4]">
        <Lock className="w-8 h-8 text-[#FF7A00] mx-auto" />
        <h2 className="text-[18px] font-bold text-[#0F2A4A]">{t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only')}</h2>
        <p className="text-[13px] text-[#5A6B7A]">{t('Seul le Propriétaire peut modifier.', 'المالك فقط يمكنه التعديل.', 'Only the Owner can edit.')}</p>
      </div>
    );
  }

  const updateSetting = <K extends keyof typeof s>(key: K, val: (typeof s)[K]) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, [key]: val } }));
  };

  const notificationsEnabled = s.notifyStock || s.notifyDebts || s.notifyOrders || s.notifySystem;

  const toggleAllNotifications = (enabled: boolean) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        notifyStock: enabled,
        notifyDebts: enabled,
        notifyOrders: enabled,
        notifySystem: enabled,
      },
    }));
  };

  const toggleBlock = (u: UserAccount) => {
    if (u.role === 'owner') return;
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      users: prev.users.map((x) => (x.id === u.id ? { ...x, blocked: !x.blocked } : x)),
    }));
    addSecurityLog(u.blocked ? 'Compte débloqué' : 'Compte bloqué', u.name);
    showToast(u.blocked ? t(`${u.name} débloqué`, `تم إلغاء حظر ${u.name}`, `${u.name} unblocked`) : t(`${u.name} bloqué`, `تم حظر ${u.name}`, `${u.name} blocked`), 'info');
  };

  const resetPin = (u: UserAccount) => {
    const code = newPins[u.id];
    if (!code || !/^\d{4}$/.test(code)) {
      showToast(t('Entrez un code PIN de 4 chiffres', 'أدخل رمز PIN من 4 أرقام', 'Enter a 4-digit PIN code'), 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((x) => (x.id === u.id ? { ...x, pin: code } : x)),
    }));
    addSecurityLog('Réinitialisation PIN', `Nouveau PIN défini pour ${u.name}`);
    showToast(t(`Nouveau PIN enregistré pour ${u.name}`, `تم حفظ رمز PIN الجديد لـ ${u.name}`, `New PIN saved for ${u.name}`), 'success');
    setNewPins({ ...newPins, [u.id]: '' });
  };

  const openProfileEditor = (u: UserAccount) => {
    const linkedWorker =
      (u.workerId ? state.workers.find((w) => w.id === u.workerId) : undefined) ||
      state.workers.find((w) => w.name.toLowerCase() === u.name.toLowerCase());
    setEditingUser(u);
    const draft = {
      name: u.name,
      role: u.role,
      roleLabel: u.roleLabel,
      phone: u.phone,
      email: u.email || '',
      password: u.password || '',
      pin: u.pin,
      city: u.city,
      photo: u.photo,
      blocked: u.blocked,
      permissions: { ...u.permissions },
      salaryMode: linkedWorker?.salaryMode || 'Mensuel',
      baseRate: linkedWorker?.baseRate ?? 0,
      hasWorker: Boolean(linkedWorker),
    };
    setEditDraft(draft);
    setEditInitialJson(JSON.stringify(draft));
  };

  const handleDraftPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editDraft) return;
    const reader = new FileReader();
    reader.onload = () => setEditDraft((prev) => (prev ? { ...prev, photo: String(reader.result) } : prev));
    reader.readAsDataURL(file);
  };

  const saveUserProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editDraft) return;
    const cleanPin = editDraft.pin.replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      showToast(t('Entrez un code PIN de 4 chiffres', 'أدخل رمز PIN من 4 أرقام', 'Enter a 4-digit PIN code'), 'error');
      return;
    }
    if (!editDraft.name.trim()) {
      showToast(t('Le nom est requis', 'الاسم مطلوب', 'Name is required'), 'error');
      return;
    }
    const isTargetOwner = editingUser.role === 'owner';
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === editingUser.id
          ? {
              ...u,
              name: editDraft.name.trim(),
              role: isTargetOwner ? 'owner' : editDraft.role,
              roleLabel: isTargetOwner ? u.roleLabel : editDraft.roleLabel.trim() || u.roleLabel,
              phone: editDraft.phone.trim(),
              email: editDraft.email.trim(),
              password: editDraft.password,
              pin: cleanPin,
              city: editDraft.city.trim() || u.city,
              photo: editDraft.photo,
              blocked: isTargetOwner ? false : editDraft.blocked,
              permissions: getLegacyMatrixForRole(isTargetOwner ? 'owner' : editDraft.role, taskPermissions),
            }
          : u
      ),
      workers: prev.workers.map((w) => {
        const isMatch = editingUser.workerId ? w.id === editingUser.workerId : w.name.toLowerCase() === editingUser.name.toLowerCase();
        return isMatch
          ? {
              ...w,
              name: editDraft.name.trim(),
              phone: editDraft.phone.trim(),
              salaryMode: editDraft.salaryMode,
              baseRate: Math.max(0, Number(editDraft.baseRate) || 0),
            }
          : w;
      }),
    }));
    addSecurityLog('Profil modifié', editDraft.name.trim());
    showToast(t(`Profil de ${editDraft.name.trim()} enregistré`, `تم حفظ ملف ${editDraft.name.trim()}`, `${editDraft.name.trim()}'s profile saved`), 'success');
    setEditingUser(null);
    setEditDraft(null);
  };

  const saveAllSettings = () => {
    addSecurityLog('Paramètres sauvegardés', `Société : ${s.name} · TVA ${s.tvaEnabled ? `${s.tvaRate}%` : 'OFF'}`);
    showToast(t('Paramètres enregistrés', 'تم حفظ الإعدادات', 'Settings saved'), 'success');
  };

  const roleOptions: { value: UserRole; label: string }[] = [
    { value: 'secretary', label: 'Secrétaire' },
    { value: 'commercial', label: 'Commercial' },
    { value: 'driver', label: 'Chauffeur / Livreur' },
    { value: 'warehouse', label: 'Magasinier' },
    { value: 'worker', label: 'Gardien / Ouvrier' },
  ];

  const defaultCreditLimit = s.defaultCreditLimit ?? 5000;
  const defaultPaymentTermDays = s.defaultPaymentTermDays ?? 30;
  const defaultProductMarginPct = s.defaultProductMarginPct ?? 20;

  const summaryRows: { k: string; v: string }[] = [
    { k: t('Société', 'الشركة', 'Company'), v: s.name },
    { k: t('Langue', 'اللغة', 'Language'), v: language === 'ar' ? 'AR — العربية' : 'FR — Français' },
    { k: t('Devise', 'العملة', 'Currency'), v: s.currency || 'DH' },
    { k: t('TVA', 'الضريبة', 'VAT'), v: `${s.tvaRate}% (${s.tvaEnabled ? t('Activée', 'مفعلة', 'ON') : t('Désactivée', 'معطلة', 'OFF')})` },
    { k: t('Seuil stock faible', 'حد المخزون المنخفض', 'Low stock threshold'), v: `${s.stockLowThreshold}` },
    { k: t('Livraison gratuite dès', 'توصيل مجاني ابتداءً من', 'Free delivery from'), v: `${s.freeDeliveryThreshold} DH` },
    { k: t('Plafond crédit défaut', 'سقف الائتمان الافتراضي', 'Default credit limit'), v: `${defaultCreditLimit} DH` },
    { k: t('Délai paiement défaut', 'أجل الأداء الافتراضي', 'Default payment term'), v: `${defaultPaymentTermDays} ${t('jours', 'يوم', 'days')}` },
    { k: t('Marge défaut produits', 'هامش الربح الافتراضي', 'Default product margin'), v: `${defaultProductMarginPct}%` },
    { k: t('Thème', 'المظهر', 'Theme'), v: s.darkMode ? t('Mode Sombre', 'الوضع الليلي', 'Dark Mode') : t('Mode Clair', 'الوضع النهاري', 'Light Mode') },
    { k: t('Notifications', 'الإشعارات', 'Notifications'), v: notificationsEnabled ? t('Oui', 'نعم', 'Yes') : t('Non', 'لا', 'No') },
    { k: t('Alertes Stock', 'تنبيهات المخزون', 'Stock Alerts'), v: s.notifyStock ? t('Oui', 'نعم', 'Yes') : t('Non', 'لا', 'No') },
    { k: t('Alertes Dettes', 'تنبيهات الديون', 'Debt Alerts'), v: s.notifyDebts ? t('Oui', 'نعم', 'Yes') : t('Non', 'لا', 'No') },
    { k: t('Alertes Commandes', 'تنبيهات الطلبات', 'Order Alerts'), v: s.notifyOrders ? t('Oui', 'نعم', 'Yes') : t('Non', 'لا', 'No') },
  ];

  return (
    <div className="space-y-4 text-[13px] leading-[1.5] text-[#000000]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] leading-tight">
            {t('Paramètres', 'الإعدادات', 'Settings')}
          </h1>
          <p className="text-[13px] text-[#5A6B7A] mt-0.5">
            {t('Langue, devise, TVA, seuils, thème, notifications, rôles et zones', 'اللغة، العملة، الضريبة، الحدود، المظهر، الإشعارات، الأدوار والمناطق', 'Language, currency, VAT, thresholds, theme, notifications, roles and zones')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="h-9 px-4 rounded-[8px] border border-[#0F2A4A] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>{t('Imprimer', 'طباعة', 'Print')}</span>
          </button>
          <button
            type="button"
            onClick={saveAllSettings}
            className="h-9 px-4 rounded-[8px] border border-[#FF7A00] bg-[#FF7A00] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{t('Enregistrer', 'حفظ', 'Save')}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'general' as const, label: 'Général', ar: 'عام' },
          { id: 'roles' as const, label: 'Rôles & Permissions', ar: 'الأدوار والصلاحيات' },
          { id: 'company' as const, label: 'Zones & Données', ar: 'المناطق والبيانات' },
          { id: 'trash' as const, label: 'Corbeille', ar: 'Corbeille · المحذوفات' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSettingsTab(tab.id)}
            className={`h-9 px-4 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              settingsTab === tab.id
                ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                : 'bg-white border-[#E2EAF4] text-[#0F2A4A] hover:bg-[#F2F6FC]'
            }`}
          >
            {tab.id === 'trash' && <Trash2 className="w-3.5 h-3.5 shrink-0" />}
            <span>{t(tab.label, tab.ar, tab.label)}</span>
            {tab.id === 'trash' && trashCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums leading-none ${
                  settingsTab === tab.id ? 'bg-white text-[#FF7A00]' : 'bg-red-100 text-red-600'
                }`}
              >
                {trashCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* General Settings Tab */}
      {settingsTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 flex flex-col gap-3">
            <h2 className="text-[18px] font-bold text-[#0F2A4A] pb-2 border-b border-[#E2EAF4]">
              {t('Configuration générale', 'الإعدادات العامة', 'General Configuration')}
            </h2>

            {/* Langue FR / AR (no duplicate dropdown) */}
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#0F2A4A]" /> {t('Langue', 'اللغة', 'Language')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { code: 'fr' as const, label: 'FR — Français' },
                  { code: 'ar' as const, label: 'AR — العربية' },
                ].map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`h-8 px-3 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
                      language === opt.code
                        ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                        : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Devise & TVA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">{t('Devise', 'العملة', 'Currency')}</span>
                <input
                  readOnly
                  value={s.currency || 'DH'}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-[#F2F6FC] text-[13px] text-[#0F2A4A] font-bold"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">{t('TVA (%)', 'الضريبة (%)', 'VAT (%)')}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={s.tvaRate}
                  onChange={(e) => updateSetting('tvaRate', Math.max(0, Math.min(100, Number(e.target.value))))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] text-end tabular-nums focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
            </div>

            {/* Activer TVA */}
            <div className="space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] block">
                {t(`Activer TVA (${s.tvaRate}%)`, `تفعيل الضريبة (${s.tvaRate}%)`, `Enable VAT (${s.tvaRate}%)`)}
              </span>
              <YesNoToggle
                value={s.tvaEnabled}
                onChange={(v) => updateSetting('tvaEnabled', v)}
                yesLabel={t('Oui', 'نعم', 'Yes')}
                noLabel={t('Non', 'لا', 'No')}
              />
            </div>

            {/* New Commercial Default Fields */}
            <div className="pt-3 border-t border-[#E2EAF4] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">
                  {t('Seuil stock faible', 'حد المخزون المنخفض', 'Low stock threshold')}
                </span>
                <input
                  type="number"
                  min={0}
                  value={s.stockLowThreshold}
                  onChange={(e) => updateSetting('stockLowThreshold', Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] text-end tabular-nums focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">
                  {t('Livraison gratuite dès (DH)', 'توصيل مجاني ابتداءً من (درهم)', 'Free delivery from (DH)')}
                </span>
                <input
                  type="number"
                  min={0}
                  value={s.freeDeliveryThreshold}
                  onChange={(e) => updateSetting('freeDeliveryThreshold', Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] text-end tabular-nums focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">
                  {t('Plafond crédit client par défaut (DH)', 'سقف الائتمان الافتراضي (درهم)', 'Default credit limit (DH)')}
                </span>
                <input
                  type="number"
                  min={0}
                  value={defaultCreditLimit}
                  onChange={(e) => updateSetting('defaultCreditLimit', Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] text-end tabular-nums focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">
                  {t('Délai de paiement par défaut (jours)', 'أجل الأداء الافتراضي (أيام)', 'Default payment term (days)')}
                </span>
                <input
                  type="number"
                  min={0}
                  value={defaultPaymentTermDays}
                  onChange={(e) => updateSetting('defaultPaymentTermDays', Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] text-end tabular-nums focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2">
                <span className="text-[13px] font-medium text-[#475569] block">
                  {t('Marge par défaut sur les produits (%)', 'هامش الربح الافتراضي على المنتجات (%)', 'Default product margin (%)')}
                </span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={defaultProductMarginPct}
                  onChange={(e) => updateSetting('defaultProductMarginPct', Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] text-end tabular-nums focus:outline-none focus:border-[#0F2A4A]"
                />
              </label>
            </div>

            {/* Theme + Notifications */}
            <div className="pt-3 border-t border-[#E2EAF4] space-y-3">
              <div className="space-y-1.5">
                <span className="text-[13px] font-medium text-[#475569] block">{t('Thème', 'المظهر', 'Theme')}</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSetting('darkMode', false)}
                    className={`h-8 px-3 rounded-[8px] border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      !s.darkMode
                        ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                        : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('Mode Clair', 'الوضع النهاري', 'Light Mode')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSetting('darkMode', true)}
                    className={`h-8 px-3 rounded-[8px] border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      s.darkMode
                        ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                        : 'bg-[#F2F6FC] text-[#475569] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('Mode Sombre', 'الوضع الليلي', 'Dark Mode')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-[13px] font-medium text-[#475569] block">{t('Notifications', 'الإشعارات', 'Notifications')}</span>
                  <YesNoToggle
                    value={notificationsEnabled}
                    onChange={(v) => toggleAllNotifications(v)}
                    yesLabel={t('Oui', 'نعم', 'Yes')}
                    noLabel={t('Non', 'لا', 'No')}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-[13px] font-medium text-[#475569] block">{t('Alertes Stock', 'تنبيهات المخزون', 'Stock Alerts')}</span>
                  <YesNoToggle
                    value={s.notifyStock}
                    onChange={(v) => updateSetting('notifyStock', v)}
                    yesLabel={t('Oui', 'نعم', 'Yes')}
                    noLabel={t('Non', 'لا', 'No')}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-[13px] font-medium text-[#475569] block">{t('Alertes Dettes', 'تنبيهات الديون', 'Debt Alerts')}</span>
                  <YesNoToggle
                    value={s.notifyDebts}
                    onChange={(v) => updateSetting('notifyDebts', v)}
                    yesLabel={t('Oui', 'نعم', 'Yes')}
                    noLabel={t('Non', 'لا', 'No')}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-[13px] font-medium text-[#475569] block">{t('Alertes Commandes', 'تنبيهات الطلبات', 'Order Alerts')}</span>
                  <YesNoToggle
                    value={s.notifyOrders}
                    onChange={(v) => updateSetting('notifyOrders', v)}
                    yesLabel={t('Oui', 'نعم', 'Yes')}
                    noLabel={t('Non', 'لا', 'No')}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Card: Auto-Updating Summary Table */}
          <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h2 className="text-[18px] font-bold text-[#0F2A4A]">
                {t('Résumé des paramètres', 'ملخص الإعدادات', 'Settings Summary')}
              </h2>
              <button
                type="button"
                onClick={() => setActivePage('company')}
                className="h-8 px-3 rounded-[8px] border border-[#0F2A4A] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[12px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                {t('Mon Entreprise →', 'شركتي ←', 'My Company →')}
              </button>
            </div>
            <div className="overflow-x-auto rounded-[8px] border border-[#E2EAF4] flex-1">
              <table className="w-full text-start border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#0F2A4A]">
                    <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white">{t('Paramètre', 'الإعداد', 'Setting')}</th>
                    <th className="py-2.5 px-4 text-end text-[12px] font-bold text-white">{t('Valeur', 'القيمة', 'Value')}</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map((row, idx) => (
                    <tr key={row.k} className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}>
                      <td className="py-2.5 px-4 font-semibold text-[#0F2A4A]">{row.k}</td>
                      <td className="py-2.5 px-4 text-end tabular-nums font-medium text-[#000000]">{row.v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Roles & Permissions Tab */}
      {settingsTab === 'roles' && (
        <RolesPermissionsSection />
      )}

      {/* Company & Data Transfer Tab */}
      {settingsTab === 'company' && (
        <div className="space-y-4">
          <DataTransferPanel />
          <DeliveryPricingSection />
        </div>
      )}

      {/* Trash / Corbeille Tab */}
      {settingsTab === 'trash' && (
        <ProductTrashSection />
      )}

      {/* User Editor Modal */}
      {editingUser && editDraft && (
        <ModalPortal onClose={requestCloseEditUser} ariaLabel={editingUser.name} overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <form onSubmit={saveUserProfile} onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-lg max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-[13px] shadow-2xl">
            <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white border-b border-[#E2EAF4] flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-bold text-[#0F2A4A] truncate">{editingUser.name}</h3>
              <ModalCloseButton onClick={requestCloseEditUser} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-[#0F2A4A] text-white text-lg font-bold flex items-center justify-center overflow-hidden shrink-0">
                  {editDraft.photo ? (
                    <img src={editDraft.photo} alt={editDraft.name} className="w-full h-full object-cover" />
                  ) : (
                    editDraft.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
                  )}
                </div>
                <label className="px-3 py-1.5 rounded-lg border border-[#D6E2F0] bg-white text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> {t('Photo', 'صورة', 'Photo')}
                  <input type="file" accept="image/*" onChange={handleDraftPhoto} className="hidden" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1"><span className="font-semibold text-[#0F2A4A]">{t('Nom', 'الاسم', 'Name')}</span><input required value={editDraft.name} onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} className="mx-input w-full px-3 py-2" /></label>
                <label className="space-y-1"><span className="font-semibold text-[#0F2A4A]">{t('Téléphone', 'الهاتف', 'Phone')}</span><input value={editDraft.phone} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} className="mx-input w-full px-3 py-2" /></label>
                <label className="space-y-1"><span className="font-semibold text-[#0F2A4A]">{t('Email', 'البريد', 'Email')}</span><input type="email" value={editDraft.email} onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })} className="mx-input w-full px-3 py-2" /></label>
                <label className="space-y-1"><span className="font-semibold text-[#0F2A4A]">{t('Mot de passe', 'كلمة المرور', 'Password')}</span><input type="password" value={editDraft.password} onChange={(e) => setEditDraft({ ...editDraft, password: e.target.value })} className="mx-input w-full px-3 py-2" /></label>
                <label className="space-y-1"><span className="font-semibold text-[#0F2A4A]">PIN (4)</span><input maxLength={4} value={editDraft.pin} onChange={(e) => setEditDraft({ ...editDraft, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })} className="mx-input w-full px-3 py-2 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-semibold text-[#0F2A4A]">{t('Ville', 'المدينة', 'City')}</span><input value={editDraft.city} onChange={(e) => setEditDraft({ ...editDraft, city: e.target.value })} className="mx-input w-full px-3 py-2" /></label>
                {editingUser.role !== 'owner' && (
                  <label className="space-y-1">
                    <span className="font-semibold text-[#0F2A4A]">{t('Rôle', 'الدور', 'Role')}</span>
                    <select
                      value={editDraft.role}
                      onChange={(e) => {
                        const r = e.target.value as UserRole;
                        const found = roleOptions.find((o) => o.value === r);
                        setEditDraft({ ...editDraft, role: r, roleLabel: found?.label || editDraft.roleLabel });
                      }}
                      className="mx-input w-full px-3 py-2"
                    >
                      {roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                )}
              </div>
            </div>
            <div className="shrink-0 flex justify-end gap-2 px-5 py-3 bg-white border-t border-[#E2EAF4]">
              <button type="button" onClick={requestCloseEditUser} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      <DiscardConfirmDialog
        open={confirmDiscardUser}
        onCancel={() => setConfirmDiscardUser(false)}
        onConfirm={() => {
          setConfirmDiscardUser(false);
          setEditingUser(null);
          setEditDraft(null);
          setEditInitialJson('');
        }}
      />

      <ConfirmActionModal
        open={Boolean(deleteUserTarget)}
        variant="danger"
        title={t('Supprimer cet utilisateur ?', 'حذف هذا المستخدم؟', 'Delete this user?')}
        message={deleteUserTarget?.name || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Supprimer', 'نعم، حذف', 'Yes, Delete')}
        onCancel={() => setDeleteUserTarget(null)}
        onConfirm={() => {
          if (deleteUserTarget) {
            setState((prev) => ({ ...prev, users: prev.users.filter((x) => x.id !== deleteUserTarget.id) }));
            setDeleteUserTarget(null);
            showToast(t('Utilisateur supprimé', 'تم حذف المستخدم', 'User deleted'), 'info');
          }
        }}
      />

      <PrintLayout isOpen={printOpen} onClose={() => setPrintOpen(false)} title="Paramètres Système" pageCountLabel="Page 1 / 1">
        <PrintLayoutSheet company={company} pageNumber={1} totalPages={1} headerLeft="PARAMÈTRES SYSTÈME" title="RÉCAPITULATIF DES PARAMÈTRES" showSignatures>
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-1.5 px-3 text-start border border-[#0F2A4A] text-white">Paramètre</th>
                <th className="py-1.5 px-3 text-end border border-[#0F2A4A] text-white">Valeur</th>
              </tr>
            </thead>
            <tbody>
              {summaryRows.map((row, idx) => (
                <tr key={row.k} style={{ backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(242,246,252,0.55)' }}>
                  <td className="py-1.5 px-3 border border-[#CBD5E1] font-bold">{row.k}</td>
                  <td className="py-1.5 px-3 border border-[#CBD5E1] text-end tabular-nums">{row.v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </PrintLayoutSheet>
      </PrintLayout>
    </div>
  );
};

/* ---------------- 7. COMPANY ADVICE ---------------- */
export const AdvicePage: React.FC = () => {
  const { state, setState, currentUser, isOwner, showToast, t } = useApp();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdviceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdviceItem | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSingle, setPrintSingle] = useState<AdviceItem | null>(null);
  const [selectedAdviceIds, setSelectedAdviceIds] = useState<string[]>([]);
  const [draft, setDraft] = useState<{ title: string; text: string; kind: 'do' | 'avoid'; date: string }>({
    title: '',
    text: '',
    kind: 'do',
    date: todayDate(),
  });

  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const items = state.adviceItems && state.adviceItems.length > 0 ? state.adviceItems : DEFAULT_ADVICE_ITEMS;

  const ensureList = (prev: AppState): AdviceItem[] =>
    prev.adviceItems && prev.adviceItems.length > 0 ? prev.adviceItems : DEFAULT_ADVICE_ITEMS;

  const toggleAdviceSelection = (id: string) =>
    setSelectedAdviceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedAdviceObjs = items.filter((it) => selectedAdviceIds.includes(it.id));

  const handleBulkDeleteAdvice = () => {
    if (!isOwner || selectedAdviceObjs.length === 0) return;
    const ids = new Set(selectedAdviceIds);
    moveItemsToGlobalTrash(
      selectedAdviceObjs.map((it) => ({
        id: it.id,
        nom: it.title,
        type: 'Conseil',
        page: 'Conseils',
        data: it,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      adviceItems: ensureList(prev).filter((it) => !ids.has(it.id)),
    }));
    setSelectedAdviceIds([]);
    showToast(
      t(
        `✅ ${selectedAdviceObjs.length} conseil(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedAdviceObjs.length} نصيحة و مشاو لـ Corbeille`,
        `✅ ${selectedAdviceObjs.length} advice item(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportAdvice = () => {
    if (selectedAdviceObjs.length === 0) return;
    exportRowsToCsv(
      'conseils-belhaj-sud',
      ['ID', 'Type', 'Titre', 'Texte', 'Date'],
      selectedAdviceObjs.map((it) => [it.id, it.kind === 'do' ? 'À faire' : 'À éviter', it.title, it.text, it.date])
    );
    showToast(`📤 ${selectedAdviceObjs.length} conseil(s) exporté(s)`, 'success');
  };

  const openAdd = () => {
    setEditing(null);
    setDraft({ title: '', text: '', kind: 'do', date: todayDate() });
    setFormOpen(true);
  };

  const openEdit = (item: AdviceItem) => {
    setEditing(item);
    setDraft({ title: item.title, text: item.text, kind: item.kind, date: item.date });
    setFormOpen(true);
  };

  const saveAdvice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() || !draft.text.trim()) return;
    setState((prev) => {
      const list = ensureList(prev);
      if (editing) {
        return {
          ...prev,
          adviceItems: list.map((x) =>
            x.id === editing.id
              ? { ...x, title: draft.title.trim(), text: draft.text.trim(), kind: draft.kind, date: draft.date }
              : x
          ),
        };
      }
      return {
        ...prev,
        adviceItems: [
          {
            id: `adv-${Date.now()}`,
            title: draft.title.trim(),
            text: draft.text.trim(),
            kind: draft.kind,
            date: draft.date,
          },
          ...list,
        ],
      };
    });
    setFormOpen(false);
    setEditing(null);
    showToast(editing ? t('Conseil modifié', 'تم تعديل النصيحة', 'Advice updated') : t('Conseil ajouté', 'تمت إضافة النصيحة', 'Advice added'), 'success');
  };

  const deleteAdvice = (id: string) => {
    setState((prev) => ({
      ...prev,
      adviceItems: ensureList(prev).filter((x) => x.id !== id),
    }));
    setDeleteTarget(null);
    showToast(t('Conseil supprimé', 'تم حذف النصيحة', 'Advice deleted'), 'info');
  };

  const printableRows = printSingle ? [printSingle] : items;
  const printPages = paginatePrintRows(printableRows, {
    firstPageBudget: 540,
    contPageBudget: 620,
    signaturesHeight: 72,
    estimateRowHeight: () => 40,
  });

  return (
    <div className="space-y-5 text-[13px] leading-[1.5] text-[#000000]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-[#FF7A00] shrink-0" />
            <span>{t('Conseils Société', 'نصائح الشركة', 'Company Advice')}</span>
          </h1>
          <p className="text-[13px] text-[#5A6B7A]">
            {t('Bonnes pratiques pour garder STE BELHAJ SUD 100% professionnelle', 'أفضل الممارسات للحفاظ على احترافية STE BELHAJ SUD', 'Best practices to keep STE BELHAJ SUD 100% professional')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPrintSingle(null);
              setPrintOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('Imprimer', 'طباعة', 'Print')}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="mx-btn-primary px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Ajouter conseil', 'إضافة نصيحة', 'Add Advice')}</span>
          </button>
        </div>
      </div>

      {/* Advice Table */}
      <div className="mx-card overflow-hidden bg-white border border-[#E2EAF4]">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                {selectedAdviceIds.length > 0 && (
                  <th className="py-2.5 px-2 w-10 text-center">
                    <SelectCheckbox
                      checked={items.length > 0 && items.every((it) => selectedAdviceIds.includes(it.id))}
                      onToggle={() => {
                        const allSel = items.length > 0 && items.every((it) => selectedAdviceIds.includes(it.id));
                        setSelectedAdviceIds(allSel ? [] : items.map((it) => it.id));
                      }}
                      label="Tout sélectionner"
                    />
                  </th>
                )}
                <th className="py-2.5 px-4 text-start font-semibold">{t('Type', 'النوع', 'Type')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Titre', 'العنوان', 'Title')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Texte', 'النص', 'Text')}</th>
                <th className="py-2.5 px-4 text-start font-semibold whitespace-nowrap">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2.5 px-4 text-end font-semibold whitespace-nowrap">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr
                  key={item.id}
                  {...getSelectionGestureProps({
                    onToggle: () => toggleAdviceSelection(item.id),
                    hasSelection: selectedAdviceIds.length > 0,
                  })}
                  className={`border-b border-[#E2EAF4] last:border-0 ${selectedAdviceIds.includes(item.id) ? 'bg-[#FFF4E8]/80' : idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}
                >
                  {selectedAdviceIds.length > 0 && (
                    <td className="py-2.5 px-2 text-center">
                      <SelectCheckbox
                        checked={selectedAdviceIds.includes(item.id)}
                        onToggle={() => toggleAdviceSelection(item.id)}
                        label={`Sélectionner ${item.title}`}
                      />
                    </td>
                  )}
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                        item.kind === 'do' ? 'bg-[#0F2A4A] text-white' : 'bg-[#FF7A00] text-white'
                      }`}
                    >
                      {item.kind === 'do' ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                      {item.kind === 'do' ? t('À faire', 'ينصح به', 'DO') : t('À éviter', 'يجب تجنبه', 'AVOID')}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-bold text-[#0F2A4A] whitespace-nowrap">{item.title}</td>
                  <td className="py-2.5 px-4 text-[#000000]">{item.text}</td>
                  <td className="py-2.5 px-4 text-[#5A6B7A] tabular-nums whitespace-nowrap">{item.date}</td>
                  <td className="py-2.5 px-4 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => openEdit(item)} className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs cursor-pointer">
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(item)} className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs cursor-pointer">
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrintSingle(item);
                          setPrintOpen(true);
                        }}
                        className="px-2 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Advice Modal */}
      {formOpen && (
        <ModalPortal onClose={() => setFormOpen(false)} ariaLabel="Conseil" overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveAdvice} onClick={(e) => e.stopPropagation()} className="mx-card bg-white w-full max-w-lg p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">{editing ? t('Modifier le conseil', 'تعديل النصيحة', 'Edit Advice') : t('Ajouter un conseil', 'إضافة نصيحة', 'Add Advice')}</h3>
              <ModalCloseButton onClick={() => setFormOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-[#0F2A4A]">{t('Type', 'النوع', 'Type')}</span>
                  <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as 'do' | 'avoid' })} className="mx-input w-full px-3 py-2 text-[13px]">
                    <option value="do">{t('À faire', 'ينصح به', 'DO')}</option>
                    <option value="avoid">{t('À éviter', 'يجب تجنبه', 'AVOID')}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#0F2A4A]">{t('Date', 'التاريخ', 'Date')}</span>
                  <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="mx-input w-full px-3 py-2 text-[13px] tabular-nums" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A]">{t('Titre', 'العنوان', 'Title')}</span>
                <input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="mx-input w-full px-3 py-2 text-[13px]" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A]">{t('Texte', 'النص', 'Text')}</span>
                <textarea required rows={3} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} className="mx-input w-full px-3 py-2 text-[13px]" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white text-[#0F2A4A] font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">{t('Enregistrer', 'حفظ', 'Save')}</button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* PrintLayout */}
      <PrintLayout isOpen={printOpen} onClose={() => { setPrintOpen(false); setPrintSingle(null); }} title="Conseils Société" pageCountLabel={`${printPages.length} page(s)`}>
        {printPages.map((pg, idx) => (
          <PrintLayoutSheet
            key={idx}
            company={company}
            pageNumber={idx + 1}
            totalPages={printPages.length}
            headerLeft="CONSEILS SOCIÉTÉ"
            title={idx === 0 ? 'CONSEILS & BONNES PRATIQUES' : undefined}
            showSignatures={pg.showSignatures}
          >
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#0F2A4A] text-white">
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Type</th>
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Titre</th>
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Texte</th>
                  <th className="py-1.5 px-2 text-start border border-[#0F2A4A]">Date</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((item, rIdx) => (
                  <tr key={item.id} style={{ backgroundColor: rIdx % 2 === 0 ? 'transparent' : 'rgba(242,246,252,0.55)' }}>
                    <td className="py-1.5 px-2 border border-[#CBD5E1] font-bold whitespace-nowrap">{item.kind === 'do' ? 'À faire' : 'À éviter'}</td>
                    <td className="py-1.5 px-2 border border-[#CBD5E1] font-bold text-[#0F2A4A]">{item.title}</td>
                    <td className="py-1.5 px-2 border border-[#CBD5E1]">{item.text}</td>
                    <td className="py-1.5 px-2 border border-[#CBD5E1] tabular-nums whitespace-nowrap">{item.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PrintLayoutSheet>
        ))}
      </PrintLayout>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title={t('Supprimer ce conseil ?', 'حذف هذه النصيحة؟', 'Delete this advice?')}
        message={deleteTarget?.title || ''}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Supprimer', 'نعم، حذف', 'Yes, Delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteAdvice(deleteTarget.id)}
      />

      <GlobalSelectionBar
        items={selectedAdviceObjs.map((it) => ({ id: it.id, nom: it.title }))}
        pageLabel="Conseils"
        typeLabel="Conseil"
        canDelete={isOwner}
        onDeleteConfirm={handleBulkDeleteAdvice}
        onExport={handleBulkExportAdvice}
        onClear={() => setSelectedAdviceIds([])}
      />
    </div>
  );
};
