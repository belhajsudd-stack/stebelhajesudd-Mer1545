import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  Trophy,
  Target,
  CheckCircle2,
  TrendingUp,
  Calendar,
  Users,
  Gift,
  Sparkles,
  Check,
  AlertCircle,
  RotateCcw,
  Printer,
} from 'lucide-react';
import { useApp } from '../store';
import {
  AppState,
  TargetGoalType,
  TargetPriority,
  TargetRecord,
  TargetStatus,
  UserAccount,
} from '../types';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  addDaysIso,
  formatDateDMY,
  getTodayIso,
  parseIsoDateLocal,
} from '../utils/promoPricing';
import { getCompanyInfo } from '../utils/companyInfo';
import { PrintableTargetItem, TargetReportSheet } from './TargetReportSheet';

const ALL_TEAM_ID = '__ALL__';
const ALL_TEAM_LABEL = 'الكل / الفريق كامل';

const TYPE_META: Record<
  TargetGoalType,
  {
    label: string;
    unit: string;
    legacyMetric: 'Unités' | 'Profit DH';
    badgeClass: string;
    placeholderTitle: string;
  }
> = {
  sales: {
    label: 'مبيعات',
    unit: 'درهم',
    legacyMetric: 'Profit DH',
    badgeClass:
      'bg-[#EEF4FC] text-[#1A3A7A] border-[#D4E2F5] dark:bg-blue-500/15 dark:text-blue-200 dark:border-blue-400/30',
    placeholderTitle: 'هدف مبيعات دجنبر',
  },
  debt_collection: {
    label: 'تحصيل ديون',
    unit: 'درهم',
    legacyMetric: 'Profit DH',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30',
    placeholderTitle: 'هدف تحصيل ديون الشهر',
  },
  new_clients: {
    label: 'عدد زبناء جدد',
    unit: 'زبون',
    legacyMetric: 'Unités',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-400/30',
    placeholderTitle: 'جلب 10 زبناء جدد',
  },
  units_sold: {
    label: 'عدد منتجات مباعة',
    unit: 'منتج',
    legacyMetric: 'Unités',
    badgeClass:
      'bg-[#FFF4E8] text-[#C85A00] border-[#FFD9B3] dark:bg-[#FF7A00]/15 dark:text-orange-200 dark:border-[#FF7A00]/30',
    placeholderTitle: 'بيع 200 منتج هذا الشهر',
  },
  expense_savings: {
    label: 'توفير مصاريف',
    unit: 'درهم',
    legacyMetric: 'Profit DH',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30',
    placeholderTitle: 'تخفيض المصاريف الشهرية',
  },
};

const PRIORITY_META: Record<TargetPriority, { label: string; badgeClass: string }> = {
  high: {
    label: 'عالية',
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-400/30',
  },
  medium: {
    label: 'متوسطة',
    badgeClass:
      'bg-orange-50 text-[#C85A00] border-orange-200 dark:bg-orange-500/15 dark:text-orange-200 dark:border-orange-400/30',
  },
  low: {
    label: 'منخفضة',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/15',
  },
};

const STATUS_META: Record<TargetStatus, { label: string; badgeClass: string }> = {
  active: {
    label: 'نشط',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30',
  },
  draft: {
    label: 'مسودة',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30',
  },
  paused: {
    label: 'متوقف',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/15',
  },
  completed: {
    label: 'مكتمل',
    badgeClass:
      'bg-blue-50 text-[#1A3A7A] border-blue-200 dark:bg-blue-500/15 dark:text-blue-200 dark:border-blue-400/30',
  },
};

type PeriodChoice = 'Mensuel' | 'Hebdomadaire' | 'Annuel';

const PERIOD_LABELS: Record<PeriodChoice, string> = {
  Mensuel: 'شهري',
  Hebdomadaire: 'أسبوعي',
  Annuel: 'سنوي',
};

function fmtNum(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

function fmtWithUnit(n: number, unit: string): string {
  return `${fmtNum(n)} ${unit}`;
}

function toIsoDate(raw?: string): string {
  if (!raw) return '';
  const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const dmy = raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return '';
}

function getDefaultPeriodRange(period: PeriodChoice, todayIso: string): { startDate: string; endDate: string } {
  const today = parseIsoDateLocal(todayIso) || new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  if (period === 'Hebdomadaire') {
    const day = today.getDay(); // 0=Sun
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(y, m, today.getDate() + diffToMon);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    const pad = (x: number) => String(x).padStart(2, '0');
    return {
      startDate: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
      endDate: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
    };
  }
  if (period === 'Annuel') {
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
    };
  }
  const lastDay = new Date(y, m + 1, 0).getDate();
  const mm = String(m + 1).padStart(2, '0');
  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = parseIsoDateLocal(startIso);
  const e = parseIsoDateLocal(endIso);
  if (!s || !e) return 0;
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

function computeDaysLeft(endIso: string, todayIso: string, fallback = 0): number {
  if (!endIso) return Math.max(0, fallback);
  const diff = diffDaysInclusive(todayIso, endIso);
  return Math.max(0, diff);
}

function normalizeText(s?: string): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveTargetMeta(tg: TargetRecord, todayIso: string) {
  const type: TargetGoalType =
    tg.type || (tg.metric === 'Unités' ? 'units_sold' : 'sales');
  const period: PeriodChoice = tg.period || 'Mensuel';
  const status: TargetStatus = tg.status || 'active';
  const isDraft = status === 'draft';
  const defaultRange = getDefaultPeriodRange(period, todayIso);
  const startDate = isDraft
    ? toIsoDate(tg.startDate)
    : toIsoDate(tg.startDate) || defaultRange.startDate;
  const endDate = isDraft
    ? toIsoDate(tg.endDate)
    : toIsoDate(tg.endDate) ||
      (tg.startDate
        ? defaultRange.endDate
        : typeof tg.daysLeft === 'number' && tg.daysLeft >= 0 && !tg.endDate
        ? addDaysIso(todayIso, tg.daysLeft)
        : defaultRange.endDate);
  const isAllTeam =
    tg.commercialId === ALL_TEAM_ID ||
    !tg.commercialId ||
    tg.commercialName === ALL_TEAM_LABEL ||
    tg.commercialName === 'الكل';
  const title =
    (tg.title || '').trim() ||
    (type === 'units_sold'
      ? `هدف منتجات مباعة - ${isAllTeam ? 'الفريق كامل' : tg.commercialName}`
      : `هدف ${TYPE_META[type].label} - ${isAllTeam ? 'الفريق كامل' : tg.commercialName}`);
  const priority: TargetPriority = tg.priority || 'medium';
  const daysLeft = endDate ? computeDaysLeft(endDate, todayIso, tg.daysLeft) : 0;
  const isExpired = Boolean(endDate && diffDaysInclusive(todayIso, endDate) < 0);
  const isLegacySeed = !isDraft && !tg.type && !tg.startDate && !tg.endDate;

  return {
    type,
    period,
    startDate,
    endDate,
    isAllTeam,
    title,
    priority,
    status,
    daysLeft,
    isExpired,
    isLegacySeed,
  };
}

interface DailyPoint {
  date: string;
  label: string;
  daily: number;
  cumulative: number;
  pct: number;
}

interface ComputedProgress {
  currentValue: number;
  autoValue: number;
  isManual: boolean;
  pct: number;
  rawPct: number;
  remaining: number;
  achieved: boolean;
  dailyPoints: DailyPoint[];
  totalExpensesInPeriod: number;
  sourceNote: string;
}

function enumerateDatesCapped(startIso: string, endIso: string, maxDays = 92): string[] {
  const s = parseIsoDateLocal(startIso);
  const e = parseIsoDateLocal(endIso);
  if (!s || !e || s > e) return [];
  const totalDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  if (totalDays <= maxDays) {
    const arr: string[] = [];
    for (let i = 0; i < totalDays; i++) {
      arr.push(addDaysIso(startIso, i));
    }
    return arr;
  }
  // For yearly or long ranges, show up to last maxDays ending at min(end, today)
  return [];
}

function computeTargetLiveStats(
  tg: TargetRecord,
  state: AppState,
  todayIso: string,
  override?: {
    type?: TargetGoalType;
    commercialId?: string;
    commercialName?: string;
    startDate?: string;
    endDate?: string;
    goal?: number;
    manualOverride?: boolean;
    achieved?: number;
  }
): ComputedProgress {
  const resolved = resolveTargetMeta(tg, todayIso);
  const type = override?.type || resolved.type;
  const commercialId = override?.commercialId ?? tg.commercialId;
  const commercialName = override?.commercialName ?? tg.commercialName;
  const isAllTeam =
    commercialId === ALL_TEAM_ID ||
    !commercialId ||
    commercialName === ALL_TEAM_LABEL ||
    commercialName === 'الكل';
  const startDate =
    override?.startDate !== undefined
      ? toIsoDate(override.startDate)
      : resolved.startDate;
  const endDate =
    override?.endDate !== undefined
      ? toIsoDate(override.endDate)
      : resolved.endDate;
  const hasMissingDates = !startDate && !endDate;
  const goal = Math.max(0, Number(override?.goal ?? tg.goal) || 0);
  const manualOverride = override?.manualOverride ?? tg.manualOverride ?? false;

  const userMatch = state.users.find((u) => u.id === commercialId);
  const matchNames = new Set(
    [commercialName, userMatch?.name]
      .filter(Boolean)
      .map((x) => normalizeText(x))
  );

  const inRange = (iso: string) => {
    if (!iso || hasMissingDates) return false;
    if (startDate && iso < startDate) return false;
    if (endDate && iso > endDate) return false;
    return true;
  };

  const employeeMatches = (recCommercialId?: string, recName?: string) => {
    if (isAllTeam) return true;
    if (recCommercialId && commercialId && recCommercialId === commercialId) return true;
    const nm = normalizeText(recName);
    if (nm && matchNames.has(nm)) return true;
    return false;
  };

  const dailyMap: Record<string, number> = {};
  const addDaily = (iso: string, amount: number) => {
    if (!iso || !Number.isFinite(amount) || amount === 0) return;
    dailyMap[iso] = (dailyMap[iso] || 0) + amount;
  };

  let autoRaw = 0;
  let totalExpensesInPeriod = 0;
  let sourceNote = '';

  if (type === 'sales' || type === 'units_sold') {
    const seenInvoiceNumbers = new Set<string>();
    for (const sale of state.sales || []) {
      const iso = toIsoDate(sale.date);
      if (sale.invoiceNumber) {
        seenInvoiceNumbers.add(normalizeText(sale.invoiceNumber));
      }
      if (!inRange(iso)) continue;
      if (!employeeMatches(sale.commercialId, sale.commercialName)) continue;
      const val =
        type === 'sales'
          ? Number(sale.total) || 0
          : (sale.items || []).reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
      autoRaw += val;
      addDaily(iso, val);
    }

    for (const doc of state.documents || []) {
      if (doc.partyType !== 'Client') continue;
      if (doc.type !== 'Facture') continue;
      if (doc.number && seenInvoiceNumbers.has(normalizeText(doc.number))) continue;
      const iso = toIsoDate(doc.date);
      if (!inRange(iso)) continue;
      if (!employeeMatches(undefined, doc.createdBy)) continue;
      const val =
        type === 'sales'
          ? Number(doc.total) || 0
          : (doc.items || []).reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
      autoRaw += val;
      addDaily(iso, val);
    }
    sourceNote =
      type === 'sales'
        ? 'محسوب تلقائياً من المبيعات والفواتير'
        : 'محسوب تلقائياً من عدد المنتجات المباعة';
  } else if (type === 'debt_collection') {
    for (const client of state.clients || []) {
      if (!isAllTeam && client.commercialId !== commercialId) continue;
      for (const h of client.history || []) {
        if (h.kind !== 'paiement') continue;
        const iso = toIsoDate(h.date);
        if (!inRange(iso)) continue;
        const amt = Number(h.amount) || 0;
        autoRaw += amt;
        addDaily(iso, amt);
      }
    }
    sourceNote = 'محسوب تلقائياً من تحصيلات الديون المسجلة';
  } else if (type === 'new_clients') {
    for (const client of state.clients || []) {
      if (!isAllTeam && client.commercialId !== commercialId) continue;
      const historyDates = (client.history || [])
        .map((h) => toIsoDate(h.date))
        .filter(Boolean)
        .sort();
      const firstDate = historyDates[0] || toIsoDate(client.lastPurchase);
      if (!firstDate || !inRange(firstDate)) continue;
      autoRaw += 1;
      addDaily(firstDate, 1);
    }
    sourceNote = 'محسوب تلقائياً من الزبناء الجدد خلال الفترة';
  } else if (type === 'expense_savings') {
    for (const exp of state.expenses || []) {
      const iso = toIsoDate(exp.date);
      if (!inRange(iso)) continue;
      if (!isAllTeam && exp.by && !employeeMatches(undefined, exp.by)) continue;
      const amt = Number(exp.amount) || 0;
      totalExpensesInPeriod += amt;
      addDaily(iso, amt);
    }
    autoRaw =
      totalExpensesInPeriod > 0 ? Math.max(0, goal - totalExpensesInPeriod) : 0;
    sourceNote =
      totalExpensesInPeriod > 0
        ? `مقارنة بسقف ${fmtNum(goal)} درهم (المصاريف: ${fmtNum(totalExpensesInPeriod)} درهم)`
        : 'لا توجد مصاريف مسجلة في هذه الفترة بعد';
  }

  autoRaw = Math.round(autoRaw * 100) / 100;

  const isManual = Boolean(manualOverride);
  // Preserve legacy seeded achieved values if no matching live records exist yet
  const useLegacyFallback =
    !override &&
    !isManual &&
    resolved.isLegacySeed &&
    autoRaw === 0 &&
    (Number(tg.achieved) || 0) > 0;

  const currentValue = isManual
    ? Math.max(0, Number(override?.achieved ?? tg.achieved) || 0)
    : useLegacyFallback
    ? Math.max(0, Number(tg.achieved) || 0)
    : autoRaw;

  const rawPct = goal > 0 ? Math.round((currentValue / goal) * 100) : 0;
  const pct = Math.min(100, Math.max(0, rawPct));
  const remaining = Math.max(0, Math.round((goal - currentValue) * 100) / 100);
  const achieved = goal > 0 && currentValue >= goal;

  // Build day-by-day series
  const activeEndCap =
    endDate && todayIso && endDate > todayIso && startDate <= todayIso
      ? todayIso
      : endDate;
  let datesToPlot = enumerateDatesCapped(startDate, activeEndCap, 62);
  if (datesToPlot.length === 0) {
    const keys = Object.keys(dailyMap).sort();
    datesToPlot = keys;
  }

  let running = 0;
  const dailyPoints: DailyPoint[] = datesToPlot.map((iso) => {
    const daily = Math.round((dailyMap[iso] || 0) * 100) / 100;
    running = Math.round((running + daily) * 100) / 100;
    const label = `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    const ptValue =
      type === 'expense_savings'
        ? totalExpensesInPeriod > 0
          ? Math.max(0, goal - running)
          : 0
        : running;
    const pointPct = goal > 0 ? Math.min(100, Math.round((ptValue / goal) * 100)) : 0;
    return {
      date: iso,
      label,
      daily,
      cumulative: ptValue,
      pct: pointPct,
    };
  });

  if (useLegacyFallback) {
    sourceNote = 'بيانات محفوظة مسبقاً (يتحدث تلقائياً عند التعديل)';
  } else if (isManual) {
    sourceNote = 'قيمة معدّلة يدوياً';
  }

  return {
    currentValue,
    autoValue: autoRaw,
    isManual,
    pct,
    rawPct,
    remaining,
    achieved,
    dailyPoints,
    totalExpensesInPeriod,
    sourceNote,
  };
}

function getProgressColors(pct: number) {
  if (pct >= 80) {
    return {
      bar: 'bg-emerald-500',
      text: 'text-emerald-600 dark:text-emerald-400',
      track: 'bg-emerald-100/70 dark:bg-emerald-500/15',
      hex: '#10B981',
    };
  }
  if (pct >= 50) {
    return {
      bar: 'bg-[#FF7A00]',
      text: 'text-[#E06800] dark:text-orange-400',
      track: 'bg-orange-100/80 dark:bg-[#FF7A00]/15',
      hex: '#FF7A00',
    };
  }
  return {
    bar: 'bg-red-500',
    text: 'text-red-600 dark:text-red-400',
    track: 'bg-red-100/80 dark:bg-red-500/15',
    hex: '#EF4444',
  };
}

function EmployeeAvatar({
  user,
  isAllTeam,
  name,
  size = 'md',
}: {
  user?: UserAccount;
  isAllTeam: boolean;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'lg' ? 'w-11 h-11 text-sm' : size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';

  if (isAllTeam) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-[#EEF4FC] dark:bg-blue-500/20 text-[#1A3A7A] dark:text-blue-200 border border-[#D4E2F5] dark:border-blue-400/30 flex items-center justify-center shrink-0`}
      >
        <Users className={size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} />
      </div>
    );
  }

  if (user?.photo) {
    return (
      <img
        src={user.photo}
        alt={name}
        className={`${sizeClass} rounded-full object-cover border border-[#E2E8F0] dark:border-white/20 shrink-0`}
      />
    );
  }

  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`${sizeClass} rounded-full bg-[#FFF4E8] dark:bg-[#FF7A00]/20 text-[#C85A00] dark:text-orange-200 border border-[#FFD9B3] dark:border-[#FF7A00]/30 font-bold flex items-center justify-center shrink-0`}
    >
      {initials || '؟'}
    </div>
  );
}

interface FormState {
  title: string;
  type: TargetGoalType;
  commercialId: string;
  period: PeriodChoice;
  startDate: string;
  endDate: string;
  goal: string;
  currentValue: string;
  manualOverride: boolean;
  reward: string;
  priority: TargetPriority;
  description: string;
  status: TargetStatus;
}

export const TargetsView: React.FC = () => {
  const { state, setState, currentUser, focusTarget, clearFocusTarget, showToast } =
    useApp();
  const todayIso = useMemo(() => getTodayIso(), []);

  const [statusFilter, setStatusFilter] = useState<'all' | TargetStatus>('all');
  const [highlightedTargetId, setHighlightedTargetId] = useState<string | null>(null);
  const targetRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TargetRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<{ title?: string; goal?: string }>({});
  const [form, setForm] = useState<FormState>(() => {
    const range = getDefaultPeriodRange('Mensuel', todayIso);
    return {
      title: '',
      type: 'sales',
      commercialId: ALL_TEAM_ID,
      period: 'Mensuel',
      startDate: range.startDate,
      endDate: range.endDate,
      goal: '',
      currentValue: '0',
      manualOverride: false,
      reward: '',
      priority: 'medium',
      description: '',
      status: 'active',
    };
  });

  // Delete confirmation, details modal & A4 print portal
  const [deleteTarget, setDeleteTarget] = useState<TargetRecord | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [printingItems, setPrintingItems] = useState<PrintableTargetItem[] | null>(
    null
  );
  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);

  useEffect(() => {
    if (!printingItems || printingItems.length === 0) {
      document.body.classList.remove('mx-printing-modal', 'format-a4', 'orient-portrait');
      return;
    }

    document.body.classList.add('mx-printing-modal', 'format-a4', 'orient-portrait');

    let cancelled = false;
    let printed = false;
    let timerId: number | null = null;
    const listeners: Array<{ img: HTMLImageElement; handler: () => void }> = [];

    const handleAfterPrint = () => {
      if (!cancelled) setPrintingItems(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);

    const triggerPrint = () => {
      if (cancelled || printed) return;
      const el = printAreaRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || el.innerText.trim().length === 0) {
        return;
      }
      printed = true;
      try {
        window.print();
      } catch {
        // ignore print errors in sandboxed frames
      }
    };

    const container = printAreaRef.current;
    const imgs = container ? Array.from(container.querySelectorAll('img')) : [];
    const pendingImgs = imgs.filter((img) => !img.complete);

    if (pendingImgs.length > 0) {
      let remaining = pendingImgs.length;
      const onDone = () => {
        remaining -= 1;
        if (remaining <= 0 && !cancelled) {
          if (timerId !== null) window.clearTimeout(timerId);
          timerId = window.setTimeout(triggerPrint, 500);
        }
      };
      pendingImgs.forEach((img) => {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
        listeners.push({ img, handler: onDone });
      });
      timerId = window.setTimeout(triggerPrint, 1800);
    } else {
      timerId = window.setTimeout(triggerPrint, 500);
    }

    return () => {
      cancelled = true;
      document.body.classList.remove('mx-printing-modal', 'format-a4', 'orient-portrait');
      window.removeEventListener('afterprint', handleAfterPrint);
      if (timerId !== null) window.clearTimeout(timerId);
      listeners.forEach(({ img, handler }) => {
        img.removeEventListener('load', handler);
        img.removeEventListener('error', handler);
      });
    };
  }, [printingItems]);

  const visibleTargets = useMemo(() => {
    const base =
      currentUser?.role === 'commercial'
        ? state.targets.filter(
            (x) =>
              x.commercialId === currentUser.id ||
              x.commercialId === ALL_TEAM_ID
          )
        : state.targets;
    if (statusFilter === 'all') return base;
    return base.filter((tg) => {
      const meta = resolveTargetMeta(tg, todayIso);
      const stats = computeTargetLiveStats(tg, state, todayIso);
      const effectiveStatus: TargetStatus =
        meta.status === 'draft'
          ? 'draft'
          : meta.status === 'paused'
          ? 'paused'
          : meta.status === 'completed' || stats.achieved
          ? 'completed'
          : 'active';
      return effectiveStatus === statusFilter;
    });
  }, [state, currentUser, statusFilter, todayIso]);

  // All role-visible targets for top summary cards (unfiltered by status tab)
  const roleTargets = useMemo(
    () =>
      currentUser?.role === 'commercial'
        ? state.targets.filter(
            (x) =>
              x.commercialId === currentUser.id ||
              x.commercialId === ALL_TEAM_ID
          )
        : state.targets,
    [state.targets, currentUser]
  );

  const statsMap = useMemo(() => {
    const map: Record<string, ComputedProgress> = {};
    for (const tg of state.targets) {
      map[tg.id] = computeTargetLiveStats(tg, state, todayIso);
    }
    return map;
  }, [state, todayIso]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let completedCount = 0;
    let pctSum = 0;
    let scoredCount = 0;
    for (const tg of roleTargets) {
      const meta = resolveTargetMeta(tg, todayIso);
      const st = statsMap[tg.id] || computeTargetLiveStats(tg, state, todayIso);
      if (meta.status === 'draft') continue;
      scoredCount += 1;
      const isDone = meta.status === 'completed' || st.achieved;
      if (isDone) {
        completedCount += 1;
      } else if (meta.status === 'active') {
        activeCount += 1;
      }
      pctSum += st.pct;
    }
    const overallPct =
      scoredCount > 0 ? Math.round(pctSum / scoredCount) : 0;
    return { activeCount, completedCount, overallPct };
  }, [roleTargets, statsMap, state, todayIso]);

  // Global focus highlight
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'targets') return;
    const matched =
      (focusTarget.id && state.targets.find((tg) => tg.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.targets.find(
          (tg) =>
            tg.commercialName
              .toLowerCase()
              .includes(focusTarget.query!.toLowerCase()) ||
            (tg.title || '')
              .toLowerCase()
              .includes(focusTarget.query!.toLowerCase())
        )) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setStatusFilter('all');
    setHighlightedTargetId(matched.id);
    window.setTimeout(() => {
      targetRefs.current[matched.id]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
  }, [focusTarget, state.targets, clearFocusTarget]);

  // Live auto-calculated preview inside the Create/Edit modal
  const modalPreviewStats = useMemo(() => {
    const selectedUser = state.users.find((u) => u.id === form.commercialId);
    const dummy: TargetRecord = editingTarget || {
      id: '__preview__',
      commercialId: form.commercialId,
      commercialName: selectedUser?.name || ALL_TEAM_LABEL,
      period: form.period,
      metric: TYPE_META[form.type].legacyMetric,
      goal: Number(form.goal) || 0,
      achieved: Number(form.currentValue) || 0,
      daysLeft: computeDaysLeft(form.endDate, todayIso),
    };
    return computeTargetLiveStats(dummy, state, todayIso, {
      type: form.type,
      commercialId: form.commercialId,
      commercialName:
        form.commercialId === ALL_TEAM_ID
          ? ALL_TEAM_LABEL
          : selectedUser?.name || dummy.commercialName,
      startDate: form.startDate,
      endDate: form.endDate,
      goal: Number(form.goal) || 0,
      manualOverride: form.manualOverride,
      achieved: Number(form.currentValue) || 0,
    });
  }, [form, editingTarget, state, todayIso]);

  const openCreateModal = () => {
    const range = getDefaultPeriodRange('Mensuel', todayIso);
    setEditingTarget(null);
    setFormErrors({});
    setForm({
      title: '',
      type: 'sales',
      commercialId: ALL_TEAM_ID,
      period: 'Mensuel',
      startDate: range.startDate,
      endDate: range.endDate,
      goal: '',
      currentValue: '0',
      manualOverride: false,
      reward: '',
      priority: 'medium',
      description: '',
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEditModal = (tg: TargetRecord) => {
    const meta = resolveTargetMeta(tg, todayIso);
    const st = statsMap[tg.id] || computeTargetLiveStats(tg, state, todayIso);
    setEditingTarget(tg);
    setFormErrors({});
    setForm({
      title: meta.title,
      type: meta.type,
      commercialId: meta.isAllTeam ? ALL_TEAM_ID : tg.commercialId,
      period: meta.period,
      startDate: meta.startDate,
      endDate: meta.endDate,
      goal: String(tg.goal || ''),
      currentValue: String(st.currentValue),
      manualOverride: Boolean(tg.manualOverride),
      reward: tg.reward || '',
      priority: meta.priority,
      description: tg.description || '',
      status: meta.status,
    });
    setModalOpen(true);
  };

  const buildPrintableItem = (tg: TargetRecord): PrintableTargetItem => {
    const meta = resolveTargetMeta(tg, todayIso);
    const st = statsMap[tg.id] || computeTargetLiveStats(tg, state, todayIso);
    const typeMeta = TYPE_META[meta.type];
    const prioMeta = PRIORITY_META[meta.priority];
    const effectiveStatus: TargetStatus =
      meta.status === 'draft'
        ? 'draft'
        : meta.status === 'paused'
        ? 'paused'
        : meta.status === 'completed' || st.achieved
        ? 'completed'
        : 'active';
    const statusMeta = STATUS_META[effectiveStatus];
    const hasDates = Boolean(meta.startDate || meta.endDate);
    return {
      id: tg.id,
      title: meta.title,
      typeLabel: typeMeta.label,
      unit: typeMeta.unit,
      employeeName: meta.isAllTeam ? ALL_TEAM_LABEL : tg.commercialName,
      periodLabel: PERIOD_LABELS[meta.period],
      startDateFormatted: meta.startDate ? formatDateDMY(meta.startDate) : '',
      endDateFormatted: meta.endDate ? formatDateDMY(meta.endDate) : '',
      goalFormatted: fmtWithUnit(tg.goal, typeMeta.unit),
      currentFormatted: fmtWithUnit(st.currentValue, typeMeta.unit),
      remainingFormatted: fmtWithUnit(st.remaining, typeMeta.unit),
      pct: st.pct,
      achieved: st.achieved,
      reward: tg.reward,
      description: tg.description,
      statusLabel: statusMeta.label,
      statusClass: statusMeta.badgeClass,
      priorityLabel: prioMeta.label,
      daysLeftText: hasDates
        ? meta.isExpired
          ? 'انتهت الفترة'
          : `باقي ${meta.daysLeft} يوم`
        : undefined,
    };
  };

  const handlePrintSingle = (tg: TargetRecord | null | undefined) => {
    if (!tg) return;
    const item = buildPrintableItem(tg);
    if (!item || !item.title) return;
    setPrintingItems([item]);
  };

  const handlePrintAll = () => {
    if (roleTargets.length === 0) {
      showToast('لا توجد أهداف للطباعة حالياً', 'error');
      return;
    }
    const items = roleTargets.map(buildPrintableItem).filter((x) => Boolean(x && x.title));
    if (items.length === 0) return;
    setPrintingItems(items);
  };

  const handlePeriodChange = (period: PeriodChoice) => {
    const range = getDefaultPeriodRange(period, todayIso);
    setForm((prev) => ({
      ...prev,
      period,
      startDate: range.startDate,
      endDate: range.endDate,
    }));
  };

  const handleSaveTarget = () => {
    const nextErrors: { title?: string; goal?: string } = {};
    const cleanTitle = form.title.trim();
    const numericGoal = Number(String(form.goal).replace(',', '.').trim());
    const numericCurrent = Number(String(form.currentValue).replace(',', '.').trim());

    if (!cleanTitle) {
      nextErrors.title = 'عمر اسم الهدف';
    }
    if (!Number.isFinite(numericGoal) || numericGoal <= 0) {
      nextErrors.goal = 'دخل قيمة الهدف المطلوب';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const selectedUser = state.users.find((u) => u.id === form.commercialId);
      const isAllTeam = form.commercialId === ALL_TEAM_ID;
      const isDraft = form.status === 'draft';
      const defaultRange = getDefaultPeriodRange(form.period, todayIso);
      const startDate = isDraft
        ? toIsoDate(form.startDate)
        : toIsoDate(form.startDate) || defaultRange.startDate;
      const endDate = isDraft
        ? toIsoDate(form.endDate)
        : toIsoDate(form.endDate) || defaultRange.endDate;
      const finalAchieved = form.manualOverride
        ? Math.max(0, Number.isFinite(numericCurrent) ? numericCurrent : 0)
        : modalPreviewStats.autoValue;

      const record: TargetRecord = {
        id: editingTarget ? editingTarget.id : `t-${Date.now()}`,
        commercialId: isAllTeam ? ALL_TEAM_ID : form.commercialId,
        commercialName: isAllTeam
          ? ALL_TEAM_LABEL
          : selectedUser?.name || editingTarget?.commercialName || ALL_TEAM_LABEL,
        period: form.period,
        metric: TYPE_META[form.type].legacyMetric,
        goal: numericGoal,
        achieved: finalAchieved,
        daysLeft: endDate ? computeDaysLeft(endDate, todayIso) : 0,
        title: cleanTitle,
        type: form.type,
        startDate,
        endDate,
        reward: form.reward.trim() || undefined,
        priority: form.priority,
        description: form.description.trim() || undefined,
        status: form.status,
        manualOverride: form.manualOverride,
      };

      setState((prev) => ({
        ...prev,
        targets: editingTarget
          ? prev.targets.map((item) => (item.id === editingTarget.id ? record : item))
          : [record, ...prev.targets],
      }));

      setModalOpen(false);
      setEditingTarget(null);
      setFormErrors({});
      showToast(
        editingTarget ? '✅ تم تعديل الهدف بنجاح' : '✅ تم حفظ الهدف بنجاح',
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setState((prev) => ({
      ...prev,
      targets: prev.targets.filter((tg) => tg.id !== id),
    }));
    if (detailTargetId === id) setDetailTargetId(null);
    setDeleteTarget(null);
    showToast('✅ تم حذف الهدف بنجاح', 'success');
  };

  const detailTarget = detailTargetId
    ? state.targets.find((tg) => tg.id === detailTargetId) || null
    : null;
  const detailMeta = detailTarget ? resolveTargetMeta(detailTarget, todayIso) : null;
  const detailStats = detailTarget
    ? statsMap[detailTarget.id] || computeTargetLiveStats(detailTarget, state, todayIso)
    : null;
  const detailUser =
    detailTarget && detailMeta && !detailMeta.isAllTeam
      ? state.users.find((u) => u.id === detailTarget.commercialId)
      : undefined;

  const overallColors = getProgressColors(summary.overallPct);
  const currentUnit = TYPE_META[form.type].unit;

  return (
    <div dir="rtl" className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.35]">
            الأهداف
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-300 mt-0.5">
            تابع تقدم المبيعات وتحصيل الديون والزبناء الجدد تلقائياً
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handlePrintAll}
            disabled={roleTargets.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[14px] bg-white dark:bg-[#163063] border border-[#CBD5E1] dark:border-white/20 hover:border-[#0F2A4A] hover:text-[#0F2A4A] dark:hover:border-white disabled:opacity-50 text-[#0F2A4A] dark:text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة كل الأهداف</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[14px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>هدف جديد</span>
          </button>
        </div>
      </div>

      {/* 3 Top Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Active */}
        <div className="mx-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
              أهداف نشطة
            </div>
            <div className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight tabular-nums">
              {summary.activeCount}{' '}
              <span className="text-sm font-semibold text-[#64748B] dark:text-slate-300">
                {summary.activeCount === 1 ? 'هدف' : 'أهداف'}
              </span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#EEF4FC] dark:bg-blue-500/15 text-[#1A3A7A] dark:text-blue-300 flex items-center justify-center shrink-0">
            <Target className="w-6 h-6" />
          </div>
        </div>

        {/* Completed */}
        <div className="mx-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
              تم تحقيقها
            </div>
            <div className="text-[28px] font-bold text-emerald-600 dark:text-emerald-400 leading-tight tabular-nums">
              {summary.completedCount}{' '}
              <span className="text-sm font-semibold text-emerald-700/80 dark:text-emerald-300/80">
                {summary.completedCount === 1 ? 'هدف' : 'أهداف'}
              </span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Overall Achievement */}
        <div className="mx-card p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
                نسبة التحقيق العامة
              </div>
              <div
                className={`text-[28px] font-bold leading-tight tabular-nums ${overallColors.text}`}
              >
                {summary.overallPct}%
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-[#FFF4E8] dark:bg-[#FF7A00]/15 text-[#FF7A00] flex items-center justify-center shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>
          <div className={`h-2.5 rounded-full overflow-hidden ${overallColors.track}`}>
            <div
              className={`h-full rounded-full transition-all duration-500 ${overallColors.bar}`}
              style={{ width: `${summary.overallPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 bg-white dark:bg-[#163063] border border-[#E2E8F0] dark:border-white/10 p-1 rounded-[14px]">
          {(
            [
              ['all', 'الكل'],
              ['active', 'نشط'],
              ['draft', 'مسودة'],
              ['completed', 'مكتمل'],
              ['paused', 'متوقف'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3.5 py-1.5 rounded-[10px] text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === key
                  ? 'bg-[#0F2A4A] text-white dark:bg-[#FF7A00]'
                  : 'text-[#64748B] hover:text-[#0F2A4A] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-xs text-[#64748B] dark:text-slate-300 inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#FF7A00]" />
          <span>التقدم يتحدث تلقائياً عند كل عملية بيع أو تحصيل أو مصروف</span>
        </div>
      </div>

      {/* Objectives Grid */}
      {visibleTargets.length === 0 ? (
        <div className="mx-card p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF4E8] dark:bg-[#FF7A00]/15 text-[#FF7A00] flex items-center justify-center mx-auto">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="text-base font-bold text-[#0F2A4A] dark:text-white">
            لا توجد أهداف مطابقة حالياً
          </div>
          <p className="text-sm text-[#64748B] dark:text-slate-300">
            أضف هدفاً جديداً لمتابعة المبيعات أو تحصيل الديون أو عدد الزبناء الجدد.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>هدف جديد</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleTargets.map((tg) => {
            const meta = resolveTargetMeta(tg, todayIso);
            const st = statsMap[tg.id] || computeTargetLiveStats(tg, state, todayIso);
            const typeMeta = TYPE_META[meta.type];
            const prioMeta = PRIORITY_META[meta.priority];
            const effectiveStatus: TargetStatus =
              meta.status === 'draft'
                ? 'draft'
                : meta.status === 'paused'
                ? 'paused'
                : meta.status === 'completed' || st.achieved
                ? 'completed'
                : 'active';
            const statusMeta = STATUS_META[effectiveStatus];
            const colors = getProgressColors(st.pct);
            const empUser = !meta.isAllTeam
              ? state.users.find((u) => u.id === tg.commercialId)
              : undefined;
            const isHighlighted = highlightedTargetId === tg.id;

            return (
              <div
                key={tg.id}
                ref={(el) => {
                  targetRefs.current[tg.id] = el;
                }}
                onClick={() => isHighlighted && setHighlightedTargetId(null)}
                className={`mx-card flex flex-col overflow-hidden transition-all ${
                  isHighlighted
                    ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/30 dark:bg-[#FF7A00]/10'
                    : ''
                }`}
              >
                <div className="p-5 flex-1 flex flex-col gap-4">
                  {/* Top Title + Badges */}
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[17px] font-bold text-[#0F2A4A] dark:text-white leading-snug break-words">
                        {meta.title}
                      </h3>
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          st.achieved
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-[#FFF4E8] text-[#FF7A00] dark:bg-[#FF7A00]/15'
                        }`}
                      >
                        <Trophy className="w-4.5 h-4.5" />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${prioMeta.badgeClass}`}
                      >
                        أولوية {prioMeta.label}
                      </span>
                      {effectiveStatus !== 'active' && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Responsible Employee */}
                  <div className="flex items-center gap-2.5 bg-[#F8FAFD] dark:bg-white/5 border border-[#EEF1F5] dark:border-white/10 rounded-xl px-3 py-2">
                    <EmployeeAvatar
                      user={empUser}
                      isAllTeam={meta.isAllTeam}
                      name={tg.commercialName}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                        الموظف
                      </div>
                      <div className="text-sm font-bold text-[#0F2A4A] dark:text-white truncate">
                        {meta.isAllTeam ? ALL_TEAM_LABEL : tg.commercialName}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#1A3A7A] dark:text-blue-200 bg-white dark:bg-white/10 border border-[#E2E8F0] dark:border-white/10 px-2 py-0.5 rounded-lg shrink-0">
                      {PERIOD_LABELS[meta.period]}
                    </span>
                  </div>

                  {/* Period + Remaining Days */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="inline-flex items-center gap-1.5 text-[#475569] dark:text-slate-300 font-medium tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>
                        {meta.startDate || meta.endDate
                          ? `الفترة : ${formatDateDMY(meta.startDate)} → ${formatDateDMY(meta.endDate)}`
                          : 'الفترة : غير محددة (مسودة)'}
                      </span>
                    </div>
                    {meta.startDate || meta.endDate ? (
                      <span
                        className={`font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                          meta.isExpired
                            ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300'
                            : meta.daysLeft <= 5
                            ? 'bg-orange-50 text-[#C85A00] dark:bg-orange-500/15 dark:text-orange-300'
                            : 'bg-[#F1F5F9] text-[#334155] dark:bg-white/10 dark:text-slate-200'
                        }`}
                      >
                        {meta.isExpired
                          ? 'انتهت الفترة'
                          : `باقي ${meta.daysLeft} يوم`}
                      </span>
                    ) : null}
                  </div>

                  {/* Progress Block */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <div className="text-sm font-bold text-[#0F2A4A] dark:text-white">
                        {fmtNum(st.currentValue)}{' '}
                        <span className="text-[#94A3B8] font-normal">/</span>{' '}
                        <span className="text-[#475569] dark:text-slate-300">
                          {fmtWithUnit(tg.goal, typeMeta.unit)}
                        </span>
                      </div>
                      <div className={`text-xl font-extrabold ${colors.text}`}>
                        {st.pct}%
                      </div>
                    </div>

                    <div className={`h-3 rounded-full overflow-hidden ${colors.track}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${colors.bar}`}
                        style={{ width: `${st.pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-bold ${
                          st.achieved
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#475569] dark:text-slate-300'
                        }`}
                      >
                        {st.achieved
                          ? 'تم تحقيق الهدف 🎉'
                          : `باقي ${fmtWithUnit(st.remaining, typeMeta.unit)} لتحقيق الهدف`}
                      </span>
                      {st.isManual && (
                        <span className="text-[10px] font-semibold text-[#64748B] bg-[#F1F5F9] dark:bg-white/10 px-1.5 py-0.5 rounded">
                          يدوي
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Reward */}
                  {tg.reward && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#7C4A03] dark:text-amber-200 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 rounded-xl px-3 py-2">
                      <Gift className="w-4 h-4 text-[#FF7A00] shrink-0" />
                      <span className="truncate">المكافأة : {tg.reward}</span>
                    </div>
                  )}

                  {tg.description && (
                    <p className="text-xs text-[#64748B] dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {tg.description}
                    </p>
                  )}
                </div>

                {/* 4 Always-visible Action Buttons */}
                <div className="px-3.5 py-3 border-t border-[#EEF1F5] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/50 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(tg)}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-[10px] bg-white dark:bg-white/10 border border-[#CBD5E1] dark:border-white/15 hover:border-[#FF7A00] hover:text-[#FF7A00] text-[#0F2A4A] dark:text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>تعديل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintSingle(tg)}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-[10px] bg-white dark:bg-white/10 border border-[#CBD5E1] dark:border-white/15 hover:border-[#1A3A7A] hover:text-[#1A3A7A] text-[#0F2A4A] dark:text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>طباعة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(tg)}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-[10px] bg-white dark:bg-white/10 border border-red-200 dark:border-red-400/30 hover:bg-red-50 dark:hover:bg-red-500/20 text-red-600 dark:text-red-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>حذف</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTargetId(tg.id)}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-[10px] bg-[#0F2A4A] hover:bg-[#1A3A7A] dark:bg-[#FF7A00] dark:hover:bg-[#E86E00] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>تفاصيل</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <ModalPortal
          onClose={() => setModalOpen(false)}
          ariaLabel={editingTarget ? 'تعديل الهدف' : 'هدف جديد'}
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFF4E8] dark:bg-[#FF7A00]/20 text-[#FF7A00] flex items-center justify-center">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F2A4A] dark:text-white">
                    {editingTarget ? 'تعديل الهدف' : 'هدف جديد'}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-300">
                    يتم حساب التقدم تلقائياً من البيانات الفعلية
                  </p>
                </div>
              </div>
              <ModalCloseButton onClick={() => setModalOpen(false)} label="إغلاق" />
            </div>

            {/* Modal Form */}
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveTarget();
              }}
              className="flex-1 overflow-y-auto p-6 space-y-5"
            >
              {/* Line 1: Title + Type */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    اسم الهدف <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, title: e.target.value }));
                      if (formErrors.title) {
                        setFormErrors((prev) => ({ ...prev, title: undefined }));
                      }
                    }}
                    placeholder={TYPE_META[form.type].placeholderTitle}
                    className={`w-full px-3.5 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00] ${
                      formErrors.title
                        ? 'border-red-500'
                        : 'border-[#CBD5E1] dark:border-white/15'
                    }`}
                  />
                  {formErrors.title && (
                    <p className="mt-1 text-xs font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {formErrors.title}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    نوع الهدف
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        type: e.target.value as TargetGoalType,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="sales">مبيعات</option>
                    <option value="debt_collection">تحصيل ديون</option>
                    <option value="new_clients">عدد زبناء جدد</option>
                    <option value="units_sold">عدد منتجات مباعة</option>
                    <option value="expense_savings">توفير مصاريف</option>
                  </select>
                </div>
              </div>

              {/* Line 2: Employee + Period + From + To */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    الموظف المسؤول
                  </label>
                  <select
                    value={form.commercialId}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        commercialId: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value={ALL_TEAM_ID}>{ALL_TEAM_LABEL}</option>
                    {state.users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    الفترة
                  </label>
                  <select
                    value={form.period}
                    onChange={(e) =>
                      handlePeriodChange(e.target.value as PeriodChoice)
                    }
                    className="w-full px-3 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="Mensuel">شهري</option>
                    <option value="Hebdomadaire">أسبوعي</option>
                    <option value="Annuel">سنوي</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    من
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    إلى
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              {/* Line 3: Goal + Current + Reward + Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    الهدف المطلوب ({currentUnit}){' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.goal}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, goal: e.target.value }));
                      if (formErrors.goal) {
                        setFormErrors((prev) => ({ ...prev, goal: undefined }));
                      }
                    }}
                    placeholder={
                      form.type === 'new_clients'
                        ? '10'
                        : form.type === 'units_sold'
                        ? '200'
                        : '50000'
                    }
                    className={`w-full px-3.5 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border text-base font-bold text-[#0F2A4A] dark:text-white tabular-nums focus:outline-none focus:border-[#FF7A00] ${
                      formErrors.goal
                        ? 'border-red-500'
                        : 'border-[#CBD5E1] dark:border-white/15'
                    }`}
                  />
                  {formErrors.goal && (
                    <p className="mt-1 text-xs font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {formErrors.goal}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100">
                      القيمة الحالية ({currentUnit})
                    </label>
                    {form.manualOverride && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            manualOverride: false,
                            currentValue: String(modalPreviewStats.autoValue),
                          }))
                        }
                        className="text-[10px] font-bold text-[#FF7A00] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        تلقائي
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={
                      form.manualOverride
                        ? form.currentValue
                        : String(modalPreviewStats.autoValue)
                    }
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        manualOverride: true,
                        currentValue: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-base font-bold text-[#0F2A4A] dark:text-white tabular-nums focus:outline-none focus:border-[#FF7A00]"
                  />
                  <p className="mt-1 text-[10px] text-[#64748B] dark:text-slate-300 leading-tight">
                    {form.manualOverride
                      ? `معدّل يدوياً (التلقائي: ${fmtNum(modalPreviewStats.autoValue)})`
                      : modalPreviewStats.sourceNote}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    المكافأة عند التحقيق
                  </label>
                  <input
                    type="text"
                    value={form.reward}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, reward: e.target.value }))
                    }
                    placeholder="500 درهم / يوم عطلة"
                    className="w-full px-3.5 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    الأولوية
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        priority: e.target.value as TargetPriority,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="high">عالية</option>
                    <option value="medium">متوسطة</option>
                    <option value="low">منخفضة</option>
                  </select>
                </div>
              </div>

              {/* Line 4: Description + Status */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    وصف الهدف
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    placeholder="الوصول لـ 50.000 درهم مبيعات في دجنبر"
                    className="w-full px-3.5 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00] resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-slate-100 mb-1.5">
                    الحالة
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        status: e.target.value as TargetStatus,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border border-[#CBD5E1] dark:border-white/15 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="active">نشط</option>
                    <option value="draft">مسودة</option>
                    <option value="paused">متوقف</option>
                    <option value="completed">مكتمل</option>
                  </select>

                  {/* Live preview pill inside form */}
                  {Number(form.goal) > 0 && (
                    <div className="mt-3 p-3 rounded-xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                        <span className="text-[#475569] dark:text-slate-300">
                          معاينة التقدم
                        </span>
                        <span className={getProgressColors(modalPreviewStats.pct).text}>
                          {modalPreviewStats.pct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getProgressColors(modalPreviewStats.pct).bar}`}
                          style={{ width: `${modalPreviewStats.pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </form>

            {/* Modal Footer Buttons */}
            <div className="px-6 py-4 border-t border-[#EEF1F5] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-5 py-2.5 rounded-[12px] bg-white dark:bg-white/10 border border-[#CBD5E1] dark:border-white/20 hover:bg-[#F2F4F7] text-[#0F2A4A] dark:text-white text-sm font-bold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveTarget}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الهدف'}</span>
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Details Modal — Day-by-Day Evolution */}
      {detailTarget && detailMeta && detailStats && (
        <ModalPortal
          onClose={() => setDetailTargetId(null)}
          ariaLabel="تفاصيل الهدف"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <EmployeeAvatar
                  user={detailUser}
                  isAllTeam={detailMeta.isAllTeam}
                  name={detailTarget.commercialName}
                  size="lg"
                />
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[#0F2A4A] dark:text-white truncate">
                    {detailMeta.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-300 mt-0.5">
                    <span>
                      الموظف :{' '}
                      <strong className="text-[#0F2A4A] dark:text-white">
                        {detailMeta.isAllTeam
                          ? ALL_TEAM_LABEL
                          : detailTarget.commercialName}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      {formatDateDMY(detailMeta.startDate)} →{' '}
                      {formatDateDMY(detailMeta.endDate)}
                    </span>
                  </div>
                </div>
              </div>
              <ModalCloseButton
                onClick={() => setDetailTargetId(null)}
                label="إغلاق"
              />
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Top Stats Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 p-4">
                  <div className="text-xs text-[#64748B] dark:text-slate-300">
                    القيمة الحالية
                  </div>
                  <div className="text-xl font-bold text-[#0F2A4A] dark:text-white mt-1 tabular-nums">
                    {fmtWithUnit(
                      detailStats.currentValue,
                      TYPE_META[detailMeta.type].unit
                    )}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 p-4">
                  <div className="text-xs text-[#64748B] dark:text-slate-300">
                    الهدف المطلوب
                  </div>
                  <div className="text-xl font-bold text-[#0F2A4A] dark:text-white mt-1 tabular-nums">
                    {fmtWithUnit(
                      detailTarget.goal,
                      TYPE_META[detailMeta.type].unit
                    )}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 p-4">
                  <div className="text-xs text-[#64748B] dark:text-slate-300">
                    نسبة الإنجاز
                  </div>
                  <div
                    className={`text-xl font-bold mt-1 tabular-nums ${
                      getProgressColors(detailStats.pct).text
                    }`}
                  >
                    {detailStats.pct}%
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 p-4">
                  <div className="text-xs text-[#64748B] dark:text-slate-300">
                    الباقي
                  </div>
                  <div className="text-xl font-bold text-[#0F2A4A] dark:text-white mt-1 tabular-nums">
                    {detailStats.achieved
                      ? 'تم التحقيق 🎉'
                      : fmtWithUnit(
                          detailStats.remaining,
                          TYPE_META[detailMeta.type].unit
                        )}
                  </div>
                </div>
              </div>

              {/* Meta & Source Note */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F8FAFD] dark:bg-white/5 border border-[#EEF1F5] dark:border-white/10 rounded-xl px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold border ${TYPE_META[detailMeta.type].badgeClass}`}
                  >
                    {TYPE_META[detailMeta.type].label}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold border ${PRIORITY_META[detailMeta.priority].badgeClass}`}
                  >
                    أولوية {PRIORITY_META[detailMeta.priority].label}
                  </span>
                  {detailTarget.reward && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#7C4A03] dark:text-amber-200">
                      <Gift className="w-3.5 h-3.5 text-[#FF7A00]" />
                      المكافأة : {detailTarget.reward}
                    </span>
                  )}
                </div>
                <span className="text-[#64748B] dark:text-slate-300 font-medium">
                  {detailStats.sourceNote}
                </span>
              </div>

              {/* Day-by-Day Chart */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
                  {detailMeta.type === 'expense_savings'
                    ? 'تطور المصاريف يوماً بيوم'
                    : 'تطور الإنجاز يوماً بيوم'}
                </h3>
                {detailStats.dailyPoints.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#CBD5E1] dark:border-white/15 p-8 text-center text-sm text-[#64748B] dark:text-slate-300">
                    لا توجد بيانات يومية مسجلة في هذه الفترة بعد.
                  </div>
                ) : (
                  <div className="h-64 w-full rounded-2xl border border-[#EEF1F5] dark:border-white/10 bg-[#FCFDFF] dark:bg-[#0F2349]/50 p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={detailStats.dailyPoints}
                        margin={{ top: 10, right: 12, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E2E8F0"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#64748B' }}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip
                          formatter={(value) => [
                            fmtWithUnit(
                              Number(value ?? 0) || 0,
                              TYPE_META[detailMeta.type].unit
                            ),
                            detailMeta.type === 'expense_savings'
                              ? 'المصاريف اليومية'
                              : 'الإنجاز اليومي',
                          ]}
                          labelFormatter={(label) => `التاريخ: ${label}`}
                        />
                        <Bar
                          dataKey="daily"
                          fill={getProgressColors(detailStats.pct).hex}
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Day-by-Day Table */}
              {detailStats.dailyPoints.length > 0 && (
                <div className="border border-[#E2E8F0] dark:border-white/10 rounded-2xl overflow-hidden">
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-[#F8FAFD] dark:bg-[#0F2349] sticky top-0 text-xs text-[#64748B] dark:text-slate-300 border-b border-[#E2E8F0] dark:border-white/10">
                        <tr>
                          <th className="py-2.5 px-4 text-start font-bold">
                            التاريخ
                          </th>
                          <th className="py-2.5 px-4 text-start font-bold">
                            {detailMeta.type === 'expense_savings'
                              ? 'المصاريف اليومية'
                              : 'الإنجاز اليومي'}
                          </th>
                          <th className="py-2.5 px-4 text-start font-bold">
                            {detailMeta.type === 'expense_savings'
                              ? 'المتبقي من السقف'
                              : 'التراكمي'}
                          </th>
                          <th className="py-2.5 px-4 text-start font-bold">
                            النسبة %
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF1F5] dark:divide-white/5">
                        {[...detailStats.dailyPoints]
                          .reverse()
                          .map((pt) => (
                            <tr
                              key={pt.date}
                              className={
                                pt.daily > 0
                                  ? 'bg-emerald-50/40 dark:bg-emerald-500/5'
                                  : ''
                              }
                            >
                              <td className="py-2.5 px-4 font-medium text-[#0F2A4A] dark:text-white tabular-nums">
                                {formatDateDMY(pt.date)}
                              </td>
                              <td className="py-2.5 px-4 font-bold tabular-nums text-[#0F2A4A] dark:text-white">
                                {pt.daily > 0
                                  ? fmtWithUnit(
                                      pt.daily,
                                      TYPE_META[detailMeta.type].unit
                                    )
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-4 tabular-nums text-[#475569] dark:text-slate-300">
                                {fmtWithUnit(
                                  pt.cumulative,
                                  TYPE_META[detailMeta.type].unit
                                )}
                              </td>
                              <td
                                className={`py-2.5 px-4 font-bold tabular-nums ${
                                  getProgressColors(pt.pct).text
                                }`}
                              >
                                {pt.pct}%
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[#EEF1F5] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const tg = detailTarget;
                  setDetailTargetId(null);
                  openEditModal(tg);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-white dark:bg-white/10 border border-[#CBD5E1] dark:border-white/20 hover:border-[#FF7A00] hover:text-[#FF7A00] text-[#0F2A4A] dark:text-white text-xs font-bold cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>تعديل الهدف</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTargetId(null)}
                className="px-5 py-2 rounded-[12px] bg-[#0F2A4A] hover:bg-[#1A3A7A] dark:bg-[#FF7A00] text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="حذف الهدف"
        message="واش متأكد بغيتي تمسح هاد الهدف ؟"
        details={
          deleteTarget
            ? resolveTargetMeta(deleteTarget, todayIso).title
            : undefined
        }
        confirmLabel="نعم، احذف"
        cancelLabel="إلغاء"
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Clean Full-Screen A4 Print Portal (single or all objectives, 1 per A4 page) */}
      {printingItems && printingItems.length > 0 && (
        <ModalPortal
          onClose={() => setPrintingItems(null)}
          zIndexClass="z-[140]"
          ariaLabel="طباعة تقرير الهدف"
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              {printingItems.length === 1
                ? `تقرير الهدف — ${printingItems[0].title}`
                : `طباعة كل الأهداف (${printingItems.length} صفحات A4)`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const el = printAreaRef.current;
                  if (!el || el.getBoundingClientRect().height === 0 || !el.innerText.trim()) {
                    return;
                  }
                  window.print();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintingItems(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                العودة للأهداف
              </button>
            </div>
          </div>

          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="print-area w-full py-4 px-2 space-y-6 flex flex-col items-center bg-slate-100/70 print:bg-white print:p-0 print:space-y-0"
          >
            {printingItems.map((item, idx) => (
              <TargetReportSheet
                key={item.id}
                item={item}
                company={company}
                pageIndex={idx}
                totalPages={printingItems.length}
              />
            ))}
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
