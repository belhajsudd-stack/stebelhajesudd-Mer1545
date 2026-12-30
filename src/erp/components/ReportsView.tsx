import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LabelList,
} from 'recharts';
import * as XLSX from 'xlsx';
import {
  Download,
  Printer,
  ShoppingBag,
  Users,
  Trophy,
  Filter,
  TrendingUp,
  BarChart3,
  Award,
  Target,
} from 'lucide-react';
import { useApp } from '../store';
import { AppState, TargetGoalType, TargetRecord, TargetStatus } from '../types';
import { formatMAD } from './Brand';
import { ModalPortal } from './ModalPortal';
import { PrintLayout } from './PrintLayout';
import { getCompanyInfo } from '../utils/companyInfo';
import { formatDateDMY, getTodayIso, parseIsoDateLocal } from '../utils/promoPricing';

type ReportPeriod = 'Semaine' | 'Mois' | 'Année';

const ALL_EMPLOYEES_ID = '__ALL__';

const MONTH_SHORT_FR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
const DAY_SHORT_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

const PERIOD_LABELS: Record<ReportPeriod, { fr: string; ar: string }> = {
  Semaine: { fr: 'Semaine (7 jours)', ar: 'أسبوع (7 أيام)' },
  Mois: { fr: 'Mois en cours', ar: 'هذا الشهر' },
  Année: { fr: 'Année en cours', ar: 'هذه السنة' },
};

const TARGET_TYPE_LABELS: Record<TargetGoalType, { fr: string; ar: string; unit: string }> = {
  sales: { fr: 'Ventes', ar: 'مبيعات', unit: 'DH' },
  debt_collection: { fr: 'Recouvrement', ar: 'تحصيل ديون', unit: 'DH' },
  new_clients: { fr: 'Nouveaux clients', ar: 'زبناء جدد', unit: 'clients' },
  units_sold: { fr: 'Unités vendues', ar: 'منتجات مباعة', unit: 'u' },
  expense_savings: { fr: 'Économies', ar: 'توفير مصاريف', unit: 'DH' },
};

const STATUS_LABELS: Record<TargetStatus, { fr: string; ar: string; badgeClass: string }> = {
  completed: {
    fr: 'Atteint',
    ar: 'مكتمل',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  active: {
    fr: 'En cours',
    ar: 'نشط',
    badgeClass: 'bg-orange-50 text-[#C85A00] border-orange-200',
  },
  draft: {
    fr: 'Brouillon',
    ar: 'مسودة',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  paused: {
    fr: 'En pause',
    ar: 'متوقف',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

function toIsoDate(raw?: string): string {
  if (!raw) return '';
  const s = raw.trim();
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return '';
}

function normalizeText(s?: string): string {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function fmtNum(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

function getPeriodRange(period: ReportPeriod, todayIso: string): { startIso: string; endIso: string } {
  const today = parseIsoDateLocal(todayIso) || new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const pad = (x: number) => String(x).padStart(2, '0');

  if (period === 'Semaine') {
    const start = new Date(y, m, today.getDate() - 6);
    return {
      startIso: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
      endIso: `${y}-${pad(m + 1)}-${pad(today.getDate())}`,
    };
  }
  if (period === 'Année') {
    return {
      startIso: `${y}-01-01`,
      endIso: `${y}-12-31`,
    };
  }
  const lastDay = new Date(y, m + 1, 0).getDate();
  return {
    startIso: `${y}-${pad(m + 1)}-01`,
    endIso: `${y}-${pad(m + 1)}-${pad(lastDay)}`,
  };
}

interface UnifiedSaleLine {
  productId: string;
  name: string;
  qty: number;
  totalDH: number;
}

interface UnifiedSale {
  id: string;
  number: string;
  dateIso: string;
  clientName: string;
  commercialId: string;
  commercialName: string;
  total: number;
  payment: string;
  items: UnifiedSaleLine[];
}

interface ComputedTargetRow {
  id: string;
  title: string;
  employeeName: string;
  type: TargetGoalType;
  typeLabelFr: string;
  typeLabelAr: string;
  unit: string;
  goal: number;
  current: number;
  pct: number;
  achieved: boolean;
  status: TargetStatus;
  periodLabel: string;
}

function computeTargetRow(tg: TargetRecord, state: AppState, todayIso: string): ComputedTargetRow {
  const type: TargetGoalType = tg.type || (tg.metric === 'Unités' ? 'units_sold' : 'sales');
  const isAllTeam =
    !tg.commercialId ||
    tg.commercialId === '__ALL__' ||
    tg.commercialName === 'الكل / الفريق كامل' ||
    tg.commercialName === 'الكل';

  const today = parseIsoDateLocal(todayIso) || new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const pad = (x: number) => String(x).padStart(2, '0');
  const defaultStart =
    tg.period === 'Annuel'
      ? `${y}-01-01`
      : tg.period === 'Hebdomadaire'
      ? (() => {
          const d = new Date(y, m, today.getDate() - 6);
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        })()
      : `${y}-${pad(m + 1)}-01`;
  const defaultEnd =
    tg.period === 'Annuel'
      ? `${y}-12-31`
      : tg.period === 'Hebdomadaire'
      ? todayIso
      : `${y}-${pad(m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}`;

  const startDate = toIsoDate(tg.startDate) || defaultStart;
  const endDate = toIsoDate(tg.endDate) || defaultEnd;
  const inRange = (iso: string) => Boolean(iso && iso >= startDate && iso <= endDate);

  const userMatch = state.users.find((u) => u.id === tg.commercialId);
  const matchNames = new Set(
    [tg.commercialName, userMatch?.name].filter(Boolean).map((x) => normalizeText(x))
  );
  const employeeMatches = (recId?: string, recName?: string) => {
    if (isAllTeam) return true;
    if (recId && tg.commercialId && recId === tg.commercialId) return true;
    const nm = normalizeText(recName);
    return Boolean(nm && matchNames.has(nm));
  };

  let autoVal = 0;
  if (type === 'sales' || type === 'units_sold') {
    const seen = new Set<string>();
    for (const s of state.sales || []) {
      if (s.invoiceNumber) seen.add(normalizeText(s.invoiceNumber));
      const iso = toIsoDate(s.date);
      if (!inRange(iso) || !employeeMatches(s.commercialId, s.commercialName)) continue;
      autoVal +=
        type === 'sales'
          ? Number(s.total) || 0
          : (s.items || []).reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
    }
    for (const doc of state.documents || []) {
      if (doc.partyType !== 'Client' || doc.type !== 'Facture') continue;
      if (doc.number && seen.has(normalizeText(doc.number))) continue;
      const iso = toIsoDate(doc.date);
      if (!inRange(iso) || !employeeMatches(undefined, doc.createdBy)) continue;
      autoVal +=
        type === 'sales'
          ? Number(doc.total) || 0
          : (doc.items || []).reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
    }
  } else if (type === 'debt_collection') {
    for (const c of state.clients || []) {
      if (!isAllTeam && c.commercialId !== tg.commercialId) continue;
      for (const h of c.history || []) {
        if (h.kind !== 'paiement') continue;
        if (!inRange(toIsoDate(h.date))) continue;
        autoVal += Number(h.amount) || 0;
      }
    }
  } else if (type === 'new_clients') {
    for (const c of state.clients || []) {
      if (!isAllTeam && c.commercialId !== tg.commercialId) continue;
      const dates = (c.history || []).map((h) => toIsoDate(h.date)).filter(Boolean).sort();
      const firstDate = dates[0] || toIsoDate(c.lastPurchase);
      if (firstDate && inRange(firstDate)) autoVal += 1;
    }
  } else if (type === 'expense_savings') {
    let totalExp = 0;
    for (const e of state.expenses || []) {
      const iso = toIsoDate(e.date);
      if (!inRange(iso)) continue;
      if (!isAllTeam && e.by && !employeeMatches(undefined, e.by)) continue;
      totalExp += Number(e.amount) || 0;
    }
    autoVal = totalExp > 0 ? Math.max(0, (Number(tg.goal) || 0) - totalExp) : 0;
  }

  autoVal = Math.round(autoVal * 100) / 100;
  const isManual = Boolean(tg.manualOverride);
  const isLegacy = !tg.type && !tg.startDate && !tg.endDate && tg.status !== 'draft';
  const current = isManual
    ? Math.max(0, Number(tg.achieved) || 0)
    : isLegacy && autoVal === 0 && (Number(tg.achieved) || 0) > 0
    ? Math.max(0, Number(tg.achieved) || 0)
    : autoVal;

  const goal = Math.max(0, Number(tg.goal) || 0);
  const pct = goal > 0 ? Math.min(100, Math.max(0, Math.round((current / goal) * 100))) : 0;
  const achieved = goal > 0 && current >= goal;
  const rawStatus: TargetStatus = tg.status || 'active';
  const status: TargetStatus =
    rawStatus === 'draft'
      ? 'draft'
      : rawStatus === 'paused'
      ? 'paused'
      : rawStatus === 'completed' || achieved
      ? 'completed'
      : 'active';

  const typeInfo = TARGET_TYPE_LABELS[type];
  const title =
    (tg.title || '').trim() ||
    `${typeInfo.fr} - ${isAllTeam ? 'Équipe' : tg.commercialName}`;

  return {
    id: tg.id,
    title,
    employeeName: isAllTeam ? 'Tous / الفريق كامل' : tg.commercialName,
    type,
    typeLabelFr: typeInfo.fr,
    typeLabelAr: typeInfo.ar,
    unit: typeInfo.unit,
    goal,
    current,
    pct,
    achieved,
    status,
    periodLabel: `${formatDateDMY(startDate)} → ${formatDateDMY(endDate)}`,
  };
}

function getBarColor(pct: number): string {
  if (pct >= 80) return '#10B981';
  if (pct >= 50) return '#FF7A00';
  return '#EF4444';
}

export const ReportsView: React.FC = () => {
  const { state, showToast } = useApp();
  const todayIso = useMemo(() => getTodayIso(), []);
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);

  const [period, setPeriod] = useState<ReportPeriod>('Mois');
  const [employeeFilter, setEmployeeFilter] = useState<string>(ALL_EMPLOYEES_ID);
  const [printOpen, setPrintOpen] = useState(false);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  const range = useMemo(() => getPeriodRange(period, todayIso), [period, todayIso]);

  // Employee list built from real users + sales/targets commercial names
  const employeeOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const u of state.users || []) {
      if (u.name && u.name.trim()) {
        map.set(normalizeText(u.name), { id: u.id, name: u.name.trim() });
      }
    }
    for (const s of state.sales || []) {
      if (s.commercialName && s.commercialName.trim()) {
        const key = normalizeText(s.commercialName);
        if (!map.has(key)) {
          map.set(key, { id: s.commercialId || s.commercialName, name: s.commercialName.trim() });
        }
      }
    }
    for (const tg of state.targets || []) {
      const isAll =
        !tg.commercialId ||
        tg.commercialId === '__ALL__' ||
        tg.commercialName === 'الكل / الفريق كامل' ||
        tg.commercialName === 'الكل';
      if (!isAll && tg.commercialName && tg.commercialName.trim()) {
        const key = normalizeText(tg.commercialName);
        if (!map.has(key)) {
          map.set(key, { id: tg.commercialId || tg.commercialName, name: tg.commercialName.trim() });
        }
      }
    }
    return Array.from(map.values());
  }, [state.users, state.sales, state.targets]);

  const selectedEmployee = useMemo(
    () =>
      employeeFilter === ALL_EMPLOYEES_ID
        ? null
        : employeeOptions.find((e) => e.id === employeeFilter) || null,
    [employeeFilter, employeeOptions]
  );

  // Unified real sales list (state.sales + deduplicated Client Factures)
  const allUnifiedSales = useMemo<UnifiedSale[]>(() => {
    const result: UnifiedSale[] = [];
    const seenNumbers = new Set<string>();

    for (const s of state.sales || []) {
      if (s.invoiceNumber) seenNumbers.add(normalizeText(s.invoiceNumber));
      const items: UnifiedSaleLine[] = (s.items || []).map((it) => {
        const qty = Number(it.qty) || 0;
        const unitPrice = Number(it.unitSalePrice) || 0;
        return {
          productId: it.productId || it.name,
          name: it.size && !it.name.includes(it.size) ? `${it.name} (${it.size})` : it.name,
          qty,
          totalDH: Math.round(qty * unitPrice * 100) / 100,
        };
      });
      result.push({
        id: s.id,
        number: s.invoiceNumber || s.id,
        dateIso: toIsoDate(s.date),
        clientName: (s.clientName || 'Client passager').trim(),
        commercialId: s.commercialId || '',
        commercialName: (s.commercialName || '—').trim(),
        total: Math.round((Number(s.total) || 0) * 100) / 100,
        payment: s.payment || 'Espèces',
        items,
      });
    }

    for (const doc of state.documents || []) {
      if (doc.partyType !== 'Client' || doc.type !== 'Facture') continue;
      if (doc.number && seenNumbers.has(normalizeText(doc.number))) continue;
      const items: UnifiedSaleLine[] = (doc.items || []).map((it) => {
        const qty = Number(it.qty) || 0;
        const unitPrice = Number(it.unitPrice) || 0;
        return {
          productId: it.productId || it.name,
          name: it.name,
          qty,
          totalDH: Math.round(qty * unitPrice * 100) / 100,
        };
      });
      const matchedUser = state.users.find(
        (u) => normalizeText(u.name) === normalizeText(doc.createdBy)
      );
      result.push({
        id: doc.id,
        number: doc.number || doc.id,
        dateIso: toIsoDate(doc.date),
        clientName: (doc.partyName || 'Client passager').trim(),
        commercialId: matchedUser?.id || '',
        commercialName: (doc.createdBy || '—').trim(),
        total: Math.round((Number(doc.total) || 0) * 100) / 100,
        payment: doc.payment || 'Espèces',
        items,
      });
    }

    return result;
  }, [state.sales, state.documents, state.users]);

  const matchesEmployee = (recId?: string, recName?: string) => {
    if (!selectedEmployee) return true;
    if (recId && recId === selectedEmployee.id) return true;
    if (normalizeText(recName) && normalizeText(recName) === normalizeText(selectedEmployee.name)) {
      return true;
    }
    return false;
  };

  // Filtered sales by period + employee
  const filteredSales = useMemo(() => {
    return allUnifiedSales
      .filter((s) => {
        if (!s.dateIso) return false;
        if (s.dateIso < range.startIso || s.dateIso > range.endIso) return false;
        return matchesEmployee(s.commercialId, s.commercialName);
      })
      .sort((a, b) => (b.dateIso > a.dateIso ? 1 : b.dateIso < a.dateIso ? -1 : 0));
  }, [allUnifiedSales, range, selectedEmployee]);

  // Clients list matching employee filter
  const filteredClients = useMemo(() => {
    const base = state.clients || [];
    if (!selectedEmployee) return base;
    return base.filter((c) => c.commercialId === selectedEmployee.id);
  }, [state.clients, selectedEmployee]);

  // Objectives computed live & filtered by employee
  const computedTargets = useMemo(() => {
    return (state.targets || [])
      .filter((tg) => {
        if (!selectedEmployee) return true;
        const isAllTeam =
          !tg.commercialId ||
          tg.commercialId === '__ALL__' ||
          tg.commercialName === 'الكل / الفريق كامل' ||
          tg.commercialName === 'الكل';
        if (isAllTeam) return true;
        return matchesEmployee(tg.commercialId, tg.commercialName);
      })
      .map((tg) => computeTargetRow(tg, state, todayIso));
  }, [state, selectedEmployee, todayIso]);

  // 4 Top KPI Cards
  const kpis = useMemo(() => {
    const totalSalesDH = Math.round(filteredSales.reduce((sum, s) => sum + s.total, 0) * 100) / 100;
    const salesCount = filteredSales.length;
    const clientsCount = filteredClients.length;
    const activePeriodBuyers = new Set(filteredSales.map((s) => normalizeText(s.clientName))).size;
    const scorableTargets = computedTargets.filter((t) => t.status !== 'draft');
    const achievedTargets = scorableTargets.filter((t) => t.achieved || t.status === 'completed').length;
    const totalTargets = scorableTargets.length;
    const targetsPct = totalTargets > 0 ? Math.round((achievedTargets / totalTargets) * 100) : 0;

    return {
      totalSalesDH,
      salesCount,
      clientsCount,
      activePeriodBuyers,
      achievedTargets,
      totalTargets,
      targetsPct,
    };
  }, [filteredSales, filteredClients, computedTargets]);

  // Chart series: Évolution des Ventes
  const chartData = useMemo(() => {
    const today = parseIsoDateLocal(todayIso) || new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const pad = (x: number) => String(x).padStart(2, '0');

    if (period === 'Semaine') {
      const buckets: Array<{ key: string; label: string; total: number; count: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(y, m, today.getDate() - i);
        const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        buckets.push({
          key: iso,
          label: `${DAY_SHORT_FR[d.getDay()]} ${pad(d.getDate())}`,
          total: 0,
          count: 0,
        });
      }
      const byKey = new Map(buckets.map((b) => [b.key, b]));
      for (const s of filteredSales) {
        const b = byKey.get(s.dateIso);
        if (b) {
          b.total = Math.round((b.total + s.total) * 100) / 100;
          b.count += 1;
        }
      }
      return buckets;
    }

    if (period === 'Année') {
      const buckets = MONTH_SHORT_FR.map((label, idx) => ({
        key: `${y}-${pad(idx + 1)}`,
        label,
        total: 0,
        count: 0,
      }));
      const byKey = new Map(buckets.map((b) => [b.key, b]));
      for (const s of filteredSales) {
        const ym = s.dateIso.slice(0, 7);
        const b = byKey.get(ym);
        if (b) {
          b.total = Math.round((b.total + s.total) * 100) / 100;
          b.count += 1;
        }
      }
      return buckets;
    }

    // Mois: 5 weekly buckets for crisp labels
    const lastDay = new Date(y, m + 1, 0).getDate();
    const weekRanges = [
      { label: 'S1 (1-7)', min: 1, max: 7 },
      { label: 'S2 (8-14)', min: 8, max: 14 },
      { label: 'S3 (15-21)', min: 15, max: 21 },
      { label: 'S4 (22-28)', min: 22, max: 28 },
      ...(lastDay > 28 ? [{ label: `S5 (29-${lastDay})`, min: 29, max: lastDay }] : []),
    ];
    const buckets = weekRanges.map((wr) => ({
      key: wr.label,
      label: wr.label,
      min: wr.min,
      max: wr.max,
      total: 0,
      count: 0,
    }));
    for (const s of filteredSales) {
      const dayNum = Number(s.dateIso.slice(8, 10));
      const b = buckets.find((w) => dayNum >= w.min && dayNum <= w.max);
      if (b) {
        b.total = Math.round((b.total + s.total) * 100) / 100;
        b.count += 1;
      }
    }
    return buckets.map(({ key, label, total, count }) => ({ key, label, total, count }));
  }, [filteredSales, period, todayIso]);

  const hasChartSales = useMemo(
    () => chartData.some((d) => d.total > 0),
    [chartData]
  );

  // Table 1: Best Sellers (Top 5)
  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { name: string; qty: number; totalDH: number; employees: Map<string, number> }
    >();
    for (const s of filteredSales) {
      for (const it of s.items) {
        const key = normalizeText(it.name) || it.productId;
        const entry = map.get(key) || {
          name: it.name,
          qty: 0,
          totalDH: 0,
          employees: new Map<string, number>(),
        };
        entry.qty += it.qty;
        entry.totalDH = Math.round((entry.totalDH + it.totalDH) * 100) / 100;
        const emp = s.commercialName || '—';
        entry.employees.set(emp, (entry.employees.get(emp) || 0) + it.qty);
        map.set(key, entry);
      }
    }
    return Array.from(map.values())
      .map((entry) => {
        const sortedEmps = Array.from(entry.employees.entries()).sort((a, b) => b[1] - a[1]);
        const mainEmployee = sortedEmps.map(([nm]) => nm).join(', ');
        return {
          name: entry.name,
          qty: entry.qty,
          totalDH: entry.totalDH,
          employee: mainEmployee || '—',
        };
      })
      .sort((a, b) => (b.qty !== a.qty ? b.qty - a.qty : b.totalDH - a.totalDH))
      .slice(0, 5);
  }, [filteredSales]);

  // Table 2: Top Clients (Top 5)
  const topClients = useMemo(() => {
    const map = new Map<string, { name: string; purchases: number; totalSpent: number }>();
    for (const s of filteredSales) {
      const key = normalizeText(s.clientName) || 'client';
      const entry = map.get(key) || { name: s.clientName, purchases: 0, totalSpent: 0 };
      entry.purchases += 1;
      entry.totalSpent = Math.round((entry.totalSpent + s.total) * 100) / 100;
      map.set(key, entry);
    }
    return Array.from(map.values())
      .sort((a, b) =>
        b.totalSpent !== a.totalSpent ? b.totalSpent - a.totalSpent : b.purchases - a.purchases
      )
      .slice(0, 5);
  }, [filteredSales]);

  // Export Excel (.xlsx) with 3 real sheets: Ventes, Clients, Objectifs
  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const salesRows =
        filteredSales.length > 0
          ? filteredSales.map((s) => ({
              Date: formatDateDMY(s.dateIso),
              'N° Document': s.number,
              Client: s.clientName,
              Employé: s.commercialName,
              Produits: s.items.map((it) => `${it.name} x${it.qty}`).join(' | '),
              'Quantité Totale': s.items.reduce((acc, it) => acc + it.qty, 0),
              'Total DH': s.total,
              Paiement: s.payment,
            }))
          : [
              {
                Date: '',
                'N° Document': '',
                Client: 'Aucune vente pour cette période',
                Employé: selectedEmployee?.name || 'Tous',
                Produits: '',
                'Quantité Totale': 0,
                'Total DH': 0,
                Paiement: '',
              },
            ];

      const periodClientStats = new Map<string, { purchases: number; totalSpent: number }>();
      for (const s of filteredSales) {
        const key = normalizeText(s.clientName);
        const cur = periodClientStats.get(key) || { purchases: 0, totalSpent: 0 };
        cur.purchases += 1;
        cur.totalSpent = Math.round((cur.totalSpent + s.total) * 100) / 100;
        periodClientStats.set(key, cur);
      }

      const clientRows =
        filteredClients.length > 0
          ? filteredClients.map((c) => {
              const pStat = periodClientStats.get(normalizeText(c.name)) || {
                purchases: 0,
                totalSpent: 0,
              };
              return {
                Client: c.name,
                Téléphone: c.phone || '',
                Ville: c.city || '',
                Type: c.type || '',
                'Achats (Période)': pStat.purchases,
                'Total Dépensé Période DH': pStat.totalSpent,
                'Achats Totaux': c.purchasesCount || 0,
                'Total Cumulé DH': c.totalSpent || 0,
                'Dette DH': c.debt || 0,
              };
            })
          : [
              {
                Client: 'Aucun client',
                Téléphone: '',
                Ville: '',
                Type: '',
                'Achats (Période)': 0,
                'Total Dépensé Période DH': 0,
                'Achats Totaux': 0,
                'Total Cumulé DH': 0,
                'Dette DH': 0,
              },
            ];

      const targetRows =
        computedTargets.length > 0
          ? computedTargets.map((tg) => ({
              Objectif: tg.title,
              Type: tg.typeLabelFr,
              Employé: tg.employeeName,
              Période: tg.periodLabel,
              Cible: `${tg.goal} ${tg.unit}`,
              Actuel: `${tg.current} ${tg.unit}`,
              'Pourcentage %': tg.pct,
              Statut: STATUS_LABELS[tg.status].fr,
            }))
          : [
              {
                Objectif: 'Aucun objectif',
                Type: '',
                Employé: selectedEmployee?.name || 'Tous',
                Période: '',
                Cible: '',
                Actuel: '',
                'Pourcentage %': 0,
                Statut: '',
              },
            ];

      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), 'Ventes');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(clientRows), 'Clients');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(targetRows), 'Objectifs');

      const empSuffix = selectedEmployee
        ? `-${selectedEmployee.name.replace(/\s+/g, '_')}`
        : '';
      XLSX.writeFile(wb, `STE-BELHAJ-SUD-Rapport-${period}${empSuffix}-${todayIso}.xlsx`);
      showToast('Excel téléchargé avec 3 onglets (Ventes, Clients, Objectifs)', 'success');
    } catch {
      showToast('Erreur lors de la génération Excel', 'error');
    }
  };

  // Print portal lifecycle: only print once A4 content is mounted & visible on screen
  useEffect(() => {
    if (!printOpen) {
      document.body.classList.remove('mx-printing-modal', 'format-a4', 'orient-portrait');
      return;
    }

    document.body.classList.add('mx-printing-modal', 'format-a4', 'orient-portrait');

    let cancelled = false;
    let printed = false;
    let timerId: number | null = null;
    const listeners: Array<{ img: HTMLImageElement; handler: () => void }> = [];

    const handleAfterPrint = () => {
      if (!cancelled) setPrintOpen(false);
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
        // ignore sandbox print restrictions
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
          timerId = window.setTimeout(triggerPrint, 450);
        }
      };
      pendingImgs.forEach((img) => {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
        listeners.push({ img, handler: onDone });
      });
      timerId = window.setTimeout(triggerPrint, 1800);
    } else {
      timerId = window.setTimeout(triggerPrint, 450);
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
  }, [printOpen]);

  const printDate = new Date().toLocaleDateString('fr-FR');
  // Paginate Report A4 sheets strictly inside 45mm -> 245mm:
  // If combined rows <= 10, fits on 1 page cleanly above the green line.
  // Otherwise Page 1 = KPIs + Top 5 Ventes + Top 5 Clients; Page 2+ = Objectifs (max 12/page) + Signatures.
  const combinedCount = topProducts.length + topClients.length + computedTargets.length;
  const singlePageReport = combinedCount <= 10;
  const targetChunks: ComputedTargetRow[][] = [];
  if (!singlePageReport) {
    for (let i = 0; i < computedTargets.length; i += 12) {
      targetChunks.push(computedTargets.slice(i, i + 12));
    }
    if (targetChunks.length === 0) targetChunks.push([]);
  }
  const reportTotalPages = singlePageReport ? 1 : 1 + targetChunks.length;

  return (
    <div className="space-y-5 pb-8">
      {/* Header + Export Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.35] text-start">
            Rapports &amp; Export · التقارير والتصدير
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 mt-0.5">
            {PERIOD_LABELS[period].fr} ({formatDateDMY(range.startIso)} → {formatDateDMY(range.endIso)}) ·{' '}
            {selectedEmployee ? selectedEmployee.name : 'Tous les employés / جميع الموظفين'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="mx-btn-primary px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="mx-btn-outline px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>PDF / Imprimer · طباعة</span>
          </button>
        </div>
      </div>

      {/* Filters Row: Period + Employee */}
      <div className="mx-card p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Period Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#0F2A4A] dark:text-white inline-flex items-center gap-1.5 me-1">
            <Filter className="w-3.5 h-3.5 text-[#FF7A00]" />
            Période / الفترة :
          </span>
          {(['Semaine', 'Mois', 'Année'] as const).map((p) => {
            const active = period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF7A00] text-white shadow-sm'
                    : 'bg-white dark:bg-[#0F2349] border border-[#D6E2F0] dark:border-white/15 text-[#0F2A4A] dark:text-white hover:border-[#FF7A00]'
                }`}
              >
                {p} · {p === 'Semaine' ? 'أسبوع' : p === 'Mois' ? 'شهر' : 'سنة'}
              </button>
            );
          })}
        </div>

        {/* Employee Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-[#0F2A4A] dark:text-white me-1">
            Employé / الموظف :
          </span>
          <button
            type="button"
            onClick={() => setEmployeeFilter(ALL_EMPLOYEES_ID)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              employeeFilter === ALL_EMPLOYEES_ID
                ? 'bg-[#0F2A4A] text-white dark:bg-[#FF7A00]'
                : 'bg-[#F8FAFD] dark:bg-white/10 border border-[#D6E2F0] dark:border-white/15 text-[#0F2A4A] dark:text-white hover:border-[#0F2A4A]'
            }`}
          >
            Tous / الكل
          </button>
          {employeeOptions.map((emp) => {
            const active = employeeFilter === emp.id;
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => setEmployeeFilter(emp.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F2A4A] text-white dark:bg-[#FF7A00]'
                    : 'bg-[#F8FAFD] dark:bg-white/10 border border-[#D6E2F0] dark:border-white/15 text-[#0F2A4A] dark:text-white hover:border-[#0F2A4A]'
                }`}
              >
                {emp.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Total Ventes */}
        <div className="mx-card p-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
              Total Ventes · إجمالي المبيعات
            </div>
            <div className="mt-1.5 text-[22px] sm:text-[24px] font-extrabold text-[#0F2A4A] dark:text-white tabular-nums leading-tight break-words">
              {formatMAD(kpis.totalSalesDH)}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#64748B] dark:text-slate-300">
              {period} ({formatDateDMY(range.startIso)} → {formatDateDMY(range.endIso)})
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#FFF4E8] dark:bg-[#FF7A00]/20 text-[#FF7A00] flex items-center justify-center shrink-0 text-2xl">
            <span role="img" aria-label="ventes">💰</span>
          </div>
        </div>

        {/* Nombre de Ventes */}
        <div className="mx-card p-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
              Nombre de Ventes · عدد المبيعات
            </div>
            <div className="mt-1.5 text-[24px] font-extrabold text-[#0F2A4A] dark:text-white tabular-nums leading-tight">
              {kpis.salesCount}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#64748B] dark:text-slate-300">
              {kpis.salesCount > 0 ? `${kpis.activePeriodBuyers} acheteur(s) actif(s)` : 'Aucune vente'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#EEF4FC] dark:bg-blue-500/20 text-[#1A3A7A] dark:text-blue-200 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-6 h-6" />
          </div>
        </div>

        {/* Nombre de Clients */}
        <div className="mx-card p-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
              Nombre de Clients · عدد العملاء
            </div>
            <div className="mt-1.5 text-[24px] font-extrabold text-[#0F2A4A] dark:text-white tabular-nums leading-tight">
              {kpis.clientsCount}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#64748B] dark:text-slate-300">
              {selectedEmployee ? `Assignés à ${selectedEmployee.name}` : 'Total clients enregistrés'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-violet-50 dark:bg-violet-500/20 text-violet-700 dark:text-violet-200 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Objectifs Atteints */}
        <div className="mx-card p-5 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#64748B] dark:text-slate-300">
                Objectifs Atteints · الأهداف المحققة
              </div>
              <div className="mt-1 text-[24px] font-extrabold text-[#0F2A4A] dark:text-white tabular-nums leading-tight">
                {kpis.achievedTargets} / {kpis.totalTargets}{' '}
                <span className="text-sm font-bold text-[#FF7A00]">({kpis.targetsPct}%)</span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${kpis.targetsPct}%`,
                backgroundColor: getBarColor(kpis.targetsPct),
              }}
            />
          </div>
        </div>
      </div>

      {/* 3. Real Chart: Évolution des Ventes */}
      <div className="mx-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#FF7A00]" />
            <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
              Évolution des Ventes · تطور المبيعات ({period})
            </h2>
          </div>
          <span className="text-xs font-bold text-[#1A3A7A] dark:text-blue-200 bg-[#EEF4FC] dark:bg-blue-500/15 px-3 py-1 rounded-full tabular-nums">
            Total : {formatMAD(kpis.totalSalesDH)}
          </span>
        </div>

        {!hasChartSales ? (
          <div className="h-[220px] rounded-2xl border border-dashed border-[#CBD5E1] dark:border-white/15 bg-[#F8FAFD] dark:bg-white/5 flex flex-col items-center justify-center gap-2 text-center px-4">
            <TrendingUp className="w-9 h-9 text-[#94A3B8]" />
            <div className="text-sm font-bold text-[#0F2A4A] dark:text-white">
              Aucune vente pour cette période
            </div>
            <div className="text-xs text-[#64748B] dark:text-slate-300">
              لا توجد مبيعات في هذه الفترة ({period})
            </div>
          </div>
        ) : (
          <div className="w-full h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 28, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF4" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${fmtNum(Number(v))}`}
                />
                <Tooltip
                  formatter={(value) => [`${fmtNum(Number(value ?? 0))} DH`, 'Ventes / المبيعات']}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #D6E2F0',
                    backgroundColor: '#FFFFFF',
                    color: '#0F2A4A',
                    fontWeight: 600,
                  }}
                />
                <Bar dataKey="total" name="Ventes (DH)" fill="#FF7A00" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  <LabelList
                    dataKey="total"
                    position="top"
                    formatter={(val: unknown) => {
                      const n = Number(val) || 0;
                      return n > 0 ? `${fmtNum(n)} DH` : '';
                    }}
                    style={{ fill: '#FF7A00', fontSize: 11, fontWeight: 700 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 4 & 5. Side-by-side Tables: Top 5 Products + Top 5 Clients */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Table 1: Meilleures Ventes (Top 5) */}
        <div className="mx-card p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold text-[#0F2A4A] dark:text-white inline-flex items-center gap-2">
              <Award className="w-5 h-5 text-[#FF7A00]" />
              Meilleures Ventes (Top 5) · الأكثر مبيعًا
            </h2>
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
              {period}
            </span>
          </div>

          {topProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-white/15 p-6 text-center text-xs font-semibold text-[#64748B] dark:text-slate-300">
              Aucune vente pour cette période · لا توجد مبيعات في هذه الفترة
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E2EAF4] dark:border-white/10 text-[#475569] dark:text-slate-300">
                    <th className="py-2.5 pe-2 text-start font-bold">Produit · المنتج</th>
                    <th className="py-2.5 px-2 text-center font-bold whitespace-nowrap">Qté · الكمية</th>
                    <th className="py-2.5 px-2 text-end font-bold whitespace-nowrap">Total DH · المجموع</th>
                    <th className="py-2.5 ps-2 text-start font-bold">Employé · الموظف</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((item, idx) => (
                    <tr
                      key={`${item.name}-${idx}`}
                      className="border-b border-[#F1F5F9] dark:border-white/5 last:border-0"
                    >
                      <td className="py-2.5 pe-2 font-bold text-[#0F2A4A] dark:text-white">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#FFF4E8] text-[#C85A00] text-[10px] font-extrabold me-2">
                          {idx + 1}
                        </span>
                        {item.name}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold tabular-nums text-[#0F2A4A] dark:text-white">
                        {fmtNum(item.qty)}
                      </td>
                      <td className="py-2.5 px-2 text-end font-bold tabular-nums text-[#FF7A00] whitespace-nowrap">
                        {fmtNum(item.totalDH)} DH
                      </td>
                      <td className="py-2.5 ps-2 text-[#475569] dark:text-slate-300 text-xs">
                        {item.employee}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Table 2: Meilleurs Clients (Top 5) */}
        <div className="mx-card p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold text-[#0F2A4A] dark:text-white inline-flex items-center gap-2">
              <Users className="w-5 h-5 text-[#1A3A7A] dark:text-blue-300" />
              Meilleurs Clients (Top 5) · أفضل العملاء
            </h2>
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300">
              {period}
            </span>
          </div>

          {topClients.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-white/15 p-6 text-center text-xs font-semibold text-[#64748B] dark:text-slate-300">
              Aucun achat client pour cette période · لا توجد مشتريات في هذه الفترة
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E2EAF4] dark:border-white/10 text-[#475569] dark:text-slate-300">
                    <th className="py-2.5 pe-2 text-start font-bold">Client · العميل</th>
                    <th className="py-2.5 px-2 text-center font-bold whitespace-nowrap">Nb achats · عدد المشتريات</th>
                    <th className="py-2.5 ps-2 text-end font-bold whitespace-nowrap">Total dépensé DH · إجمالي الإنفاق</th>
                  </tr>
                </thead>
                <tbody>
                  {topClients.map((cl, idx) => (
                    <tr
                      key={`${cl.name}-${idx}`}
                      className="border-b border-[#F1F5F9] dark:border-white/5 last:border-0"
                    >
                      <td className="py-2.5 pe-2 font-bold text-[#0F2A4A] dark:text-white">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#EEF4FC] text-[#1A3A7A] text-[10px] font-extrabold me-2">
                          {idx + 1}
                        </span>
                        {cl.name}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold tabular-nums text-[#0F2A4A] dark:text-white">
                        {cl.purchases}
                      </td>
                      <td className="py-2.5 ps-2 text-end font-bold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {fmtNum(cl.totalSpent)} DH
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 6. Table 3: Objectifs */}
      <div className="mx-card p-5 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold text-[#0F2A4A] dark:text-white inline-flex items-center gap-2">
            <Target className="w-5 h-5 text-[#FF7A00]" />
            Objectifs · الأهداف
          </h2>
          <span className="text-xs font-bold text-[#0F2A4A] dark:text-white tabular-nums">
            {kpis.achievedTargets} / {kpis.totalTargets} atteints ({kpis.targetsPct}%)
          </span>
        </div>

        {computedTargets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-white/15 p-6 text-center text-xs font-semibold text-[#64748B] dark:text-slate-300">
            Aucun objectif enregistré · لا توجد أهداف مسجلة
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2EAF4] dark:border-white/10 text-[#475569] dark:text-slate-300">
                  <th className="py-2.5 pe-2 text-start font-bold">Objectif · الهدف</th>
                  <th className="py-2.5 px-2 text-start font-bold">Employé · الموظف</th>
                  <th className="py-2.5 px-2 text-end font-bold whitespace-nowrap">Cible · المطلوب</th>
                  <th className="py-2.5 px-2 text-end font-bold whitespace-nowrap">Actuel · الحالي</th>
                  <th className="py-2.5 px-2 text-start font-bold min-w-[140px]">Progression · %</th>
                  <th className="py-2.5 ps-2 text-center font-bold">Statut · الحالة</th>
                </tr>
              </thead>
              <tbody>
                {computedTargets.map((tg) => {
                  const st = STATUS_LABELS[tg.status];
                  const barColor = getBarColor(tg.pct);
                  return (
                    <tr
                      key={tg.id}
                      className="border-b border-[#F1F5F9] dark:border-white/5 last:border-0"
                    >
                      <td className="py-3 pe-2 font-bold text-[#0F2A4A] dark:text-white">
                        <div>{tg.title}</div>
                        <div className="text-[11px] font-normal text-[#64748B] dark:text-slate-300">
                          {tg.typeLabelFr} · {tg.periodLabel}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-[#334155] dark:text-slate-200 font-medium">
                        {tg.employeeName}
                      </td>
                      <td className="py-3 px-2 text-end font-bold tabular-nums text-[#0F2A4A] dark:text-white whitespace-nowrap">
                        {fmtNum(tg.goal)} {tg.unit}
                      </td>
                      <td className="py-3 px-2 text-end font-bold tabular-nums text-[#1A3A7A] dark:text-blue-200 whitespace-nowrap">
                        {fmtNum(tg.current)} {tg.unit}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden min-w-[70px]">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${tg.pct}%`, backgroundColor: barColor }}
                            />
                          </div>
                          <span className="text-xs font-extrabold tabular-nums text-[#0F2A4A] dark:text-white w-9 text-end">
                            {tg.pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 ps-2 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${st.badgeClass}`}
                        >
                          {st.fr} · {st.ar}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7. Official A4 Print / PDF Portal */}
      {printOpen && (
        <ModalPortal
          onClose={() => setPrintOpen(false)}
          zIndexClass="z-[140]"
          ariaLabel="Impression Rapport STE BELHAJ SUD"
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              Rapport A4 — {period} ({selectedEmployee ? selectedEmployee.name : 'Tous les employés'})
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
                <span>Imprimer / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>

          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="print-area w-full py-4 px-2 space-y-6 flex flex-col items-center bg-slate-100/70 print:bg-white print:p-0 print:space-y-0"
          >
            {/* PAGE 1: KPIs + Top 5 Ventes + Top 5 Clients (+ Objectifs & Signatures if singlePageReport) */}
            <PrintLayout
              company={company}
              headerLeft={`Rapport Global (${period})`}
              headerCenter={`Agadir, Le : ${printDate}`}
              pageNumber={1}
              totalPages={reportTotalPages}
              dir="ltr"
              continuationText="Suite page suivante..."
            >
              <div className="flex flex-col flex-1 min-h-0 justify-between gap-2" style={{ color: '#000000' }}>
                <div className="space-y-2.5">
                  <div className="text-center border-b-2 border-[#FF7A00] pb-1">
                    <h1
                      className="font-extrabold leading-tight"
                      style={{ color: '#000000', fontSize: '18px', textAlign: 'center', margin: 0 }}
                    >
                      Rapport Global &amp; Synthèse · التقرير الشامل
                    </h1>
                    <div className="text-[10.5px] font-semibold mt-0.5" style={{ color: '#000000' }}>
                      Période : {period} ({formatDateDMY(range.startIso)} → {formatDateDMY(range.endIso)}) · Employé :{' '}
                      {selectedEmployee ? selectedEmployee.name : 'Tous'}
                    </div>
                  </div>

                  {/* 4 KPI Summary Cards */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#FFF4E8' }}>
                      <div className="text-[9.5px] font-bold" style={{ color: '#000000' }}>Total Ventes</div>
                      <div className="text-[12.5px] font-black tabular-nums mt-0.5" style={{ color: '#000000' }}>
                        {fmtNum(kpis.totalSalesDH)} DH
                      </div>
                    </div>
                    <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#EEF4FC' }}>
                      <div className="text-[9.5px] font-bold" style={{ color: '#000000' }}>Nb Ventes</div>
                      <div className="text-[12.5px] font-black tabular-nums mt-0.5" style={{ color: '#000000' }}>
                        {kpis.salesCount}
                      </div>
                    </div>
                    <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#F8FAFD' }}>
                      <div className="text-[9.5px] font-bold" style={{ color: '#000000' }}>Nb Clients</div>
                      <div className="text-[12.5px] font-black tabular-nums mt-0.5" style={{ color: '#000000' }}>
                        {kpis.clientsCount}
                      </div>
                    </div>
                    <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#ECFDF5' }}>
                      <div className="text-[9.5px] font-bold" style={{ color: '#000000' }}>Objectifs Atteints</div>
                      <div className="text-[12.5px] font-black tabular-nums mt-0.5" style={{ color: '#000000' }}>
                        {kpis.achievedTargets}/{kpis.totalTargets} ({kpis.targetsPct}%)
                      </div>
                    </div>
                  </div>

                  {/* Table 1: Meilleures Ventes (Top 5) */}
                  <div>
                    <div className="text-[10.5px] font-bold mb-1" style={{ color: '#000000' }}>
                      1. Meilleures Ventes (Top 5) · الأكثر مبيعًا
                    </div>
                    <table className="print-table text-[9.5px]" style={{ color: '#000000' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F1F5F9' }}>
                          <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold" style={{ color: '#000000' }}>Produit</th>
                          <th className="border border-[#94A3B8] px-2 py-1 text-center font-bold w-14" style={{ color: '#000000' }}>Qté</th>
                          <th className="border border-[#94A3B8] px-2 py-1 text-end font-bold w-24" style={{ color: '#000000' }}>Total DH</th>
                          <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold w-32" style={{ color: '#000000' }}>Employé</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topProducts.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="border border-[#94A3B8] px-2 py-1 text-center" style={{ color: '#000000' }}>
                              Aucune vente pour cette période
                            </td>
                          </tr>
                        ) : (
                          topProducts.map((p, idx) => (
                            <tr key={`${p.name}-${idx}`}>
                              <td className="border border-[#94A3B8] px-2 py-[3px] font-semibold" style={{ color: '#000000' }}>{p.name}</td>
                              <td className="border border-[#94A3B8] px-2 py-[3px] text-center tabular-nums" style={{ color: '#000000' }}>{fmtNum(p.qty)}</td>
                              <td className="border border-[#94A3B8] px-2 py-[3px] text-end tabular-nums font-bold" style={{ color: '#000000' }}>{fmtNum(p.totalDH)} DH</td>
                              <td className="border border-[#94A3B8] px-2 py-[3px]" style={{ color: '#000000' }}>{p.employee}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Table 2: Meilleurs Clients (Top 5) */}
                  <div>
                    <div className="text-[10.5px] font-bold mb-1" style={{ color: '#000000' }}>
                      2. Meilleurs Clients (Top 5) · أفضل العملاء
                    </div>
                    <table className="print-table text-[9.5px]" style={{ color: '#000000' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F1F5F9' }}>
                          <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold" style={{ color: '#000000' }}>Client</th>
                          <th className="border border-[#94A3B8] px-2 py-1 text-center font-bold w-24" style={{ color: '#000000' }}>Nb achats</th>
                          <th className="border border-[#94A3B8] px-2 py-1 text-end font-bold w-32" style={{ color: '#000000' }}>Total dépensé DH</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topClients.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="border border-[#94A3B8] px-2 py-1 text-center" style={{ color: '#000000' }}>
                              Aucun achat client pour cette période
                            </td>
                          </tr>
                        ) : (
                          topClients.map((cl, idx) => (
                            <tr key={`${cl.name}-${idx}`}>
                              <td className="border border-[#94A3B8] px-2 py-[3px] font-semibold" style={{ color: '#000000' }}>{cl.name}</td>
                              <td className="border border-[#94A3B8] px-2 py-[3px] text-center tabular-nums" style={{ color: '#000000' }}>{cl.purchases}</td>
                              <td className="border border-[#94A3B8] px-2 py-[3px] text-end tabular-nums font-bold" style={{ color: '#000000' }}>{fmtNum(cl.totalSpent)} DH</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Table 3 on Page 1 ONLY if combinedCount <= 10 (fits safely above green line) */}
                  {singlePageReport && (
                    <div>
                      <div className="text-[10.5px] font-bold mb-1" style={{ color: '#000000' }}>
                        3. Objectifs · الأهداف
                      </div>
                      <table className="print-table text-[9.5px]" style={{ color: '#000000' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#F1F5F9' }}>
                            <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold" style={{ color: '#000000' }}>Objectif</th>
                            <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold w-24" style={{ color: '#000000' }}>Employé</th>
                            <th className="border border-[#94A3B8] px-2 py-1 text-end font-bold w-20" style={{ color: '#000000' }}>Cible</th>
                            <th className="border border-[#94A3B8] px-2 py-1 text-end font-bold w-20" style={{ color: '#000000' }}>Actuel</th>
                            <th className="border border-[#94A3B8] px-2 py-1 text-center font-bold w-24" style={{ color: '#000000' }}>%</th>
                            <th className="border border-[#94A3B8] px-2 py-1 text-center font-bold w-20" style={{ color: '#000000' }}>Statut</th>
                          </tr>
                        </thead>
                        <tbody>
                          {computedTargets.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="border border-[#94A3B8] px-2 py-1 text-center" style={{ color: '#000000' }}>
                                Aucun objectif enregistré
                              </td>
                            </tr>
                          ) : (
                            computedTargets.map((tg) => (
                              <tr key={tg.id}>
                                <td className="border border-[#94A3B8] px-2 py-[3px] font-semibold" style={{ color: '#000000' }}>{tg.title}</td>
                                <td className="border border-[#94A3B8] px-2 py-[3px]" style={{ color: '#000000' }}>{tg.employeeName}</td>
                                <td className="border border-[#94A3B8] px-2 py-[3px] text-end tabular-nums" style={{ color: '#000000' }}>{fmtNum(tg.goal)} {tg.unit}</td>
                                <td className="border border-[#94A3B8] px-2 py-[3px] text-end tabular-nums" style={{ color: '#000000' }}>{fmtNum(tg.current)} {tg.unit}</td>
                                <td className="border border-[#94A3B8] px-2 py-[3px]">
                                  <div className="flex items-center gap-1">
                                    <div
                                      className="flex-1 h-2 rounded-full overflow-hidden border border-[#94A3B8]"
                                      style={{ backgroundColor: '#E2E8F0', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
                                    >
                                      <div
                                        className="h-full"
                                        style={{
                                          width: `${tg.pct}%`,
                                          backgroundColor: getBarColor(tg.pct),
                                          printColorAdjust: 'exact',
                                          WebkitPrintColorAdjust: 'exact',
                                        }}
                                      />
                                    </div>
                                    <span className="tabular-nums font-bold" style={{ color: '#000000' }}>{tg.pct}%</span>
                                  </div>
                                </td>
                                <td className="border border-[#94A3B8] px-2 py-[3px] text-center font-bold" style={{ color: '#000000' }}>
                                  {STATUS_LABELS[tg.status].fr}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Signatures on Page 1 ONLY if singlePageReport (Rule 4) */}
                {singlePageReport && (
                  <div className="grid grid-cols-2 gap-6 pt-2 border-t border-dashed border-[#94A3B8] shrink-0">
                    <div className="rounded-md border border-[#94A3B8] px-3 pt-1.5 pb-7 text-center" style={{ backgroundColor: '#FFFFFF' }}>
                      <div className="text-[10px] font-bold" style={{ color: '#000000' }}>Responsable · المسؤول</div>
                    </div>
                    <div className="rounded-md border border-[#94A3B8] px-3 pt-1.5 pb-7 text-center" style={{ backgroundColor: '#FFFFFF' }}>
                      <div className="text-[10px] font-bold" style={{ color: '#000000' }}>
                        Direction {company.name || 'STE BELHAJ SUD'} · الإدارة
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </PrintLayout>

            {/* PAGE 2+: Objectifs table (auto-paginated) + Signatures on LAST page */}
            {!singlePageReport &&
              targetChunks.map((chunk, chunkIdx) => {
                const pageNum = chunkIdx + 2;
                const isLast = pageNum === reportTotalPages;
                return (
                  <PrintLayout
                    key={`obj-p-${pageNum}`}
                    company={company}
                    headerLeft={`Rapport Global (${period}) — Objectifs`}
                    headerCenter={`Agadir, Le : ${printDate}`}
                    pageNumber={pageNum}
                    totalPages={reportTotalPages}
                    dir="ltr"
                    continuationText="Suite page suivante..."
                  >
                    <div className="flex flex-col flex-1 min-h-0 justify-between gap-2" style={{ color: '#000000' }}>
                      <div>
                        <div className="text-[11px] font-bold mb-1.5" style={{ color: '#000000' }}>
                          3. Objectifs · الأهداف
                        </div>
                        <table className="print-table text-[10px]" style={{ color: '#000000' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#F1F5F9' }}>
                              <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold" style={{ color: '#000000' }}>Objectif</th>
                              <th className="border border-[#94A3B8] px-2 py-1 text-start font-bold w-24" style={{ color: '#000000' }}>Employé</th>
                              <th className="border border-[#94A3B8] px-2 py-1 text-end font-bold w-20" style={{ color: '#000000' }}>Cible</th>
                              <th className="border border-[#94A3B8] px-2 py-1 text-end font-bold w-20" style={{ color: '#000000' }}>Actuel</th>
                              <th className="border border-[#94A3B8] px-2 py-1 text-center font-bold w-24" style={{ color: '#000000' }}>%</th>
                              <th className="border border-[#94A3B8] px-2 py-1 text-center font-bold w-20" style={{ color: '#000000' }}>Statut</th>
                            </tr>
                          </thead>
                          <tbody>
                            {chunk.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="border border-[#94A3B8] px-2 py-1.5 text-center" style={{ color: '#000000' }}>
                                  Aucun objectif enregistré
                                </td>
                              </tr>
                            ) : (
                              chunk.map((tg) => (
                                <tr key={tg.id}>
                                  <td className="border border-[#94A3B8] px-2 py-1 font-semibold" style={{ color: '#000000' }}>{tg.title}</td>
                                  <td className="border border-[#94A3B8] px-2 py-1" style={{ color: '#000000' }}>{tg.employeeName}</td>
                                  <td className="border border-[#94A3B8] px-2 py-1 text-end tabular-nums" style={{ color: '#000000' }}>{fmtNum(tg.goal)} {tg.unit}</td>
                                  <td className="border border-[#94A3B8] px-2 py-1 text-end tabular-nums" style={{ color: '#000000' }}>{fmtNum(tg.current)} {tg.unit}</td>
                                  <td className="border border-[#94A3B8] px-2 py-1">
                                    <div className="flex items-center gap-1">
                                      <div
                                        className="flex-1 h-2 rounded-full overflow-hidden border border-[#94A3B8]"
                                        style={{ backgroundColor: '#E2E8F0', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
                                      >
                                        <div
                                          className="h-full"
                                          style={{
                                            width: `${tg.pct}%`,
                                            backgroundColor: getBarColor(tg.pct),
                                            printColorAdjust: 'exact',
                                            WebkitPrintColorAdjust: 'exact',
                                          }}
                                        />
                                      </div>
                                      <span className="tabular-nums font-bold" style={{ color: '#000000' }}>{tg.pct}%</span>
                                    </div>
                                  </td>
                                  <td className="border border-[#94A3B8] px-2 py-1 text-center font-bold" style={{ color: '#000000' }}>
                                    {STATUS_LABELS[tg.status].fr}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {isLast && (
                        <div className="grid grid-cols-2 gap-6 pt-2 border-t border-dashed border-[#94A3B8] shrink-0">
                          <div className="rounded-md border border-[#94A3B8] px-3 pt-1.5 pb-8 text-center" style={{ backgroundColor: '#FFFFFF' }}>
                            <div className="text-[10.5px] font-bold" style={{ color: '#000000' }}>Responsable · المسؤول</div>
                          </div>
                          <div className="rounded-md border border-[#94A3B8] px-3 pt-1.5 pb-8 text-center" style={{ backgroundColor: '#FFFFFF' }}>
                            <div className="text-[10.5px] font-bold" style={{ color: '#000000' }}>
                              Direction {company.name || 'STE BELHAJ SUD'} · الإدارة
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </PrintLayout>
                );
              })}
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
