import React from 'react';
import { AlertTriangle, Check, Trash2 } from 'lucide-react';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  message: string;
  details?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  zIndexClass?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  open,
  title,
  message,
  details,
  confirmLabel,
  cancelLabel = 'Annuler',
  variant = 'danger',
  zIndexClass = 'z-[130]',
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  const isDanger = variant === 'danger';
  const resolvedConfirmLabel =
    confirmLabel || (isDanger ? 'Oui, Supprimer' : 'Oui, Modifier');

  return (
    <ModalPortal
      onClose={onCancel}
      role="alertdialog"
      ariaLabel={title}
      zIndexClass={zIndexClass}
      overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border w-full max-w-md overflow-hidden ${
          isDanger
            ? 'border-red-200 dark:border-red-400/30'
            : 'border-[#E2E8F0] dark:border-white/10'
        }`}
      >
        <div className="px-5 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-300'
                  : 'bg-[#FF7A00]/15 text-[#FF7A00]'
              }`}
            >
              {isDanger ? (
                <Trash2 className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug break-words">
              {title}
            </h3>
          </div>
          <ModalCloseButton onClick={onCancel} label={cancelLabel} />
        </div>

        <div className="p-5 space-y-2.5 text-sm">
          <p className="text-[#0F2A4A] dark:text-slate-100 font-medium leading-relaxed break-words">
            {message}
          </p>
          {details && (
            <p className="text-xs text-[#64748B] dark:text-slate-300 bg-[#F8FAFD] dark:bg-white/5 border border-[#E8ECF1] dark:border-white/10 rounded-xl px-3 py-2 break-words">
              {details}
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#EEF1F5] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/50 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-[12px] bg-white dark:bg-white/10 border border-[#CBD5E1] dark:border-white/20 hover:bg-[#F2F4F7] text-[#0F2A4A] dark:text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-[12px] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isDanger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#FF7A00] hover:bg-[#E86E00]'
            }`}
          >
            {isDanger ? <Trash2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            {resolvedConfirmLabel}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
