import React, { useEffect, useState } from 'react';
import { Check, Download, Trash2, X } from 'lucide-react';
import { useApp } from '../store';
import { ModalPortal } from './ModalPortal';

export interface SelectedSummaryItem {
  id: string;
  nom: string;
}

const LONG_PRESS_MS = 500;
const LONG_PRESS_MOVE_PX = 10;
const CLICK_SUPPRESS_MS = 700;

let activeLongPressTimer: ReturnType<typeof setTimeout> | null = null;
let longPressStartPos: { x: number; y: number } | null = null;
let lastLongPressAt = 0;

function clearActiveLongPress() {
  if (activeLongPressTimer !== null) {
    clearTimeout(activeLongPressTimer);
    activeLongPressTimer = null;
  }
  longPressStartPos = null;
}

function isIgnoredInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const control = target.closest('button, a, input, select, textarea');
  if (!control) return false;
  // Allow card-level open triggers (e.g. product image preview button) to participate in Ctrl+Click & Long Press
  if (control.hasAttribute('data-card-open')) return false;
  return true;
}

function triggerSelectHaptic(ms = 50) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported or blocked haptics
  }
}

export interface SelectionGestureOptions {
  onToggle: () => void;
  hasSelection: boolean;
  enabled?: boolean;
}

/**
 * Shared React gesture props for selectable cards and table rows:
 * - PC: Ctrl+Click / Cmd+Click toggles selection immediately (without opening details)
 * - Selection mode: plain click on card body toggles selection (ignoring buttons/links/inputs)
 * - Mobile / Touch: 500ms Long Press triggers selection + subtle vibration and suppresses trailing click
 */
export function getSelectionGestureProps({
  onToggle,
  hasSelection,
  enabled = true,
}: SelectionGestureOptions) {
  if (!enabled) return {};

  return {
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if (Date.now() - lastLongPressAt < CLICK_SUPPRESS_MS) {
        e.preventDefault();
        e.stopPropagation();
        lastLongPressAt = 0;
        return;
      }

      if (isIgnoredInteractiveTarget(e.target)) return;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        triggerSelectHaptic(35);
        onToggle();
        return;
      }

      if (hasSelection) {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }
    },
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      clearActiveLongPress();
      if (e.touches.length !== 1) return;
      if (isIgnoredInteractiveTarget(e.target)) return;

      const touch = e.touches[0];
      longPressStartPos = { x: touch.clientX, y: touch.clientY };

      activeLongPressTimer = setTimeout(() => {
        activeLongPressTimer = null;
        longPressStartPos = null;
        lastLongPressAt = Date.now();
        triggerSelectHaptic(50);
        onToggle();
      }, LONG_PRESS_MS);
    },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => {
      if (!activeLongPressTimer || !longPressStartPos || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - longPressStartPos.x);
      const dy = Math.abs(touch.clientY - longPressStartPos.y);
      if (dx > LONG_PRESS_MOVE_PX || dy > LONG_PRESS_MOVE_PX) {
        clearActiveLongPress();
      }
    },
    onTouchEnd: () => {
      clearActiveLongPress();
    },
    onTouchCancel: () => {
      clearActiveLongPress();
    },
  };
}

interface SelectCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  label?: string;
  className?: string;
}

export const SelectCheckbox: React.FC<SelectCheckboxProps> = ({
  checked,
  onToggle,
  label = 'Sélectionner',
  className = '',
}) => (
  <button
    type="button"
    onTouchStart={(e) => e.stopPropagation()}
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    aria-label={label}
    aria-pressed={checked}
    title={label}
    className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer ${
      checked
        ? 'bg-[#FF7A00] border-[#FF7A00] text-white shadow-xs'
        : 'bg-white border-[#CBD5E1] text-transparent hover:border-[#FF7A00] hover:text-[#FF7A00]/40'
    } ${className}`}
  >
    <Check className="w-3.5 h-3.5 stroke-[3]" />
  </button>
);

interface GlobalSelectionBarProps {
  items: SelectedSummaryItem[];
  pageLabel: string;
  typeLabel: string;
  canDelete?: boolean;
  onDeleteConfirm: () => void;
  onExport?: () => void;
  onClear: () => void;
}

export const GlobalSelectionBar: React.FC<GlobalSelectionBarProps> = ({
  items,
  pageLabel,
  typeLabel,
  canDelete = true,
  onDeleteConfirm,
  onExport,
  onClear,
}) => {
  const { t } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (items.length === 0 || confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items.length, confirmOpen, onClear]);

  if (items.length === 0) return null;

  return (
    <>
      <div
        id="barSelectionGlobal"
        role="region"
        aria-label={t('Sélection globale', 'تحديد جماعي', 'Bulk selection')}
        className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 bg-[#0F2A44] text-white px-4 py-3 rounded-2xl shadow-2xl border border-white/15 z-[100] w-[95%] max-w-[700px]"
      >
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-1 rounded-full bg-[#FF7A00] text-white text-xs font-black tabular-nums shrink-0">
              {items.length}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm leading-tight truncate">
                  {items.length}{' '}
                  {items.length > 1
                    ? t('sélectionnés', 'محدد', 'selected')
                    : t('sélectionné', 'محدد', 'selected')}{' '}
                  — {pageLabel}
                </span>
                <span className="text-[11px] text-white/70 hidden sm:inline whitespace-nowrap">
                  {t('PC: Ctrl + Clic · Échap', 'الحاسوب: Ctrl + ضغطة · Échap', 'PC: Ctrl + Click · Esc')}
                </span>
                <span className="text-[11px] text-white/70 sm:hidden whitespace-nowrap">
                  {t('Téléphone: Long Press', 'الهاتف: ضغطة مطولة', 'Phone: Long Press')}
                </span>
              </div>
              <div className="text-[11px] text-white/75 truncate">
                {t('Page', 'الصفحة', 'Page')}: {pageLabel} | {t('Type', 'النوع', 'Type')}: {typeLabel}
              </div>
            </div>
          </div>

          <div className="flex gap-2 flex-wrap items-center">
            {canDelete && (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('Supprimer', 'حذف', 'Delete')}</span>
              </button>
            )}
            {onExport && (
              <button
                type="button"
                onClick={onExport}
                className="bg-white hover:bg-slate-100 text-[#0F2A4A] px-3.5 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('Exporter', 'تصدير', 'Export')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClear}
              className="bg-white/20 hover:bg-white/30 text-white px-3 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t('Annuler', 'إلغاء', 'Cancel')}</span>
            </button>
          </div>
        </div>
      </div>

      {confirmOpen && (
        <ModalPortal
          onClose={() => setConfirmOpen(false)}
          ariaLabel={t('Confirmer la suppression', 'تأكيد الحذف', 'Confirm deletion')}
          zIndexClass="z-[140]"
          overlayClassName="bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-white w-full max-w-[430px] rounded-3xl p-5 text-center shadow-2xl border border-[#E2EAF4]"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
              <Trash2 className="w-7 h-7 text-red-600" />
            </div>
            <h3 className="font-black text-lg text-[#0F2A4A] mt-3">
              {t('Êtes-vous sûr de vouloir supprimer ?', 'واش متأكد بغيتي تمسح؟', 'Are you sure you want to delete?')}
            </h3>
            <p className="text-sm text-[#64748B] mt-1">
              {t(
                `${items.length} élément(s) de "${pageLabel}" vont aller dans la Corbeille (pas de suppression définitive).`,
                `غادي يمشيو ${items.length} عنصر لـ Corbeille من صفحة ${pageLabel}، ماشي مسح نهائي.`,
                `${items.length} item(s) from "${pageLabel}" will move to Trash (not permanently deleted).`
              )}
            </p>
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 text-sm text-start mt-3">
              <b className="text-[#9A3412] text-xs">
                {t('Éléments concernés :', 'غادي يتمسحو:', 'Items to move to Trash:')}
              </b>
              <div className="mt-1.5 text-[#334155] text-xs max-h-36 overflow-y-auto space-y-1">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">• {typeLabel} : {item.nom}</span>
                    <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">{item.id}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#9A3412]/85 mt-2.5 font-medium">
                {t(
                  'Astuce : vous pouvez les restaurer depuis Paramètres > Corbeille.',
                  'تقدر ترجعهم من بعد من الإعدادات > Corbeille',
                  'Tip: you can restore them later from Settings > Trash.'
                )}
              </p>
            </div>
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="flex-1 bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F2A4A] py-3 rounded-xl font-bold text-sm transition-colors cursor-pointer"
              >
                {t('Non, les garder', 'لا، خليهم', 'No, keep them')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onDeleteConfirm();
                }}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-3 rounded-xl font-black text-sm transition-colors cursor-pointer"
              >
                {t('Oui, supprimer', 'اه، مسحهم', 'Yes, delete')}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
