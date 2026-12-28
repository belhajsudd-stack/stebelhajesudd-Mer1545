import React from 'react';
import { AlertTriangle, Lock, Trash2 } from 'lucide-react';
import { Worker } from '../types';
import { formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { canDeleteWorker } from '../utils/workerUtils';

interface WorkerDeleteConfirmModalProps {
  worker: Worker | null;
  onCancel: () => void;
  onConfirmDelete: (worker: Worker) => void;
}

export const WorkerDeleteConfirmModal: React.FC<WorkerDeleteConfirmModalProps> = ({
  worker,
  onCancel,
  onConfirmDelete,
}) => {
  if (!worker) return null;

  const { allowed, netDue, advances } = canDeleteWorker(worker);

  return (
    <ModalPortal
      onClose={onCancel}
      role="alertdialog"
      ariaLabel={`Supprimer ${worker.name}`}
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
              {allowed ? (
                <Trash2 className="w-5 h-5 text-red-600 dark:text-red-300" />
              ) : (
                <Lock className="w-5 h-5 text-red-600 dark:text-red-300" />
              )}
            </div>
            <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug truncate">
              Supprimer {worker.name} ?
            </h3>
          </div>
          <ModalCloseButton onClick={onCancel} label="Fermer" />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-sm">
          <p className="text-[#0F2A4A] dark:text-slate-100 leading-relaxed font-medium">
            Voulez-vous vraiment supprimer <strong>{worker.name}</strong> ? Il a Salaire Reste à
            payer :{' '}
            <strong className={netDue > 0 ? 'text-red-600 dark:text-red-400' : ''}>
              {formatMAD(netDue)}
            </strong>
            , Avances :{' '}
            <strong className={advances > 0 ? 'text-red-600 dark:text-red-400' : ''}>
              {formatMAD(advances)}
            </strong>
            , Congés restants : <strong>{worker.leaveDaysLeft} jours</strong>.
          </p>

          <div className="grid grid-cols-3 gap-2 bg-[#F8FAFD] dark:bg-[#0F2349] rounded-[14px] p-3 border border-[#E8ECF1] dark:border-white/10 text-xs tabular-nums">
            <div className="min-w-0">
              <div className="text-[#64748B] dark:text-slate-300 text-[10px]">Reste à payer</div>
              <div
                className={`font-bold mt-0.5 truncate ${
                  netDue > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatMAD(netDue)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[#64748B] dark:text-slate-300 text-[10px]">Avances</div>
              <div
                className={`font-bold mt-0.5 truncate ${
                  advances > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatMAD(advances)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[#64748B] dark:text-slate-300 text-[10px]">Congés</div>
              <div className="font-bold text-[#0F2A4A] dark:text-white mt-0.5 truncate">
                {worker.leaveDaysLeft} j
              </div>
            </div>
          </div>

          {!allowed && (
            <div className="rounded-[14px] bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-400/40 p-3.5 flex items-start gap-2.5 text-xs font-bold text-red-700 dark:text-red-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Impossible de supprimer, il faut d&apos;abord régler son solde.</span>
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
            disabled={!allowed}
            onClick={() => allowed && onConfirmDelete(worker)}
            className="px-5 py-2.5 rounded-[12px] bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Supprimer définitivement
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
