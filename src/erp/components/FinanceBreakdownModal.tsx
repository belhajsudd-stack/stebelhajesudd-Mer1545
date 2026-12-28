import React from 'react';
import { ChevronRight } from 'lucide-react';
import { formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

export interface BreakdownRow {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeClass?: string;
  amount: number;
  amountPrefix?: string;
  amountClass?: string;
  meta?: string;
  onClick?: () => void;
}

interface FinanceBreakdownModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  totalLabel?: string;
  totalAmount: number;
  totalPrefix?: string;
  rows: BreakdownRow[];
  emptyMessage?: string;
  footerActionLabel?: string;
  onFooterAction?: () => void;
  onClose: () => void;
}

export const FinanceBreakdownModal: React.FC<FinanceBreakdownModalProps> = ({
  open,
  title,
  subtitle,
  totalLabel = 'TOTAL',
  totalAmount,
  totalPrefix = '',
  rows,
  emptyMessage = 'Aucun détail disponible pour ce montant.',
  footerActionLabel,
  onFooterAction,
  onClose,
}) => {
  if (!open) return null;

  return (
    <ModalPortal
      onClose={onClose}
      ariaLabel={title}
      overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#163063] w-full sm:max-w-xl rounded-t-[24px] sm:rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header with 40x40px X button */}
        <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#0F2A4A] dark:text-white leading-snug break-words">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#64748B] dark:text-slate-300 mt-0.5 break-words">
                {subtitle}
              </p>
            )}
          </div>
          <ModalCloseButton onClick={onClose} />
        </div>

        {/* Total Summary Banner */}
        <div className="shrink-0 mx-4 sm:mx-6 mt-4 rounded-[14px] bg-[#0F2A4A] text-white px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wide text-white/70">
              {totalLabel}
            </div>
            <div className="text-xs text-white/80 tabular-nums">
              {rows.length} ligne{rows.length > 1 ? 's' : ''}
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-[#FF9D42] break-words text-end">
            {totalPrefix}
            {formatMAD(totalAmount)}
          </div>
        </div>

        {/* Breakdown Rows */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-2.5">
          {rows.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#64748B] rounded-[14px] border border-dashed border-[#CBD5E1] dark:border-white/20">
              {emptyMessage}
            </div>
          ) : (
            rows.map((row) => {
              const Wrapper = row.onClick ? 'button' : 'div';
              return (
                <Wrapper
                  key={row.id}
                  {...(row.onClick
                    ? {
                        type: 'button' as const,
                        onClick: () => {
                          row.onClick?.();
                          onClose();
                        },
                      }
                    : {})}
                  className={`w-full text-start rounded-[14px] border border-[#E2E8F0] dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0F2349]/60 px-3.5 py-3 flex items-center justify-between gap-3 ${
                    row.onClick
                      ? 'hover:border-[#FF7A00] hover:bg-[#FFF8F2] dark:hover:bg-white/10 transition cursor-pointer'
                      : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-xs sm:text-sm font-bold text-[#0F2A4A] dark:text-white break-words">
                        {row.title}
                      </span>
                      {row.badge && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            row.badgeClass || 'bg-[#0F2A4A]/10 text-[#0F2A4A] dark:bg-white/15 dark:text-white'
                          }`}
                        >
                          {row.badge}
                        </span>
                      )}
                    </div>
                    {row.subtitle && (
                      <div className="text-[11px] text-[#64748B] dark:text-slate-300 break-words">
                        {row.subtitle}
                      </div>
                    )}
                    {row.meta && (
                      <div className="text-[10px] font-semibold text-[#475569] dark:text-slate-400 break-words">
                        {row.meta}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap ${
                        row.amountClass || 'text-[#0F2A4A] dark:text-white'
                      }`}
                    >
                      {row.amountPrefix || ''}
                      {formatMAD(row.amount)}
                    </span>
                    {row.onClick && <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />}
                  </div>
                </Wrapper>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-[#0F2349] border-t border-[#E8ECF1] dark:border-white/10 flex flex-wrap items-center justify-end gap-2">
          {footerActionLabel && onFooterAction && (
            <button
              type="button"
              onClick={() => {
                onFooterAction();
                onClose();
              }}
              className="px-4 py-2 rounded-[10px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
            >
              {footerActionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[10px] bg-[#0F2A4A] text-white text-xs font-bold cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
