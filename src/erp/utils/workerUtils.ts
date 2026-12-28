import { Worker, WorkerAttendanceEntry, WorkerStatus } from '../types';

export const getWorkerInitials = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const getWorkerEffectiveStatus = (w: Worker): WorkerStatus => {
  if (w.status) return w.status;
  return w.presentToday ? 'Présent' : 'Absent';
};

export const getWorkerStatusBadge = (status: WorkerStatus): string => {
  switch (status) {
    case 'Présent':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30';
    case 'Congé':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30';
    default:
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/30';
  }
};

export const calcWorkerGross = (w: Worker): number => {
  if (w.salaryMode === 'Journalier') {
    return Math.max(0, (Number(w.baseRate) || 0) * (Number(w.daysWorked) || 0));
  }
  return Math.max(0, Number(w.baseRate) || 0);
};

export const calcWorkerComputedNet = (w: Worker): number => {
  const gross = calcWorkerGross(w);
  return Math.max(
    0,
    gross + (Number(w.deplacement) || 0) + (Number(w.primes) || 0) - (Number(w.advances) || 0)
  );
};

/** Returns remaining unpaid salary due (0 when already settled via Payer Salaire) */
export const calcWorkerNetDue = (w: Worker): number => {
  if (w.salaryPaid) return 0;
  return calcWorkerComputedNet(w);
};

export const canDeleteWorker = (w: Worker): { allowed: boolean; netDue: number; advances: number } => {
  const netDue = calcWorkerNetDue(w);
  const advances = Math.max(0, Number(w.advances) || 0);
  return {
    allowed: netDue <= 0 && advances <= 0,
    netDue,
    advances,
  };
};

export const getWorkerCddAlert = (
  w: Worker
): { show: boolean; expired: boolean; daysLeft: number; text: string } | null => {
  if (w.contractType !== 'CDD' || !w.contractEnd) return null;
  const end = new Date(`${w.contractEnd}T00:00:00`);
  if (Number.isNaN(end.getTime())) {
    return {
      show: true,
      expired: false,
      daysLeft: 0,
      text: `Alerte fin CDD : ${w.contractEnd}`,
    };
  }
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.ceil((end.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 60) {
    return {
      show: true,
      expired: diffDays < 0,
      daysLeft: diffDays,
      text:
        diffDays < 0
          ? `CDD expiré depuis le ${w.contractEnd}`
          : `Alerte fin CDD : ${w.contractEnd} (${diffDays}j restants)`,
    };
  }
  return null;
};

export const getMonthAttendancePreview = (
  w: Worker,
  referenceDate: string
): WorkerAttendanceEntry[] => {
  const existingMap = new Map<string, WorkerStatus>();
  (w.attendanceLog || []).forEach((entry) => {
    existingMap.set(entry.date, entry.status);
  });

  const parts = referenceDate.slice(0, 10).split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = parts[1] || new Date().getMonth() + 1;
  const currentDay = parts[2] || new Date().getDate();
  const daysToShow = Math.min(Math.max(currentDay, 1), 31);
  const out: WorkerAttendanceEntry[] = [];

  for (let d = 1; d <= daysToShow; d++) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (existingMap.has(iso)) {
      out.push({ date: iso, status: existingMap.get(iso)! });
    } else if (d === currentDay) {
      out.push({ date: iso, status: getWorkerEffectiveStatus(w) });
    } else if (w.attendanceLog && w.attendanceLog.length > 0) {
      out.push({ date: iso, status: d <= w.daysWorked ? 'Présent' : 'Absent' });
    } else {
      // Deterministic baseline reflecting recorded daysWorked
      const isPresent = d <= Math.max(0, w.daysWorked || 0);
      out.push({ date: iso, status: isPresent ? 'Présent' : 'Absent' });
    }
  }
  return out;
};
