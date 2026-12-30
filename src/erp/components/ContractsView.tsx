import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Edit3,
  Eye,
  FileText,
  Filter,
  Paperclip,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import {
  ContractAttachment,
  ContractKind,
  ContractPaymentCycle,
  ContractRecord,
} from '../types';
import { todayDate } from './Brand';
import { getCompanyInfo } from '../utils/companyInfo';
import { formatInvoiceDate } from '../utils/frenchNumbers';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  CONTRACT_TYPE_META,
  ContractDocumentSheet,
  PAYMENT_CYCLE_LABELS,
  computeDurationMonths,
  getContractKind,
  getContractNumber,
} from './ContractDocumentSheet';

const CONTRACT_KINDS: ContractKind[] = [
  'Distribution',
  'Approvisionnement',
  'Location',
  'Travail',
  'Partenariat',
  'Maintenance',
];

const PAYMENT_CYCLES: ContractPaymentCycle[] = ['Mensuel', 'Trimestriel', 'Annuel', 'Unique'];

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

function getDaysRemaining(endDate: string, todayStr: string): number {
  const t = new Date(todayStr);
  const e = new Date(endDate);
  if (Number.isNaN(t.getTime()) || Number.isNaN(e.getTime())) return 0;
  return Math.ceil((e.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));
}

function getProgressPercent(startDate: string, endDate: string, todayStr: string): number {
  const s = new Date(startDate).getTime();
  const e = new Date(endDate).getTime();
  const now = new Date(todayStr).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 100;
  const elapsed = Math.max(0, Math.min(e - s, now - s));
  return Math.round((elapsed / (e - s)) * 100);
}

function getComputedStatus(c: ContractRecord, todayStr: string): ContractRecord['status'] {
  if (c.status === 'Brouillon' || c.status === 'Annulé') return c.status;
  const daysLeft = getDaysRemaining(c.endDate, todayStr);
  if (daysLeft < 0) return 'Expiré';
  if (daysLeft <= 30) return 'Bientôt expiré';
  return 'Actif';
}

function getStatusBadge(status: ContractRecord['status']): { ar: string; className: string } {
  switch (status) {
    case 'Actif':
      return { ar: 'نشط', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'Bientôt expiré':
      return { ar: 'ينتهي قريبا', className: 'bg-orange-50 text-[#C2410C] border-orange-300' };
    case 'Expiré':
      return { ar: 'منتهي', className: 'bg-red-50 text-red-700 border-red-200' };
    case 'Brouillon':
      return { ar: 'مسودة', className: 'bg-slate-100 text-slate-700 border-slate-300' };
    case 'Annulé':
      return { ar: 'ملغي', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
}

function addOneYear(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

function getNextContractNumber(contracts: ContractRecord[], year: number): string {
  let maxSeq = 7;
  contracts.forEach((c, idx) => {
    const num = c.number || '';
    const m = num.match(/(\d+)/);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
    else maxSeq = Math.max(maxSeq, idx + 1);
  });
  return `CNT ${String(maxSeq + 1).padStart(6, '0')} / ${year}`;
}

export const ContractsView: React.FC = () => {
  const { state, setState, showToast } = useApp();
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const today = todayDate();
  const currentMonth = today.slice(0, 7);

  const formRef = useRef<HTMLFormElement | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterEndDate, setFilterEndDate] = useState('');

  // Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formNumber, setFormNumber] = useState('');
  const [formType, setFormType] = useState<ContractKind>('Distribution');
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(today);
  const [formPartyName, setFormPartyName] = useState('');
  const [formPartyType, setFormPartyType] = useState<ContractRecord['partyType']>('Distributeur');
  const [formRep, setFormRep] = useState('');
  const [formIce, setFormIce] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formStartDate, setFormStartDate] = useState(`${today.slice(0, 4)}-01-01`);
  const [formEndDate, setFormEndDate] = useState(`${today.slice(0, 4)}-12-31`);
  const [formAmount, setFormAmount] = useState<string>('0');
  const [formCycle, setFormCycle] = useState<ContractPaymentCycle>('Mensuel');
  const [formCommitment, setFormCommitment] = useState('');
  const [formClauses, setFormClauses] = useState(CONTRACT_TYPE_META.Distribution.defaultClauses);
  const [formNotes, setFormNotes] = useState('');
  const [formAttachments, setFormAttachments] = useState<ContractAttachment[]>([]);
  const [formStatus, setFormStatus] = useState<ContractRecord['status']>('Actif');

  // Modals & Print
  const [viewingContract, setViewingContract] = useState<ContractRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContractRecord | null>(null);
  const [printingContract, setPrintingContract] = useState<{ contract: ContractRecord; number: string } | null>(null);

  // Automatic A4 multi-page print handling
  useEffect(() => {
    if (!printingContract) {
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
      if (!cancelled) setPrintingContract(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);

    const triggerPrint = () => {
      if (cancelled || printed) return;
      printed = true;
      try {
        window.print();
      } catch {
        // ignore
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
  }, [printingContract]);

  // Combined searchable parties directory (Clients + Suppliers + Distributors)
  const partyDirectory = useMemo(() => {
    const list: Array<{
      name: string;
      type: ContractRecord['partyType'];
      ice?: string;
      address?: string;
      phone?: string;
      rep?: string;
    }> = [];
    state.clients.forEach((c) =>
      list.push({
        name: c.name,
        type: c.type === 'Distributeur' ? 'Distributeur' : 'Grand Client',
        ice: c.ice,
        address: [c.address, c.city].filter(Boolean).join(', '),
        phone: c.phone,
        rep: c.contactName,
      })
    );
    state.suppliers.forEach((s) =>
      list.push({
        name: s.name,
        type: 'Fournisseur',
        ice: s.ice,
        address: [s.address, s.city].filter(Boolean).join(', '),
        phone: s.phone,
        rep: s.contactName,
      })
    );
    state.distributors.forEach((d) =>
      list.push({
        name: d.name,
        type: 'Distributeur',
        ice: d.ice,
        address: [d.address, d.city].filter(Boolean).join(', '),
        phone: d.phone,
        rep: d.contactName,
      })
    );
    return list;
  }, [state.clients, state.suppliers, state.distributors]);

  // Enrich contracts with computed status & voucher numbers
  const enrichedContracts = useMemo(() => {
    return state.contracts.map((c, idx) => ({
      record: c,
      number: getContractNumber(c, idx),
      kind: getContractKind(c),
      liveStatus: getComputedStatus(c, today),
      daysLeft: getDaysRemaining(c.endDate, today),
      progressPct: getProgressPercent(c.startDate, c.endDate, today),
      amount: Number(c.contractAmount ?? c.monthlyCommitment ?? 0),
    }));
  }, [state.contracts, today]);

  // Top 4 auto-calculated KPIs
  const kpiStats = useMemo(() => {
    const active = enrichedContracts.filter((x) => x.liveStatus === 'Actif' || x.liveStatus === 'Bientôt expiré');
    const expiringThisMonth = enrichedContracts.filter(
      (x) =>
        x.liveStatus !== 'Annulé' &&
        x.liveStatus !== 'Brouillon' &&
        ((x.record.endDate || '').slice(0, 7) === currentMonth || x.liveStatus === 'Bientôt expiré')
    );
    const expired = enrichedContracts.filter((x) => x.liveStatus === 'Expiré');
    const activeValue = active.reduce((sum, x) => sum + x.amount, 0);
    return {
      activeCount: active.length,
      expiringCount: expiringThisMonth.length,
      expiredCount: expired.length,
      activeValue,
    };
  }, [enrichedContracts, currentMonth]);

  // Filtered list
  const filteredContracts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedContracts.filter((item) => {
      if (filterType !== 'ALL' && item.kind !== filterType) return false;
      if (filterStatus !== 'ALL' && item.liveStatus !== filterStatus) return false;
      if (filterEndDate && item.record.endDate > filterEndDate) return false;
      if (q) {
        const hay = [
          item.number,
          item.record.title,
          item.record.partyName,
          item.record.partyIce,
          item.record.representative,
          CONTRACT_TYPE_META[item.kind].ar,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedContracts, searchQuery, filterType, filterStatus, filterEndDate]);

  const hasFilters = Boolean(searchQuery.trim()) || filterType !== 'ALL' || filterStatus !== 'ALL' || Boolean(filterEndDate);

  const resetFilters = () => {
    setSearchQuery('');
    setFilterType('ALL');
    setFilterStatus('ALL');
    setFilterEndDate('');
  };

  const resetForm = () => {
    setEditingId(null);
    setFormNumber(getNextContractNumber(state.contracts, Number(today.slice(0, 4)) || 2026));
    setFormType('Distribution');
    setFormTitle('');
    setFormDate(today);
    setFormPartyName('');
    setFormPartyType('Distributeur');
    setFormRep('');
    setFormIce('');
    setFormAddress('');
    setFormPhone('');
    setFormStartDate(`${today.slice(0, 4)}-01-01`);
    setFormEndDate(`${today.slice(0, 4)}-12-31`);
    setFormAmount('0');
    setFormCycle('Mensuel');
    setFormCommitment('');
    setFormClauses(CONTRACT_TYPE_META.Distribution.defaultClauses);
    setFormNotes('');
    setFormAttachments([]);
    setFormStatus('Actif');
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const openEditForm = (c: ContractRecord) => {
    setViewingContract(null);
    const kind = getContractKind(c);
    setEditingId(c.id);
    setFormNumber(getContractNumber(c));
    setFormType(kind);
    setFormTitle(c.title || '');
    setFormDate(c.contractDate || today);
    setFormPartyName(c.partyName || '');
    setFormPartyType(c.partyType || 'Distributeur');
    setFormRep(c.representative || '');
    setFormIce(c.partyIce || '');
    setFormAddress(c.partyAddress || '');
    setFormPhone(c.partyPhone || '');
    setFormStartDate(c.startDate || today);
    setFormEndDate(c.endDate || today);
    setFormAmount(String(c.contractAmount ?? c.monthlyCommitment ?? 0));
    setFormCycle(c.paymentCycle || 'Mensuel');
    setFormCommitment(c.commitmentText || '');
    setFormClauses(c.clauses || c.specialPriceNote || CONTRACT_TYPE_META[kind].defaultClauses);
    setFormNotes(c.notes || '');
    setFormAttachments(c.attachments || []);
    setFormStatus(c.status || 'Actif');
    setFormOpen(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleTypeChange = (nextType: ContractKind) => {
    setFormType(nextType);
    // Auto-fill standard clauses for chosen contract type
    setFormClauses(CONTRACT_TYPE_META[nextType].defaultClauses);
    if (nextType === 'Approvisionnement') setFormPartyType('Fournisseur');
    else if (nextType === 'Distribution') setFormPartyType('Distributeur');
    else if (nextType === 'Travail') setFormPartyType('Employé');
    else setFormPartyType('Partenaire');
  };

  const handlePartyInput = (val: string) => {
    setFormPartyName(val);
    const matched = partyDirectory.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
    if (matched) {
      setFormPartyType(matched.type);
      if (matched.ice) setFormIce(matched.ice);
      if (matched.address) setFormAddress(matched.address);
      if (matched.phone) setFormPhone(matched.phone);
      if (matched.rep) setFormRep(matched.rep);
    }
  };

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('حجم الملف كبير جدا (الحد الأقصى 2 Mo)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setFormAttachments((prev) => [
        ...prev,
        { id: `att-${Date.now()}`, name: file.name, dataUrl, type: file.type },
      ]);
      showToast('تم إرفاق الوثيقة بنجاح', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const saveContract = (shouldPrintAfter: boolean) => {
    if (!formPartyName.trim()) {
      showToast('يرجى إدخال اسم الطرف الثاني', 'error');
      return;
    }
    if (!formStartDate || !formEndDate) {
      showToast('يرجى تحديد تاريخ البداية والنهاية', 'error');
      return;
    }
    const amt = Math.max(0, Number(String(formAmount).replace(',', '.')) || 0);
    const contractNum = formNumber.trim() || getNextContractNumber(state.contracts, Number(today.slice(0, 4)) || 2026);
    const computedTitle = formTitle.trim() || `${CONTRACT_TYPE_META[formType].ar} — ${formPartyName.trim()}`;

    const record: ContractRecord = {
      id: editingId || `cnt-${Date.now()}`,
      number: contractNum,
      title: computedTitle,
      contractType: formType,
      contractDate: formDate || today,
      partyName: formPartyName.trim(),
      partyType: formPartyType,
      representative: formRep.trim() || undefined,
      partyIce: formIce.trim() || undefined,
      partyAddress: formAddress.trim() || undefined,
      partyPhone: formPhone.trim() || undefined,
      specialPriceNote: formCommitment.trim() || formClauses.trim().slice(0, 120),
      startDate: formStartDate,
      endDate: formEndDate,
      monthlyCommitment: amt,
      contractAmount: amt,
      paymentCycle: formCycle,
      commitmentText: formCommitment.trim() || undefined,
      clauses: formClauses.trim() || CONTRACT_TYPE_META[formType].defaultClauses,
      notes: formNotes.trim() || undefined,
      attachments: formAttachments.length > 0 ? formAttachments : undefined,
      status: formStatus,
    };

    setState((prev) => ({
      ...prev,
      contracts: editingId
        ? prev.contracts.map((c) => (c.id === editingId ? record : c))
        : [record, ...prev.contracts],
    }));

    showToast(editingId ? 'تم تعديل العقد بنجاح' : 'تم حفظ العقد بنجاح', 'success');
    setFormOpen(false);
    resetForm();

    if (shouldPrintAfter) {
      window.setTimeout(() => {
        setPrintingContract({ contract: record, number: contractNum });
      }, 120);
    }
  };

  const handleRenewContract = (c: ContractRecord) => {
    const newStart = c.endDate && c.endDate >= today ? c.endDate : today;
    const newEnd = addOneYear(newStart);
    const newNumber = getNextContractNumber(state.contracts, Number(newStart.slice(0, 4)) || 2026);
    setEditingId(null);
    setFormNumber(newNumber);
    setFormType(getContractKind(c));
    setFormTitle(c.title);
    setFormDate(today);
    setFormPartyName(c.partyName);
    setFormPartyType(c.partyType);
    setFormRep(c.representative || '');
    setFormIce(c.partyIce || '');
    setFormAddress(c.partyAddress || '');
    setFormPhone(c.partyPhone || '');
    setFormStartDate(newStart);
    setFormEndDate(newEnd);
    setFormAmount(String(c.contractAmount ?? c.monthlyCommitment ?? 0));
    setFormCycle(c.paymentCycle || 'Mensuel');
    setFormCommitment(c.commitmentText || '');
    setFormClauses(c.clauses || CONTRACT_TYPE_META[getContractKind(c)].defaultClauses);
    setFormNotes(`تجديد للعقد السابق ${getContractNumber(c)}`);
    setFormAttachments([]);
    setFormStatus('Actif');
    setFormOpen(true);
    setViewingContract(null);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    showToast('تم تجهيز نسخة التجديد — راجع التواريخ ثم احفظ', 'info');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setState((prev) => ({
      ...prev,
      contracts: prev.contracts.filter((c) => c.id !== deleteTarget.id),
    }));
    if (viewingContract?.id === deleteTarget.id) setViewingContract(null);
    setDeleteTarget(null);
    showToast('تم حذف العقد', 'success');
  };

  const formDurationMonths = computeDurationMonths(formStartDate, formEndDate);
  const formDaysLeft = getDaysRemaining(formEndDate, today);

  return (
    <div dir="rtl" className="space-y-5 text-right">
      {/* Header + New Contract Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            العقود
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            إدارة عقود التوزيع والتموين والكراء والعمل والشراكة مع تنبيهات انتهاء الصلاحية وطباعة العقود الرسمية
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="mx-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>عقد جديد</span>
        </button>
      </div>

      {/* 1. Top 4 Auto-Calculated KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="mx-card p-4 sm:p-5 border-t-4 border-t-emerald-600">
          <div className="text-xs font-semibold text-[#64748B]">العقود النشطة</div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-700 mt-1.5">
            {kpiStats.activeCount}
          </div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">عقود سارية المفعول</div>
        </div>

        <div className="mx-card p-4 sm:p-5 border-t-4 border-t-[#FF7A00]">
          <div className="text-xs font-semibold text-[#64748B]">تنتهي هذا الشهر</div>
          <div className="text-2xl font-extrabold tabular-nums text-[#FF7A00] mt-1.5">
            {kpiStats.expiringCount}
          </div>
          <div className="text-[11px] font-semibold text-[#C2410C] mt-0.5">تحتاج تجديداً قريباً</div>
        </div>

        <div className={`mx-card p-4 sm:p-5 border-t-4 ${kpiStats.expiredCount > 0 ? 'border-t-red-600' : 'border-t-[#CBD5E1]'}`}>
          <div className="text-xs font-semibold text-[#64748B]">منتهية</div>
          <div className={`text-2xl font-extrabold tabular-nums mt-1.5 ${kpiStats.expiredCount > 0 ? 'text-red-600' : 'text-[#0F2A4A]'}`}>
            {kpiStats.expiredCount}
          </div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">
            {kpiStats.expiredCount > 0 ? 'منتهية الصلاحية' : 'لا توجد عقود منتهية'}
          </div>
        </div>

        <div className="mx-card p-4 sm:p-5 bg-[#0F2A4A] text-white border-[#0F2A4A]">
          <div className="text-xs font-semibold text-white/80">قيمة العقود النشطة</div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-[#FFB26B] mt-1.5">
            {fmtDH(kpiStats.activeValue)}
          </div>
          <div className="text-[11px] font-semibold text-white/75 mt-0.5">محسوبة تلقائياً</div>
        </div>
      </div>

      {/* 2. Collapsible 5-Row Form: "عقد جديد" */}
      {formOpen && (
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            saveContract(false);
          }}
          className="mx-card border-2 border-[#FF7A00]/30 p-5 sm:p-6 space-y-4 shadow-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E2EAF4] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F2A4A]">
                  {editingId ? 'تعديل عقد' : 'عقد جديد'}
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  اختر نوع العقد ليتم اقتراح البنود والشروط تلقائياً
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

          {/* Row 1: Contract N° | Type | Date */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">رقم العقد</span>
              <input
                type="text"
                value={formNumber}
                onChange={(e) => setFormNumber(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-bold tabular-nums"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">نوع العقد <span className="text-red-500">*</span></span>
              <select
                value={formType}
                onChange={(e) => handleTypeChange(e.target.value as ContractKind)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-semibold"
              >
                {CONTRACT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {CONTRACT_TYPE_META[k].ar} ({CONTRACT_TYPE_META[k].fr})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">التاريخ</span>
              <input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs tabular-nums"
              />
            </label>
          </div>

          {/* Row 2: Second Party | Representative | ICE/CIN */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">الطرف الثاني <span className="text-red-500">*</span></span>
              <input
                type="text"
                required
                list="contract-parties-list"
                value={formPartyName}
                onChange={(e) => handlePartyInput(e.target.value)}
                placeholder="ابحث عن عميل / مورد / شركة..."
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
              <datalist id="contract-parties-list">
                {partyDirectory.map((p, idx) => (
                  <option key={`${p.name}-${idx}`} value={p.name} />
                ))}
              </datalist>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">ممثل الشركة / الشخص</span>
              <input
                type="text"
                value={formRep}
                onChange={(e) => setFormRep(e.target.value)}
                placeholder="اسم الممثل القانوني"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">رقم البطاقة الوطنية / ICE الطرف الثاني</span>
              <input
                type="text"
                value={formIce}
                onChange={(e) => setFormIce(e.target.value)}
                placeholder="001234567000012"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm tabular-nums"
              />
            </label>
          </div>

          {/* Optional extra contact row for printed contract completeness */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">عنوان العقد / الموضوع</span>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={`مثال: ${CONTRACT_TYPE_META[formType].ar} حصري بجهة مراكش`}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">عنوان الطرف الثاني</span>
              <input
                type="text"
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="العنوان الكامل"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">هاتف الطرف الثاني</span>
              <input
                type="text"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="06 XX XX XX XX"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm tabular-nums"
              />
            </label>
          </div>

          {/* Row 3: Start Date | End Date | Auto Duration */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">تاريخ البداية <span className="text-red-500">*</span></span>
              <input
                type="date"
                required
                value={formStartDate}
                onChange={(e) => setFormStartDate(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs tabular-nums"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">تاريخ النهاية <span className="text-red-500">*</span></span>
              <input
                type="date"
                required
                value={formEndDate}
                onChange={(e) => setFormEndDate(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs tabular-nums"
              />
            </label>

            <div className="space-y-1">
              <span className="block text-xs font-bold text-[#0F2A4A]">مدة العقد (تلقائي)</span>
              <div className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold tabular-nums flex items-center justify-between ${
                formDaysLeft < 0
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : formDaysLeft <= 30
                    ? 'border-orange-300 bg-orange-50 text-[#C2410C]'
                    : 'border-[#CBD5E1] bg-[#F8FAFD] text-[#0F2A4A]'
              }`}>
                <span>{formDurationMonths > 0 ? `${formDurationMonths} شهر` : '—'}</span>
                {formDaysLeft < 0 ? (
                  <span className="text-[11px]">منتهي</span>
                ) : formDaysLeft <= 30 ? (
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5" /> متبقي {formDaysLeft} يوم
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-emerald-700">متبقي {formDaysLeft} يوم</span>
                )}
              </div>
            </div>
          </div>

          {/* Row 4: Amount | Payment Cycle | Commitment */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">مبلغ العقد</span>
              <div className="relative flex items-center">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="mx-input w-full ps-3 pe-14 py-2 text-sm font-extrabold text-[#0F2A4A] tabular-nums"
                />
                <span className="pointer-events-none absolute left-3 text-xs font-bold text-[#FF7A00]">
                  درهم
                </span>
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">طريقة الدفع</span>
              <select
                value={formCycle}
                onChange={(e) => setFormCycle(e.target.value as ContractPaymentCycle)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-semibold"
              >
                {PAYMENT_CYCLES.map((cy) => (
                  <option key={cy} value={cy}>
                    {PAYMENT_CYCLE_LABELS[cy].ar} ({PAYMENT_CYCLE_LABELS[cy].fr})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">سقف / كمية ملتزم بها</span>
              <input
                type="text"
                value={formCommitment}
                onChange={(e) => setFormCommitment(e.target.value)}
                placeholder="مثال: 5000 L par mois"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>
          </div>

          {/* Row 5: Clauses | Notes | Attachments | Status */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <label className="lg:col-span-6 block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">شروط العقد والتزامات الطرفين</span>
              <textarea
                rows={4}
                value={formClauses}
                onChange={(e) => setFormClauses(e.target.value)}
                className="mx-input w-full px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed"
              />
            </label>

            <div className="lg:col-span-6 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#0F2A4A]">الحالة</span>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as ContractRecord['status'])}
                    className="mx-input w-full px-3 py-2 text-xs font-bold"
                  >
                    <option value="Actif">نشط</option>
                    <option value="Brouillon">مسودة</option>
                    <option value="Expiré">منتهي</option>
                    <option value="Annulé">ملغي</option>
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="block text-xs font-bold text-[#0F2A4A]">وثائق مرفقة</span>
                  <label className="flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-xl border-2 border-dashed border-[#C7D6EA] bg-[#F8FAFD] hover:border-[#FF7A00] text-[#0F2A4A] text-xs font-bold cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5 text-[#FF7A00]" />
                    <span>📎 Ajouter pièce jointe</span>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handleAttachmentUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {formAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {formAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFD] px-2.5 py-1 text-[11px] font-semibold text-[#0F2A4A]"
                    >
                      <Paperclip className="w-3 h-3 text-[#FF7A00]" />
                      <span className="truncate max-w-[160px]">{att.name}</span>
                      <button
                        type="button"
                        onClick={() => setFormAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                        className="text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#0F2A4A]">ملاحظات</span>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="ملاحظات إضافية اختيارية..."
                  className="mx-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E2EAF4]">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFD] text-[#0F2A4A] text-xs sm:text-sm font-bold cursor-pointer"
            >
              حفظ العقد
            </button>
            <button
              type="button"
              onClick={() => saveContract(true)}
              className="mx-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>حفظ و طباعة العقد</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. Filters Bar */}
      <div className="mx-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#94A3B8] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم العقد، الطرف الثاني أو ICE..."
            className="mx-input w-full pe-3 ps-9 py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            aria-label="فلتر بنوع العقد"
            className="mx-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">جميع الأنواع</option>
            {CONTRACT_KINDS.map((k) => (
              <option key={k} value={k}>
                {CONTRACT_TYPE_META[k].ar}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="فلتر بالحالة"
            className="mx-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">جميع الحالات</option>
            <option value="Actif">نشط</option>
            <option value="Bientôt expiré">ينتهي قريبا</option>
            <option value="Expiré">منتهي</option>
            <option value="Brouillon">مسودة</option>
            <option value="Annulé">ملغي</option>
          </select>

          <input
            type="date"
            value={filterEndDate}
            onChange={(e) => setFilterEndDate(e.target.value)}
            title="ينتهي قبل تاريخ"
            aria-label="فلتر بتاريخ النهاية"
            className="mx-input px-2.5 py-2 text-xs tabular-nums"
          />

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#475569] text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> إعادة ضبط
            </button>
          )}
        </div>
      </div>

      {/* Contracts Cards Grid */}
      {filteredContracts.length === 0 ? (
        <div className="mx-card py-10 px-4 text-center space-y-2">
          <FileText className="w-9 h-9 text-[#94A3B8] mx-auto" />
          <div className="text-sm font-bold text-[#0F2A4A]">لا توجد عقود مطابقة</div>
          <p className="text-xs text-[#64748B]">جرّب تغيير الفلاتر أو إضافة عقد جديد</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredContracts.map(({ record: c, number, kind, liveStatus, daysLeft, progressPct, amount }) => {
            const typeMeta = CONTRACT_TYPE_META[kind];
            const statusBadge = getStatusBadge(liveStatus);
            const barColor =
              liveStatus === 'Expiré'
                ? 'bg-red-600'
                : liveStatus === 'Bientôt expiré'
                  ? 'bg-[#FF7A00]'
                  : 'bg-emerald-500';

            return (
              <div key={c.id} className="mx-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  {/* Top Row: N° + Type badge + Status badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-extrabold text-[#0F2A4A] bg-[#F2F6FC] px-2 py-0.5 rounded tabular-nums">
                        {number}
                      </span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${typeMeta.badgeClass}`}>
                        {typeMeta.ar}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[10.5px] font-bold ${statusBadge.className}`}>
                      {liveStatus === 'Bientôt expiré' && <AlertTriangle className="w-3 h-3" />}
                      {statusBadge.ar}
                    </span>
                  </div>

                  {/* Title & Party */}
                  <div>
                    <h3 className="text-base font-extrabold text-[#0F2A4A] leading-snug">
                      {c.title}
                    </h3>
                    <div className="text-xs font-semibold text-[#334155] mt-0.5">
                      {c.partyName}
                      {c.partyIce ? <span className="text-[#64748B] tabular-nums"> · ICE: {c.partyIce}</span> : ''}
                    </div>
                  </div>

                  {/* Dates + Progress Bar */}
                  <div className="rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[#475569] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#FF7A00]" />
                        {formatInvoiceDate(c.startDate)} ← {formatInvoiceDate(c.endDate)}
                      </span>
                      <span className={`font-extrabold ${
                        daysLeft < 0 ? 'text-red-700' : daysLeft <= 30 ? 'text-[#C2410C]' : 'text-emerald-700'
                      }`}>
                        {daysLeft < 0 ? `منتهي منذ ${Math.abs(daysLeft)} يوم` : `متبقي ${daysLeft} يوم`}
                      </span>
                    </div>
                    <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>

                  {/* Amount & Commitment */}
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="text-[#64748B] truncate max-w-[55%]">
                      {c.commitmentText || c.specialPriceNote || '—'}
                    </span>
                    <span className="font-extrabold text-sm text-[#0F2A4A] tabular-nums shrink-0">
                      {amount > 0 ? fmtDH(amount) : '—'}
                      <span className="text-[10.5px] font-semibold text-[#64748B]">
                        {' '}/ {PAYMENT_CYCLE_LABELS[c.paymentCycle || 'Mensuel'].ar}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Action Buttons: عرض / تعديل / طباعة العقد / تجديد */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => setViewingContract(c)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> عرض
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(c)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintingContract({ contract: c, number })}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#FFF4E8] hover:border-[#FF7A00] text-[#FF7A00] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> طباعة العقد
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRenewContract(c)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ms-auto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> تجديد
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Contract Detail Modal */}
      {viewingContract && (() => {
        const kind = getContractKind(viewingContract);
        const typeMeta = CONTRACT_TYPE_META[kind];
        const vNum = getContractNumber(viewingContract);
        const liveStatus = getComputedStatus(viewingContract, today);
        const badge = getStatusBadge(liveStatus);
        return (
          <ModalPortal
            onClose={() => setViewingContract(null)}
            ariaLabel={`تفاصيل العقد ${vNum}`}
            zIndexClass="z-[115]"
            overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="mx-card w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 bg-[#F8FAFD]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-[#0F2A4A]">{vNum}</span>
                    <span className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${badge.className}`}>
                      {badge.ar}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">{typeMeta.ar} — {viewingContract.partyName}</div>
                </div>
                <ModalCloseButton onClick={() => setViewingContract(null)} label="إغلاق" />
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">الطرف الثاني</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5">{viewingContract.partyName}</div>
                    {viewingContract.representative && (
                      <div className="text-[10.5px] text-[#475569]">الممثل: {viewingContract.representative}</div>
                    )}
                  </div>
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">ICE / CIN</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5 tabular-nums">{viewingContract.partyIce || '—'}</div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                    <div className="text-[10.5px] text-[#64748B]">المدة</div>
                    <div className="font-bold text-[#0F2A4A] mt-0.5 tabular-nums">
                      {formatInvoiceDate(viewingContract.startDate)} ← {formatInvoiceDate(viewingContract.endDate)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3">
                    <div className="text-[10.5px] text-[#9A3412]">المبلغ</div>
                    <div className="font-extrabold text-[#C2410C] mt-0.5 tabular-nums">
                      {fmtDH(Number(viewingContract.contractAmount ?? viewingContract.monthlyCommitment ?? 0))}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2EAF4] bg-white p-3.5">
                  <div className="text-[10.5px] font-bold text-[#64748B] mb-1">الشروط والبنود</div>
                  <div className="text-xs text-[#0F2A4A] leading-relaxed whitespace-pre-line">
                    {viewingContract.clauses || viewingContract.specialPriceNote || typeMeta.defaultClauses}
                  </div>
                </div>

                {viewingContract.attachments && viewingContract.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-bold text-[#0F2A4A]">الوثائق المرفقة</div>
                    <div className="flex flex-wrap gap-2">
                      {viewingContract.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.dataUrl}
                          download={att.name}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFD] hover:bg-[#F2F6FC] text-[#0F2A4A] font-semibold"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-[#FF7A00]" />
                          {att.name}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(viewingContract)}
                  className="px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(viewingContract)}
                    className="mx-btn-outline px-3.5 py-2 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const c = viewingContract;
                      setViewingContract(null);
                      setPrintingContract({ contract: c, number: vNum });
                    }}
                    className="mx-btn-primary px-4 py-2 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> طباعة العقد
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Delete Confirmation */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="حذف العقد؟"
        message={deleteTarget ? `هل أنت متأكد من حذف عقد "${deleteTarget.partyName}"؟` : ''}
        cancelLabel="إلغاء"
        confirmLabel="نعم، حذف"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* 4. Clean 2-Page A4 Contract Print Portal */}
      {printingContract && (
        <ModalPortal
          onClose={() => setPrintingContract(null)}
          zIndexClass="z-[120]"
          ariaLabel={`طباعة العقد ${printingContract.number}`}
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              طباعة العقد — {printingContract.number} (2 صفحات A4)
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
                onClick={() => setPrintingContract(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>

          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full py-4 px-2 space-y-6 flex flex-col items-center bg-white print:p-0 print:space-y-0"
          >
            <ContractDocumentSheet
              contract={printingContract.contract}
              contractNumber={printingContract.number}
              company={company}
            />
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
