import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  MessageCircle,
  Plus,
  Trash2,
  Check,
  Cloud,
  Mail,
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
  X,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../store';
import { AppState, NotificationItem, PageId, PermissionMatrix, UserAccount, UserRole } from '../types';
import { nowTimestamp, todayDate } from '../components/Brand';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { LANGUAGE_OPTIONS, getRoleLabel, translateTerm } from '../i18n';
import { RolesPermissionsSection } from '../components/RolesPermissionsSection';
import { DataTransferPanel } from '../components/DataTransferPanel';
import { getAssignedTasksForRole, getLegacyMatrixForRole } from '../utils/permissions';

const normalizeSearch = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const findMatchingProduct = (state: AppState, text: string) => {
  const norm = normalizeSearch(text);
  // 1) Match by viscosity grade + optional size (e.g. "15W-40 (4L)", "10W-40 (5L)")
  const gradeMatch = text.match(/\b(\d{1,2}W-?\d{2}|SAE\s?\d{2})\b/i);
  const sizeMatch = text.match(/\((\s*[\d.]+\s*(?:L|KG|GM|ML)\s*)\)|\b(\d+(?:\.\d+)?\s*(?:L|KG|GM|ML))\b/i);
  const gradeNorm = gradeMatch ? normalizeSearch(gradeMatch[1]).replace(/\s+/g, '') : '';
  const sizeRaw = sizeMatch ? sizeMatch[1] || sizeMatch[2] || '' : '';
  const sizeNorm = normalizeSearch(sizeRaw).replace(/\s+/g, '');

  if (gradeNorm) {
    const exactBoth = state.products.find((p) => {
      const pName = normalizeSearch(`${p.name} ${p.viscosityGrades || ''} ${p.sku}`).replace(/\s+/g, '');
      const pSize = normalizeSearch(p.size).replace(/\s+/g, '');
      return pName.includes(gradeNorm) && (!sizeNorm || pSize === sizeNorm || pName.includes(sizeNorm));
    });
    if (exactBoth) return exactBoth;

    const gradeOnly = state.products.find((p) => {
      const pName = normalizeSearch(`${p.name} ${p.viscosityGrades || ''} ${p.sku}`).replace(/\s+/g, '');
      return pName.includes(gradeNorm);
    });
    if (gradeOnly) return gradeOnly;
  }

  // 2) Match by product id, SKU, or product name
  return (
    state.products.find(
      (p) =>
        (p.id && norm.includes(normalizeSearch(p.id))) ||
        (p.sku && p.sku.length >= 4 && norm.includes(normalizeSearch(p.sku))) ||
        (p.name && norm.includes(normalizeSearch(p.name)))
    ) || null
  );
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

  // Respect explicit deep-link target when provided
  if (n.targetPage && canAccessPage(n.targetPage)) {
    return { page: n.targetPage, id: n.targetId, query: n.targetQuery };
  }

  switch (n.category) {
    case 'Stock': {
      const page = pickFirstAllowed(['stock', 'products', 'dashboard']);
      if (!page) return null;
      const product = findMatchingProduct(state, text);
      return { page, id: product?.id, query: n.targetQuery || product?.name || n.title };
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
      return { page, id: order?.id, query: order?.clientName };
    }
    case 'Dette': {
      const page = pickFirstAllowed(['clients', 'debts', 'dashboard']);
      if (!page) return null;
      const client =
        state.clients.find((c) => norm.includes(normalizeSearch(c.id))) ||
        state.clients.find((c) => c.name && norm.includes(normalizeSearch(c.name))) ||
        null;
      return { page, id: client?.id, query: client?.name };
    }
    case 'Objectif': {
      const page = pickFirstAllowed(['targets', 'dashboard']);
      if (!page) return null;
      const target =
        state.targets.find((tg) => tg.commercialName && norm.includes(normalizeSearch(tg.commercialName))) || null;
      return { page, id: target?.id, query: target?.commercialName };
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
      return { page, id: delivery?.id, query: delivery?.clientName };
    }
    case 'Employé': {
      const page = pickFirstAllowed(['workers', 'dashboard']);
      if (!page) return null;
      const worker =
        state.workers.find((w) => w.name && norm.includes(normalizeSearch(w.name))) || null;
      return { page, id: worker?.id, query: worker?.name };
    }
    case 'Fournisseur': {
      const page = pickFirstAllowed(['suppliers', 'dashboard']);
      if (!page) return null;
      const supplier =
        state.suppliers.find((s) => s.name && norm.includes(normalizeSearch(s.name))) || null;
      return { page, id: supplier?.id, query: supplier?.name };
    }
    case 'Retour': {
      const page = pickFirstAllowed(['returns', 'orders', 'dashboard']);
      return page ? { page } : null;
    }
    case 'Système': {
      if (norm.includes('caisse') || norm.includes('cloture') || norm.includes('ecart')) {
        const page = pickFirstAllowed(['caisse', 'dashboard', 'settings']);
        return page ? { page } : null;
      }
      if (norm.includes('sauvegarde') || norm.includes('backup')) {
        const page = pickFirstAllowed(['backup', 'settings', 'dashboard']);
        return page ? { page } : null;
      }
      if (norm.includes('securite') || norm.includes('connexion') || norm.includes('pin')) {
        const page = pickFirstAllowed(['security', 'settings', 'dashboard']);
        return page ? { page } : null;
      }
      const page = pickFirstAllowed(['settings', 'dashboard']);
      return page ? { page } : null;
    }
    default: {
      const page = pickFirstAllowed(['dashboard']);
      return page ? { page } : null;
    }
  }
};

/* ---------------- 21. NOTIFICATIONS ---------------- */
export const NotificationsPage: React.FC = () => {
  const { state, setState, currentUser, canAccessPage, setActivePage, setFocusTarget, showToast, t, language } = useApp();
  const [cat, setCat] = useState('ALL');

  const roleNotes = state.notifications.filter(
    (n) => !currentUser || currentUser.role === 'owner' || n.roles.includes(currentUser.role)
  );
  const filtered = roleNotes.filter((n) => cat === 'ALL' || n.category === cat);

  const markRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const handleOpenNotification = (n: NotificationItem) => {
    if (!n.read) {
      markRead(n.id);
    }
    const target = resolveNotificationTarget(n, state, canAccessPage);
    if (!target) {
      showToast(
        t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'),
        'error'
      );
      return;
    }
    setFocusTarget({ page: target.page, id: target.id, query: target.query });
    setActivePage(target.page);
  };

  const categories = ['ALL', 'Stock', 'Commande', 'Dette', 'Objectif', 'Livraison', 'Employé', 'Fournisseur', 'Produit', 'Retour', 'Système'];

  const waAlertText = t(
    'Alertes STE BELHAJ SUD : vérifiez stock faible, commandes et dettes.',
    'تنبيهات STE BELHAJ SUD: يرجى مراجعة المخزون المنخفض والطلبات والديون.',
    'STE BELHAJ SUD Alerts: please check low stock, orders and debts.'
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Notifications', 'الإشعارات', 'Notifications')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777]">
            {t(
              `Filtrées automatiquement selon votre rôle (${currentUser?.roleLabel || ''})`,
              `تُصفّى تلقائيًا حسب دورك (${currentUser ? getRoleLabel(currentUser.role, currentUser.roleLabel, language) : ''})`,
              `Automatically filtered by your role (${currentUser ? getRoleLabel(currentUser.role, currentUser.roleLabel, language) : ''})`
            )}
          </p>
        </div>
        <a
          href={`https://wa.me/${state.settings.alertPhone}?text=${encodeURIComponent(waAlertText)}`}
          target="_blank"
          rel="noreferrer"
          className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4 text-[#1A3A7A]" /> {t('Envoyer résumé WhatsApp', 'إرسال ملخص واتساب', 'Send WhatsApp Summary')}
        </a>
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${cat === c ? 'mx-btn-primary' : 'bg-white border border-[#D6E2F0] text-[#000000] hover:bg-[#F2F6FC]'}`}
          >
            {c === 'ALL' ? t('Toutes', 'الكل', 'All') : translateTerm(c, language)}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="mx-card p-8 text-center text-sm text-[#64748B]">
            {t('Aucune notification dans cette catégorie.', 'لا توجد إشعارات في هذه الفئة.', 'No notifications in this category.')}
          </div>
        ) : (
          filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleOpenNotification(n)}
              className={`mx-card w-full text-start p-4 flex items-start justify-between gap-3 cursor-pointer transition-all hover:border-[#FF7A00]/60 hover:bg-[#F8FAFD] dark:hover:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#FF7A00] ${
                !n.read ? 'border-[#1A3A7A] shadow-[0_4px_16px_-6px_rgba(15,42,74,0.16)]' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.severity === 'alert' ? 'text-[#FF7A00]' : 'text-[#1A3A7A]'}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-[#1A3A7A]">{translateTerm(n.category, language)} · {n.time}</div>
                  <div className="font-semibold text-sm text-[#000000] dark:text-white break-words">{n.title}</div>
                  <div className="text-xs text-[#777777] break-words">{n.message}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 self-center">
                {!n.read && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FF7A00]/12 text-[#FF7A00] text-[10px] font-bold whitespace-nowrap">
                    {t('Nouveau', 'جديد', 'New')}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-[#94A3B8] rtl:rotate-180" />
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

/* ---------------- 22. MY NOTES ---------------- */
export const NotesPage: React.FC = () => {
  const { state, setState, currentUser, focusTarget, clearFocusTarget, t } = useApp();
  const [text, setText] = useState('');
  const [date, setDate] = useState(todayDate());
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'notes' || focusTarget.query !== '__QUICK_ADD__') return;
    clearFocusTarget();
    window.setTimeout(() => {
      noteInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      noteInputRef.current?.focus();
    }, 80);
  }, [focusTarget, clearFocusTarget]);

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setState((prev) => ({
      ...prev,
      notes: [
        { id: `nt-${Date.now()}`, text: text.trim(), reminderDate: date, done: false, ownerId: currentUser?.id || 'u-owner', createdAt: nowTimestamp() },
        ...prev.notes,
      ],
    }));
    setText('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Mes Notes & Rappels', 'ملاحظاتي والتذكيرات', 'My Notes & Reminders')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Ex. : « Rappeler M. Ahmed », « Commander SAE 40 »',
            'مثال: «معاودة الاتصال بالسيد أحمد»، «طلب SAE 40»',
            'E.g.: "Call back Mr. Ahmed", "Order SAE 40"'
          )}
        </p>
      </div>
      <form onSubmit={addNote} className="mx-card p-4 flex flex-col sm:flex-row gap-2.5 text-xs">
        <input ref={noteInputRef} required value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Écrire une note ou un rappel...', 'اكتب ملاحظة أو تذكيرًا...', 'Write a note or reminder...')} className="mx-input flex-1 px-3 py-2.5" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mx-input px-3 py-2.5 tabular-nums" />
        <button type="submit" className="mx-btn-primary px-5 py-2.5 font-semibold inline-flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" /> {t('Ajouter', 'إضافة', 'Add')}
        </button>
      </form>
      <div className="space-y-2.5">
        {state.notes.map((n) => (
          <div key={n.id} className="mx-card p-4 flex items-center justify-between gap-3">
            <button
              onClick={() => setState((prev) => ({ ...prev, notes: prev.notes.map((x) => (x.id === n.id ? { ...x, done: !x.done } : x)) }))}
              className="flex items-center gap-3 text-start flex-1"
            >
              <span className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${n.done ? 'bg-[#FF7A00] border-[#FF7A00] text-white' : 'border-[#D6E2F0]'}`}>
                {n.done && <Check className="w-3.5 h-3.5" />}
              </span>
              <div>
                <div className={`text-sm font-medium ${n.done ? 'line-through text-[#64748B]' : 'text-[#000000] dark:text-white'}`}>{n.text}</div>
                <div className="text-[11px] text-[#64748B] tabular-nums">{t('Rappel', 'تذكير', 'Reminder')} : {n.reminderDate}</div>
              </div>
            </button>
            <button onClick={() => setState((prev) => ({ ...prev, notes: prev.notes.filter((x) => x.id !== n.id) }))} className="text-[#FF7A00] p-1.5">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 23. BACKUP (Drive + Email + Excel) ---------------- */
export const BackupPage: React.FC = () => {
  const { state, setState, triggerBackup, exportFullExcel, showToast, t, language } = useApp();
  const [restoreOpen, setRestoreOpen] = useState(false);

  const downloadJsonBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `STE-BELHAJ-SUD-Backup-${todayDate()}.json`;
    a.click();
    showToast(t('Fichier de sauvegarde JSON téléchargé', 'تم تحميل ملف النسخة الاحتياطية JSON', 'JSON backup file downloaded'), 'success');
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && Array.isArray(parsed.products) && parsed.settings) {
          setState(parsed);
          setRestoreOpen(false);
          showToast(
            t(`Sauvegarde restaurée depuis ${file.name}`, `تمت استعادة النسخة الاحتياطية من ${file.name}`, `Backup restored from ${file.name}`),
            'success'
          );
        } else {
          showToast(t('Fichier de sauvegarde invalide', 'ملف النسخة الاحتياطية غير صالح', 'Invalid backup file'), 'error');
        }
      } catch {
        showToast(t('Impossible de lire le fichier JSON', 'تعذرت قراءة ملف JSON', 'Unable to read JSON file'), 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Sauvegarde Auto (Backup)', 'النسخ الاحتياطي التلقائي', 'Auto Backup')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            `Chaque jour 02:00 → Google Drive (${state.settings.driveFolder}) · Dimanche 08:00 → ${state.settings.email}`,
            `يوميًا 02:00 ← جوجل درايف (${state.settings.driveFolder}) · الأحد 08:00 ← ${state.settings.email}`,
            `Daily 02:00 → Google Drive (${state.settings.driveFolder}) · Sunday 08:00 → ${state.settings.email}`
          )}
        </p>
      </div>

      <div className="mx-card p-5 bg-[#1A3A7A] text-white border-[#FF7A00] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#F2F6FC]">{t('Statut sauvegarde', 'حالة النسخ الاحتياطي', 'Backup Status')}</div>
          <div className="text-xl font-bold mt-0.5">{state.settings.lastBackupLabel}</div>
          <div className="text-xs text-[#F2F6FC]/90 mt-1">
            {t('30 dernières versions conservées · Données chiffrées en local', 'الاحتفاظ بآخر 30 نسخة · بيانات مشفرة محليًا', 'Last 30 versions kept · Locally encrypted data')}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => triggerBackup('Google Drive', 'Manuel')} className="px-4 py-2 rounded-full bg-white text-[#000000] text-xs font-semibold inline-flex items-center gap-1.5">
            <Cloud className="w-4 h-4" /> {t('Backup Drive', 'نسخ إلى Drive', 'Drive Backup')}
          </button>
          <button onClick={() => triggerBackup('Email Entreprise', 'Manuel')} className="px-4 py-2 rounded-full bg-white/15 border border-white/30 text-white text-xs font-semibold inline-flex items-center gap-1.5">
            <Mail className="w-4 h-4" /> {t('Backup Email', 'نسخ عبر البريد', 'Email Backup')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button onClick={exportFullExcel} className="mx-card p-4 text-start hover:border-[#1A3A7A] transition-all">
          <Download className="w-5 h-5 text-[#1A3A7A] mb-2" />
          <div className="font-semibold text-sm text-[#000000]">{t('Export Excel complet (.xlsx)', 'تصدير Excel كامل (.xlsx)', 'Full Excel Export (.xlsx)')}</div>
          <div className="text-xs text-[#64748B]">{t('Produits, ventes, stock, clients, dettes', 'المنتجات، المبيعات، المخزون، العملاء، الديون', 'Products, sales, stock, clients, debts')}</div>
        </button>
        <button onClick={downloadJsonBackup} className="mx-card p-4 text-start hover:border-[#1A3A7A] transition-all">
          <Cloud className="w-5 h-5 text-[#1A3A7A] mb-2" />
          <div className="font-semibold text-sm text-[#000000]">{t('Télécharger snapshot JSON', 'تحميل نسخة JSON', 'Download JSON Snapshot')}</div>
          <div className="text-xs text-[#64748B]">{t('Archive locale restaurable', 'أرشيف محلي قابل للاستعادة', 'Restorable local archive')}</div>
        </button>
        <button onClick={() => setRestoreOpen(true)} className="mx-card p-4 text-start hover:border-[#1A3A7A] transition-all">
          <RotateCcw className="w-5 h-5 text-[#1A3A7A] mb-2" />
          <div className="font-semibold text-sm text-[#000000]">{t('Restaurer depuis Drive / Email', 'استعادة من Drive / البريد', 'Restore from Drive / Email')}</div>
          <div className="text-xs text-[#64748B]">{t('Choisir une version et tout récupérer', 'اختر نسخة لاسترجاع جميع البيانات', 'Pick a version and recover all data')}</div>
        </button>
      </div>

      <div className="mx-card p-5 space-y-2">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">
          {t(`Versions sauvegardées (${state.backups.length}/30)`, `النسخ المحفوظة (${state.backups.length}/30)`, `Saved Versions (${state.backups.length}/30)`)}
        </h2>
        {state.backups.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-xs p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4]">
            <div>
              <strong className="text-[#000000]">{b.label}</strong>
              <span className="text-[#64748B]"> · {translateTerm(b.destination, language)} · {translateTerm(b.trigger, language)}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="tabular-nums text-[#777777]">{b.sizeKb} KB</span>
              <button
                onClick={() =>
                  showToast(
                    t(`Version "${b.label}" restaurée avec succès`, `تمت استعادة النسخة "${b.label}" بنجاح`, `Version "${b.label}" restored successfully`),
                    'success'
                  )
                }
                className="text-[#1A3A7A] font-semibold hover:underline"
              >
                {t('Restaurer', 'استعادة', 'Restore')}
              </button>
            </div>
          </div>
        ))}
      </div>

      {restoreOpen && (
        <ModalPortal
          onClose={() => setRestoreOpen(false)}
          ariaLabel={t('Restaurer une sauvegarde', 'استعادة نسخة احتياطية', 'Restore Backup')}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-md p-5 sm:p-6 space-y-4 shadow-2xl max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.4] text-start flex-1 min-w-0">
                {t('Restaurer une sauvegarde', 'استعادة نسخة احتياطية', 'Restore Backup')}
              </h3>
              <ModalCloseButton
                onClick={() => setRestoreOpen(false)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <p className="text-xs text-[#777777]">
              {t(
                'Importez un fichier JSON téléchargé précédemment, ou sélectionnez une version enregistrée sur',
                'استورد ملف JSON تم تحميله مسبقًا، أو اختر نسخة محفوظة في',
                'Import a previously downloaded JSON file, or select a version saved on'
              )}{' '}
              <strong>{state.settings.driveFolder}</strong> :
            </p>
            <label className="block w-full p-3.5 rounded-2xl border border-dashed border-[#1A3A7A]/50 bg-[#F8FAFD] text-center text-xs font-semibold text-[#000000] cursor-pointer hover:bg-[#E8EEF8]">
              {t('Importer fichier .json local', 'استيراد ملف .json محلي', 'Import local .json file')}
              <input type="file" accept="application/json,.json" onChange={handleFileRestore} className="hidden" />
            </label>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {state.backups.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    setRestoreOpen(false);
                    showToast(
                      t(
                        `Version "${b.label}" restaurée depuis ${b.destination}`,
                        `تمت استعادة النسخة "${b.label}" من ${translateTerm(b.destination, language)}`,
                        `Version "${b.label}" restored from ${translateTerm(b.destination, language)}`
                      ),
                      'success'
                    );
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#D6E2F0] hover:border-[#1A3A7A] text-start text-xs flex justify-between"
                >
                  <span className="font-semibold text-[#000000] truncate">{b.label}</span>
                  <span className="text-[#64748B] shrink-0">{translateTerm(b.destination, language)}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setRestoreOpen(false)} className="mx-btn-outline px-4 py-2 text-xs font-semibold cursor-pointer">{t('Fermer', 'إغلاق', 'Close')}</button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

/* ---------------- 24. PRINTING HUB ---------------- */
export const PrintingPage: React.FC = () => {
  const { state, setState, isOwner, requireOwner, setPrintDoc, showToast, t, language } = useApp();
  const s = state.settings;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Impression & Tickets', 'الطباعة والإيصالات', 'Printing & Receipts')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t('Thermique 58mm / 80mm ou A4 · Bluetooth / WiFi · 1 ou 2 copies', 'حراري 58 مم / 80 مم أو A4 · بلوتوث / واي فاي · نسخة أو نسختان', 'Thermal 58mm / 80mm or A4 · Bluetooth / WiFi · 1 or 2 copies')}
        </p>
      </div>
      {!isOwner && (
        <div className="mx-card px-4 py-3 bg-[#FFF4E8] border border-[#FF7A00]/35 text-xs font-semibold text-[#0F2A4A] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
          <span>{t('Seul le Propriétaire peut modifier.', 'المالك فقط يمكنه التعديل.', 'Only the Owner can edit.')}</span>
        </div>
      )}
      <div className="mx-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <label className="space-y-1">
          <span className="font-semibold text-[#000000]">{t('Imprimante connectée', 'الطابعة المتصلة', 'Connected Printer')}</span>
          <input value={s.printerName} readOnly={!isOwner} onClick={() => { if (!isOwner) requireOwner(); }} onChange={(e) => { if (isOwner) setState((p) => ({ ...p, settings: { ...p.settings, printerName: e.target.value } })); }} className="mx-input w-full px-3 py-2" />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-[#000000]">{t('Format papier', 'مقاس الورق', 'Paper Format')}</span>
          <select value={s.printerType} disabled={!isOwner} onClick={() => { if (!isOwner) requireOwner(); }} onChange={(e) => { if (isOwner) setState((p) => ({ ...p, settings: { ...p.settings, printerType: e.target.value as 'Thermal 58mm' | 'Thermal 80mm' | 'A4' } })); }} className="mx-input w-full px-3 py-2 disabled:opacity-70">
            <option value="Thermal 58mm">{translateTerm('Thermal 58mm', language)}</option>
            <option value="Thermal 80mm">{translateTerm('Thermal 80mm', language)}</option>
            <option value="A4">{translateTerm('A4', language)}</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-[#000000]">{t('Copies', 'عدد النسخ', 'Copies')}</span>
          <select value={s.printCopies} disabled={!isOwner} onClick={() => { if (!isOwner) requireOwner(); }} onChange={(e) => { if (isOwner) setState((p) => ({ ...p, settings: { ...p.settings, printCopies: Number(e.target.value) as 1 | 2 } })); }} className="mx-input w-full px-3 py-2 disabled:opacity-70">
            <option value={1}>{t('1 copie (Client)', 'نسخة واحدة (العميل)', '1 copy (Client)')}</option>
            <option value={2}>{t('2 copies (Client + Société)', 'نسختان (العميل + الشركة)', '2 copies (Client + Company)')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pt-5">
          <input type="checkbox" checked={s.autoPrintOnSale} onChange={(e) => { if (!requireOwner()) return; setState((p) => ({ ...p, settings: { ...p.settings, autoPrintOnSale: e.target.checked } })); }} className="w-4 h-4 accent-[#000000]" />
          <span className="font-semibold text-[#000000]">{t('Imprimer automatiquement après chaque vente', 'الطباعة التلقائية بعد كل عملية بيع', 'Auto-print after each sale')}</span>
        </label>
      </div>
      <div className="mx-card p-5 space-y-2.5">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">{t('Tester un document', 'تجربة طباعة وثيقة', 'Test a Document')}</h2>
        <div className="flex flex-wrap gap-2">
          {state.documents.map((doc) => (
            <button key={doc.id} onClick={() => setPrintDoc(doc)} className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" /> {translateTerm(doc.type, language)} {doc.number}
            </button>
          ))}
          <button onClick={() => showToast(t('Test de connexion Bluetooth envoyé', 'تم إرسال اختبار اتصال بلوتوث', 'Bluetooth connection test sent'), 'success')} className="mx-btn-primary px-4 py-2 text-xs font-semibold">
            {t('Tester imprimante', 'اختبار الطابعة', 'Test Printer')}
          </button>
        </div>
      </div>
      {/* Official Transparent Logo Proof */}
      <div className="mx-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
              {t('Logo officiel transparent (HD)', 'الشعار الرسمي الشفاف (HD)', 'Official Transparent Logo (HD)')}
            </h2>
            <p className="text-xs text-[#64748B]">
              {t(
                'Vérification sur fond bleu, blanc et clair · PNG transparent sans cadre',
                'معاينة على خلفية زرقاء وبيضاء وفاتحة · PNG شفاف بدون إطار',
                'Preview on blue, white and light backgrounds · Frameless transparent PNG'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/assets/ste-belhaj-sud-logo.png"
              download="ste-belhaj-sud-logo-transparent.png"
              className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold"
            >
              {t('PNG Transparent', 'PNG شفاف', 'Transparent PNG')}
            </a>
            <a
              href="/assets/aistudio/WhatsApp_Image_2026-12-26_at_12.29.21_48d503ba.jpeg"
              download="ste-belhaj-sud-logo-original.jpg"
              className="mx-btn-primary px-3.5 py-1.5 text-xs font-semibold"
            >
              {t('Original HD', 'الأصلي HD', 'Original HD')}
            </a>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="logo rounded-[16px] bg-[#1A3A7A] p-5 flex flex-col items-center justify-center gap-2 border border-[#1A3A7A]">
            <img src="/assets/ste-belhaj-sud-logo-on-dark.png" alt="STE BELHAJ SUD" className="mx-logo-img w-full max-w-[160px] h-auto object-contain" />
            <span className="text-[12px] font-medium text-white/80 uppercase">{t('Bleu', 'أزرق', 'Blue')} #1A3A7A</span>
          </div>
          <div className="logo rounded-[16px] bg-white p-5 flex flex-col items-center justify-center gap-2 border border-[#D6E2F0]">
            <img src="/assets/ste-belhaj-sud-logo.png" alt="STE BELHAJ SUD" className="mx-logo-img w-full max-w-[160px] h-auto object-contain" />
            <span className="text-[12px] font-medium text-[#64748B] uppercase">{t('Blanc', 'أبيض', 'White')} #FFFFFF</span>
          </div>
          <div className="logo rounded-[16px] bg-[#F2F6FC] p-5 flex flex-col items-center justify-center gap-2 border border-[#D6E2F0]">
            <img src="/assets/ste-belhaj-sud-logo.png" alt="STE BELHAJ SUD" className="mx-logo-img w-full max-w-[160px] h-auto object-contain" />
            <span className="text-[12px] font-medium text-[#64748B] uppercase">{t('Clair', 'فاتح', 'Light')} #F2F6FC</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 25. SECURITY ---------------- */
export const SecurityPage: React.FC = () => {
  const { state, setState, language, setLanguage, toggleDarkMode, requireOwner, showToast, t } = useApp();
  const currentLangObj = LANGUAGE_OPTIONS.find((l) => l.code === language) || LANGUAGE_OPTIONS[0];

  const cycleLanguage = () => {
    const idx = LANGUAGE_OPTIONS.findIndex((o) => o.code === language);
    const next = LANGUAGE_OPTIONS[(idx + 1) % LANGUAGE_OPTIONS.length].code;
    setLanguage(next);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Sécurité & Journal', 'الأمان والسجل', 'Security & Audit Log')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'PIN 4 chiffres, empreinte, double authentification (2FA), chiffrement local et journal complet',
            'رمز PIN من 4 أرقام، البصمة، التحقق الثنائي (2FA)، تشفير محلي وسجل كامل',
            '4-digit PIN, fingerprint, two-factor auth (2FA), local encryption and full audit log'
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button onClick={cycleLanguage} className="mx-card p-4 flex items-center justify-between text-start">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-[#1A3A7A]" />
            <div>
              <div className="font-semibold text-sm text-[#000000] dark:text-white">{t('Langue', 'اللغة', 'Language')}</div>
              <div className="text-xs text-[#64748B]">{currentLangObj.flag} {currentLangObj.label}</div>
            </div>
          </div>
          <span className="text-xs font-bold text-[#1A3A7A]">{currentLangObj.short}</span>
        </button>
        <button onClick={toggleDarkMode} className="mx-card p-4 flex items-center justify-between text-start">
          <div className="flex items-center gap-2.5">
            {state.settings.darkMode ? <Moon className="w-5 h-5 text-[#1A3A7A]" /> : <Sun className="w-5 h-5 text-[#1A3A7A]" />}
            <div>
              <div className="font-semibold text-sm text-[#000000] dark:text-white">{t('Affichage', 'المظهر', 'Display')}</div>
              <div className="text-xs text-[#64748B]">{state.settings.darkMode ? t('Mode nuit', 'الوضع الليلي', 'Dark Mode') : t('Mode jour', 'الوضع النهاري', 'Light Mode')}</div>
            </div>
          </div>
          <span className="text-xs font-bold text-[#1A3A7A]">{t('Changer', 'تبديل', 'Switch')}</span>
        </button>
        <button
          onClick={() => {
            if (!requireOwner()) return;
            const nextVal = !state.settings.twoFactorEnabled;
            setState((p) => ({ ...p, settings: { ...p.settings, twoFactorEnabled: nextVal } }));
            showToast(
              nextVal
                ? t('Double authentification 2FA activée (code démo: 2027)', 'تم تفعيل التحقق الثنائي 2FA (الرمز التجريبي: 2027)', 'Two-factor auth 2FA enabled (demo code: 2027)')
                : t('Double authentification 2FA désactivée', 'تم تعطيل التحقق الثنائي 2FA', 'Two-factor auth 2FA disabled'),
              'success'
            );
          }}
          className="mx-card p-4 flex items-center justify-between text-start"
        >
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-[#000000]" />
            <div>
              <div className="font-semibold text-sm text-[#000000] dark:text-white">2FA (OTP)</div>
              <div className="text-xs text-[#64748B]">{state.settings.twoFactorEnabled ? t('Activée', 'مفعّل', 'Enabled') : t('Désactivée', 'معطّل', 'Disabled')}</div>
            </div>
          </div>
          <span className="text-xs font-bold text-[#1A3A7A]">{state.settings.twoFactorEnabled ? 'ON' : 'OFF'}</span>
        </button>
        <div className="mx-card p-4 flex items-center justify-between text-start">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#1A3A7A]" />
            <div>
              <div className="font-semibold text-sm text-[#000000] dark:text-white">{t('Chiffrement', 'التشفير', 'Encryption')}</div>
              <div className="text-xs text-[#64748B]">{state.settings.encryptionEnabled ? t('AES-256 actif', 'AES-256 نشط', 'AES-256 Active') : t('Standard', 'عادي', 'Standard')}</div>
            </div>
          </div>
          <span className="text-xs font-bold text-[#000000]">OK</span>
        </div>
      </div>
      <div className="mx-card p-4 sm:p-5 min-w-0">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3 inline-flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#1A3A7A] shrink-0" /> {t('Qui est entré et ce qui a changé', 'من سجّل الدخول وماذا تغيّر', 'Who signed in and what changed')}
        </h2>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {state.securityLogs.map((l) => (
            <div key={l.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F2A4A] dark:text-white">{l.user}</span>
                <span className="text-[11px] text-[#64748B] tabular-nums">{l.timestamp}</span>
              </div>
              <div className="font-semibold text-[#1A3A7A]">{l.action}</div>
              <div className="text-[#777777] break-words">{l.details}</div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Date / Heure', 'التاريخ / الوقت', 'Date / Time')}</th>
                <th className="py-2 px-2 text-start">{t('Utilisateur', 'المستخدم', 'User')}</th>
                <th className="py-2 px-2 text-start">{t('Action', 'الإجراء', 'Action')}</th>
                <th className="py-2 ps-2 text-start">{t('Détails', 'التفاصيل', 'Details')}</th>
              </tr>
            </thead>
            <tbody>
              {state.securityLogs.map((l) => (
                <tr key={l.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 tabular-nums text-[#64748B] whitespace-nowrap">{l.timestamp}</td>
                  <td className="py-2.5 px-2 font-semibold text-[#000000] dark:text-white">{l.user}</td>
                  <td className="py-2.5 px-2 font-medium text-[#1A3A7A]">{l.action}</td>
                  <td className="py-2.5 ps-2 text-[#777777]">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 26. SETTINGS (OWNER ONLY) ---------------- */
export const SettingsPage: React.FC = () => {
  const { state, setState, setActivePage, language, setLanguage, isOwner, taskPermissions, triggerBackup, addSecurityLog, showToast, resetDemoData, t } = useApp();
  const s = state.settings;
  const [settingsTab, setSettingsTab] = useState<'roles' | 'company'>('roles');
  const [newPins, setNewPins] = useState<Record<string, string>>({});
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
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
    if (isEditDraftDirty) {
      setConfirmDiscardUser(true);
    } else {
      setEditingUser(null);
      setEditDraft(null);
      setEditInitialJson('');
    }
  };

  if (!isOwner) {
    return (
      <div className="mx-card p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-[#FF7A00] mx-auto" />
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5]">
          {t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only')}
        </h2>
        <p className="text-xs text-[#64748B]">
          {t('Seul le Propriétaire peut modifier.', 'المالك فقط يمكنه التعديل.', 'Only the Owner can edit.')}
        </p>
      </div>
    );
  }

  const updateSetting = <K extends keyof typeof s>(key: K, val: (typeof s)[K]) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, [key]: val } }));
  };

  const togglePerm = (u: UserAccount, key: keyof PermissionMatrix) => {
    if (u.role === 'owner') return;
    if (key === 'settings') {
      showToast(t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only'), 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((x) =>
        x.id === u.id ? { ...x, permissions: { ...x.permissions, [key]: !x.permissions[key] } } : x
      ),
    }));
    addSecurityLog('Permission modifiée', `${u.name} : ${key}`);
  };

  const toggleBlock = (u: UserAccount) => {
    if (u.role === 'owner') return;
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      users: prev.users.map((x) => (x.id === u.id ? { ...x, blocked: !x.blocked } : x)),
    }));
    addSecurityLog(u.blocked ? 'Compte débloqué' : 'Compte bloqué', u.name);
    showToast(
      u.blocked
        ? t(`${u.name} débloqué`, `تم إلغاء حظر ${u.name}`, `${u.name} unblocked`)
        : t(`${u.name} bloqué`, `تم حظر ${u.name}`, `${u.name} blocked`),
      'info'
    );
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
    showToast(
      t(`Nouveau PIN (${code}) enregistré pour ${u.name}`, `تم حفظ رمز PIN الجديد (${code}) لـ ${u.name}`, `New PIN (${code}) saved for ${u.name}`),
      'success'
    );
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
              permissions: getLegacyMatrixForRole(
                isTargetOwner ? 'owner' : editDraft.role,
                taskPermissions
              ),
            }
          : u
      ),
      workers: prev.workers.map((w) => {
        const isMatch = editingUser.workerId
          ? w.id === editingUser.workerId
          : w.name.toLowerCase() === editingUser.name.toLowerCase();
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
    showToast(
      t(`Profil de ${editDraft.name.trim()} enregistré`, `تم حفظ ملف ${editDraft.name.trim()}`, `${editDraft.name.trim()}'s profile saved`),
      'success'
    );
    setEditingUser(null);
    setEditDraft(null);
  };

  const saveAllSettings = () => {
    addSecurityLog('Paramètres sauvegardés', `Société : ${s.name} · TVA ${s.tvaEnabled ? `${s.tvaRate}%` : 'OFF'}`);
    showToast(t('Paramètres et permissions sauvegardés', 'تم حفظ الإعدادات والصلاحيات', 'Settings and permissions saved'), 'success');
  };

  const permKeys: (keyof PermissionMatrix)[] = ['dashboard', 'products', 'stock', 'orders', 'clients', 'money', 'salary', 'settings'];
  const toComplete = translateTerm('à compléter', language);
  const roleOptions: { value: UserRole; label: string }[] = [
    { value: 'secretary', label: 'Secrétaire' },
    { value: 'commercial', label: 'Commercial' },
    { value: 'driver', label: 'Chauffeur / Livreur' },
    { value: 'warehouse', label: 'Magasinier' },
    { value: 'worker', label: 'Gardien / Ouvrier' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Paramètres (Propriétaire seul)', 'الإعدادات (المالك فقط)', 'Settings (Owner Only)')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Rôles & Permissions par tâche, utilisateurs, codes PIN, infos société, seuils et TVA',
            'الأدوار والصلاحيات حسب المهمة، المستخدمون، رموز PIN، بيانات الشركة والضريبة',
            'Task-based Roles & Permissions, users, PIN codes, company info, thresholds & VAT'
          )}
        </p>
      </div>

      {/* Export / Import / Copy all localStorage data */}
      <DataTransferPanel />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSettingsTab('roles')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            settingsTab === 'roles' ? 'mx-btn-primary' : 'mx-btn-outline'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>{t('Rôles & Permissions', 'الأدوار والصلاحيات', 'Roles & Permissions')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('company')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
            settingsTab === 'company' ? 'mx-btn-primary' : 'mx-btn-outline'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>{t('Entreprise & Config', 'الشركة والإعدادات', 'Company & Config')}</span>
        </button>
      </div>

      {settingsTab === 'roles' && <RolesPermissionsSection />}

      {/* Company Info */}
      {settingsTab === 'company' && (
      <div className="mx-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Identité Société (auto sur tous les documents)', 'هوية الشركة (تظهر تلقائيًا على جميع الوثائق)', 'Company Identity (auto on all documents)')}
          </h2>
          <button
            type="button"
            onClick={() => setActivePage('company')}
            className="mx-btn-primary px-4 py-2 text-xs font-bold cursor-pointer"
          >
            Ouvrir Mon Entreprise (Aperçu & Confirmation) →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Nom', 'الاسم', 'Name')}</span><input value={s.name} onChange={(e) => updateSetting('name', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Adresse', 'العنوان', 'Address')}</span><input value={s.address} onChange={(e) => updateSetting('address', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Ville', 'المدينة', 'City')}</span><input value={s.city} onChange={(e) => updateSetting('city', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Téléphone société', 'هاتف الشركة', 'Company Phone')}</span><input value={s.phone} onChange={(e) => updateSetting('phone', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Email Société + Drive', 'بريد الشركة + Drive', 'Company Email + Drive')}</span><input value={s.email} onChange={(e) => updateSetting('email', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Numéro alertes WhatsApp', 'رقم تنبيهات واتساب', 'WhatsApp Alerts Number')}</span><input value={s.alertPhone} onChange={(e) => updateSetting('alertPhone', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Dossier Google Drive', 'مجلد جوجل درايف', 'Google Drive Folder')}</span><input value={s.driveFolder} onChange={(e) => updateSetting('driveFolder', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">ICE</span><input placeholder={toComplete} value={s.ice} onChange={(e) => updateSetting('ice', e.target.value)} className="mx-input w-full px-3 py-2 tabular-nums" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">RC</span><input placeholder={toComplete} value={s.rc} onChange={(e) => updateSetting('rc', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1"><span className="font-semibold text-[#000000]">IF</span><input placeholder={toComplete} value={s.ifNumber} onChange={(e) => updateSetting('ifNumber', e.target.value)} className="mx-input w-full px-3 py-2" /></label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-2"><span className="font-semibold text-[#000000]">RIB</span><input placeholder={toComplete} value={s.rib} onChange={(e) => updateSetting('rib', e.target.value)} className="mx-input w-full px-3 py-2 tabular-nums" /></label>
        </div>
      </div>
      )}

      {/* Thresholds, TVA, Notifications & Display */}
      {settingsTab === 'company' && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="mx-card p-5 space-y-3 text-xs">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Seuils, TVA & Notifications', 'الحدود، الضريبة والإشعارات', 'Thresholds, VAT & Notifications')}
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Seuil stock jaune (<)', 'حد المخزون المنخفض (<)', 'Low stock threshold (<)')}</span><input type="number" value={s.stockLowThreshold} onChange={(e) => updateSetting('stockLowThreshold', Number(e.target.value))} className="mx-input w-full px-3 py-2 tabular-nums" /></label>
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Livraison gratuite dès (DH)', 'توصيل مجاني ابتداءً من (درهم)', 'Free delivery from (MAD)')}</span><input type="number" value={s.freeDeliveryThreshold} onChange={(e) => updateSetting('freeDeliveryThreshold', Number(e.target.value))} className="mx-input w-full px-3 py-2 tabular-nums" /></label>
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Taux TVA (%)', 'نسبة الضريبة (%)', 'VAT Rate (%)')}</span><input type="number" min={0} max={100} value={s.tvaRate} onChange={(e) => updateSetting('tvaRate', Math.max(0, Math.min(100, Number(e.target.value))))} className="mx-input w-full px-3 py-2 tabular-nums" /></label>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.tvaEnabled} onChange={(e) => updateSetting('tvaEnabled', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>{t(`Activer TVA (${s.tvaRate}%)`, `تفعيل الضريبة (${s.tvaRate}%)`, `Enable VAT (${s.tvaRate}%)`)}</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.notifyStock} onChange={(e) => updateSetting('notifyStock', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>{t('Alertes Stock', 'تنبيهات المخزون', 'Stock Alerts')}</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.notifyDebts} onChange={(e) => updateSetting('notifyDebts', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>{t('Alertes Dettes', 'تنبيهات الديون', 'Debt Alerts')}</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.notifyOrders} onChange={(e) => updateSetting('notifyOrders', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>{t('Alertes Commandes', 'تنبيهات الطلبات', 'Order Alerts')}</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.twoFactorEnabled} onChange={(e) => updateSetting('twoFactorEnabled', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>{t('Double Auth 2FA (OTP)', 'التحقق الثنائي 2FA (OTP)', 'Two-Factor 2FA (OTP)')}</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.gatewayCmi} onChange={(e) => updateSetting('gatewayCmi', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>{t('Passerelle CMI', 'بوابة الدفع CMI', 'CMI Gateway')}</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.gatewayCashPlus} onChange={(e) => updateSetting('gatewayCashPlus', e.target.checked)} className="w-4 h-4 accent-[#000000]" /><span>CashPlus / WafaCash</span></label>
          </div>

          <div className="pt-2 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#000000] inline-flex items-center gap-1 me-1">
                <Globe className="w-3.5 h-3.5 text-[#1A3A7A]" /> {t('Langue', 'اللغة', 'Language')} :
              </span>
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-all ${ language === opt.code ? 'mx-btn-primary' : 'mx-btn-outline' }`}
                >
                  <span>{opt.flag}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button onClick={() => updateSetting('darkMode', !s.darkMode)} className="mx-btn-outline px-3.5 py-2 font-semibold inline-flex items-center gap-1.5">
                {s.darkMode ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-[#1A3A7A]" />}
                {s.darkMode ? t('Mode Nuit', 'الوضع الليلي', 'Dark Mode') : t('Mode Jour', 'الوضع النهاري', 'Light Mode')}
              </button>
              <button onClick={saveAllSettings} className="mx-btn-primary ms-auto py-2 px-5 font-semibold">
                {t('Sauvegarder', 'حفظ', 'Save')}
              </button>
            </div>
          </div>
        </div>

        {/* Delivery Prices by Zone */}
        <div className="mx-card p-5 space-y-2.5 text-xs">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Tarifs livraison par zone (DH)', 'أسعار التوصيل حسب المنطقة (درهم)', 'Delivery Rates by Zone (MAD)')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {s.deliveryZones.map((z) => (
              <label key={z.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4]">
                <span className="font-semibold text-[#000000] truncate">{z.city}</span>
                <input
                  type="number"
                  value={z.price}
                  onChange={(e) =>
                    updateSetting(
                      'deliveryZones',
                      s.deliveryZones.map((item) => (item.id === z.id ? { ...item, price: Math.max(0, Number(e.target.value)) } : item))
                    )
                  }
                  className="mx-input w-20 px-2 py-1 text-end tabular-nums"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Users & Accounts — always shown in Rôles & Permissions tab */}
      {settingsTab === 'roles' && (
      <div className="mx-card p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
              {t('Comptes Utilisateurs & Codes PIN', 'حسابات المستخدمين ورموز PIN', 'User Accounts & PIN Codes')}
            </h2>
            <p className="text-[11px] text-[#64748B]">
              {t(
                'Modifiez les noms, rôles, PINs ou bloquez un compte. Les tâches affichées suivent la grille ci-dessus.',
                'عدّل الأسماء والأدوار ورموز PIN أو احظر حسابًا. المهام تتبع الجدول أعلاه.',
                'Edit names, roles, PINs or block an account. Displayed tasks follow the matrix above.'
              )}
            </p>
          </div>
          <button onClick={saveAllSettings} className="mx-btn-primary py-2 px-5 text-xs font-semibold">
            {t('Sauvegarder', 'حفظ', 'Save')}
          </button>
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.users.map((u) => (
            <div key={u.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#0F2A4A] text-white text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                    {u.photo ? (
                      <img src={u.photo} alt={u.name} className="w-full h-full object-cover" />
                    ) : (
                      u.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#000000] dark:text-white flex items-center gap-1.5">
                      <span className="truncate">{u.name}</span>
                      <button
                        type="button"
                        onClick={() => openProfileEditor(u)}
                        title={t('Modifier le profil', 'تعديل الملف', 'Edit profile')}
                        className="w-6 h-6 rounded-full bg-[#F2F6FC] hover:bg-[#E2EAF4] text-[#1A3A7A] inline-flex items-center justify-center shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-[11px] text-[#64748B]">{getRoleLabel(u.role, u.roleLabel, language)} · PIN {u.pin}</div>
                  </div>
                </div>
                {u.role !== 'owner' ? (
                  <button
                    onClick={() => toggleBlock(u)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${u.blocked ? 'bg-[#D6E2F0] text-[#1A3A7A]' : 'bg-[#FFFFFF] border border-[#E2EAF4] text-[#000000]'}`}
                  >
                    {u.blocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {u.blocked ? t('Bloqué', 'محظور', 'Blocked') : t('Actif', 'نشط', 'Active')}
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-[#1A3A7A] shrink-0">{t('Maître', 'الرئيسي', 'Master')}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {u.role === 'owner' ? (
                  <span className="px-2.5 py-1 rounded-full bg-[#0F2A4A] text-white text-[10px] font-semibold">
                    {t('Toutes les tâches (Maître)', 'كل المهام (المدير)', 'All tasks (Master)')}
                  </span>
                ) : (() => {
                  const assigned = getAssignedTasksForRole(u.role, taskPermissions);
                  if (assigned.length === 0) {
                    return (
                      <span className="px-2.5 py-1 rounded-full bg-[#E2EAF4]/70 text-[#64748B] text-[10px] font-semibold">
                        {t('Aucune tâche attribuée', 'بدون مهام مسندة', 'No tasks assigned')}
                      </span>
                    );
                  }
                  return assigned.map((def) => (
                    <span
                      key={def.key}
                      className="px-2.5 py-1 rounded-full bg-[#FF7A00]/15 text-[#C2410C] dark:text-[#FF9B3D] border border-[#FF7A00]/30 text-[10px] font-semibold"
                    >
                      {t(def.label, def.arLabel, def.enLabel)}
                    </span>
                  ));
                })()}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10">
                <span className="text-[#64748B] shrink-0">{t('Nouveau PIN', 'رمز PIN جديد', 'New PIN')}:</span>
                <input
                  maxLength={4}
                  placeholder="0000"
                  value={newPins[u.id] || ''}
                  onChange={(e) => setNewPins({ ...newPins, [u.id]: e.target.value.replace(/\D/g, '') })}
                  className="mx-input w-20 px-2 py-1 text-center tabular-nums"
                />
                <button onClick={() => resetPin(u)} title={t('Changer PIN', 'تغيير PIN', 'Change PIN')} className="w-8 h-8 rounded-full bg-white border border-[#E2EAF4] text-[#000000] flex items-center justify-center shrink-0"><KeyRound className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-3 text-start">{t('Utilisateur / Rôle', 'المستخدم / الدور', 'User / Role')}</th>
                <th className="py-2 px-2 text-start">{t('Tâches actives', 'المهام المفعّلة', 'Active tasks')}</th>
                <th className="py-2 px-2 text-start">{t('Nouveau PIN', 'رمز PIN جديد', 'New PIN')}</th>
                <th className="py-2 ps-2 text-end">{t('Statut', 'الحالة', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {state.users.map((u) => {
                const assigned = u.role === 'owner' ? [] : getAssignedTasksForRole(u.role, taskPermissions);
                return (
                <tr key={u.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-3 pe-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#0F2A4A] text-white text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                        {u.photo ? (
                          <img src={u.photo} alt={u.name} className="w-full h-full object-cover" />
                        ) : (
                          u.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#000000] dark:text-white flex items-center gap-1.5">
                          <span className="truncate">{u.name}</span>
                          <button
                            type="button"
                            onClick={() => openProfileEditor(u)}
                            title={t('Modifier le profil', 'تعديل الملف', 'Edit profile')}
                            className="w-6 h-6 rounded-full bg-[#F2F6FC] hover:bg-[#E2EAF4] text-[#1A3A7A] inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-[11px] text-[#64748B]">{getRoleLabel(u.role, u.roleLabel, language)} · PIN {u.pin}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2">
                    <div className="flex flex-wrap gap-1">
                      {u.role === 'owner' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#0F2A4A] text-white text-[10px] font-semibold">
                          {t('Toutes les tâches (Maître)', 'كل المهام (المدير)', 'All tasks (Master)')}
                        </span>
                      ) : assigned.length === 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F2F6FC] text-[#64748B] text-[10px] font-semibold">
                          {t('Aucune tâche', 'بدون مهام', 'No tasks')}
                        </span>
                      ) : (
                        assigned.map((def) => (
                          <span
                            key={def.key}
                            className="px-2 py-0.5 rounded-full bg-[#FF7A00]/15 text-[#C2410C] dark:text-[#FF9B3D] border border-[#FF7A00]/25 text-[10px] font-semibold"
                          >
                            {t(def.label, def.arLabel, def.enLabel)}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-2">
                    <div className="flex items-center gap-1">
                      <input
                        maxLength={4}
                        placeholder="0000"
                        value={newPins[u.id] || ''}
                        onChange={(e) => setNewPins({ ...newPins, [u.id]: e.target.value.replace(/\D/g, '') })}
                        className="mx-input w-16 px-2 py-1 text-center tabular-nums"
                      />
                      <button onClick={() => resetPin(u)} title={t('Changer PIN', 'تغيير PIN', 'Change PIN')} className="w-7 h-7 rounded-full bg-[#F2F6FC] text-[#000000] flex items-center justify-center"><KeyRound className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                  <td className="py-3 ps-2 text-end">
                    {u.role !== 'owner' ? (
                      <button
                        onClick={() => toggleBlock(u)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${u.blocked ? 'bg-[#D6E2F0] text-[#1A3A7A]' : 'bg-[#F2F6FC] text-[#000000]'}`}
                      >
                        {u.blocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {u.blocked ? t('Bloqué', 'محظور', 'Blocked') : t('Actif', 'نشط', 'Active')}
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-[#1A3A7A]">{t('Maître', 'الرئيسي', 'Master')}</span>
                    )}
                  </td>
                </tr>
              );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {settingsTab === 'company' && (
      <div className="flex justify-end">
        <button onClick={resetDemoData} className="mx-btn-outline px-4 py-2 text-xs font-semibold text-[#FF7A00] border-[#C7D6EA]">
          {t('Réinitialiser données démo', 'إعادة تعيين البيانات التجريبية', 'Reset Demo Data')}
        </button>
      </div>
      )}

      {/* Owner-only User / Employee Profile Editor Modal */}
      {editingUser && editDraft && (
        <ModalPortal
          onClose={requestCloseEditUser}
          ariaLabel={editingUser.name}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <form
            onSubmit={saveUserProfile}
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-lg max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] truncate min-w-0 flex-1">
                {editingUser.role === 'owner'
                  ? t('Modifier mon profil (Propriétaire)', 'تعديل ملفي (المالك)', 'Edit my profile (Owner)')
                  : t(`Modifier profil · ${editingUser.name}`, `تعديل ملف · ${editingUser.name}`, `Edit profile · ${editingUser.name}`)}
              </h3>
              <ModalCloseButton
                onClick={requestCloseEditUser}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">

            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-[#0F2A4A] text-white text-lg font-bold flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-[#FF7A00]/30">
                {editDraft.photo ? (
                  <img src={editDraft.photo} alt={editDraft.name} className="w-full h-full object-cover" />
                ) : (
                  editDraft.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> {t('Photo', 'صورة', 'Photo')}
                  <input type="file" accept="image/*" onChange={handleDraftPhoto} className="hidden" />
                </label>
                {editDraft.photo && (
                  <button type="button" onClick={() => setEditDraft({ ...editDraft, photo: undefined })} className="text-[11px] text-[#FF7A00] font-semibold hover:underline">
                    {t('Retirer', 'إزالة', 'Remove')}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">{t('Nom', 'الاسم', 'Name')}</span>
                <input required value={editDraft.name} onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">{t('Téléphone', 'الهاتف', 'Phone')}</span>
                <input value={editDraft.phone} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">{t('Email', 'البريد الإلكتروني', 'Email')}</span>
                <input type="email" value={editDraft.email} onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">{t('Mot de passe', 'كلمة المرور', 'Password')}</span>
                <input type="password" placeholder="••••••••" value={editDraft.password} onChange={(e) => setEditDraft({ ...editDraft, password: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">PIN (4)</span>
                <input maxLength={4} value={editDraft.pin} onChange={(e) => setEditDraft({ ...editDraft, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })} className="mx-input w-full px-3 py-2 tabular-nums" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">{t('Ville', 'المدينة', 'City')}</span>
                <input value={editDraft.city} onChange={(e) => setEditDraft({ ...editDraft, city: e.target.value })} className="mx-input w-full px-3 py-2" />
              </label>

              {editingUser.role !== 'owner' && (
                <>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#000000] dark:text-white">{t('Rôle', 'الدور', 'Role')}</span>
                    <select
                      value={editDraft.role}
                      onChange={(e) => {
                        const r = e.target.value as UserRole;
                        const found = roleOptions.find((o) => o.value === r);
                        setEditDraft({ ...editDraft, role: r, roleLabel: found?.label || editDraft.roleLabel });
                      }}
                      className="mx-input w-full px-3 py-2"
                    >
                      {roleOptions.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-[#000000] dark:text-white">{t('Statut', 'الحالة', 'Status')}</span>
                    <select
                      value={editDraft.blocked ? 'blocked' : 'active'}
                      onChange={(e) => setEditDraft({ ...editDraft, blocked: e.target.value === 'blocked' })}
                      className="mx-input w-full px-3 py-2"
                    >
                      <option value="active">{t('Actif', 'نشط', 'Active')}</option>
                      <option value="blocked">{t('Bloqué', 'محظور', 'Blocked')}</option>
                    </select>
                  </label>
                  {editDraft.hasWorker && (
                    <>
                      <label className="space-y-1">
                        <span className="font-semibold text-[#000000] dark:text-white">{t('Mode salaire', 'نظام الراتب', 'Salary Mode')}</span>
                        <select
                          value={editDraft.salaryMode}
                          onChange={(e) => setEditDraft({ ...editDraft, salaryMode: e.target.value as 'Mensuel' | 'Journalier' })}
                          className="mx-input w-full px-3 py-2"
                        >
                          <option value="Mensuel">{translateTerm('Mensuel', language)}</option>
                          <option value="Journalier">{translateTerm('Journalier', language)}</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-[#000000] dark:text-white">{t('Salaire de base (DH)', 'الراتب الأساسي (درهم)', 'Base Salary (MAD)')}</span>
                        <input
                          type="number"
                          min={0}
                          value={editDraft.baseRate}
                          onChange={(e) => setEditDraft({ ...editDraft, baseRate: Number(e.target.value) })}
                          className="mx-input w-full px-3 py-2 tabular-nums"
                        />
                      </label>
                    </>
                  )}
                </>
              )}
            </div>

            {editingUser.role !== 'owner' && (
              <div className="p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] text-[11px] text-[#475569]">
                {t(
                  'Les tâches accessibles à cet utilisateur dépendent de son rôle dans la grille Rôles & Permissions.',
                  'المهام المتاحة لهذا المستخدم تعتمد على دوره في جدول الأدوار والصلاحيات.',
                  'Accessible tasks follow this user’s role in the Roles & Permissions matrix.'
                )}
              </div>
            )}

            </div>
            <div className="shrink-0 flex justify-end gap-2 px-5 sm:px-6 py-3.5 bg-white dark:bg-[#163063] border-t border-[#E2EAF4]">
              <button type="button" onClick={requestCloseEditUser} className="mx-btn-outline px-4 py-2 font-semibold cursor-pointer">
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">
                {t('Sauvegarder', 'حفظ', 'Save')}
              </button>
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
    </div>
  );
};

/* ---------------- 27. COMPANY INFO ADVICE ---------------- */
export const AdvicePage: React.FC = () => {
  const { t } = useApp();
  const dos = [
    t(
      'Utilisez un email société dédié (actuellement : BELHAJSUDD@GMAIL.COM), jamais votre email personnel.',
      'استخدم بريدًا إلكترونيًا مخصصًا للشركة (حاليًا: BELHAJSUDD@GMAIL.COM)، ولا تستخدم بريدك الشخصي أبدًا.',
      'Use a dedicated company email (currently: BELHAJSUDD@GMAIL.COM), never your personal email.'
    ),
    t(
      'Liez Google Drive à ce même email société pour les sauvegardes automatiques (dossier STE BELHAJ SUD - Backup).',
      'اربط جوجل درايف بنفس بريد الشركة للنسخ الاحتياطي التلقائي (مجلد STE BELHAJ SUD - Backup).',
      'Link Google Drive to this company email for automatic backups (folder STE BELHAJ SUD - Backup).'
    ),
    t(
      'Utilisez une ligne téléphonique et WhatsApp dédiée à l’entreprise (05 28 26 79 86 / 06 61 80 76 80).',
      'استخدم رقم هاتف وواتساب مخصصين للشركة (05 28 26 79 86 / 06 61 80 76 80).',
      'Use a dedicated business phone line and WhatsApp (05 28 26 79 86 / 06 61 80 76 80).'
    ),
    t(
      'Affichez sur chaque facture : logo STE BELHAJ SUD, adresse Agadir (Hay TILILA N°1207 , TIKIOUINE), téléphone + WhatsApp, ICE, RC, IF et RIB pro.',
      'أظهر على كل فاتورة: شعار STE BELHAJ SUD، عنوان أكادير (Hay TILILA N°1207 , TIKIOUINE)، الهاتف + واتساب، ICE، RC، IF والحساب البنكي المهني RIB.',
      'Display on every invoice: STE BELHAJ SUD logo, Agadir address (Hay TILILA N°1207 , TIKIOUINE), phone + WhatsApp, ICE, RC, IF and business bank RIB.'
    ),
  ];
  const donts = [
    t(
      'Ne mettez jamais vos codes PIN personnels ou mots de passe privés.',
      'لا تضع أبدًا رموز PIN الشخصية أو كلمات المرور الخاصة بك.',
      'Never use personal PIN codes or private passwords.'
    ),
    t(
      'N’utilisez pas votre email personnel ou votre Drive familial pour les sauvegardes.',
      'لا تستخدم بريدك الشخصي أو Drive العائلي لحفظ النسخ الاحتياطية.',
      'Do not use your personal email or family Drive for company backups.'
    ),
    t(
      'N’utilisez pas votre RIB personnel ni votre numéro privé sur les factures clients.',
      'لا تستخدم رقمك البنكي الشخصي أو هاتفك الخاص على فواتير العملاء.',
      'Do not put your personal bank RIB or private phone number on client invoices.'
    ),
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Conseils Infos Société', 'نصائح بيانات الشركة', 'Company Info Best Practices')}
        </h1>
        <p className="text-xs sm:text-sm text-[#64748B]">
          {t(
            'Pour que STE BELHAJ SUD reste 100% indépendante et professionnelle',
            'حتى تبقى STE BELHAJ SUD مستقلة واحترافية بنسبة 100%',
            'So STE BELHAJ SUD stays 100% independent and professional'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="mx-card p-6 space-y-3">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] leading-[1.5] text-start inline-flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#1A3A7A]" /> {t('À FAIRE (Recommandé)', 'ينصح بالقيام به', 'DO (Recommended)')}
          </h2>
          <ul className="space-y-2.5 text-sm text-[#334155]">
            {dos.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4]">
                <Lightbulb className="w-4 h-4 text-[#1A3A7A] mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-card p-6 space-y-3">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] leading-[1.5] text-start inline-flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-[#FF7A00]" /> {t('À ÉVITER', 'يُنصح بتجنبه', 'AVOID')}
          </h2>
          <ul className="space-y-2.5 text-sm text-[#334155]">
            {donts.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F2F6FC]/70 border border-[#C7D6EA]/80">
                <AlertCircle className="w-4 h-4 text-[#FF7A00] mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
