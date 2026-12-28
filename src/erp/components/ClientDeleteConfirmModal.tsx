import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Client } from '../types';
import { formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

interface ClientDeleteConfirmModalProps {
  client: Client | null;
  onCancel: () => void;
  onConfirmDelete: (client: Client) => void;
}

export const ClientDeleteConfirmModal: React.FC<ClientDeleteConfirmModalProps> = ({
  client,
  onCancel,
  onConfirmDelete,
}) => {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    setConfirmed(false);
  }, [client?.id]);

  if (!client) return null;

  const hasDebt = Math.max(0, Number(client.debt) || 0) > 0;
  const canDelete = !hasDebt || confirmed;

  return (
    <ModalPortal
      onClose={onCancel}
      role="alertdialog"
      ariaLabel={`Supprimer ${client.name}`}
      zIndexClass="z-[115]"
      overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-red-200 dark:border-red-400/30 w-full max-w-md max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden"
      >
        <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-500/20 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5 text-red-600 dark:text-red-300" />
            </div>
            <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug truncate">
              Supprimer {client.name} ?
            </h3>
          </div>
          <ModalCloseButton onClick={onCancel} label="Fermer" />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-sm">
          <p className="text-[#0F2A4A] dark:text-slate-100 leading-relaxed font-medium">
            Es-tu sûr de vouloir supprimer le client <strong>{client.name}</strong> ? Cette action
            est irréversible. Il a <strong>{client.purchasesCount}</strong> achat
            {client.purchasesCount > 1 ? 's' : ''}, Dette :{' '}
            <strong className={hasDebt ? 'text-red-600 dark:text-red-400' : ''}>
              {formatMAD(client.debt)}
            </strong>
            .
          </p>

          <div className="grid grid-cols-2 gap-2.5 bg-[#F8FAFD] dark:bg-[#0F2349] rounded-[14px] p-3.5 border border-[#E8ECF1] dark:border-white/10 text-xs tabular-nums">
            <div>
              <div className="text-[#64748B] dark:text-slate-300">Total Achats</div>
              <div className="font-bold text-[#0F2A4A] dark:text-white mt-0.5">
                {formatMAD(client.totalSpent)} ({client.purchasesCount})
              </div>
            </div>
            <div>
              <div className="text-[#64748B] dark:text-slate-300">Dette Actuelle</div>
              <div
                className={`font-bold mt-0.5 ${
                  hasDebt ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatMAD(client.debt)}
              </div>
            </div>
          </div>

          {hasDebt && (
            <div className="rounded-[14px] bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-400/40 p-3.5 space-y-3">
              <div className="flex items-start gap-2 text-xs font-bold text-red-700 dark:text-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Attention : ce client possède une dette impayée de {formatMAD(client.debt)}.
                  Veuillez cocher la case ci-dessous pour confirmer la suppression.
                </span>
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer select-none bg-white dark:bg-[#0F2349] border border-red-200 dark:border-red-400/30 rounded-[10px] px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="w-4 h-4 accent-red-600 rounded cursor-pointer shrink-0"
                />
                <span className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Je confirme
                </span>
              </label>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-t border-[#EEF1F5] dark:border-white/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => canDelete && onConfirmDelete(client)}
            className="px-5 py-2.5 rounded-[12px] bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Oui, Supprimer
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
