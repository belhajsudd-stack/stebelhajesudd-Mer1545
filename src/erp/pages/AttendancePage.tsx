import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Lock,
  Search,
  UserCheck,
  UserX,
  Palmtree,
  History,
} from 'lucide-react';
import { useApp } from '../store';
import { Worker, WorkerStatus } from '../types';
import { todayDate } from '../components/Brand';
import {
  getWorkerEffectiveStatus,
  getWorkerInitials,
  getWorkerStatusBadge,
} from '../utils/workerUtils';
import { buildActorLabel, formatShortTime, getRoleShortTitle } from '../utils/permissions';
import { translateTerm } from '../i18n';

export const AttendancePage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    canDo,
    logTaskActivity,
    showToast,
    t,
    language,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WorkerStatus>('ALL');

  const today = todayDate();
  const canMarkAttendance = canDo('attendance');

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.workers.filter((w) => {
      const st = getWorkerEffectiveStatus(w);
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.type.toLowerCase().includes(q) ||
        (w.phone || '').toLowerCase().includes(q)
      );
    });
  }, [state.workers, search, statusFilter]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (const w of state.workers) {
      const st = getWorkerEffectiveStatus(w);
      if (st === 'Présent') present += 1;
      else if (st === 'Absent') absent += 1;
      else leave += 1;
    }
    return { total: state.workers.length, present, absent, leave };
  }, [state.workers]);

  const attendanceLogs = useMemo(
    () =>
      state.securityLogs
        .filter((l) => l.action === 'Présence / Absence')
        .slice(0, 20),
    [state.securityLogs]
  );

  if (!canMarkAttendance) {
    return (
      <div className="mx-card p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-[#FF7A00] mx-auto" />
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5]">
          {t('Accès refusé', 'تم رفض الوصول', 'Access denied')}
        </h2>
        <p className="text-xs text-[#64748B]">
          {t(
            'Le Gérant ne vous a pas encore attribué la tâche Présence / Absence.',
            'لم يمنحك المدير مهمة الحضور والغياب بعد.',
            'The Manager has not assigned Attendance to your role yet.'
          )}
        </p>
      </div>
    );
  }

  const handleMarkStatus = (worker: Worker, nextStatus: WorkerStatus) => {
    if (!currentUser) return;
    const prevStatus = getWorkerEffectiveStatus(worker);
    if (prevStatus === nextStatus) return;

    const shortTime = formatShortTime();
    const actor = buildActorLabel(currentUser);
    const roleShort = getRoleShortTitle(currentUser.role);

    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => {
        if (w.id !== worker.id) return w;
        const daysDelta =
          prevStatus !== 'Présent' && nextStatus === 'Présent'
            ? 1
            : prevStatus === 'Présent' && nextStatus !== 'Présent'
              ? -1
              : 0;
        const otherDays = (w.attendanceLog || []).filter((e) => e.date !== today);
        return {
          ...w,
          status: nextStatus,
          presentToday: nextStatus === 'Présent',
          daysWorked: Math.max(0, (w.daysWorked || 0) + daysDelta),
          attendanceLog: [
            {
              date: today,
              status: nextStatus,
              time: shortTime,
              markedBy: currentUser.name,
              markedByRole: roleShort,
            },
            ...otherDays,
          ],
        };
      }),
    }));

    const message = `${actor} a marqué ${worker.name} ${nextStatus} à ${shortTime}`;
    logTaskActivity('Présence / Absence', message);
    showToast(message, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start inline-flex items-center gap-2.5">
            <CalendarCheck2 className="w-7 h-7 text-[#FF7A00] shrink-0" />
            <span>{t('Présence / Absence', 'الحضور والغياب', 'Attendance')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {t(
              `Pointage du jour (${today}) · Chaque action est enregistrée avec votre nom et l’heure`,
              `تسجيل حضور اليوم (${today}) · يتم تسجيل كل عملية باسمك والوقت`,
              `Daily roll call (${today}) · Every action is logged with your name and time`
            )}
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-[#F2F6FC] dark:bg-white/10 border border-[#D6E2F0] dark:border-white/15 text-xs font-semibold text-[#1A3A7A] dark:text-white inline-flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#FF7A00]" />
          <span className="tabular-nums">{today}</span>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mx-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-[#64748B] uppercase">
              {t('Présents', 'حاضرون', 'Present')}
            </div>
            <div className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
              {counts.present}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-[#64748B] uppercase">
              {t('Absents', 'غائبون', 'Absent')}
            </div>
            <div className="text-2xl font-bold tabular-nums text-red-600 dark:text-red-300 mt-0.5">
              {counts.absent}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-500/15 text-red-600 flex items-center justify-center">
            <UserX className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-[#64748B] uppercase">
              {t('En congé', 'في إجازة', 'On Leave')}
            </div>
            <div className="text-2xl font-bold tabular-nums text-sky-700 dark:text-sky-300 mt-0.5">
              {counts.leave}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 flex items-center justify-center">
            <Palmtree className="w-5 h-5" />
          </div>
        </div>

        <div className="mx-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-[#64748B] uppercase">
              {t('Total équipe', 'مجموع الفريق', 'Total Team')}
            </div>
            <div className="text-2xl font-bold tabular-nums text-[#0F2A4A] dark:text-white mt-0.5">
              {counts.total}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#F2F6FC] dark:bg-white/10 text-[#1A3A7A] dark:text-white flex items-center justify-center">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#94A3B8] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Chercher un employé...',
              'ابحث عن موظف...',
              'Search employee...'
            )}
            className="mx-input w-full ps-10 pe-4 py-2.5 text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['ALL', 'Présent', 'Absent', 'Congé'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-[10px] text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-[#F2F4F7] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 hover:bg-[#E2E8F0]'
              }`}
            >
              {st === 'ALL' ? t('Tous', 'الكل', 'All') : translateTerm(st, language)}
            </button>
          ))}
        </div>
      </div>

      {/* Attendance Cards — ZERO salary information exposed */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredWorkers.map((w) => {
          const status = getWorkerEffectiveStatus(w);
          const statusBadge = getWorkerStatusBadge(status);
          const todayEntry = (w.attendanceLog || []).find((e) => e.date === today);

          return (
            <div
              key={w.id}
              className="mx-card p-4 sm:p-5 space-y-4 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-[13px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
                    {w.photo ? (
                      <img src={w.photo} alt={w.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{getWorkerInitials(w.name)}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#1A3A7A] dark:text-[#FF7A00]">
                      {translateTerm(w.type, language)}
                    </div>
                    <h3 className="text-[16px] font-bold text-[#0F2A4A] dark:text-white truncate">
                      {w.name}
                    </h3>
                    <div className="text-xs text-[#64748B] truncate">
                      {w.phone || '—'} · {t('Jours travaillés', 'أيام العمل', 'Days worked')}:{' '}
                      <span className="font-bold tabular-nums text-[#0F2A4A] dark:text-white">
                        {w.daysWorked}
                      </span>
                    </div>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-[11px] font-bold border shrink-0 inline-flex items-center gap-1 ${statusBadge}`}>
                  {status === 'Présent' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : status === 'Absent' ? (
                    <UserX className="w-3.5 h-3.5" />
                  ) : (
                    <Palmtree className="w-3.5 h-3.5" />
                  )}
                  {translateTerm(status, language)}
                </span>
              </div>

              {/* 1-Click Status Buttons */}
              <div className="grid grid-cols-3 gap-2">
                {(['Présent', 'Absent', 'Congé'] as WorkerStatus[]).map((st) => {
                  const isActive = status === st;
                  const activeCls =
                    st === 'Présent'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : st === 'Absent'
                        ? 'bg-red-600 text-white border-red-600 shadow-sm'
                        : 'bg-sky-600 text-white border-sky-600 shadow-sm';
                  const idleCls =
                    st === 'Présent'
                      ? 'bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:border-emerald-400/25'
                      : st === 'Absent'
                        ? 'bg-red-50/70 hover:bg-red-100 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-200 dark:border-red-400/25'
                        : 'bg-sky-50/70 hover:bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:border-sky-400/25';

                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleMarkStatus(w, st)}
                      className={`py-2.5 px-2 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                        isActive ? activeCls : idleCls
                      }`}
                    >
                      {translateTerm(st, language)}
                    </button>
                  );
                })}
              </div>

              {todayEntry?.markedBy && (
                <div className="text-[11px] text-[#64748B] flex items-center gap-1.5 pt-2 border-t border-[#F2F6FC] dark:border-white/10">
                  <Clock className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                  <span className="truncate">
                    {todayEntry.markedByRole ? `${todayEntry.markedByRole} ` : ''}
                    <strong className="text-[#0F2A4A] dark:text-white">{todayEntry.markedBy}</strong>
                    {todayEntry.time ? ` · ${todayEntry.time}` : ''}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Attendance Audit Log */}
      <div className="mx-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white inline-flex items-center gap-2">
            <History className="w-5 h-5 text-[#FF7A00] shrink-0" />
            <span>{t('Journal des pointages', 'سجل الحضور والغياب', 'Attendance Activity Log')}</span>
          </h2>
          <span className="text-xs font-semibold text-[#64748B] tabular-nums">
            {attendanceLogs.length}
          </span>
        </div>

        {attendanceLogs.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center">
            {t(
              'Aucun pointage enregistré aujourd’hui. Cliquez sur Présent / Absent / Congé ci-dessus.',
              'لم يتم تسجيل أي حضور أو غياب اليوم بعد.',
              'No attendance recorded yet today.'
            )}
          </p>
        ) : (
          <div className="divide-y divide-[#F2F6FC] dark:divide-white/10">
            {attendanceLogs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-[#0F2A4A] dark:text-white">
                  {log.details}
                </span>
                <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                  {log.timestamp}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
