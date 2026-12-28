import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Upload,
} from 'lucide-react';
import { useApp } from '../store';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

const ERP_STORAGE_KEY = 'motorxia_erp_site2_v2_catalog';

interface ExportEnvelope {
  format: 'ste-belhaj-sud-backup';
  version: number;
  exportedAt: string;
  localStorage: Record<string, string>;
}

interface PendingImport {
  fileName: string;
  entries: Record<string, string>;
  exportedAt?: string;
  keyCount: number;
}

function buildLocalStorageBackup(): string {
  const dump: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    const value = window.localStorage.getItem(key);
    if (value !== null) {
      dump[key] = value;
    }
  }
  const envelope: ExportEnvelope = {
    format: 'ste-belhaj-sud-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    localStorage: dump,
  };
  return JSON.stringify(envelope, null, 2);
}

function parseImportJson(rawText: string): { entries: Record<string, string>; exportedAt?: string } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;

  // Case 1: Standard envelope { format: 'ste-belhaj-sud-backup', localStorage: { ... } }
  if (obj.localStorage && typeof obj.localStorage === 'object' && !Array.isArray(obj.localStorage)) {
    const entries: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.localStorage as Record<string, unknown>)) {
      entries[k] = typeof v === 'string' ? v : JSON.stringify(v);
    }
    if (Object.keys(entries).length === 0) return null;
    return {
      entries,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
    };
  }

  // Case 2: Raw ERP AppState object (contains users & products arrays)
  if (Array.isArray(obj.users) && Array.isArray(obj.products)) {
    return {
      entries: {
        [ERP_STORAGE_KEY]: JSON.stringify(obj),
      },
    };
  }

  // Case 3: Plain map of localStorage key -> value
  const entries: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    entries[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  if (Object.keys(entries).length === 0) return null;
  return { entries };
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

interface DataTransferPanelProps {
  compact?: boolean;
}

export const DataTransferPanel: React.FC<DataTransferPanelProps> = ({ compact = false }) => {
  const { showToast, addSecurityLog, t } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);

  const handleExport = () => {
    try {
      const json = buildLocalStorageBackup();
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ste-belhaj-sud-donnees-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      addSecurityLog('Export données JSON', `Fichier ste-belhaj-sud-donnees-${dateStr}.json`);
      showToast(
        t('Données exportées en JSON avec succès', 'تم تصدير البيانات بصيغة JSON بنجاح', 'Data exported as JSON successfully'),
        'success'
      );
    } catch {
      showToast(
        t('Erreur lors de l’export des données', 'حدث خطأ أثناء تصدير البيانات', 'Error exporting data'),
        'error'
      );
    }
  };

  const handleCopy = async () => {
    try {
      const json = buildLocalStorageBackup();
      const ok = await copyTextToClipboard(json);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
        showToast(
          t('Données JSON copiées dans le presse-papiers', 'تم نسخ بيانات JSON إلى الحافظة', 'JSON data copied to clipboard'),
          'success'
        );
      } else {
        showToast(
          t('Impossible de copier automatiquement', 'تعذر النسخ التلقائي', 'Unable to copy automatically'),
          'error'
        );
      }
    } catch {
      showToast(
        t('Impossible de copier les données', 'تعذر نسخ البيانات', 'Unable to copy data'),
        'error'
      );
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const parsed = parseImportJson(content);
      if (!parsed) {
        showToast(
          t('Fichier JSON invalide ou vide', 'ملف JSON غير صالح أو فارغ', 'Invalid or empty JSON file'),
          'error'
        );
        return;
      }
      setPendingImport({
        fileName: file.name,
        entries: parsed.entries,
        exportedAt: parsed.exportedAt,
        keyCount: Object.keys(parsed.entries).length,
      });
    };
    reader.onerror = () => {
      showToast(
        t('Impossible de lire le fichier sélectionné', 'تعذر قراءة الملف المحدد', 'Unable to read selected file'),
        'error'
      );
    };
    reader.readAsText(file);
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    try {
      window.localStorage.clear();
      for (const [key, value] of Object.entries(pendingImport.entries)) {
        window.localStorage.setItem(key, value);
      }
      setPendingImport(null);
      showToast(
        t('Données restaurées — rechargement...', 'تمت استعادة البيانات — جاري إعادة التحميل...', 'Data restored — reloading...'),
        'success'
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 350);
    } catch {
      showToast(
        t('Erreur lors de la restauration (espace local insuffisant)', 'حدث خطأ أثناء استعادة البيانات', 'Error restoring data (storage quota exceeded)'),
        'error'
      );
    }
  };

  return (
    <>
      <div
        className={`rounded-2xl border border-[#D6E2F0] dark:border-white/15 bg-[#F2F6FC] dark:bg-white/5 ${
          compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
        }`}
      >
        <div className="space-y-0.5">
          <div className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-[#0F2A4A] dark:text-white`}>
            {t(
              'Sauvegarde & Transfert des données (JSON)',
              'النسخ الاحتياطي ونقل البيانات (JSON)',
              'Data Backup & Transfer (JSON)'
            )}
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-slate-300">
            {t(
              'Exportez, copiez ou restaurez toutes les données locales (profil, clients, produits, commandes, finances, rôles).',
              'صدّر أو انسخ أو استعد جميع البيانات المحلية (الملف الشخصي، العملاء، المنتجات، الطلبات، المالية، الأدوار).',
              'Export, copy, or restore all local data (profile, clients, products, orders, finances, roles).'
            )}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileSelected}
          className="hidden"
        />

        <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-3' : 'sm:grid-cols-3'} gap-2`}>
          <button
            type="button"
            onClick={handleExport}
            className="mx-btn-primary px-3 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t('Exporter mes données', 'تصدير بياناتي', 'Export my data')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2.5 rounded-[14px] border-2 border-[#1A3A7A] bg-white dark:bg-[#163063] hover:bg-[#1A3A7A] text-[#1A3A7A] dark:text-white hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>{t('Importer mes données', 'استيراد بياناتي', 'Import my data')}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="mx-btn-outline px-3 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 shrink-0 text-[#FF7A00]" />
            )}
            <span>
              {copied
                ? t('Données copiées', 'تم النسخ', 'Copied')
                : t('Copier les données', 'نسخ البيانات', 'Copy data')}
            </span>
          </button>
        </div>
      </div>

      {/* Mandatory Confirmation Modal before Import */}
      {pendingImport && (
        <ModalPortal
          onClose={() => setPendingImport(null)}
          ariaLabel={t('Confirmer l’import', 'تأكيد الاستيراد', 'Confirm import')}
          zIndexClass="z-[150]"
          overlayClassName="no-print bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-md overflow-hidden shadow-2xl text-xs"
          >
            <div className="px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-5 h-5 text-[#FF7A00] shrink-0" />
                <h3 className="text-[15px] font-bold text-[#0F2A4A] dark:text-white truncate">
                  {t('Confirmer l’import', 'تأكيد الاستيراد', 'Confirm import')}
                </h3>
              </div>
              <ModalCloseButton
                onClick={() => setPendingImport(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>

            <div className="p-5 space-y-3">
              <div className="p-3.5 rounded-xl bg-[#FFF4E8] border border-[#FF7A00]/40 text-[#0F2A4A] font-bold text-sm leading-snug">
                {t(
                  'Attention, l’import va remplacer les données actuelles',
                  'تنبيه: الاستيراد سيعوّض البيانات الحالية',
                  'Warning: importing will replace your current data'
                )}
              </div>

              <div className="rounded-xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2EAF4] dark:border-white/10 p-3 space-y-1 text-[#475569] dark:text-slate-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{t('Fichier', 'الملف', 'File')}</span>
                  <span className="font-bold text-[#0F2A4A] dark:text-white truncate max-w-[220px]">
                    {pendingImport.fileName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{t('Éléments trouvés', 'العناصر الموجودة', 'Items found')}</span>
                  <span className="font-bold tabular-nums text-[#0F2A4A] dark:text-white">
                    {pendingImport.keyCount}
                  </span>
                </div>
                {pendingImport.exportedAt && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{t('Date d’export', 'تاريخ التصدير', 'Export date')}</span>
                    <span className="tabular-nums text-[#0F2A4A] dark:text-white">
                      {pendingImport.exportedAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-[#64748B]">
                {t(
                  'La page se rechargera automatiquement après la restauration.',
                  'ستُعاد تحميل الصفحة تلقائيًا بعد استعادة البيانات.',
                  'The page will reload automatically after restoring.'
                )}
              </p>
            </div>

            <div className="flex justify-end gap-2 px-5 py-3.5 bg-white dark:bg-[#163063] border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="mx-btn-outline px-4 py-2 font-semibold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={confirmImport}
                className="mx-btn-primary px-5 py-2 font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t('Confirmer l’import', 'تأكيد الاستيراد', 'Confirm import')}</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
