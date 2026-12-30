import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Lock,
  Printer,
  Save,
  Eye,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Wallet,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../store';
import { CaisseCloseRecord } from '../types';
import { todayDate } from './Brand';
import { ModalPortal } from './ModalPortal';
import { getCompanyInfo } from '../utils/companyInfo';
import { formatDocNumberDisplay } from '../utils/docCounters';
import {
  CaisseExpenseRow,
  CaisseIncomeRow,
  CaisseReportData,
  CaisseReportSheet,
} from './CaisseReportSheet';

function sameDay(dateStr: string | undefined, targetDay: string): boolean {
  if (!dateStr || !targetDay) return false;
  return dateStr.slice(0, 10) === targetDay;
}

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

function normalizePayMode(raw: string | undefined): {
  label: string;
  kind: 'cash' | 'cheque' | 'virement' | 'traite';
} {
  const s = (raw || '').toLowerCase();
  if (s.includes('chèque') || s.includes('cheque')) {
    return { label: 'Chèque', kind: 'cheque' };
  }
  if (s.includes('virement') || s.includes('bank') || s.includes('transfer')) {
    return { label: 'Virement', kind: 'virement' };
  }
  if (s.includes('traite')) {
    return { label: 'Traite', kind: 'traite' };
  }
  return { label: 'Espèces', kind: 'cash' };
}

function statusArabic(status: 'Exact' | 'Manquant' | 'Surplus'): string {
  if (status === 'Exact') return 'مطابق';
  if (status === 'Manquant') return 'عجز';
  return 'زيادة';
}

function statusBadgeClass(status: 'Exact' | 'Manquant' | 'Surplus'): string {
  if (status === 'Exact') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'Manquant') return 'bg-red-50 text-red-700 border-red-200';
  return 'bg-blue-50 text-blue-700 border-blue-200';
}

function normalizeDocKey(num: string): string {
  return (num || '').replace(/[^0-9a-z]/gi, '').toLowerCase();
}

export const DailyCaisseView: React.FC = () => {
  const { state, setState, currentUser, showToast } = useApp();
  const [selectedDate, setSelectedDate] = useState<string>(todayDate());
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [dateSearch, setDateSearch] = useState<string>('');
  const [printReport, setPrintReport] = useState<CaisseReportData | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  // Employee list for "من أغلق الصندوق؟"
  const employeeOptions = useMemo(() => {
    const names = new Set<string>();
    if (currentUser?.name) names.add(currentUser.name);
    state.workers.forEach((w) => {
      if (w.name?.trim()) names.add(w.name.trim());
    });
    state.users.forEach((u) => {
      if (u.name?.trim()) names.add(u.name.trim());
    });
    if (names.size === 0) names.add('Owner');
    return Array.from(names);
  }, [currentUser, state.workers, state.users]);

  const [closedBy, setClosedBy] = useState<string>(
    currentUser?.name || employeeOptions[0] || 'Owner'
  );
  const [note, setNote] = useState<string>('');

  // Find saved closing record for selectedDate (closed/locked takes priority over draft)
  const existingRecordForDate = useMemo(() => {
    const matches = state.caisseHistory.filter((c) => sameDay(c.date, selectedDate));
    return matches.find((c) => !c.isDraft) || matches[0] || null;
  }, [state.caisseHistory, selectedDate]);

  const isDayLocked = Boolean(
    existingRecordForDate && !existingRecordForDate.isDraft
  );

  // Opening balance = previous closed day's actualCash (strictly before selectedDate)
  const autoOpeningBalance = useMemo(() => {
    const prior = state.caisseHistory
      .filter((c) => !c.isDraft && c.date && c.date.slice(0, 10) < selectedDate)
      .sort((a, b) => b.date.localeCompare(a.date));
    return prior[0] ? Math.max(0, Number(prior[0].actualCash) || 0) : 0;
  }, [state.caisseHistory, selectedDate]);

  // Build daily movements automatically from sales, paid Factures, BLs, client debt payments, expenses, returns
  const dailyStats = useMemo(() => {
    const incomes: CaisseIncomeRow[] = [];
    const expenses: CaisseExpenseRow[] = [];
    const seenSaleDocKeys = new Set<string>();

    let cashSalesIn = 0;
    let totalSalesIn = 0;
    let totalCheques = 0;
    let totalVirements = 0;
    let debtsCollected = 0;
    let debtsCollectedCash = 0;
    let cashExpensesOut = 0;
    let totalExpensesOut = 0;
    let cashReturnsOut = 0;

    // 1. Sales on selectedDate
    state.sales
      .filter((s) => sameDay(s.date, selectedDate))
      .forEach((s) => {
        if (s.payment === 'Crédit') return;
        const modeInfo = normalizePayMode(s.payment);
        const amount = Math.max(0, Number(s.total) || 0);
        if (amount <= 0) return;

        seenSaleDocKeys.add(normalizeDocKey(s.invoiceNumber));
        totalSalesIn += amount;
        if (modeInfo.kind === 'cash') cashSalesIn += amount;
        else if (modeInfo.kind === 'cheque') totalCheques += amount;
        else totalVirements += amount;

        incomes.push({
          id: `sale-${s.id}`,
          time: s.date.includes('T') ? s.date.slice(11, 16) : '—',
          party: s.clientName || 'Client',
          document: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
          mode: modeInfo.label,
          amount,
          kind: modeInfo.kind,
        });
      });

    // 2. Paid Factures & paid BLs not already in sales
    state.documents
      .filter(
        (d) =>
          sameDay(d.date, selectedDate) &&
          (d.type === 'Facture' || (d.type === 'Bon Livraison' && Boolean(d.payment)))
      )
      .forEach((d) => {
        const key = normalizeDocKey(d.number);
        if (seenSaleDocKeys.has(key)) return;
        if (d.payment === 'Crédit') return;
        const modeInfo = normalizePayMode(d.payment);
        const amount = Math.max(0, Number(d.total) || 0);
        if (amount <= 0) return;

        totalSalesIn += amount;
        if (modeInfo.kind === 'cash') cashSalesIn += amount;
        else if (modeInfo.kind === 'cheque') totalCheques += amount;
        else totalVirements += amount;

        incomes.push({
          id: `doc-${d.id}`,
          time: d.date.includes('T') ? d.date.slice(11, 16) : '—',
          party: d.partyName || 'Client',
          document: formatDocNumberDisplay(d.type, d.number, d.date),
          mode: modeInfo.label,
          amount,
          kind: modeInfo.kind,
        });
      });

    // 3. Client debt payments (خلاص كليان)
    state.clients.forEach((cl) => {
      (cl.history || []).forEach((h, idx) => {
        if (h.kind !== 'paiement' || !sameDay(h.date, selectedDate)) return;
        const amount = Math.max(0, Number(h.amount) || 0);
        if (amount <= 0) return;
        debtsCollected += amount;
        const isVirement = (h.summary || '').toLowerCase().includes('virement');
        const isCheque = (h.summary || '').toLowerCase().includes('chèque') || (h.summary || '').toLowerCase().includes('cheque');
        const modeLabel = isCheque ? 'Chèque' : isVirement ? 'Virement' : 'Espèces';
        if (isCheque) totalCheques += amount;
        else if (isVirement) totalVirements += amount;
        else debtsCollectedCash += amount;

        incomes.push({
          id: `debt-${cl.id}-${idx}`,
          time: h.date.includes('T') ? h.date.slice(11, 16) : '—',
          party: cl.name,
          document: 'خلاص دين',
          mode: modeLabel,
          amount,
          kind: 'debt',
        });
      });
    });

    // 4. Expenses on selectedDate
    state.expenses
      .filter((e) => sameDay(e.date, selectedDate))
      .forEach((e) => {
        const amount = Math.max(0, Number(e.amount) || 0);
        if (amount <= 0) return;
        totalExpensesOut += amount;
        if (e.payment === 'Cash') cashExpensesOut += amount;
        expenses.push({
          id: `exp-${e.id}`,
          time: e.date.includes('T') ? e.date.slice(11, 16) : '—',
          label: e.description || e.category,
          category: e.category,
          mode: e.payment === 'Cash' ? 'Espèces' : 'Virement',
          amount,
        });
      });

    // 5. Cash refund returns on selectedDate
    state.returns
      .filter((r) => sameDay(r.date, selectedDate))
      .forEach((r) => {
        const isCashRefund =
          r.decision === 'Remboursement' || (!r.decision && r.refundMethod === 'Cash');
        if (!isCashRefund) return;
        const amount = Math.max(0, Number(r.totalAmount) || 0);
        if (amount <= 0) return;
        cashReturnsOut += amount;
        totalExpensesOut += amount;
        expenses.push({
          id: `ret-${r.id}`,
          time: r.date.includes('T') ? r.date.slice(11, 16) : '—',
          label: `إرجاع ${r.clientName}`,
          category: 'Bon de Retour',
          mode: 'Espèces',
          amount,
        });
      });

    const chequesTransfersIn = totalCheques + totalVirements;
    const expectedCash = Math.max(
      0,
      Math.round((autoOpeningBalance + cashSalesIn + debtsCollectedCash - cashExpensesOut - cashReturnsOut) * 100) / 100
    );

    return {
      openingBalance: autoOpeningBalance,
      salesIn: Math.round(totalSalesIn * 100) / 100,
      cashSalesIn: Math.round(cashSalesIn * 100) / 100,
      expensesOut: Math.round(totalExpensesOut * 100) / 100,
      cashExpensesOut: Math.round((cashExpensesOut + cashReturnsOut) * 100) / 100,
      chequesTransfersIn: Math.round(chequesTransfersIn * 100) / 100,
      totalCheques: Math.round(totalCheques * 100) / 100,
      totalVirements: Math.round(totalVirements * 100) / 100,
      debtsCollected: Math.round(debtsCollected * 100) / 100,
      debtsCollectedCash: Math.round(debtsCollectedCash * 100) / 100,
      expectedCash,
      incomes,
      expenses,
    };
  }, [state.sales, state.documents, state.clients, state.expenses, state.returns, selectedDate, autoOpeningBalance]);

  // If the day is locked and already closed, display its exact saved closing figures
  const effectiveOpening =
    isDayLocked && typeof existingRecordForDate?.openingBalance === 'number'
      ? existingRecordForDate.openingBalance
      : dailyStats.openingBalance;
  const effectiveExpected = isDayLocked
    ? existingRecordForDate!.expectedCash
    : dailyStats.expectedCash;
  const effectiveSalesIn =
    isDayLocked && dailyStats.salesIn === 0
      ? existingRecordForDate!.cashIn + existingRecordForDate!.virementIn
      : dailyStats.salesIn;
  const effectiveExpensesOut =
    isDayLocked && dailyStats.expensesOut === 0
      ? existingRecordForDate!.expensesOut
      : dailyStats.expensesOut;
  const effectiveChequesTransfers =
    isDayLocked && dailyStats.chequesTransfersIn === 0
      ? (existingRecordForDate!.chequesIn || 0) + existingRecordForDate!.virementIn
      : dailyStats.chequesTransfersIn;
  const effectiveDebtsCollected =
    isDayLocked && dailyStats.debtsCollected === 0
      ? existingRecordForDate!.debtsCollected || 0
      : dailyStats.debtsCollected;

  const [actualCash, setActualCash] = useState<string>(String(effectiveExpected));

  // Sync inputs whenever selected date or existing record changes
  useEffect(() => {
    if (existingRecordForDate) {
      setActualCash(String(existingRecordForDate.actualCash));
      setNote(existingRecordForDate.note || '');
      setClosedBy(existingRecordForDate.closedBy || currentUser?.name || employeeOptions[0]);
    } else {
      setActualCash(String(dailyStats.expectedCash));
      setNote('');
      setClosedBy(currentUser?.name || employeeOptions[0]);
    }
  }, [selectedDate, existingRecordForDate, dailyStats.expectedCash, currentUser?.name, employeeOptions]);

  const actualNum = isDayLocked
    ? existingRecordForDate!.actualCash
    : Math.max(0, Number(actualCash || 0));
  const diff = Math.round((actualNum - effectiveExpected) * 100) / 100;
  const status: 'Exact' | 'Manquant' | 'Surplus' =
    diff === 0 ? 'Exact' : diff < 0 ? 'Manquant' : 'Surplus';

  const saveClosing = (asDraft: boolean) => {
    if (isDayLocked) return;
    const record: CaisseCloseRecord = {
      id: existingRecordForDate?.isDraft
        ? existingRecordForDate.id
        : `ca-${Date.now()}`,
      date: selectedDate,
      cashIn: dailyStats.cashSalesIn,
      virementIn: dailyStats.totalVirements,
      creditIn: 0,
      expensesOut: dailyStats.expensesOut,
      expectedCash: dailyStats.expectedCash,
      actualCash: actualNum,
      difference: diff,
      status,
      closedBy: closedBy || currentUser?.name || 'Owner',
      note: note.trim(),
      openingBalance: dailyStats.openingBalance,
      chequesIn: dailyStats.totalCheques,
      debtsCollected: dailyStats.debtsCollected,
      returnsOut: 0,
      isDraft: asDraft,
      locked: !asDraft,
      closedAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      caisseHistory: [
        record,
        ...prev.caisseHistory.filter((c) => c.id !== record.id),
      ],
    }));

    showToast(
      asDraft
        ? `تم حفظ مسودة الصندوق ليوم ${selectedDate}`
        : `تم إغلاق صندوق يوم ${selectedDate} — ${statusArabic(status)} (${diff > 0 ? '+' : ''}${fmtDH(diff)})`,
      asDraft ? 'info' : status === 'Manquant' ? 'error' : 'success'
    );
  };

  const buildReportForCurrentDay = (): CaisseReportData => ({
    date: selectedDate,
    openingBalance: effectiveOpening,
    salesIn: effectiveSalesIn,
    expensesOut: effectiveExpensesOut,
    chequesTransfersIn: effectiveChequesTransfers,
    debtsCollected: effectiveDebtsCollected,
    expectedCash: effectiveExpected,
    actualCash: actualNum,
    difference: diff,
    status,
    totalCashDrawer: Math.max(
      0,
      dailyStats.openingBalance + dailyStats.cashSalesIn + dailyStats.debtsCollectedCash - dailyStats.cashExpensesOut
    ),
    totalCheques: dailyStats.totalCheques,
    totalVirements: dailyStats.totalVirements,
    note: isDayLocked ? existingRecordForDate?.note || '' : note,
    closedBy: isDayLocked ? existingRecordForDate?.closedBy || '' : closedBy,
    isClosed: isDayLocked,
    incomes: dailyStats.incomes,
    expenses: dailyStats.expenses,
  });

  const buildReportFromHistory = (c: CaisseCloseRecord): CaisseReportData => ({
    date: c.date,
    openingBalance: c.openingBalance || 0,
    salesIn: (c.cashIn || 0) + (c.virementIn || 0) + (c.chequesIn || 0),
    expensesOut: c.expensesOut || 0,
    chequesTransfersIn: (c.chequesIn || 0) + (c.virementIn || 0),
    debtsCollected: c.debtsCollected || 0,
    expectedCash: c.expectedCash || 0,
    actualCash: c.actualCash || 0,
    difference: c.difference || 0,
    status: c.status,
    totalCashDrawer: c.actualCash || c.expectedCash || 0,
    totalCheques: c.chequesIn || 0,
    totalVirements: c.virementIn || 0,
    note: c.note || '',
    closedBy: c.closedBy || '—',
    isClosed: !c.isDraft,
    incomes: sameDay(c.date, selectedDate) ? dailyStats.incomes : [],
    expenses: sameDay(c.date, selectedDate) ? dailyStats.expenses : [],
  });

  // Auto-trigger window.print() cleanly when printReport is opened
  useEffect(() => {
    if (!printReport) {
      document.body.classList.remove('mx-printing-modal');
      return;
    }

    document.body.classList.add('mx-printing-modal', 'format-a4', 'orient-portrait');
    document.body.classList.remove('format-ticket', 'orient-landscape');

    let styleEl = document.getElementById('mx-dynamic-print-page') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'mx-dynamic-print-page';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@page { size: A4 portrait; margin: 10mm; }';

    let cancelled = false;
    let printed = false;
    let timerId: number | null = null;
    const listeners: Array<{ img: HTMLImageElement; handler: () => void }> = [];

    const handleAfterPrint = () => {
      if (!cancelled) setPrintReport(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);

    const triggerPrint = () => {
      if (cancelled || printed) return;
      printed = true;
      try {
        window.print();
      } catch {
        // ignore if blocked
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
          timerId = window.setTimeout(triggerPrint, 120);
        }
      };
      pendingImgs.forEach((img) => {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
        listeners.push({ img, handler: onDone });
      });
      timerId = window.setTimeout(triggerPrint, 600);
    } else {
      timerId = window.setTimeout(triggerPrint, 250);
    }

    return () => {
      cancelled = true;
      document.body.classList.remove('mx-printing-modal');
      window.removeEventListener('afterprint', handleAfterPrint);
      if (timerId !== null) window.clearTimeout(timerId);
      listeners.forEach(({ img, handler }) => {
        img.removeEventListener('load', handler);
        img.removeEventListener('error', handler);
      });
    };
  }, [printReport]);

  const filteredHistory = useMemo(() => {
    return [...state.caisseHistory]
      .filter((c) => {
        if (monthFilter && !c.date.startsWith(monthFilter)) return false;
        if (dateSearch && !c.date.includes(dateSearch)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.caisseHistory, monthFilter, dateSearch]);

  const company = getCompanyInfo(state.settings);

  return (
    <div dir="rtl" className="space-y-6">
      {/* Page Header + Date Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[26px] sm:text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight flex items-center gap-2.5">
              <Wallet className="w-7 h-7 text-[#F97316]" />
              الصندوق اليومي
            </h1>
            {isDayLocked && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-300 text-[#0F2A4A] text-xs font-bold">
                <Lock className="w-3.5 h-3.5 text-[#F97316]" />
                مغلق ومقفول — للعرض فقط
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#64748B]">
            يُحسب تلقائياً من الفواتير، الوصولات المؤداة، المصاريف، التحصيلات والإرجاعات
          </p>
        </div>

        <label className="flex items-center gap-2.5 rounded-2xl bg-white dark:bg-[#163063] border border-[#D6E2F0] px-4 py-2 shadow-sm">
          <Calendar className="w-4 h-4 text-[#F97316] shrink-0" />
          <span className="text-xs font-bold text-[#475569] dark:text-slate-300 whitespace-nowrap">
            التاريخ:
          </span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayDate())}
            className="text-sm font-bold text-[#0F2A4A] dark:text-white bg-transparent focus:outline-none tabular-nums cursor-pointer"
          />
        </label>
      </div>

      {/* 1. 6 AUTO-CALCULATED SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
        {/* Card 1: Opening Balance */}
        <div className="mx-card p-5 space-y-1.5">
          <div className="text-xs font-bold text-[#64748B]">رصيد بداية اليوم</div>
          <div className="text-2xl font-extrabold text-[#0F2A4A] dark:text-white">
            {fmtDH(effectiveOpening)}
          </div>
          <div className="text-[11px] text-[#94A3B8]">مرحل تلقائياً من آخر إغلاق</div>
        </div>

        {/* Card 2: Sales In (Green) */}
        <div className="mx-card p-5 space-y-1.5 border-emerald-200/80">
          <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
            <ArrowDownLeft className="w-4 h-4" />
            مداخيل اليوم (مبيعات)
          </div>
          <div className="text-2xl font-extrabold text-emerald-600">
            {fmtDH(effectiveSalesIn)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            نقداً: {fmtDH(dailyStats.cashSalesIn)}
          </div>
        </div>

        {/* Card 3: Expenses Out (Red) */}
        <div className="mx-card p-5 space-y-1.5 border-red-200/80">
          <div className="text-xs font-bold text-red-700 flex items-center gap-1.5">
            <ArrowUpRight className="w-4 h-4" />
            المصاريف اليوم
          </div>
          <div className="text-2xl font-extrabold text-red-600">
            {effectiveExpensesOut > 0 ? '−' : ''}
            {fmtDH(effectiveExpensesOut)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            مصاريف نقدية وإرجاعات
          </div>
        </div>

        {/* Card 4: Cheques / Transfers */}
        <div className="mx-card p-5 space-y-1.5">
          <div className="text-xs font-bold text-[#475569]">مداخيل الشيكات / التحويلات</div>
          <div className="text-2xl font-extrabold text-[#1A3A7A] dark:text-white">
            {fmtDH(effectiveChequesTransfers)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            شيك: {fmtDH(dailyStats.totalCheques)} · تحويل: {fmtDH(dailyStats.totalVirements)}
          </div>
        </div>

        {/* Card 5: Debts Collected */}
        <div className="mx-card p-5 space-y-1.5">
          <div className="text-xs font-bold text-[#475569] flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#0F2A4A]" />
            الديون المحصلة (خلاص كليان)
          </div>
          <div className="text-2xl font-extrabold text-[#0F2A4A] dark:text-white">
            {fmtDH(effectiveDebtsCollected)}
          </div>
          <div className="text-[11px] text-[#64748B]">تحصيلات اليوم من العملاء</div>
        </div>

        {/* Card 6: Expected Cash Now (Large Orange Card) */}
        <div className="rounded-2xl border-2 border-[#F97316] bg-[#FFF4E8] p-5 space-y-1.5 shadow-[0_8px_24px_rgba(249,115,22,0.16)]">
          <div className="text-xs font-extrabold text-[#9A3412]">الصندوق المتوقع الآن</div>
          <div className="text-3xl font-black text-[#EA580C]">
            {fmtDH(effectiveExpected)}
          </div>
          <div className="text-[11px] font-semibold text-[#9A3412]/80">
            البداية + النقد + التحصيلات − المصاريف
          </div>
        </div>
      </div>

      {/* 2. DETAIL OF DAILY INCOMES & EXPENSES (2 TABLES SIDE BY SIDE) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Table 1: المداخيل اليوم */}
        <div className="mx-card p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EEF2F6]">
            <h2 className="text-base font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
              المداخيل اليوم ({dailyStats.incomes.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2EAF4] text-[#64748B]">
                  <th className="py-2 pe-2 text-start">الوقت</th>
                  <th className="py-2 px-2 text-start">العميل</th>
                  <th className="py-2 px-2 text-start">المستند</th>
                  <th className="py-2 px-2 text-center">الطريقة</th>
                  <th className="py-2 ps-2 text-end">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {dailyStats.incomes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#94A3B8]">
                      لا توجد مداخيل مسجلة في يوم {selectedDate}
                    </td>
                  </tr>
                ) : (
                  dailyStats.incomes.map((row) => (
                    <tr key={row.id} className="border-b border-[#F2F6FC] last:border-0">
                      <td className="py-2.5 pe-2 tabular-nums text-[#64748B] whitespace-nowrap">
                        {row.time}
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-[#0F2A4A] dark:text-white">
                        {row.party}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-[#475569] whitespace-nowrap">
                        {row.document}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#0F2A4A] text-[10.5px] font-bold">
                          {row.mode}
                        </span>
                      </td>
                      <td className="py-2.5 ps-2 text-end tabular-nums font-bold text-emerald-600 whitespace-nowrap">
                        +{fmtDH(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table 2: المصاريف والخروج اليوم */}
        <div className="mx-card p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EEF2F6]">
            <h2 className="text-base font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-red-600" />
              المصاريف والخروج اليوم ({dailyStats.expenses.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2EAF4] text-[#64748B]">
                  <th className="py-2 pe-2 text-start">الوقت</th>
                  <th className="py-2 px-2 text-start">البيان</th>
                  <th className="py-2 px-2 text-start">الفئة</th>
                  <th className="py-2 px-2 text-center">الطريقة</th>
                  <th className="py-2 ps-2 text-end">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {dailyStats.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#94A3B8]">
                      لا توجد مصاريف مسجلة في يوم {selectedDate}
                    </td>
                  </tr>
                ) : (
                  dailyStats.expenses.map((row) => (
                    <tr key={row.id} className="border-b border-[#F2F6FC] last:border-0">
                      <td className="py-2.5 pe-2 tabular-nums text-[#64748B] whitespace-nowrap">
                        {row.time}
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-[#0F2A4A] dark:text-white">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-2 text-[#475569] whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10.5px] font-bold">
                          {row.mode}
                        </span>
                      </td>
                      <td className="py-2.5 ps-2 text-end tabular-nums font-bold text-red-600 whitespace-nowrap">
                        −{fmtDH(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Separated Totals Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
        <div className="rounded-xl border border-[#D6E2F0] bg-white dark:bg-[#163063] px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-[#475569] dark:text-slate-300">
            مجموع النقد بالصندوق (Espèces)
          </span>
          <span className="text-sm font-extrabold text-[#0F2A4A] dark:text-white">
            {fmtDH(dailyStats.cashSalesIn + dailyStats.debtsCollectedCash)}
          </span>
        </div>
        <div className="rounded-xl border border-[#D6E2F0] bg-white dark:bg-[#163063] px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-[#475569] dark:text-slate-300">
            مجموع الشيكات (Chèques)
          </span>
          <span className="text-sm font-extrabold text-[#0F2A4A] dark:text-white">
            {fmtDH(dailyStats.totalCheques)}
          </span>
        </div>
        <div className="rounded-xl border border-[#D6E2F0] bg-white dark:bg-[#163063] px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-[#475569] dark:text-slate-300">
            مجموع التحويلات / الكمبيالات
          </span>
          <span className="text-sm font-extrabold text-[#0F2A4A] dark:text-white">
            {fmtDH(dailyStats.totalVirements)}
          </span>
        </div>
      </div>

      {/* 3. إغلاق صندوق اليوم */}
      <section className="mx-card p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF2F6]">
          <div className="flex items-center gap-2 text-lg font-bold text-[#0F2A4A] dark:text-white">
            {isDayLocked ? (
              <Lock className="w-5 h-5 text-[#F97316]" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#F97316]" />
            )}
            إغلاق صندوق اليوم ({selectedDate})
          </div>
          {existingRecordForDate?.isDraft && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              مسودة غير مغلقة
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch tabular-nums">
          {/* Expected (auto, readonly) */}
          <div className="rounded-2xl border border-[#D6E2F0] bg-[#F8FAFD] p-4 flex flex-col justify-center">
            <span className="text-xs font-bold text-[#64748B]">المبلغ المتوقع في الصندوق</span>
            <span className="text-2xl font-extrabold text-[#0F2A4A] mt-1">
              {fmtDH(effectiveExpected)}
            </span>
          </div>

          {/* Actual counted input */}
          <label className="rounded-2xl border border-[#CBD5E1] bg-white p-4 flex flex-col justify-center gap-1">
            <span className="text-xs font-bold text-[#0F2A4A]">
              المبلغ الفعلي المعدود اليوم (درهم)
            </span>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={isDayLocked}
              value={actualCash}
              onChange={(e) => setActualCash(e.target.value)}
              className="text-2xl font-extrabold text-[#000000] bg-transparent focus:outline-none tabular-nums disabled:opacity-75"
            />
          </label>

          {/* Difference (color-coded) */}
          <div
            className={`rounded-2xl border p-4 flex flex-col justify-center ${
              diff === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : diff < 0
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
            }`}
          >
            <div className="text-xs font-bold flex items-center gap-1">
              {diff < 0 && <AlertTriangle className="w-3.5 h-3.5" />}
              الفرق ({statusArabic(status)})
            </div>
            <div className="text-2xl font-extrabold mt-1">
              {diff === 0
                ? 'مطابق (0 درهم)'
                : diff < 0
                  ? `عجز ${fmtDH(diff)}`
                  : `زيادة +${fmtDH(diff)}`}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <label className="md:col-span-8 space-y-1.5">
            <span className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
              ملاحظة الإغلاق
            </span>
            <input
              type="text"
              disabled={isDayLocked}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: نقص 100 درهم، شيك..."
              className="mx-input w-full h-12 px-4 text-sm rounded-xl disabled:bg-[#F8FAFD] disabled:text-[#64748B]"
            />
          </label>

          <label className="md:col-span-4 space-y-1.5">
            <span className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
              من أغلق الصندوق؟
            </span>
            <select
              disabled={isDayLocked}
              value={closedBy}
              onChange={(e) => setClosedBy(e.target.value)}
              className="mx-input w-full h-12 px-4 text-sm font-semibold rounded-xl cursor-pointer disabled:bg-[#F8FAFD]"
            >
              {employeeOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="pt-3 border-t border-[#EEF2F6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {!isDayLocked && (
              <>
                <button
                  type="button"
                  onClick={() => saveClosing(true)}
                  className="h-12 px-5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Save className="w-4 h-4" />
                  حفظ كمسودة
                </button>
                <button
                  type="button"
                  onClick={() => saveClosing(false)}
                  className="h-12 px-8 rounded-xl bg-[#F97316] hover:brightness-105 text-white text-[15px] font-bold inline-flex items-center gap-2 shadow-[0_8px_22px_rgba(249,115,22,0.35)] cursor-pointer transition-all"
                >
                  <Lock className="w-4 h-4" />
                  إغلاق صندوق اليوم
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPrintReport(buildReportForCurrentDay())}
            className="h-12 px-6 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFD] text-[#0F2A4A] text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4" />
            طباعة تقرير الصندوق
          </button>
        </div>
      </section>

      {/* 4. سجل الإغلاقات */}
      <section className="mx-card p-5 sm:p-6 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#0F2A4A] dark:text-white">
            سجل الإغلاقات ({filteredHistory.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-xl border border-[#D6E2F0] bg-[#F8FAFD] px-3 py-1.5 text-xs">
              <span className="font-bold text-[#64748B]">الشهر:</span>
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="bg-transparent font-semibold text-[#0F2A4A] focus:outline-none tabular-nums cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-[#D6E2F0] bg-[#F8FAFD] px-3 py-1.5 text-xs">
              <Search className="w-3.5 h-3.5 text-[#64748B]" />
              <input
                type="text"
                value={dateSearch}
                onChange={(e) => setDateSearch(e.target.value)}
                placeholder="بحث بالتاريخ..."
                className="bg-transparent font-semibold text-[#0F2A4A] focus:outline-none w-28 tabular-nums"
              />
            </label>
            {(monthFilter || dateSearch) && (
              <button
                type="button"
                onClick={() => {
                  setMonthFilter('');
                  setDateSearch('');
                }}
                className="text-xs font-bold text-[#F97316] hover:underline cursor-pointer"
              >
                مسح
              </button>
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] py-8 text-center text-sm text-[#64748B]">
            لا توجد سجلات إغلاق مطابقة للبحث.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2EAF4] text-[#64748B]">
                  <th className="py-2.5 pe-3 text-start">التاريخ</th>
                  <th className="py-2.5 px-2 text-end">المتوقع</th>
                  <th className="py-2.5 px-2 text-end">الموجود فعلياً</th>
                  <th className="py-2.5 px-2 text-end">الفرق</th>
                  <th className="py-2.5 px-2 text-center">الحالة</th>
                  <th className="py-2.5 px-2 text-start">المسؤول</th>
                  <th className="py-2.5 ps-2 text-end">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((c) => {
                  const diffClass =
                    c.difference === 0
                      ? 'text-emerald-700'
                      : c.difference < 0
                        ? 'text-red-600'
                        : 'text-blue-700';
                  return (
                    <tr
                      key={c.id}
                      className="border-b border-[#F2F6FC] last:border-0 hover:bg-[#F8FAFD]/70"
                    >
                      <td className="py-3 pe-3 font-bold text-[#0F2A4A] dark:text-white tabular-nums whitespace-nowrap">
                        {c.date}
                      </td>
                      <td className="py-3 px-2 text-end tabular-nums text-[#334155]">
                        {fmtDH(c.expectedCash)}
                      </td>
                      <td className="py-3 px-2 text-end tabular-nums font-bold text-[#000000] dark:text-white">
                        {fmtDH(c.actualCash)}
                      </td>
                      <td className={`py-3 px-2 text-end tabular-nums font-extrabold ${diffClass}`}>
                        {c.difference > 0 ? '+' : ''}
                        {fmtDH(c.difference)}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        {c.isDraft ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-bold">
                            مسودة
                          </span>
                        ) : (
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusBadgeClass(
                              c.status
                            )}`}
                          >
                            {statusArabic(c.status)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-[#475569] font-medium whitespace-nowrap">
                        {c.closedBy}
                      </td>
                      <td className="py-3 ps-2 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedDate(c.date.slice(0, 10))}
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> عرض
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintReport(buildReportFromHistory(c))}
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" /> طباعة
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Clean A4 Printable Daily Cash Register Report */}
      {printReport && (
        <ModalPortal
          onClose={() => setPrintReport(null)}
          zIndexClass="z-[120]"
          ariaLabel={`تقرير الصندوق اليومي - ${printReport.date}`}
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full py-4 px-2 flex flex-col items-center bg-white print:p-0"
          >
            <CaisseReportSheet report={printReport} company={company} />
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
