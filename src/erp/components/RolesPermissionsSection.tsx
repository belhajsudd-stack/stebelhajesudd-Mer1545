import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  History,
  Lock,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { UserRole } from '../types';
import {
  ALL_ROLES,
  TASK_DEFINITIONS,
  getAssignedTasksForRole,
  getRoleShortTitle,
} from '../utils/permissions';

export const RolesPermissionsSection: React.FC = () => {
  const {
    state,
    taskPermissions,
    toggleTaskPermission,
    resetTaskPermissionsToOwnerOnly,
    t,
    language,
  } = useApp();

  const [logFilter, setLogFilter] = useState<'ALL' | 'Présence / Absence' | 'Rôles & Permissions' | 'Stock' | 'Client' | 'Prix'>('ALL');

  const getTaskLabel = (def: (typeof TASK_DEFINITIONS)[number]) =>
    t(def.label, def.arLabel, def.enLabel);
  const getTaskDesc = (def: (typeof TASK_DEFINITIONS)[number]) =>
    t(def.description, def.arDescription, def.enDescription);

  const nonOwnerAssignedCount = useMemo(() => {
    let total = 0;
    for (const def of TASK_DEFINITIONS) {
      total += (taskPermissions[def.key] || []).filter((r) => r !== 'owner').length;
    }
    return total;
  }, [taskPermissions]);

  const filteredLogs = useMemo(() => {
    return state.securityLogs
      .filter((l) => {
        if (logFilter === 'ALL') return true;
        if (logFilter === 'Stock') return /stock/i.test(l.action);
        if (logFilter === 'Client') return /client/i.test(l.action);
        if (logFilter === 'Prix') return /prix/i.test(l.action);
        return l.action === logFilter;
      })
      .slice(0, 25);
  }, [state.securityLogs, logFilter]);

  const usersByRole = useMemo(() => {
    const map: Record<UserRole, string[]> = {
      owner: [],
      secretary: [],
      commercial: [],
      warehouse: [],
      driver: [],
      worker: [],
    };
    for (const u of state.users) {
      map[u.role]?.push(u.name);
    }
    return map;
  }, [state.users]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="mx-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white inline-flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#FF7A00] shrink-0" />
              <span>
                {t(
                  'Rôles & Permissions — Choix par Tâche',
                  'الأدوار والصلاحيات — اختيار لكل مهمة',
                  'Roles & Permissions — Choose per Task'
                )}
              </span>
            </h2>
            <p className="text-xs text-[#64748B]">
              {t(
                'Cochez qui peut faire chaque tâche. Le Gérant a toujours tous les droits. Les changements s’appliquent immédiatement.',
                'اختر من يمكنه تنفيذ كل مهمة. المدير يملك كل الصلاحيات دائمًا. التغييرات تُطبَّق فورًا.',
                'Check who can perform each task. Manager always has full access. Changes apply immediately.'
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={nonOwnerAssignedCount === 0}
            onClick={resetTaskPermissionsToOwnerOnly}
            className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#FF7A00]" />
            <span>
              {t(
                'Réinitialiser (Gérant seul)',
                'إعادة ضبط (المدير فقط)',
                'Reset (Manager only)'
              )}
            </span>
          </button>
        </div>

        {/* 6 Role Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {ALL_ROLES.map((r) => {
            const count = getAssignedTasksForRole(r.role, taskPermissions).length;
            const members = usersByRole[r.role] || [];
            return (
              <div
                key={r.role}
                className={`rounded-2xl border p-3 text-xs space-y-1 ${
                  r.lockedOwner
                    ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                    : count > 0
                      ? 'bg-[#FFF4E8]/70 dark:bg-[#FF7A00]/10 border-[#FF7A00]/40 text-[#0F2A4A] dark:text-white'
                      : 'bg-[#F8FAFD] dark:bg-white/5 border-[#E2EAF4] dark:border-white/10 text-[#0F2A4A] dark:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold truncate">{r.shortLabel}</span>
                  {r.lockedOwner ? (
                    <Lock className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                  ) : (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        count > 0
                          ? 'bg-[#FF7A00] text-white'
                          : 'bg-[#E2EAF4] dark:bg-white/15 text-[#64748B] dark:text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </div>
                <div
                  className={`text-[10px] truncate ${
                    r.lockedOwner ? 'text-white/75' : 'text-[#64748B] dark:text-slate-300'
                  }`}
                >
                  {members.length > 0 ? members.join(', ') : '—'}
                </div>
                <div
                  className={`text-[10px] font-semibold ${
                    r.lockedOwner
                      ? 'text-[#FF9B3D]'
                      : count > 0
                        ? 'text-[#C2410C] dark:text-[#FF9B3D]'
                        : 'text-[#94A3B8]'
                  }`}
                >
                  {r.lockedOwner
                    ? t('Tout autorisé', 'كل الصلاحيات', 'Full access')
                    : count === 0
                      ? t('Aucune tâche', 'بدون مهام', 'No tasks')
                      : `${count} ${t(count > 1 ? 'tâches' : 'tâche', 'مهام', count > 1 ? 'tasks' : 'task')}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Task × Role Matrix */}
      <div className="mx-card p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[16px] font-bold text-[#0F2A4A] dark:text-white">
            {t('Qui fait chaque tâche ?', 'من يقوم بكل مهمة؟', 'Who does each task?')}
          </h3>
          <span className="text-[11px] text-[#64748B]">
            {t(
              'Cliquez sur × pour retirer un rôle en 1 clic',
              'اضغط × لإزالة دور بنقرة واحدة',
              'Click × to remove a role in 1 click'
            )}
          </span>
        </div>

        {/* Mobile Cards */}
        <div className="lg:hidden space-y-3">
          {TASK_DEFINITIONS.map((def) => {
            const assigned = taskPermissions[def.key] || ['owner'];
            const extraRoles = assigned.filter((r) => r !== 'owner');
            return (
              <div
                key={def.key}
                className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-sm text-[#0F2A4A] dark:text-white">
                      {getTaskLabel(def)}
                    </span>
                    {def.sensitive && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {t('Sensible', 'حساسة', 'Sensitive')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#64748B]">{getTaskDesc(def)}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    <span className="px-2 py-0.5 rounded-full bg-[#0F2A4A] text-white text-[10px] font-semibold">
                      Gérant
                    </span>
                    {extraRoles.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleTaskPermission(def.key, role)}
                        title={t('Retirer', 'إزالة', 'Remove')}
                        className="px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#E86E00]"
                      >
                        <span>{getRoleShortTitle(role)}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {ALL_ROLES.map((r) => {
                    const checked = r.role === 'owner' || assigned.includes(r.role);
                    return (
                      <button
                        key={r.role}
                        type="button"
                        disabled={r.lockedOwner}
                        onClick={() => toggleTaskPermission(def.key, r.role)}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed ${
                          checked
                            ? r.lockedOwner
                              ? 'bg-[#0F2A4A]/10 border-[#0F2A4A]/30 text-[#0F2A4A] dark:text-white'
                              : 'bg-[#FF7A00]/15 border-[#FF7A00] text-[#0F2A4A] dark:text-white'
                            : 'bg-white dark:bg-white/5 border-[#D6E2F0] dark:border-white/15 text-[#64748B]'
                        }`}
                      >
                        <span className="truncate">{r.shortLabel}</span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                            checked
                              ? r.lockedOwner
                                ? 'bg-[#0F2A4A] text-white'
                                : 'bg-[#FF7A00] text-white'
                              : 'border border-[#CBD5E1] bg-white dark:bg-transparent'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] dark:border-white/15 text-[#64748B]">
                <th className="py-3 pe-4 text-start min-w-[260px]">
                  {t('Tâche / Permission', 'المهمة / الصلاحية', 'Task / Permission')}
                </th>
                {ALL_ROLES.map((r) => (
                  <th key={r.role} className="py-3 px-2 text-center whitespace-nowrap">
                    <div className="inline-flex flex-col items-center gap-0.5">
                      <span className={r.lockedOwner ? 'text-[#0F2A4A] dark:text-white font-bold' : 'font-semibold'}>
                        {r.shortLabel}
                      </span>
                      {r.lockedOwner && (
                        <span className="text-[9px] text-[#FF7A00] font-semibold normal-case">
                          {t('Toujours', 'دائمًا', 'Always')}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TASK_DEFINITIONS.map((def) => {
                const assigned = taskPermissions[def.key] || ['owner'];
                const extraRoles = assigned.filter((r) => r !== 'owner');
                return (
                  <tr
                    key={def.key}
                    className="border-b border-[#F2F6FC] dark:border-white/10 last:border-0 hover:bg-[#F8FAFD]/70 dark:hover:bg-white/[0.03]"
                  >
                    <td className="py-3.5 pe-4 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[#0F2A4A] dark:text-white text-[13px]">
                          {getTaskLabel(def)}
                        </span>
                        {def.sensitive && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {extraRoles.length === 0
                              ? t('Gérant seul', 'المدير فقط', 'Manager only')
                              : t('Partagé', 'مشترك', 'Shared')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{getTaskDesc(def)}</p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {extraRoles.map((role) => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => toggleTaskPermission(def.key, role)}
                            title={t('Cliquer pour retirer', 'اضغط للإزالة', 'Click to remove')}
                            className="px-2 py-0.5 rounded-full bg-[#FF7A00]/15 text-[#C2410C] dark:text-[#FF9B3D] border border-[#FF7A00]/30 text-[10px] font-bold inline-flex items-center gap-1 hover:bg-[#FF7A00] hover:text-white transition-colors cursor-pointer"
                          >
                            <span>{getRoleShortTitle(role)}</span>
                            <X className="w-2.5 h-2.5" />
                          </button>
                        ))}
                      </div>
                    </td>

                    {ALL_ROLES.map((r) => {
                      const checked = r.role === 'owner' || assigned.includes(r.role);
                      return (
                        <td key={r.role} className="py-3.5 px-2 text-center align-middle">
                          <button
                            type="button"
                            disabled={r.lockedOwner}
                            onClick={() => toggleTaskPermission(def.key, r.role)}
                            aria-label={`${getTaskLabel(def)} — ${r.shortLabel}`}
                            title={
                              r.lockedOwner
                                ? t('Le Gérant a toujours accès', 'المدير لديه صلاحية دائمة', 'Manager always has access')
                                : checked
                                  ? t('Cliquer pour retirer', 'اضغط للإزالة', 'Click to remove')
                                  : t('Cliquer pour autoriser', 'اضغط للتفعيل', 'Click to allow')
                            }
                            className={`w-7 h-7 mx-auto rounded-lg border-2 flex items-center justify-center transition-all ${
                              checked
                                ? r.lockedOwner
                                  ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white cursor-not-allowed opacity-90'
                                  : 'bg-[#FF7A00] border-[#FF7A00] text-white hover:bg-[#E86E00] shadow-xs cursor-pointer'
                                : 'bg-white dark:bg-transparent border-[#CBD5E1] dark:border-white/25 hover:border-[#FF7A00] cursor-pointer'
                            }`}
                          >
                            {checked && <Check className="w-4 h-4 stroke-[3]" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Action Audit Log */}
      <div className="mx-card p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[16px] font-bold text-[#0F2A4A] dark:text-white inline-flex items-center gap-2">
            <History className="w-4 h-4 text-[#FF7A00]" />
            <span>
              {t(
                'Journal — Qui a fait quoi ?',
                'السجل — من فعل ماذا؟',
                'Activity Log — Who did what?'
              )}
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: t('Tout', 'الكل', 'All') },
                { key: 'Présence / Absence', label: t('Présence', 'الحضور', 'Attendance') },
                { key: 'Rôles & Permissions', label: t('Rôles', 'الأدوار', 'Roles') },
                { key: 'Stock', label: t('Stock', 'المخزون', 'Stock') },
                { key: 'Client', label: t('Clients', 'العملاء', 'Clients') },
                { key: 'Prix', label: t('Prix', 'الأسعار', 'Prices') },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setLogFilter(f.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                  logFilter === f.key
                    ? 'bg-[#0F2A4A] text-white'
                    : 'bg-[#F2F6FC] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 hover:bg-[#E2EAF4]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-[#64748B] py-4 text-center" data-lang={language}>
            {t('Aucune action enregistrée pour ce filtre.', 'لا توجد إجراءات لهذا الفلتر.', 'No actions logged for this filter.')}
          </p>
        ) : (
          <div className="divide-y divide-[#F2F6FC] dark:divide-white/10 max-h-[320px] overflow-y-auto">
            {filteredLogs.map((l) => (
              <div
                key={l.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#0F2A4A] dark:text-white">{l.user}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#F2F6FC] dark:bg-white/10 text-[#1A3A7A] dark:text-[#FF9B3D] text-[10px] font-semibold">
                      {l.action}
                    </span>
                  </div>
                  <div className="text-[#475569] dark:text-slate-300 mt-0.5 break-words">
                    {l.details}
                  </div>
                </div>
                <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                  {l.timestamp}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
