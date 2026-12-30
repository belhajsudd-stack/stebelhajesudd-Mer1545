import React from 'react';
import { Expense, ExpenseCategory, ExpensePaymentMethod } from '../types';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { amountToFrenchDH, formatInvoiceDate } from '../utils/frenchNumbers';

export const EXPENSE_CATEGORY_META: Record<
  ExpenseCategory,
  { ar: string; fr: string; badgeClass: string; icon: string }
> = {
  Carburant: {
    ar: 'وقود',
    fr: 'Carburant',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: '⛽',
  },
  Livraison: {
    ar: 'توصيل',
    fr: 'Livraison',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: '🚚',
  },
  Publicité: {
    ar: 'إعلانات',
    fr: 'Publicité',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    icon: '📣',
  },
  Loyer: {
    ar: 'إيجار',
    fr: 'Loyer',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    icon: '🏢',
  },
  Vidange: {
    ar: 'تغيير الزيت',
    fr: 'Vidange',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    icon: '🛢️',
  },
  Marchandise: {
    ar: 'بضاعة',
    fr: 'Marchandise',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: '📦',
  },
  Réparation: {
    ar: 'صيانة',
    fr: 'Réparation',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: '🔧',
  },
  Salaires: {
    ar: 'أجور',
    fr: 'Salaires',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    icon: '👷',
  },
  'Eau & Électricité': {
    ar: 'كهرباء وماء',
    fr: 'Eau & Électricité',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    icon: '⚡',
  },
  Téléphone: {
    ar: 'هاتف',
    fr: 'Téléphone',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: '📞',
  },
  Autre: {
    ar: 'أخرى',
    fr: 'Autre',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: '📋',
  },
};

export const EXPENSE_PAYMENT_META: Record<
  ExpensePaymentMethod,
  { ar: string; fr: string; badgeClass: string }
> = {
  Cash: {
    ar: 'نقدا',
    fr: 'Espèces',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  Virement: {
    ar: 'تحويل بنكي',
    fr: 'Virement bancaire',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  Chèque: {
    ar: 'شيك',
    fr: 'Chèque',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  Caisse: {
    ar: 'من الصندوق',
    fr: 'Depuis la caisse',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
};

export const RECURRING_LABELS: Record<'daily' | 'weekly' | 'monthly', { ar: string; fr: string }> = {
  daily: { ar: 'كل يوم', fr: 'Chaque jour' },
  weekly: { ar: 'كل أسبوع', fr: 'Chaque semaine' },
  monthly: { ar: 'كل شهر', fr: 'Chaque mois' },
};

export function getExpenseVoucherNumber(ex: Expense, indexFallback?: number): string {
  if (ex.number && ex.number.trim()) return ex.number.trim();
  const digits = (ex.id || '').replace(/\D+/g, '');
  if (digits.length > 0 && digits.length <= 6) {
    return `DEP ${digits.padStart(6, '0')}`;
  }
  const seq = typeof indexFallback === 'number' ? indexFallback + 1 : 1;
  return `DEP ${String(seq).padStart(6, '0')}`;
}

function fmtAmount(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

// Lightweight Arabic number-to-words converter for Moroccan Dirhams
const AR_ONES = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = [
  '',
  'مائة',
  'مائتان',
  'ثلاثمائة',
  'أربعمائة',
  'خمسمائة',
  'ستمائة',
  'سبعمائة',
  'ثمانمائة',
  'تسعمائة',
];

function arBelowThousand(n: number): string {
  if (n === 0) return '';
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h > 0) parts.push(AR_HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 20) {
      parts.push(AR_ONES[rem]);
    } else {
      const o = rem % 10;
      const t = Math.floor(rem / 10);
      if (o > 0) parts.push(`${AR_ONES[o]} و${AR_TENS[t]}`);
      else parts.push(AR_TENS[t]);
    }
  }
  return parts.join(' و');
}

function intToArabic(n: number): string {
  const num = Math.floor(Math.max(0, n));
  if (num === 0) return 'صفر';
  const parts: string[] = [];
  const millions = Math.floor(num / 1_000_000);
  const thousands = Math.floor((num % 1_000_000) / 1000);
  const rest = num % 1000;

  if (millions > 0) {
    if (millions === 1) parts.push('مليون');
    else if (millions === 2) parts.push('مليونان');
    else parts.push(`${arBelowThousand(millions)} ملايين`);
  }
  if (thousands > 0) {
    if (thousands === 1) parts.push('ألف');
    else if (thousands === 2) parts.push('ألفان');
    else if (thousands >= 3 && thousands <= 10) parts.push(`${arBelowThousand(thousands)} آلاف`);
    else parts.push(`${arBelowThousand(thousands)} ألف`);
  }
  if (rest > 0) parts.push(arBelowThousand(rest));
  return parts.join(' و');
}

export function amountToArabicDH(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const rounded = Math.round(safe * 100) / 100;
  const intPart = Math.floor(rounded);
  const centimes = Math.round((rounded - intPart) * 100);
  const base = `${intToArabic(intPart)} ${intPart >= 3 && intPart <= 10 ? 'دراهم' : 'درهم'}`;
  if (centimes > 0) {
    return `${base} و${intToArabic(centimes)} سنتيم`;
  }
  return base;
}

interface ExpenseVoucherSheetProps {
  expense: Expense;
  voucherNumber: string;
  company: EffectiveCompanyInfo;
}

export const ExpenseVoucherSheet: React.FC<ExpenseVoucherSheetProps> = ({
  expense,
  voucherNumber,
  company,
}) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const displayDate = formatInvoiceDate(expense.date);
  const catMeta = EXPENSE_CATEGORY_META[expense.category] || EXPENSE_CATEGORY_META.Autre;
  const payMeta = EXPENSE_PAYMENT_META[expense.payment] || EXPENSE_PAYMENT_META.Cash;
  const amountFr = amountToFrenchDH(expense.amount).replace(/\s*TTC$/i, '');
  const amountAr = amountToArabicDH(expense.amount);

  return (
    <div
      dir="rtl"
      className="print-only-sheet print-only-a4 relative mx-auto w-full max-w-[780px] bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] text-[12px] print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none"
    >
      {/* Official STE BELHAJ SUD NEGOCES Letterhead */}
      <img
        src={letterheadUrl}
        alt="Entête officiel STE BELHAJ SUD NEGOCES"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill z-0"
      />

      {/* Clean white center + subtle watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-[15.6%] bottom-[24.2%] left-0 right-0 bg-white z-[1] flex items-center justify-center overflow-hidden"
      >
        <img
          src={watermarkUrl}
          alt=""
          className="object-contain opacity-[0.06] w-[420px] max-w-[420px]"
        />
      </div>

      {/* Voucher Body */}
      <div className="absolute top-[16.4%] bottom-[10%] left-[4.5%] right-[4.5%] z-10 flex flex-col gap-3">
        {/* Title bar */}
        <div className="rounded-md border-2 border-[#0F2A4A] bg-white/95 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="text-start">
            <h2 className="text-[17px] font-extrabold text-[#0F2A4A] leading-tight">
              وصل مصروف
            </h2>
            <div dir="ltr" className="text-[11px] font-bold tracking-wide text-[#FF7A00]">
              BON DE DÉPENSE
            </div>
          </div>
          <div className="text-end tabular-nums">
            <div className="inline-block rounded border border-[#CBD5E1] bg-[#F8FAFD] px-3 py-1 text-[13px] font-extrabold text-[#0F2A4A]">
              N° {voucherNumber}
            </div>
            <div className="text-[11px] text-[#475569] mt-1">
              التاريخ / Date : <strong className="text-[#0F2A4A]">{displayDate}</strong>
            </div>
          </div>
        </div>

        {/* Highlighted Amount Box */}
        <div className="rounded-md border border-[#FF7A00]/60 bg-[#FFF7ED]/95 px-4 py-3 flex items-center justify-between gap-4">
          <div className="text-start min-w-0">
            <div className="text-[10.5px] font-bold text-[#9A3412]">
              المبلغ المصروف / Montant décaissé
            </div>
            <div className="text-[12px] font-bold text-[#0F2A4A] mt-0.5 leading-snug">
              {amountAr} فقط لا غير
            </div>
            <div dir="ltr" className="text-[10.5px] italic text-[#475569] text-right mt-0.5">
              Arrêté à la somme de : {amountFr}
            </div>
          </div>
          <div className="shrink-0 rounded-md border-2 border-[#FF7A00] bg-white px-4 py-2 text-center tabular-nums">
            <div className="text-[20px] font-extrabold text-[#C2410C] leading-none">
              {fmtAmount(expense.amount)}
            </div>
            <div className="text-[9.5px] font-semibold text-[#64748B] mt-1">TTC / شامل</div>
          </div>
        </div>

        {/* Key Metadata Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3 py-2">
            <div className="text-[10px] font-semibold text-[#64748B]">الفئة / Catégorie</div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5">
              {catMeta.icon} {catMeta.ar} <span className="text-[11px] font-medium text-[#64748B]">({catMeta.fr})</span>
            </div>
          </div>
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3 py-2">
            <div className="text-[10px] font-semibold text-[#64748B]">طريقة الدفع / Mode de paiement</div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5">
              {payMeta.ar} <span className="text-[11px] font-medium text-[#64748B]">({payMeta.fr})</span>
            </div>
          </div>
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3 py-2">
            <div className="text-[10px] font-semibold text-[#64748B]">المستفيد / المورد — Bénéficiaire</div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5 break-words">
              {expense.beneficiary?.trim() || '—'}
            </div>
          </div>
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3 py-2">
            <div className="text-[10px] font-semibold text-[#64748B]">رقم الوصل / الفاتورة — N° Justificatif</div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5 tabular-nums">
              {expense.receiptNumber?.trim() || '—'}
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-[#64748B]">
              الوصف والتفاصيل / Description
            </span>
            {expense.isRecurring && expense.recurringFrequency && (
              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                مصروف متكرر · {RECURRING_LABELS[expense.recurringFrequency].ar}
              </span>
            )}
          </div>
          <div className="text-[12.5px] font-medium text-[#111827] mt-1 leading-relaxed break-words min-h-[28px]">
            {expense.description || '—'}
          </div>
          <div className="text-[10px] text-[#64748B] mt-1.5 border-t border-[#E2E8F0] pt-1">
            سجّل بواسطة / Saisi par : <strong className="text-[#0F2A4A]">{expense.by || '—'}</strong>
          </div>
        </div>

        {/* Receipt Attachment / Paste Zone */}
        <div className="flex-1 min-h-[160px] rounded-md border-2 border-dashed border-[#94A3B8] bg-white/95 p-3 flex flex-col">
          <div className="text-[10.5px] font-bold text-[#0F2A4A] flex items-center justify-between border-b border-[#E2E8F0] pb-1.5 mb-2">
            <span>صورة الوصل أو الفاتورة / Justificatif</span>
            <span className="text-[9.5px] font-normal text-[#64748B]">
              {expense.receiptImage ? 'مرفق رقمي / Pièce jointe' : 'مكان لصق الوصل الأصلي / Zone pour coller le reçu'}
            </span>
          </div>
          {expense.receiptImage ? (
            <div className="flex-1 flex items-center justify-center overflow-hidden">
              <img
                src={expense.receiptImage}
                alt="صورة الوصل"
                className="max-h-[220px] max-w-full object-contain rounded border border-[#E2E8F0]"
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-[#94A3B8] py-6">
              <div className="text-[11.5px] font-semibold">
                يُرجى إلصاق وصل الدفع أو الفاتورة الأصلية في هذا الإطار
              </div>
              <div className="text-[10px] mt-0.5">
                Zone réservée pour coller le ticket, reçu ou facture originale
              </div>
            </div>
          )}
        </div>

        {/* Signatures Row */}
        <div className="print-signatures grid grid-cols-2 gap-4 pt-1 mb-5">
          <div className="signature-box rounded-md border border-[#CBD5E1] bg-transparent p-3 text-center min-h-[88px] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#0F2A4A]">
              المستلم / Bénéficiaire
            </div>
            <div className="text-[10px] text-[#94A3B8] border-t border-dashed border-[#CBD5E1] pt-1">
              الاسم والتوقيع / Nom & Signature
            </div>
          </div>
          <div className="signature-box rounded-md border border-[#CBD5E1] bg-transparent p-3 text-center min-h-[88px] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#0F2A4A]">
              المدير / Direction STE BELHAJ SUD
            </div>
            <div className="text-[10px] text-[#94A3B8] border-t border-dashed border-[#CBD5E1] pt-1">
              التوقيع والختم / Signature & Cachet
            </div>
          </div>
        </div>
      </div>

      {/* Official corporate footer */}
      <div
        dir="ltr"
        className="print-footer official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35] print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]"
        style={{ backgroundColor: 'transparent' }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
