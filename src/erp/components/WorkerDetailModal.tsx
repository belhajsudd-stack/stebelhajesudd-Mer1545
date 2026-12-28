import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileText,
  History,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Shield,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Worker, WorkerPaymentMode, WorkerStatus } from '../types';
import { formatMAD, todayDate } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { getTelHref, getWhatsAppHref } from '../utils/clientUtils';
import {
  calcWorkerComputedNet,
  calcWorkerGross,
  calcWorkerNetDue,
  getMonthAttendancePreview,
  getWorkerCddAlert,
  getWorkerEffectiveStatus,
  getWorkerInitials,
  getWorkerStatusBadge,
} from '../utils/workerUtils';

interface WorkerDetailModalProps {
  worker: Worker;
  isOwner: boolean;
  canMarkAttendance?: boolean;
  canSeeSalaries: boolean;
  isWorkerSelf: boolean;
  onClose: () => void;
  onEdit: (worker: Worker) => void;
  onDelete: (worker: Worker) => void;
  onToggleStatus: (worker: Worker, nextStatus: WorkerStatus) => void;
  onRequestAdvance: (worker: Worker) => void;
  onPaySalary: (worker: Worker, amount: number, mode: WorkerPaymentMode, note: string) => void;
  onContractAction: (worker: Worker) => void;
  onSubmitLeave: (worker: Worker, days: number, reason: string, approveImmediately: boolean) => void;
  onRepayAdvance: (worker: Worker, amount: number) => void;
}

export const WorkerDetailModal: React.FC<WorkerDetailModalProps> = ({
  worker,
  isOwner,
  canMarkAttendance,
  canSeeSalaries,
  isWorkerSelf,
  onClose,
  onEdit,
  onDelete,
  onToggleStatus,
  onRequestAdvance,
  onPaySalary,
  onContractAction,
  onSubmitLeave,
  onRepayAdvance,
}) => {
  const payrollHistoryRef = useRef<HTMLDivElement>(null);

  // Pay salary sub-modal + mandatory confirm
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payMode, setPayMode] = useState<WorkerPaymentMode>(worker.paymentMode || 'Espèces');
  const [payNote, setPayNote] = useState('');
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);

  // Leave sub-modal + mandatory confirm
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveDays, setLeaveDays] = useState('2');
  const [leaveReason, setLeaveReason] = useState('');
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  // Contract confirmation
  const [confirmContractOpen, setConfirmContractOpen] = useState(false);

  // Repay advance confirmation
  const [repayOpen, setRepayOpen] = useState(false);
  const [repayAmount, setRepayAmount] = useState('');
  const [confirmRepayOpen, setConfirmRepayOpen] = useState(false);

  const status = getWorkerEffectiveStatus(worker);
  const statusBadge = getWorkerStatusBadge(status);
  const gross = calcWorkerGross(worker);
  const computedNet = calcWorkerComputedNet(worker);
  const netDue = calcWorkerNetDue(worker);
  const cddAlert = getWorkerCddAlert(worker);
  const attendance = useMemo(
    () => getMonthAttendancePreview(worker, todayDate()),
    [worker]
  );
  const presentCount = attendance.filter((a) => a.status === 'Présent').length;
  const absentCount = attendance.filter((a) => a.status === 'Absent').length;
  const leaveCount = attendance.filter((a) => a.status === 'Congé').length;

  const telHref = getTelHref(worker.phone);
  const waHref = getWhatsAppHref(worker.whatsapp || worker.phone, `Bonjour ${worker.name}, `);
  const payrollEntries = worker.payrollHistory || [];
  const documents = worker.documents || [];

  const scrollToPayrollHistory = () => {
    payrollHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <ModalPortal
        onClose={onClose}
        ariaLabel={`Fiche employé : ${worker.name}`}
        zIndexClass="z-[95]"
        overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-4xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-[16px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-xl overflow-hidden shrink-0 border-2 border-[#FF7A00]/30 shadow-sm">
                {worker.photo ? (
                  <img src={worker.photo} alt={worker.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{getWorkerInitials(worker.name)}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 dark:bg-white/15 text-[#0F2A4A] dark:text-white text-[11px] font-bold">
                    {worker.type}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FF7A00]/12 text-[#C2410C] dark:text-[#FFA24A] text-[11px] font-bold">
                    {worker.contractType}
                    {worker.contractEnd ? ` · fin ${worker.contractEnd}` : ''}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 ${statusBadge}`}>
                    {status === 'Présent' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : status === 'Absent' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <Calendar className="w-3 h-3" />
                    )}
                    {status}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0F2A4A] dark:text-white leading-tight mt-1 break-words">
                  {worker.name}
                </h2>
                <div className="text-xs text-[#64748B] dark:text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span>{worker.phone}</span>
                  {worker.cin && <span className="font-semibold">CIN : {worker.cin}</span>}
                  {worker.cnss && (
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                      CNSS {worker.cnssNumber ? `: ${worker.cnssNumber}` : 'Oui'}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ModalCloseButton onClick={onClose} label="Fermer" />
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* CDD Alert */}
            {cddAlert && (
              <div className="rounded-[14px] bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-400/40 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{cddAlert.text}</span>
              </div>
            )}

            {/* Quick Action Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {telHref ? (
                <a
                  href={telHref}
                  className="px-3 py-2.5 rounded-[12px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" /> Appeler
                </a>
              ) : (
                <span className="px-3 py-2.5 rounded-[12px] bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> Appeler
                </span>
              )}

              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2.5 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              ) : (
                <span className="px-3 py-2.5 rounded-[12px] bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </span>
              )}

              {isOwner && (
                <button
                  type="button"
                  onClick={() => onEdit(worker)}
                  className="px-3 py-2.5 rounded-[12px] border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#0F2349] hover:bg-[#F2F4F7] text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#FF7A00]" /> Modifier
                </button>
              )}

              {isOwner && (
                <button
                  type="button"
                  disabled={worker.advancesAllowed === false}
                  onClick={() => onRequestAdvance(worker)}
                  title={worker.advancesAllowed === false ? 'Avances désactivées pour cet employé' : 'Ajouter une avance'}
                  className="px-3 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Avance
                </button>
              )}

              {isOwner && canSeeSalaries && (
                <button
                  type="button"
                  onClick={() => {
                    setPayMode(worker.paymentMode || 'Espèces');
                    setPayNote('');
                    setPayModalOpen(true);
                  }}
                  className="px-3 py-2.5 rounded-[12px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" /> Payer Salaire
                </button>
              )}

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setConfirmContractOpen(true)}
                  className="px-3 py-2.5 rounded-[12px] bg-[#F2F4F7] hover:bg-[#E2E8F0] dark:bg-white/10 text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> Contrat
                </button>
              )}

              {(isOwner || isWorkerSelf) && (
                <button
                  type="button"
                  onClick={() => {
                    setLeaveDays('2');
                    setLeaveReason('');
                    setLeaveOpen(true);
                  }}
                  className="px-3 py-2.5 rounded-[12px] bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" /> Congé
                </button>
              )}

              {canSeeSalaries && (
                <button
                  type="button"
                  onClick={scrollToPayrollHistory}
                  className="px-3 py-2.5 rounded-[12px] bg-[#F2F4F7] hover:bg-[#E2E8F0] dark:bg-white/10 text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" /> Historique Paie
                </button>
              )}

              {isOwner && (
                <button
                  type="button"
                  onClick={() => onDelete(worker)}
                  className="px-3 py-2.5 rounded-[12px] bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 dark:bg-red-500/15 dark:border-red-400/30 dark:text-red-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                </button>
              )}
            </div>

            {/* Paie / Calcul Salaire Auto */}
            {canSeeSalaries ? (
              <div className="rounded-[16px] border border-[#FF7A00]/25 bg-[#FFF9F2] dark:bg-[#FF7A00]/10 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A] dark:text-white">
                    <Wallet className="w-4 h-4 text-[#FF7A00]" />
                    Paie &amp; Calcul Salaire Auto ({worker.salaryMode})
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      worker.salaryPaid
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                        : 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200'
                    }`}
                  >
                    {worker.salaryPaid ? 'Solde payé (0 DH dû)' : 'À payer'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs tabular-nums">
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">Jours travaillés</div>
                    <div className="text-base font-bold text-[#0F2A4A] dark:text-white mt-0.5">
                      {worker.daysWorked} j
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">
                      Brut {worker.salaryMode}
                    </div>
                    <div className="text-sm font-bold text-[#0F2A4A] dark:text-white mt-0.5">
                      {formatMAD(gross)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">Déplacement</div>
                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      +{formatMAD(worker.deplacement)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">Primes</div>
                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      +{formatMAD(worker.primes)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">Avances</div>
                    <div className="text-sm font-bold text-[#FF7A00] mt-0.5">
                      −{formatMAD(worker.advances)}
                    </div>
                  </div>
                  <div className="bg-[#0F2A4A] text-white rounded-[12px] p-3">
                    <div className="text-[10px] text-white/75">Reste à payer net</div>
                    <div className="text-base font-bold text-[#FF9B3D] mt-0.5">
                      {formatMAD(netDue)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569] dark:text-slate-300">
                  <span>
                    Mode paiement : <strong>{worker.paymentMode || 'Espèces'}</strong>
                  </span>
                  {worker.bankName && (
                    <span>
                      Banque : <strong>{worker.bankName}</strong>
                    </span>
                  )}
                  {worker.rib && (
                    <span className="tabular-nums">
                      RIB : <strong>{worker.rib}</strong>
                    </span>
                  )}
                  <span>
                    Mutuelle : <strong>{worker.mutuelle ? 'Oui' : 'Non'}</strong>
                  </span>
                  <span>
                    Retraite : <strong>{worker.retraite ? 'Oui' : 'Non'}</strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-[14px] border border-[#E8ECF1] bg-[#F8FAFD] px-4 py-3 text-xs font-semibold text-[#64748B] flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Les détails salariaux sont réservés au Propriétaire.</span>
              </div>
            )}

            {/* Info personnelles + Congés */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Coordonnées & Urgence */}
              <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#FF7A00]" /> Coordonnées &amp; Urgence
                </h3>
                <div className="space-y-1.5 text-[#0F2A4A] dark:text-slate-200">
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span className="font-semibold">{worker.phone || '—'}</span>
                    {worker.phone2 && <span className="text-[#64748B]">/ {worker.phone2}</span>}
                  </div>
                  <div className="flex items-center gap-2 break-all">
                    <Mail className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span>{worker.email || '—'}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                    <span>{[worker.address, worker.city].filter(Boolean).join(', ') || '—'}</span>
                  </div>
                  <div className="pt-2 border-t border-[#E2E8F0] dark:border-white/10 grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-[#64748B] block">CIN</span>
                      <span className="font-bold">{worker.cin || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#64748B] block">Date naissance</span>
                      <span className="font-bold">{worker.birthDate || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#64748B] block">Début contrat</span>
                      <span className="font-bold">{worker.startDate || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#64748B] block">Période d&apos;essai</span>
                      <span className="font-bold">{worker.trialPeriod || '—'}</span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#E2E8F0] dark:border-white/10">
                    <span className="text-[10px] text-[#64748B] block">Contact d&apos;urgence</span>
                    <span className="font-bold">
                      {worker.emergencyContactName || '—'}
                      {worker.emergencyContactPhone ? ` · ${worker.emergencyContactPhone}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Congés & Statut du jour */}
              <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#FF7A00]" /> Congés &amp; Présence
                </h3>
                <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">Congé restant</div>
                    <div className="text-xl font-bold text-[#0F2A4A] dark:text-white mt-0.5">
                      {worker.leaveDaysLeft} j
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[10px] text-[#64748B] dark:text-slate-300">Congés pris</div>
                    <div className="text-xl font-bold text-[#1A3A7A] dark:text-[#FF9B3D] mt-0.5">
                      {worker.leaveDaysTaken ?? 0} j
                    </div>
                  </div>
                </div>

                {worker.leaveRequest && (
                  <div className="rounded-[10px] bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 px-3 py-2 text-sky-900 dark:text-sky-200 font-semibold">
                    Demande de congé : {worker.leaveRequest}
                  </div>
                )}

                {(canMarkAttendance ?? isOwner) && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-bold text-[#64748B] dark:text-slate-300">
                      Statut aujourd&apos;hui
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Présent', 'Absent', 'Congé'] as WorkerStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onToggleStatus(worker, st)}
                          className={`py-2 rounded-[10px] text-[11px] font-bold border transition-colors cursor-pointer ${
                            status === st
                              ? st === 'Présent'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : st === 'Congé'
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-red-600 text-white border-red-600'
                              : 'bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white border-[#D5DCE6] dark:border-white/20'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Historique Avances */}
            <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-white dark:bg-[#0F2349]/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#FF7A00]" />
                  Historique des Avances ({worker.advanceHistory.length})
                </h3>
                {isOwner && worker.advances > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRepayAmount(String(worker.advances));
                      setRepayOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-[9px] bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Enregistrer remboursement
                  </button>
                )}
              </div>

              {worker.advanceHistory.length === 0 ? (
                <p className="text-xs text-[#64748B] py-2">Aucune avance ou remboursement enregistré.</p>
              ) : (
                <div className="divide-y divide-[#EEF1F5] dark:divide-white/10 text-xs">
                  {worker.advanceHistory.map((item, idx) => (
                    <div key={`${item.date}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.type === 'Remboursement'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-orange-50 text-orange-700 border border-orange-200'
                            }`}
                          >
                            {item.type === 'Remboursement' ? 'Remboursement' : 'Avance'}
                          </span>
                          <span className="text-[#64748B] tabular-nums">{item.date}</span>
                        </div>
                        <div className="font-medium text-[#0F2A4A] dark:text-white mt-0.5">
                          {item.reason}
                        </div>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          item.type === 'Remboursement' ? 'text-emerald-600' : 'text-[#FF7A00]'
                        }`}
                      >
                        {item.type === 'Remboursement' ? '+' : '−'}
                        {formatMAD(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Historique Présences du mois */}
            <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
                  Présences / Absences du mois
                </h3>
                <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-300">P: {presentCount}</span>
                  <span className="text-red-600 dark:text-red-400">A: {absentCount}</span>
                  <span className="text-sky-700 dark:text-sky-300">C: {leaveCount}</span>
                </div>
              </div>
              <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5">
                {attendance.map((entry) => {
                  const day = entry.date.slice(8, 10);
                  const cls =
                    entry.status === 'Présent'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : entry.status === 'Congé'
                        ? 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200'
                        : 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/20 dark:text-red-200';
                  return (
                    <div
                      key={entry.date}
                      title={`${entry.date} : ${entry.status}`}
                      className={`rounded-[8px] border py-1.5 text-center text-[10px] font-bold tabular-nums ${cls}`}
                    >
                      <div>{day}</div>
                      <div className="text-[9px] opacity-80">{entry.status[0]}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Documents + Accès */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#FF7A00]" /> Documents ({documents.length})
                </h3>
                {documents.length === 0 ? (
                  <p className="text-[#64748B]">Aucun document téléversé.</p>
                ) : (
                  <div className="space-y-1.5">
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 bg-white dark:bg-[#163063] rounded-[10px] px-3 py-2 border border-[#E8ECF1] dark:border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F2A4A] dark:text-white truncate">
                            {doc.kind} — {doc.name}
                          </div>
                          <div className="text-[10px] text-[#64748B]">{doc.uploadedAt}</div>
                        </div>
                        {doc.dataUrl && (
                          <a
                            href={doc.dataUrl}
                            download={doc.name}
                            className="px-2.5 py-1 rounded-[8px] bg-[#0F2A4A] text-white text-[10px] font-bold shrink-0"
                          >
                            Ouvrir
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#FF7A00]" /> Accès &amp; Droits
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-1 rounded-[8px] bg-white dark:bg-[#163063] border border-[#DCE3EC] dark:border-white/15 font-bold">
                    Rôle : {worker.accessRole || 'worker'}
                  </span>
                  <span className="px-2.5 py-1 rounded-[8px] bg-white dark:bg-[#163063] border border-[#DCE3EC] dark:border-white/15 font-bold">
                    PIN : {worker.pinCode ? '••••' : 'Non défini'}
                  </span>
                  <span className={`px-2.5 py-1 rounded-[8px] font-bold ${worker.accessPermissions?.caisse ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    Caisse : {worker.accessPermissions?.caisse ? 'Oui' : 'Non'}
                  </span>
                  <span className={`px-2.5 py-1 rounded-[8px] font-bold ${worker.accessPermissions?.stock !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    Stock : {worker.accessPermissions?.stock !== false ? 'Oui' : 'Non'}
                  </span>
                  <span className={`px-2.5 py-1 rounded-[8px] font-bold ${worker.accessPermissions?.clients ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    Clients : {worker.accessPermissions?.clients ? 'Oui' : 'Non'}
                  </span>
                </div>
                {worker.notes && (
                  <div className="mt-2 pt-2 border-t border-[#E2E8F0] dark:border-white/10 text-[#0F2A4A] dark:text-slate-100 whitespace-pre-wrap">
                    <span className="text-[10px] font-bold text-[#64748B] block mb-0.5">Note interne</span>
                    {worker.notes}
                  </div>
                )}
              </div>
            </div>

            {/* Historique Paie */}
            {canSeeSalaries && (
              <div
                ref={payrollHistoryRef}
                className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-white dark:bg-[#0F2349]/50 p-4 space-y-3"
              >
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#FF7A00]" />
                  Historique Paie ({payrollEntries.length})
                </h3>
                {payrollEntries.length === 0 ? (
                  <p className="text-xs text-[#64748B]">Aucun paiement de salaire enregistré pour le moment.</p>
                ) : (
                  <div className="divide-y divide-[#EEF1F5] dark:divide-white/10 text-xs">
                    {payrollEntries.map((p) => (
                      <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#0F2A4A] dark:text-white">
                            {p.monthLabel} · {p.paymentMode}
                          </div>
                          <div className="text-[11px] text-[#64748B] tabular-nums">
                            {p.date} · Brut {formatMAD(p.gross)} + Dépl. {formatMAD(p.deplacement)} + Primes{' '}
                            {formatMAD(p.primes)} − Avances {formatMAD(p.advancesDeducted)}
                            {p.note ? ` · ${p.note}` : ''}
                          </div>
                        </div>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums text-sm">
                          {formatMAD(p.netPaid)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </ModalPortal>

      {/* Sub-modal: Payer Salaire */}
      {payModalOpen && (
        <ModalPortal
          onClose={() => setPayModalOpen(false)}
          ariaLabel={`Payer salaire — ${worker.name}`}
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white truncate">
                Payer Salaire · {worker.name}
              </h3>
              <ModalCloseButton onClick={() => setPayModalOpen(false)} label="Fermer" />
            </div>
            <div className="rounded-[12px] bg-[#F2F4F7] dark:bg-[#0F2349] p-3.5 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Salaire Brut ({worker.salaryMode})</span>
                <span className="font-bold">{formatMAD(gross)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Déplacement + Primes</span>
                <span className="font-bold text-emerald-600">
                  +{formatMAD((worker.deplacement || 0) + (worker.primes || 0))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Avances déduites</span>
                <span className="font-bold text-[#FF7A00]">−{formatMAD(worker.advances)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#D5DCE6] text-sm font-bold">
                <span>Net à payer</span>
                <span className="text-[#0F2A4A] dark:text-white">{formatMAD(computedNet)}</span>
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Mode de paiement
              </label>
              <select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value as WorkerPaymentMode)}
                className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
              >
                <option value="Espèces">Espèces</option>
                <option value="Virement">Virement</option>
                <option value="Chèque">Chèque</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">Note</label>
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Ex: Paie mois de décembre"
                className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="px-4 py-2.5 rounded-[12px] bg-[#E8ECF1] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => setConfirmPayOpen(true)}
                className="px-5 py-2.5 rounded-[12px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Continuer
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Payer Salaire */}
      {confirmPayOpen && (
        <ModalPortal
          onClose={() => setConfirmPayOpen(false)}
          role="alertdialog"
          ariaLabel="Confirmer le paiement du salaire"
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                  Confirmer le paiement de {formatMAD(computedNet)} pour {worker.name} ?
                </h3>
                <p className="text-xs text-[#64748B] mt-1">
                  Les avances seront soldées et le reste à payer passera à 0 DH.
                </p>
              </div>
              <ModalCloseButton onClick={() => setConfirmPayOpen(false)} label="Non" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPayOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmPayOpen(false);
                  setPayModalOpen(false);
                  onPaySalary(worker, computedNet, payMode, payNote.trim());
                }}
                className="px-5 py-2 rounded-[10px] bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Sub-modal: Congé */}
      {leaveOpen && (
        <ModalPortal
          onClose={() => setLeaveOpen(false)}
          ariaLabel={`Congé — ${worker.name}`}
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white truncate">
                {isOwner ? 'Accorder un congé' : 'Demander un congé'}
              </h3>
              <ModalCloseButton onClick={() => setLeaveOpen(false)} label="Fermer" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Nombre de jours
              </label>
              <input
                type="number"
                min={1}
                value={leaveDays}
                onChange={(e) => setLeaveDays(e.target.value)}
                className="mx-input w-full px-3.5 py-2 text-sm rounded-[12px] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Période / Motif
              </label>
              <input
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Ex: 29–30 Décembre · Familial"
                className="mx-input w-full px-3.5 py-2 text-sm rounded-[12px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLeaveOpen(false)}
                className="px-4 py-2 rounded-[10px] bg-[#E8ECF1] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                className="px-5 py-2 rounded-[10px] bg-sky-600 text-white text-xs font-bold cursor-pointer"
              >
                Continuer
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {confirmLeaveOpen && (
        <ModalPortal
          onClose={() => setConfirmLeaveOpen(false)}
          role="alertdialog"
          ariaLabel="Confirmer la demande de congé"
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                {isOwner
                  ? `Valider ${leaveDays} jour(s) de congé pour ${worker.name} ?`
                  : `Envoyer une demande de ${leaveDays} jour(s) ?`}
              </h3>
              <ModalCloseButton onClick={() => setConfirmLeaveOpen(false)} label="Non" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  const d = Math.max(1, Math.floor(Number(leaveDays) || 1));
                  setConfirmLeaveOpen(false);
                  setLeaveOpen(false);
                  onSubmitLeave(worker, d, leaveReason.trim(), isOwner);
                }}
                className="px-5 py-2 rounded-[10px] bg-sky-600 text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Contrat */}
      {confirmContractOpen && (
        <ModalPortal
          onClose={() => setConfirmContractOpen(false)}
          role="alertdialog"
          ariaLabel="Confirmer la génération du contrat"
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                Générer le contrat {worker.contractType} pour {worker.name} ?
              </h3>
              <ModalCloseButton onClick={() => setConfirmContractOpen(false)} label="Non" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmContractOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmContractOpen(false);
                  onContractAction(worker);
                }}
                className="px-5 py-2 rounded-[10px] bg-[#0F2A4A] text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Repay Advance sub-modal */}
      {repayOpen && (
        <ModalPortal
          onClose={() => setRepayOpen(false)}
          ariaLabel="Remboursement avance"
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                Remboursement d&apos;avance
              </h3>
              <ModalCloseButton onClick={() => setRepayOpen(false)} label="Fermer" />
            </div>
            <div className="text-xs text-[#64748B]">
              Avances actuelles : <strong className="text-[#FF7A00]">{formatMAD(worker.advances)}</strong>
            </div>
            <input
              type="number"
              min={1}
              max={worker.advances}
              value={repayAmount}
              onChange={(e) => setRepayAmount(e.target.value)}
              className="mx-input w-full px-3.5 py-2.5 text-sm font-bold tabular-nums rounded-[12px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepayOpen(false)}
                className="px-4 py-2 rounded-[10px] bg-[#E8ECF1] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => Number(repayAmount) > 0 && setConfirmRepayOpen(true)}
                className="px-5 py-2 rounded-[10px] bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Continuer
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {confirmRepayOpen && (
        <ModalPortal
          onClose={() => setConfirmRepayOpen(false)}
          role="alertdialog"
          ariaLabel="Confirmer remboursement"
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                Confirmer le remboursement de {formatMAD(Number(repayAmount))} ?
              </h3>
              <ModalCloseButton onClick={() => setConfirmRepayOpen(false)} label="Non" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRepayOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  const amt = Math.min(worker.advances, Math.max(0, Number(repayAmount) || 0));
                  setConfirmRepayOpen(false);
                  setRepayOpen(false);
                  onRepayAdvance(worker, amt);
                }}
                className="px-5 py-2 rounded-[10px] bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
