import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useApp } from '../store';

// Global ref-counted scroll lock and LIFO stack for stacked modals
let openModalCount = 0;
let savedBodyOverflow = '';
const modalStack: symbol[] = [];

const lockBodyScroll = () => {
  if (typeof document === 'undefined') return;
  if (openModalCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  openModalCount += 1;
};

const unlockBodyScroll = () => {
  if (typeof document === 'undefined') return;
  openModalCount = Math.max(0, openModalCount - 1);
  if (openModalCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
  }
};

export interface ModalCloseButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

/**
 * Standard global close button: minimum 40x40px, light grey circle background,
 * navy X icon, always high-contrast and visible on both mobile and desktop.
 */
export const ModalCloseButton: React.FC<ModalCloseButtonProps> = ({
  onClick,
  label = 'Fermer',
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={`${label} (ESC)`}
    className={`w-10 h-10 min-w-[40px] min-h-[40px] shrink-0 rounded-full bg-[#F2F4F7] hover:bg-[#E2E8F0] active:bg-[#CBD5E1] text-[#0F2A4A] border border-[#DCE3EC] shadow-sm flex items-center justify-center transition-colors cursor-pointer ${className}`}
  >
    <X className="w-5 h-5 stroke-[2.5]" />
  </button>
);

export interface ModalPortalProps {
  onClose: () => void;
  children: React.ReactNode;
  zIndexClass?: string;
  overlayClassName?: string;
  ariaLabel?: string;
  role?: 'dialog' | 'alertdialog';
}

/**
 * Renders a modal directly into document.body (never trapped behind the fixed header)
 * with click-outside, ESC key (LIFO-safe for stacked modals), Back-button close,
 * and ref-counted body scroll lock.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({
  onClose,
  children,
  zIndexClass = 'z-[90]',
  overlayClassName = 'bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4',
  ariaLabel,
  role = 'dialog',
}) => {
  const { registerBackInterceptor } = useApp();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const token = Symbol('modal');
    modalStack.push(token);
    lockBodyScroll();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modalStack[modalStack.length - 1] !== token) return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    const unregisterBack = registerBackInterceptor(() => {
      if (modalStack[modalStack.length - 1] !== token) return false;
      onCloseRef.current();
      return true;
    });

    return () => {
      const idx = modalStack.indexOf(token);
      if (idx !== -1) modalStack.splice(idx, 1);
      window.removeEventListener('keydown', handleKeyDown, true);
      unregisterBack();
      unlockBodyScroll();
    };
  }, [registerBackInterceptor]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role={role}
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCloseRef.current();
        }
      }}
      className={`fixed inset-0 ${zIndexClass} ${overlayClassName}`}
    >
      {children}
    </div>,
    document.body
  );
};

export interface DiscardConfirmDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title?: string;
  description?: string;
  yesLabel?: string;
  noLabel?: string;
}

export const DiscardConfirmDialog: React.FC<DiscardConfirmDialogProps> = ({
  open,
  onCancel,
  onConfirm,
  title = 'Quitter sans enregistrer ?',
  description = 'Vos modifications non enregistrées seront perdues.',
  yesLabel = 'Oui',
  noLabel = 'Non',
}) => {
  if (!open) return null;
  return (
    <ModalPortal
      onClose={onCancel}
      role="alertdialog"
      ariaLabel={title}
      zIndexClass="z-[125]"
      overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#FF7A00]/12 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#FF7A00]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                {title}
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">
                {description}
              </p>
            </div>
          </div>
          <ModalCloseButton onClick={onCancel} label={noLabel} />
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] cursor-pointer"
          >
            {noLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-5 py-2 rounded-[10px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
          >
            {yesLabel}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
