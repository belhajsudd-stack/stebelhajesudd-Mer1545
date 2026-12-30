import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileText,
  Filter,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  X,
  Banknote,
  Building2,
  CreditCard,
  Wallet,
} from 'lucide-react';
import { useApp } from '../store';
import { Expense, ExpenseCategory, ExpensePaymentMethod } from '../types';
import { todayDate } from './Brand';
import { QUICK_ADD_QUERY } from './GlobalQuickAddButton';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { getCompanyInfo } from '../utils/companyInfo';
import { formatInvoiceDate } from '../utils/frenchNumbers';
import {
  EXPENSE_CATEGORY_META,
  EXPENSE_PAYMENT_META,
  ExpenseVoucherSheet,
  RECURRING_LABELS,
  getExpenseVoucherNumber,
} from './ExpenseVoucherSheet';

const CATEGORY_ORDER: ExpenseCategory[] = [
  'Carburant',
  'Livraison',
  'Publicité',
  'Loyer',
  'Vidange',
  'Marchandise',
  'Réparation',
  'Salaires',
  'Eau & Électricité',
  'Téléphone',
  'Autre',
];

const PAYMENT_OPTIONS: Array<{
  value: ExpensePaymentMethod;
  ar: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { value: 'Cash', ar: 'نقدا', Icon: Banknote },
  { value: 'Virement', ar: 'تحويل بنكي', Icon: Building2 },
  { value: 'Chèque', ar: 'شيك', Icon: CreditCard },
  { value: 'Caisse', ar: 'من الصندوق', Icon: Wallet },
];

const MONTH_NAMES_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليو',
  'غشت',
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
];

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

function getDatePart(dateStr: string): string {
  return (dateStr || '').slice(0, 10);
}

function getMonthPart(dateStr: string): string {
  return (dateStr || '').slice(0, 7);
}

function getCurrentMonthStr(refDate: string): string {
  return refDate.slice(0, 7);
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return todayDate().slice(0, 7);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabelAr(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return `${MONTH_NAMES_AR[m - 1] || m} ${y}`;
}

// Returns [startDateStr, endDateStr] (Monday..Sunday) for the week containing refDate
function getWeekBounds(refDate: string): [string, string] {
  const [y, m, d] = refDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayOfWeek = dt.getDay(); // 0=Sun..6=Sat
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = new Date(dt);
  start.setDate(dt.getDate() + diffToMon);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const toIso = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return [toIso(start), toIso(end)];
}

function getNextExpenseNumber(expenses: Expense[]): string {
  let maxSeq = 0;
  expenses.forEach((ex, idx) => {
    if (ex.number) {
      const m = ex.number.match(/(\d+)/);
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
    } else {
      const digits = (ex.id || '').replace(/\D+/g, '');
      if (digits.length > 0 && digits.length <= 6) {
        maxSeq = Math.max(maxSeq, Number(digits) || 0);
      } else {
        maxSeq = Math.max(maxSeq, idx + 1);
      }
    }
  });
  return `DEP ${String(maxSeq + 1).padStart(6, '0')}`;
}

// Resize & compress uploaded receipt images so localStorage stays healthy
function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const MAX_DIM = 1200;
        let { width, height } = img;
        if (width <= MAX_DIM && height <= MAX_DIM && file.size <= 350 * 1024) {
          resolve(rawUrl);
          return;
        }
        if (width > height && width > MAX_DIM) {
          height = Math.round((height * MAX_DIM) / width);
          width = MAX_DIM;
        } else if (height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const ExpensesView: React.FC = () => {
  const { state, setState, currentUser, showToast, focusTarget, clearFocusTarget } = useApp();
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const today = todayDate();

  // Month selector
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthStr(today));

  // Form visibility & editing state
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formDate, setFormDate] = useState<string>(today);
  const [formCat, setFormCat] = useState<ExpenseCategory>('Carburant');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formPayment, setFormPayment] = useState<ExpensePaymentMethod>('Cash');
  const [formBeneficiary, setFormBeneficiary] = useState<string>('');
  const [formReceiptNum, setFormReceiptNum] = useState<string>('');
  const [formDesc, setFormDesc] = useState<string>('');
  const [formReceiptImg, setFormReceiptImg] = useState<string>('');
  const [formReceiptImgName, setFormReceiptImgName] = useState<string>('');
  const [formRecurring, setFormRecurring] = useState<boolean>(false);
  const [formFreq, setFormFreq] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [filterPayment, setFilterPayment] = useState<string>('ALL');

  // Modals & Printing
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [summaryModal, setSummaryModal] = useState<'today' | 'month' | 'week' | null>(null);
  const [printingExpense, setPrintingExpense] = useState<{ expense: Expense; voucherNumber: string } | null>(null);

  const formCardRef = useRef<HTMLFormElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  // Open form directly when navigated from global "+" quick add button
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'expenses' || focusTarget.query !== QUICK_ADD_QUERY) return;
    clearFocusTarget();
    resetForm();
    setFormOpen(true);
    window.setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      amountInputRef.current?.focus();
    }, 100);
  }, [focusTarget, clearFocusTarget]);

  // Automatic A4 print handling (same reliable lifecycle as ReturnsPage)
  useEffect(() => {
    if (!printingExpense) {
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
      if (!cancelled) {
        setPrintingExpense(null);
      }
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
      timerId = window.setTimeout(triggerPrint, 650);
    } else {
      timerId = window.setTimeout(triggerPrint, 280);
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
  }, [printingExpense]);

  // Suggestions for beneficiary (suppliers + employees)
  const beneficiarySuggestions = useMemo(() => {
    const names = new Set<string>();
    state.suppliers.forEach((s) => {
      if (s.name?.trim()) names.add(s.name.trim());
    });
    state.workers.forEach((w) => {
      if (w.name?.trim()) names.add(w.name.trim());
    });
    state.expenses.forEach((ex) => {
      if (ex.beneficiary?.trim()) names.add(ex.beneficiary.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [state.suppliers, state.workers, state.expenses]);

  // Auto-calculated summary metrics
  const [weekStart, weekEnd] = useMemo(() => getWeekBounds(today), [today]);

  const todayExpensesList = useMemo(
    () => state.expenses.filter((e) => getDatePart(e.date) === today),
    [state.expenses, today]
  );
  const monthExpensesList = useMemo(
    () => state.expenses.filter((e) => getMonthPart(e.date) === selectedMonth),
    [state.expenses, selectedMonth]
  );
  const weekExpensesList = useMemo(
    () =>
      state.expenses.filter((e) => {
        const d = getDatePart(e.date);
        return d >= weekStart && d <= weekEnd;
      }),
    [state.expenses, weekStart, weekEnd]
  );

  const todayTotal = todayExpensesList.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  const monthTotal = monthExpensesList.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  const weekTotal = weekExpensesList.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

  // Filtered table rows
  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.expenses
      .filter((ex) => {
        if (filterDate) {
          if (getDatePart(ex.date) !== filterDate) return false;
        } else if (selectedMonth && getMonthPart(ex.date) !== selectedMonth) {
          return false;
        }
        if (filterCat !== 'ALL' && ex.category !== filterCat) return false;
        if (filterPayment !== 'ALL' && ex.payment !== filterPayment) return false;
        if (q) {
          const catMeta = EXPENSE_CATEGORY_META[ex.category];
          const hay = [
            ex.description,
            ex.beneficiary,
            ex.receiptNumber,
            ex.number,
            ex.by,
            ex.category,
            catMeta?.ar,
            catMeta?.fr,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  }, [state.expenses, selectedMonth, filterDate, filterCat, filterPayment, searchQuery]);

  const filteredTotal = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0),
    [filteredExpenses]
  );

  const voucherNumberMap = useMemo(() => {
    const map = new Map<string, string>();
    const asc = [...state.expenses].sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.id.localeCompare(b.id));
    asc.forEach((ex, idx) => {
      map.set(ex.id, getExpenseVoucherNumber(ex, idx));
    });
    return map;
  }, [state.expenses]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || Boolean(filterDate) || filterCat !== 'ALL' || filterPayment !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setFilterDate('');
    setFilterCat('ALL');
    setFilterPayment('ALL');
  };

  function resetForm() {
    setEditingId(null);
    setFormDate(today);
    setFormCat('Carburant');
    setFormAmount('');
    setFormPayment('Cash');
    setFormBeneficiary('');
    setFormReceiptNum('');
    setFormDesc('');
    setFormReceiptImg('');
    setFormReceiptImgName('');
    setFormRecurring(false);
    setFormFreq('monthly');
  }

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
    window.setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      amountInputRef.current?.focus();
    }, 60);
  };

  const openEditForm = (ex: Expense) => {
    setViewingExpense(null);
    setEditingId(ex.id);
    setFormDate(getDatePart(ex.date) || today);
    setFormCat(ex.category);
    setFormAmount(String(ex.amount ?? ''));
    setFormPayment(ex.payment);
    setFormBeneficiary(ex.beneficiary || '');
    setFormReceiptNum(ex.receiptNumber || '');
    setFormDesc(ex.description || '');
    setFormReceiptImg(ex.receiptImage || '');
    setFormReceiptImgName(ex.receiptImageName || '');
    setFormRecurring(Boolean(ex.isRecurring));
    setFormFreq(ex.recurringFrequency || 'monthly');
    setFormOpen(true);
    window.setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      amountInputRef.current?.focus();
    }, 60);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('يرجى اختيار صورة صالحة للوصل', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('حجم الصورة كبير جدا (الحد الأقصى 8 Mo)', 'error');
      return;
    }
    try {
      setUploadingPhoto(true);
      const dataUrl = await compressReceiptImage(file);
      setFormReceiptImg(dataUrl);
      setFormReceiptImgName(file.name);
      showToast('تم إرفاق صورة الوصل بنجاح', 'success');
    } catch {
      showToast('تعذر تحميل صورة الوصل', 'error');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const saveExpense = (shouldPrintAfter: boolean) => {
    const parsedAmount = Number(String(formAmount).replace(',', '.').trim());
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من 0', 'error');
      amountInputRef.current?.focus();
      return;
    }
    if (!formDate) {
      showToast('يرجى تحديد تاريخ المصروف', 'error');
      return;
    }

    const cleanDesc = formDesc.trim() || `${EXPENSE_CATEGORY_META[formCat].ar}${formBeneficiary.trim() ? ` - ${formBeneficiary.trim()}` : ''}`;

    let savedRecord: Expense;
    let voucherNumber: string;

    if (editingId) {
      const existing = state.expenses.find((e) => e.id === editingId);
      voucherNumber = existing?.number || voucherNumberMap.get(editingId) || getNextExpenseNumber(state.expenses);
      savedRecord = {
        id: editingId,
        number: voucherNumber,
        date: formDate,
        category: formCat,
        description: cleanDesc,
        amount: Math.round(parsedAmount * 100) / 100,
        payment: formPayment,
        by: existing?.by || currentUser?.name || 'Owner',
        beneficiary: formBeneficiary.trim() || undefined,
        receiptNumber: formReceiptNum.trim() || undefined,
        receiptImage: formReceiptImg || undefined,
        receiptImageName: formReceiptImg ? formReceiptImgName || 'recu.jpg' : undefined,
        isRecurring: formRecurring,
        recurringFrequency: formRecurring ? formFreq : undefined,
      };
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((item) => (item.id === editingId ? savedRecord : item)),
      }));
      showToast('تم تعديل المصروف بنجاح', 'success');
    } else {
      voucherNumber = getNextExpenseNumber(state.expenses);
      savedRecord = {
        id: `ex-${Date.now()}`,
        number: voucherNumber,
        date: formDate,
        category: formCat,
        description: cleanDesc,
        amount: Math.round(parsedAmount * 100) / 100,
        payment: formPayment,
        by: currentUser?.name || 'Owner',
        beneficiary: formBeneficiary.trim() || undefined,
        receiptNumber: formReceiptNum.trim() || undefined,
        receiptImage: formReceiptImg || undefined,
        receiptImageName: formReceiptImg ? formReceiptImgName || 'recu.jpg' : undefined,
        isRecurring: formRecurring,
        recurringFrequency: formRecurring ? formFreq : undefined,
      };
      setState((prev) => ({
        ...prev,
        expenses: [savedRecord, ...prev.expenses],
      }));
      showToast('تم تسجيل المصروف بنجاح', 'success');
    }

    // Ensure the user sees the saved expense's month
    const expMonth = getMonthPart(formDate);
    if (expMonth && expMonth !== selectedMonth) {
      setSelectedMonth(expMonth);
    }

    // Close form cleanly
    setFormOpen(false);
    resetForm();

    if (shouldPrintAfter) {
      window.setTimeout(() => {
        setPrintingExpense({ expense: savedRecord, voucherNumber });
      }, 120);
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    saveExpense(false);
  };

  const handlePrintExpense = (ex: Expense) => {
    setViewingExpense(null);
    setFormOpen(false);
    const vNum = voucherNumberMap.get(ex.id) || getExpenseVoucherNumber(ex);
    window.setTimeout(() => {
      setPrintingExpense({ expense: ex, voucherNumber: vNum });
    }, 80);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== deleteTarget.id),
    }));
    if (viewingExpense?.id === deleteTarget.id) setViewingExpense(null);
    setDeleteTarget(null);
    showToast('تم حذف المصروف', 'success');
  };

  const summaryModalData = useMemo(() => {
    if (summaryModal === 'today') {
      return { title: `مصاريف اليوم (${formatInvoiceDate(today)})`, list: todayExpensesList, total: todayTotal };
    }
    if (summaryModal === 'week') {
      return {
        title: `مصاريف هذا الأسبوع (${formatInvoiceDate(weekStart)} ← ${formatInvoiceDate(weekEnd)})`,
        list: weekExpensesList,
        total: weekTotal,
      };
    }
    if (summaryModal === 'month') {
      return { title: `مصاريف شهر ${formatMonthLabelAr(selectedMonth)}`, list: monthExpensesList, total: monthTotal };
    }
    return null;
  }, [summaryModal, today, todayExpensesList, todayTotal, weekStart, weekEnd, weekExpensesList, weekTotal, selectedMonth, monthExpensesList, monthTotal]);

  return (
    <div dir="rtl" className="space-y-5 text-right">
      {/* Header + Month Selector + Add Button */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            المصاريف
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            إدارة وتتبع جميع المصاريف اليومية والشهرية، إرفاق الوصولات وطباعة سندات الصرف
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month Selector */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#D6E2F0] bg-white px-2 py-1.5 shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setFilterDate('');
                setSelectedMonth((m) => shiftMonth(m, -1));
              }}
              aria-label="الشهر السابق"
              title="الشهر السابق"
              className="w-7 h-7 rounded-lg hover:bg-[#F2F6FC] text-[#0F2A4A] flex items-center justify-center cursor-pointer transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 px-1">
              <Calendar className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) {
                    setFilterDate('');
                    setSelectedMonth(e.target.value);
                  }
                }}
                aria-label="اختر الشهر"
                className="text-xs font-bold text-[#0F2A4A] bg-transparent outline-none cursor-pointer tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setFilterDate('');
                setSelectedMonth((m) => shiftMonth(m, 1));
              }}
              aria-label="الشهر القادم"
              title="الشهر القادم"
              className="w-7 h-7 rounded-lg hover:bg-[#F2F6FC] text-[#0F2A4A] flex items-center justify-center cursor-pointer transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {selectedMonth !== getCurrentMonthStr(today) && (
              <button
                type="button"
                onClick={() => {
                  setFilterDate('');
                  setSelectedMonth(getCurrentMonthStr(today));
                }}
                className="ms-1 px-2 py-1 rounded-lg bg-[#FFF4E8] text-[#C2410C] text-[11px] font-bold hover:bg-[#FFE4C7] cursor-pointer transition"
              >
                هذا الشهر
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={openNewForm}
            className="mx-btn-primary px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مصروف جديد</span>
          </button>
        </div>
      </div>

      {/* 1. Top 3 Auto-Calculated Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setSummaryModal('today')}
          className="text-right mx-card p-4 sm:p-5 hover:border-[#FF7A00] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">إجمالي مصاريف اليوم</span>
            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#F2F6FC] text-[#0F2A4A] tabular-nums">
              {formatInvoiceDate(today)}
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[#0F2A4A] mt-2">
            {fmtDH(todayTotal)}
          </div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-1 group-hover:text-[#FF7A00] transition">
            {todayExpensesList.length} عملية · عرض التفاصيل ←
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSummaryModal('month')}
          className="text-right mx-card p-4 sm:p-5 hover:border-[#FF7A00] transition cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">إجمالي مصاريف هذا الشهر</span>
            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-[#C2410C]">
              {formatMonthLabelAr(selectedMonth)}
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[#FF7A00] mt-2">
            {fmtDH(monthTotal)}
          </div>
          <div className="text-[11px] font-semibold text-[#FF7A00]/85 mt-1 group-hover:text-[#C2410C] transition">
            {monthExpensesList.length} عملية · عرض التفاصيل ←
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSummaryModal('week')}
          className="text-right mx-card p-4 sm:p-5 bg-[#FF7A00] text-white border-[#FF7A00] hover:brightness-95 transition cursor-pointer shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white/95">مصاريف هذا الأسبوع</span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/20 text-white tabular-nums">
              {weekStart.slice(5)} / {weekEnd.slice(5)}
            </span>
          </div>
          <div className="text-2xl font-extrabold tabular-nums mt-2">
            {fmtDH(weekTotal)}
          </div>
          <div className="text-[11px] font-semibold text-white/90 mt-1">
            {weekExpensesList.length} عملية · عرض التفاصيل ←
          </div>
        </button>
      </div>

      {/* 2. Collapsible Complete Form: "إضافة مصروف جديد" */}
      {formOpen && (
        <form
          ref={formCardRef}
          onSubmit={handleSubmitForm}
          className="mx-card border-2 border-[#FF7A00]/30 p-5 sm:p-6 space-y-5 shadow-md"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#E2EAF4] pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
                {editingId ? <Edit3 className="w-4.5 h-4.5" /> : <Plus className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F2A4A]">
                  {editingId ? 'تعديل مصروف' : 'إضافة مصروف جديد'}
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  املأ تفاصيل المصروف وأرفق صورة الوصل إن وجدت لطباعة سند صرف رسمي
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              aria-label="إغلاق"
              className="w-8 h-8 rounded-lg border border-[#E2EAF4] hover:bg-[#F2F6FC] text-[#475569] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Row 1: Date | Category | Amount */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#0F2A4A]">التاريخ <span className="text-red-500">*</span></span>
              <input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="mx-input w-full px-3.5 py-2.5 text-sm font-medium tabular-nums"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#0F2A4A]">الفئة <span className="text-red-500">*</span></span>
              <select
                required
                value={formCat}
                onChange={(e) => setFormCat(e.target.value as ExpenseCategory)}
                className="mx-input w-full px-3.5 py-2.5 text-sm font-semibold"
              >
                {CATEGORY_ORDER.map((cat) => {
                  const meta = EXPENSE_CATEGORY_META[cat];
                  return (
                    <option key={cat} value={cat}>
                      {meta.icon} {meta.ar} ({meta.fr})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#0F2A4A]">المبلغ <span className="text-red-500">*</span></span>
              <div className="relative flex items-center">
                <input
                  ref={amountInputRef}
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="any"
                  required
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  placeholder="300"
                  className="mx-input w-full ps-4 pe-16 py-2.5 text-lg font-extrabold text-[#0F2A4A] tabular-nums"
                />
                <span className="pointer-events-none absolute left-3.5 text-xs font-bold text-[#FF7A00]">
                  درهم
                </span>
              </div>
            </label>
          </div>

          {/* Row 2: Payment Method (4 toggle buttons) | Beneficiary | Receipt N° */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 space-y-1.5">
              <span className="block text-xs font-bold text-[#0F2A4A]">طريقة الدفع</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PAYMENT_OPTIONS.map(({ value, ar, Icon }) => {
                  const active = formPayment === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFormPayment(value)}
                      className={`px-2.5 py-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                        active
                          ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#C2410C] shadow-2xs ring-1 ring-[#FF7A00]/30'
                          : 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0F2A4A]/40 hover:bg-[#F8FAFD]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="leading-tight text-center">{ar}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="lg:col-span-4 block space-y-1.5">
              <span className="text-xs font-bold text-[#0F2A4A]">المستفيد / المورد</span>
              <input
                type="text"
                list="expense-beneficiary-suggestions"
                value={formBeneficiary}
                onChange={(e) => setFormBeneficiary(e.target.value)}
                placeholder="مثال: محطة شل / CTM / سيدي غانم..."
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
              <datalist id="expense-beneficiary-suggestions">
                {beneficiarySuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>

            <label className="lg:col-span-3 block space-y-1.5">
              <span className="text-xs font-bold text-[#0F2A4A]">رقم الوصل / الفاتورة</span>
              <input
                type="text"
                value={formReceiptNum}
                onChange={(e) => setFormReceiptNum(e.target.value)}
                placeholder="N° 1234"
                className="mx-input w-full px-3.5 py-2.5 text-sm tabular-nums"
              />
            </label>
          </div>

          {/* Row 3: Description | Receipt Photo Upload | Recurring Expense */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <label className="lg:col-span-5 block space-y-1.5">
              <span className="text-xs font-bold text-[#0F2A4A]">الوصف</span>
              <textarea
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder='مثال: "وقود سيارة التوصيل - الذهاب لأكادير"'
                className="mx-input w-full px-3.5 py-2.5 text-sm resize-y min-h-[82px]"
              />
            </label>

            <div className="lg:col-span-4 space-y-1.5">
              <span className="block text-xs font-bold text-[#0F2A4A]">صورة الوصل</span>
              <div className="flex items-start gap-2.5">
                <label className="flex-1 flex flex-col items-center justify-center gap-1.5 px-3 py-3 rounded-xl border-2 border-dashed border-[#C7D6EA] bg-[#F8FAFD] hover:bg-[#F2F6FC] hover:border-[#FF7A00] text-[#0F2A4A] transition cursor-pointer min-h-[82px]">
                  <Camera className="w-5 h-5 text-[#FF7A00]" />
                  <span className="text-[11.5px] font-bold text-center">
                    {uploadingPhoto
                      ? 'جاري تحميل الصورة...'
                      : formReceiptImg
                        ? 'تغيير صورة الوصل'
                        : '📷 Ajouter photo du reçu'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>

                {formReceiptImg && (
                  <div className="relative w-[82px] h-[82px] rounded-xl border border-[#CBD5E1] overflow-hidden bg-white shrink-0 group">
                    <img
                      src={formReceiptImg}
                      alt="معاينة الوصل"
                      onClick={() =>
                        setPreviewPhoto({
                          url: formReceiptImg,
                          title: formReceiptImgName || 'صورة الوصل',
                        })
                      }
                      className="w-full h-full object-cover cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setFormReceiptImg('');
                        setFormReceiptImgName('');
                      }}
                      aria-label="حذف الصورة"
                      className="absolute top-1 left-1 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-3 space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#0F2A4A]">
                <Repeat className="w-3.5 h-3.5 text-[#FF7A00]" />
                <span>هل هذه مصروف متكرر ؟</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormRecurring(false)}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                    !formRecurring
                      ? 'border-[#0F2A4A] bg-[#0F2A4A] text-white'
                      : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFD]'
                  }`}
                >
                  لا / Non
                </button>
                <button
                  type="button"
                  onClick={() => setFormRecurring(true)}
                  className={`py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                    formRecurring
                      ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#C2410C]'
                      : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFD]'
                  }`}
                >
                  نعم / Oui
                </button>
              </div>

              {formRecurring && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {(['daily', 'weekly', 'monthly'] as const).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => setFormFreq(freq)}
                      className={`px-1.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                        formFreq === freq
                          ? 'border-[#FF7A00] bg-[#FF7A00] text-white'
                          : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFD]'
                      }`}
                    >
                      {RECURRING_LABELS[freq].ar}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E2EAF4]">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-bold cursor-pointer transition"
            >
              إلغاء
            </button>

            <button
              type="button"
              onClick={() => saveExpense(true)}
              className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFD] hover:border-[#0F2A4A]/40 text-[#0F2A4A] text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition shadow-2xs"
            >
              <Printer className="w-4 h-4 text-[#0F2A4A]" />
              <span>حفظ و طباعة الوصل</span>
            </button>

            <button
              type="submit"
              className="mx-btn-primary px-6 py-2.5 text-xs sm:text-sm font-bold cursor-pointer shadow-sm"
            >
              حفظ المصروف
            </button>
          </div>
        </form>
      )}

      {/* 3. Filter Bar + Complete Expenses Table */}
      <div className="mx-card p-4 sm:p-5 space-y-4 min-w-0">
        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في الوصف، المستفيد، رقم الوصل..."
              className="mx-input w-full pe-3 ps-9 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#64748B] px-1">
              <Filter className="w-3.5 h-3.5" />
            </div>

            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              title="فلتر بالتاريخ"
              aria-label="فلتر بالتاريخ"
              className="mx-input px-2.5 py-2 text-xs tabular-nums"
            />

            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              aria-label="فلتر بالفئة"
              className="mx-input px-3 py-2 text-xs font-medium"
            >
              <option value="ALL">جميع الفئات</option>
              {CATEGORY_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_META[cat].icon} {EXPENSE_CATEGORY_META[cat].ar}
                </option>
              ))}
            </select>

            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
              aria-label="فلتر بطريقة الدفع"
              className="mx-input px-3 py-2 text-xs font-medium"
            >
              <option value="ALL">جميع طرق الدفع</option>
              {PAYMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.ar}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#475569] text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة ضبط</span>
              </button>
            )}
          </div>
        </div>

        {/* Empty state */}
        {filteredExpenses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFD] py-12 px-4 text-center space-y-2">
            <FileText className="w-9 h-9 text-[#94A3B8] mx-auto" />
            <div className="text-sm font-bold text-[#0F2A4A]">لا توجد مصاريف مطابقة</div>
            <p className="text-xs text-[#64748B]">
              {hasActiveFilters
                ? 'جرّب تغيير الفلاتر أو البحث لعرض نتائج أخرى'
                : `لم يتم تسجيل أي مصروف في شهر ${formatMonthLabelAr(selectedMonth)} بعد`}
            </p>
            {!formOpen && (
              <button
                type="button"
                onClick={openNewForm}
                className="mx-btn-primary mt-2 px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> إضافة مصروف جديد
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredExpenses.map((ex) => {
                const catMeta = EXPENSE_CATEGORY_META[ex.category] || EXPENSE_CATEGORY_META.Autre;
                const payMeta = EXPENSE_PAYMENT_META[ex.payment] || EXPENSE_PAYMENT_META.Cash;
                return (
                  <div
                    key={ex.id}
                    className="rounded-2xl border border-[#E2EAF4] bg-[#F8FAFD] p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${catMeta.badgeClass}`}>
                            {catMeta.icon} {catMeta.ar}
                          </span>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${payMeta.badgeClass}`}>
                            {payMeta.ar}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {getDatePart(ex.date)}
                          {ex.beneficiary ? ` · ${ex.beneficiary}` : ''}
                        </div>
                      </div>
                      <span className="font-extrabold text-sm text-[#DC2626] tabular-nums shrink-0">
                        {fmtDH(ex.amount)}-
                      </span>
                    </div>

                    <div className="text-[#1E293B] font-medium break-words">
                      {ex.description}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4]">
                      <div>
                        {ex.receiptImage ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                url: ex.receiptImage!,
                                title: `${voucherNumberMap.get(ex.id) || 'وصل'} — ${ex.description}`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] text-[#0F2A4A] text-[11px] font-bold cursor-pointer"
                          >
                            📷 Voir
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#94A3B8]">بدون وصل</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingExpense(ex)}
                          className="p-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F2A4A] cursor-pointer"
                          title="معاينة"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(ex)}
                          className="p-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F2A4A] cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintExpense(ex)}
                          className="p-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#FF7A00] cursor-pointer"
                          title="طباعة الوصل"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ex)}
                          className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Mobile Total Card */}
              <div className="rounded-xl bg-[#0F2A4A] text-white px-4 py-3 flex items-center justify-between text-sm font-extrabold">
                <span>المجموع ({filteredExpenses.length} عملية)</span>
                <span className="tabular-nums text-[#FFB26B]">{fmtDH(filteredTotal)}-</span>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="border-b-2 border-[#E2EAF4] text-[#64748B] bg-[#F8FAFD]">
                    <th className="py-3 px-3 text-right font-bold rounded-tr-xl">التاريخ</th>
                    <th className="py-3 px-3 text-right font-bold">الفئة</th>
                    <th className="py-3 px-3 text-right font-bold">الوصف</th>
                    <th className="py-3 px-3 text-right font-bold">المستفيد</th>
                    <th className="py-3 px-3 text-right font-bold">طريقة الدفع</th>
                    <th className="py-3 px-3 text-right font-bold">المبلغ</th>
                    <th className="py-3 px-3 text-center font-bold">الوصل</th>
                    <th className="py-3 px-3 text-center font-bold rounded-tl-xl">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map((ex) => {
                    const catMeta = EXPENSE_CATEGORY_META[ex.category] || EXPENSE_CATEGORY_META.Autre;
                    const payMeta = EXPENSE_PAYMENT_META[ex.payment] || EXPENSE_PAYMENT_META.Cash;
                    return (
                      <tr
                        key={ex.id}
                        className="border-b border-[#F1F5F9] hover:bg-[#F8FAFD]/80 transition"
                      >
                        <td className="py-3 px-3 tabular-nums text-[#475569] whitespace-nowrap font-medium">
                          {getDatePart(ex.date)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold ${catMeta.badgeClass}`}
                          >
                            <span>{catMeta.icon}</span>
                            <span>{catMeta.ar}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[#0F2A4A] font-medium max-w-[260px]">
                          <div className="break-words">{ex.description}</div>
                          {ex.isRecurring && ex.recurringFrequency && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-semibold mt-0.5">
                              <Repeat className="w-3 h-3" />
                              متكرر ({RECURRING_LABELS[ex.recurringFrequency].ar})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[#334155] whitespace-nowrap">
                          {ex.beneficiary?.trim() || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-bold ${payMeta.badgeClass}`}
                          >
                            {payMeta.ar}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap tabular-nums font-extrabold text-[#C2410C]">
                          {fmtDH(ex.amount)}-
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {ex.receiptImage ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  url: ex.receiptImage!,
                                  title: `${voucherNumberMap.get(ex.id) || 'وصل'} — ${ex.description}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#FF7A00] text-[#0F2A4A] text-[11px] font-bold cursor-pointer transition"
                            >
                              📷 Voir
                            </button>
                          ) : ex.receiptNumber ? (
                            <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                              {ex.receiptNumber}
                            </span>
                          ) : (
                            <span className="text-[#CBD5E1]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setViewingExpense(ex)}
                              title="معاينة / Voir"
                              aria-label="معاينة"
                              className="p-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] cursor-pointer transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(ex)}
                              title="تعديل / Modifier"
                              aria-label="تعديل"
                              className="p-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] cursor-pointer transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintExpense(ex)}
                              title="طباعة الوصل / Imprimer"
                              aria-label="طباعة الوصل"
                              className="p-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#FFF4E8] hover:border-[#FF7A00] text-[#FF7A00] cursor-pointer transition"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ex)}
                              title="حذف / Supprimer"
                              aria-label="حذف"
                              className="p-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-red-50 hover:border-red-200 text-red-600 cursor-pointer transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[#0F2A4A] text-white font-extrabold text-xs sm:text-sm">
                    <td colSpan={5} className="py-3 px-4 rounded-br-xl text-right">
                      إجمالي المصاريف المعروضة ({filteredExpenses.length} عملية)
                    </td>
                    <td className="py-3 px-3 tabular-nums text-[#FFB26B] whitespace-nowrap">
                      {fmtDH(filteredTotal)}-
                    </td>
                    <td colSpan={2} className="rounded-bl-xl" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Summary KPI Breakdown Modal */}
      {summaryModalData && (
        <ModalPortal
          onClose={() => setSummaryModal(null)}
          ariaLabel={summaryModalData.title}
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 shrink-0">
              <div className="font-extrabold text-sm sm:text-base text-[#0F2A4A]">
                {summaryModalData.title}
              </div>
              <ModalCloseButton onClick={() => setSummaryModal(null)} label="إغلاق" />
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {summaryModalData.list.length === 0 ? (
                <div className="text-center text-[#64748B] py-8">لا توجد مصاريف في هذه الفترة</div>
              ) : (
                summaryModalData.list.map((ex) => {
                  const catMeta = EXPENSE_CATEGORY_META[ex.category] || EXPENSE_CATEGORY_META.Autre;
                  return (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F2A4A] truncate">
                          {catMeta.icon} {catMeta.ar} — {ex.description}
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {getDatePart(ex.date)} · {(EXPENSE_PAYMENT_META[ex.payment] || EXPENSE_PAYMENT_META.Cash).ar}
                          {ex.beneficiary ? ` · ${ex.beneficiary}` : ''}
                        </div>
                      </div>
                      <span className="font-extrabold text-[#C2410C] tabular-nums shrink-0">
                        {fmtDH(ex.amount)}-
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <div className="px-5 py-3 bg-[#0F2A4A] text-white flex items-center justify-between font-extrabold text-sm shrink-0">
              <span>المجموع</span>
              <span className="tabular-nums text-[#FFB26B]">{fmtDH(summaryModalData.total)}-</span>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* View Expense Detail Modal */}
      {viewingExpense && (() => {
        const catMeta = EXPENSE_CATEGORY_META[viewingExpense.category] || EXPENSE_CATEGORY_META.Autre;
        const payMeta = EXPENSE_PAYMENT_META[viewingExpense.payment] || EXPENSE_PAYMENT_META.Cash;
        const vNum = voucherNumberMap.get(viewingExpense.id) || getExpenseVoucherNumber(viewingExpense);
        return (
          <ModalPortal
            onClose={() => setViewingExpense(null)}
            ariaLabel={`تفاصيل المصروف ${vNum}`}
            zIndexClass="z-[115]"
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-3"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="mx-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 shrink-0">
                <div>
                  <div className="text-base font-extrabold text-[#0F2A4A]">وصل مصروف {vNum}</div>
                  <div className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                    {formatInvoiceDate(viewingExpense.date)} · بواسطة {viewingExpense.by}
                  </div>
                </div>
                <ModalCloseButton onClick={() => setViewingExpense(null)} label="إغلاق" />
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="rounded-xl bg-[#FFF7ED] border border-[#FF7A00]/40 p-4 flex items-center justify-between">
                  <span className="font-bold text-[#9A3412]">المبلغ</span>
                  <span className="text-2xl font-extrabold text-[#C2410C] tabular-nums">
                    {fmtDH(viewingExpense.amount)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">الفئة</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5">{catMeta.icon} {catMeta.ar}</div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">طريقة الدفع</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5">{payMeta.ar}</div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">المستفيد / المورد</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5">{viewingExpense.beneficiary || '—'}</div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">رقم الوصل / الفاتورة</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5 tabular-nums">{viewingExpense.receiptNumber || '—'}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2EAF4] bg-white p-3.5">
                  <div className="text-[10.5px] font-bold text-[#64748B] mb-1">الوصف</div>
                  <div className="text-sm text-[#0F2A4A] leading-relaxed break-words">
                    {viewingExpense.description}
                  </div>
                  {viewingExpense.isRecurring && viewingExpense.recurringFrequency && (
                    <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                      <Repeat className="w-3 h-3" />
                      مصروف متكرر · {RECURRING_LABELS[viewingExpense.recurringFrequency].ar}
                    </div>
                  )}
                </div>

                {viewingExpense.receiptImage && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-[#0F2A4A]">صورة الوصل المرفقة</div>
                    <img
                      src={viewingExpense.receiptImage}
                      alt="صورة الوصل"
                      onClick={() =>
                        setPreviewPhoto({
                          url: viewingExpense.receiptImage!,
                          title: `${vNum} — صورة الوصل`,
                        })
                      }
                      className="max-h-60 w-full object-contain rounded-xl border border-[#CBD5E1] bg-[#F8FAFD] cursor-pointer"
                    />
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(viewingExpense)}
                  className="px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(viewingExpense)}
                    className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintExpense(viewingExpense)}
                    className="mx-btn-primary px-4 py-2 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> طباعة الوصل
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Full-screen Receipt Photo Preview */}
      {previewPhoto && (
        <ModalPortal
          onClose={() => setPreviewPhoto(null)}
          ariaLabel={previewPhoto.title}
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/75 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-[#E2EAF4] flex items-center justify-between gap-2 shrink-0">
              <div className="font-bold text-sm text-[#0F2A4A] truncate">{previewPhoto.title}</div>
              <ModalCloseButton onClick={() => setPreviewPhoto(null)} label="إغلاق" />
            </div>
            <div className="flex-1 overflow-auto p-4 bg-[#F2F6FC] flex items-center justify-center">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="max-w-full max-h-[75vh] object-contain rounded-lg shadow bg-white"
              />
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="حذف المصروف؟"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف مصروف "${deleteTarget.description}" بمبلغ ${fmtDH(deleteTarget.amount)}؟`
            : ''
        }
        details="لا يمكن التراجع عن هذه العملية بعد التأكيد."
        cancelLabel="إلغاء"
        confirmLabel="نعم، حذف"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Clean A4 Printable Expense Voucher Portal */}
      {printingExpense && (
        <ModalPortal
          onClose={() => setPrintingExpense(null)}
          zIndexClass="z-[120]"
          ariaLabel={`وصل مصروف ${printingExpense.voucherNumber}`}
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              طباعة وصل المصروف — {printingExpense.voucherNumber}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> طباعة / PDF
              </button>
              <button
                type="button"
                onClick={() => setPrintingExpense(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>

          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full py-4 px-2 flex flex-col items-center bg-white print:p-0"
          >
            <ExpenseVoucherSheet
              expense={printingExpense.expense}
              voucherNumber={printingExpense.voucherNumber}
              company={company}
            />
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
