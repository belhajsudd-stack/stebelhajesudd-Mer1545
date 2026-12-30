import React from 'react';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { formatInvoiceDate } from '../utils/frenchNumbers';

export interface CaisseIncomeRow {
  id: string;
  time: string;
  party: string;
  document: string;
  mode: string;
  amount: number;
  kind: 'cash' | 'cheque' | 'virement' | 'traite' | 'debt';
}

export interface CaisseExpenseRow {
  id: string;
  time: string;
  label: string;
  category: string;
  mode: string;
  amount: number;
}

export interface CaisseReportData {
  date: string;
  openingBalance: number;
  salesIn: number;
  expensesOut: number;
  chequesTransfersIn: number;
  debtsCollected: number;
  expectedCash: number;
  actualCash: number;
  difference: number;
  status: 'Exact' | 'Manquant' | 'Surplus';
  totalCashDrawer: number;
  totalCheques: number;
  totalVirements: number;
  note: string;
  closedBy: string;
  isClosed: boolean;
  incomes: CaisseIncomeRow[];
  expenses: CaisseExpenseRow[];
}

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

function statusArabic(status: 'Exact' | 'Manquant' | 'Surplus'): string {
  if (status === 'Exact') return 'مطابق';
  if (status === 'Manquant') return 'عجز';
  return 'زيادة';
}

interface CaisseReportSheetProps {
  report: CaisseReportData;
  company: EffectiveCompanyInfo;
}

export const CaisseReportSheet: React.FC<CaisseReportSheetProps> = ({
  report,
  company,
}) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const displayDate = formatInvoiceDate(report.date);

  const diffColor =
    report.difference === 0
      ? 'text-emerald-700'
      : report.difference < 0
        ? 'text-red-700'
        : 'text-blue-700';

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

      {/* Report content */}
      <div className="absolute top-[16.2%] bottom-[10%] left-[4%] right-[4%] z-10 flex flex-col gap-3">
        {/* Title bar */}
        <div className="rounded-md border border-[#0B3D91] bg-white/95 px-4 py-2 text-center">
          <h2 className="text-[16px] font-extrabold text-[#0F2A4A] tabular-nums">
            تقرير الصندوق اليومي - {displayDate}
          </h2>
          <div className="text-[10.5px] text-[#64748B] mt-0.5">
            {report.isClosed ? 'مغلق وموثق رسمياً' : 'معاينة / مسودة قبل الإغلاق'} · المسؤول:{' '}
            <strong className="text-[#0F2A4A]">{report.closedBy || '—'}</strong>
          </div>
        </div>

        {/* 6 KPI Summary cards */}
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-2">
            <div className="text-[10px] font-semibold text-[#64748B]">رصيد بداية اليوم</div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5">
              {fmtDH(report.openingBalance)}
            </div>
          </div>
          <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-2">
            <div className="text-[10px] font-semibold text-emerald-800">مداخيل اليوم (مبيعات)</div>
            <div className="text-[13px] font-bold text-emerald-700 mt-0.5">
              {fmtDH(report.salesIn)}
            </div>
          </div>
          <div className="rounded-md border border-red-200 bg-red-50/70 p-2">
            <div className="text-[10px] font-semibold text-red-800">المصاريف اليوم</div>
            <div className="text-[13px] font-bold text-red-600 mt-0.5">
              {report.expensesOut > 0 ? '−' : ''}
              {fmtDH(report.expensesOut)}
            </div>
          </div>
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-2">
            <div className="text-[10px] font-semibold text-[#64748B]">
              مداخيل الشيكات / التحويلات
            </div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5">
              {fmtDH(report.chequesTransfersIn)}
            </div>
          </div>
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-2">
            <div className="text-[10px] font-semibold text-[#64748B]">
              الديون المحصلة (خلاص كليان)
            </div>
            <div className="text-[13px] font-bold text-[#0F2A4A] mt-0.5">
              {fmtDH(report.debtsCollected)}
            </div>
          </div>
          <div className="rounded-md border-2 border-[#F97316] bg-[#FFF4E8] p-2">
            <div className="text-[10px] font-bold text-[#9A3412]">الصندوق المتوقع الآن</div>
            <div className="text-[14px] font-extrabold text-[#EA580C] mt-0.5">
              {fmtDH(report.expectedCash)}
            </div>
          </div>
        </div>

        {/* Income & Expense tables */}
        <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0 overflow-hidden">
          {/* Incomes */}
          <div className="rounded-md border border-[#0B3D91]/40 bg-white/95 overflow-hidden flex flex-col">
            <div className="bg-[#E2E6EC] px-2.5 py-1 text-[11px] font-extrabold text-[#0F2A4A] border-b border-[#0B3D91]/30">
              المداخيل اليوم ({report.incomes.length})
            </div>
            <table className="w-full text-[9.5px] border-collapse">
              <thead>
                <tr className="border-b border-[#CBD5E1] text-[#475569] bg-[#F8FAFD]">
                  <th className="py-1 px-1.5 text-start">العميل</th>
                  <th className="py-1 px-1 text-start">المستند</th>
                  <th className="py-1 px-1 text-center">الطريقة</th>
                  <th className="py-1 px-1.5 text-end">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {report.incomes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-3 text-center text-[#94A3B8]">
                      لا توجد مداخيل مسجلة لهذا اليوم
                    </td>
                  </tr>
                ) : (
                  report.incomes.slice(0, 12).map((row) => (
                    <tr key={row.id} className="border-b border-[#EEF2F6] last:border-0">
                      <td className="py-1 px-1.5 font-semibold truncate max-w-[110px]">
                        {row.party}
                      </td>
                      <td className="py-1 px-1 tabular-nums text-[#475569] whitespace-nowrap">
                        {row.document}
                      </td>
                      <td className="py-1 px-1 text-center whitespace-nowrap">{row.mode}</td>
                      <td className="py-1 px-1.5 text-end font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                        {fmtDH(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Expenses */}
          <div className="rounded-md border border-[#0B3D91]/40 bg-white/95 overflow-hidden flex flex-col">
            <div className="bg-[#E2E6EC] px-2.5 py-1 text-[11px] font-extrabold text-[#0F2A4A] border-b border-[#0B3D91]/30">
              المصاريف والخروج اليوم ({report.expenses.length})
            </div>
            <table className="w-full text-[9.5px] border-collapse">
              <thead>
                <tr className="border-b border-[#CBD5E1] text-[#475569] bg-[#F8FAFD]">
                  <th className="py-1 px-1.5 text-start">البيان</th>
                  <th className="py-1 px-1 text-start">الفئة</th>
                  <th className="py-1 px-1 text-center">الطريقة</th>
                  <th className="py-1 px-1.5 text-end">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {report.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-3 text-center text-[#94A3B8]">
                      لا توجد مصاريف مسجلة لهذا اليوم
                    </td>
                  </tr>
                ) : (
                  report.expenses.slice(0, 12).map((row) => (
                    <tr key={row.id} className="border-b border-[#EEF2F6] last:border-0">
                      <td className="py-1 px-1.5 font-semibold truncate max-w-[110px]">
                        {row.label}
                      </td>
                      <td className="py-1 px-1 text-[#475569] whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="py-1 px-1 text-center whitespace-nowrap">{row.mode}</td>
                      <td className="py-1 px-1.5 text-end font-bold tabular-nums text-red-600 whitespace-nowrap">
                        −{fmtDH(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Separated totals bar */}
        <div className="grid grid-cols-3 gap-2 text-center text-[10.5px] tabular-nums">
          <div className="rounded border border-[#CBD5E1] bg-[#F8FAFD] py-1.5 px-2">
            <span className="text-[#475569]">مجموع النقد (Espèces): </span>
            <strong className="text-[#0F2A4A]">{fmtDH(report.totalCashDrawer)}</strong>
          </div>
          <div className="rounded border border-[#CBD5E1] bg-[#F8FAFD] py-1.5 px-2">
            <span className="text-[#475569]">مجموع الشيكات (Chèques): </span>
            <strong className="text-[#0F2A4A]">{fmtDH(report.totalCheques)}</strong>
          </div>
          <div className="rounded border border-[#CBD5E1] bg-[#F8FAFD] py-1.5 px-2">
            <span className="text-[#475569]">مجموع التحويلات (Virements): </span>
            <strong className="text-[#0F2A4A]">{fmtDH(report.totalVirements)}</strong>
          </div>
        </div>

        {/* Closing box */}
        <div className="rounded-md border border-[#0B3D91] bg-white/95 p-3 space-y-2 tabular-nums">
          <div className="text-[11.5px] font-extrabold text-[#0F2A4A] border-b border-[#EEF2F6] pb-1">
            ملخص إغلاق الصندوق
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div>
              <div className="text-[10px] text-[#64748B]">المتوقع</div>
              <div className="text-[13px] font-bold text-[#0F2A4A]">
                {fmtDH(report.expectedCash)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#64748B]">الموجود فعلياً</div>
              <div className="text-[13px] font-extrabold text-[#000000]">
                {fmtDH(report.actualCash)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#64748B]">الفرق</div>
              <div className={`text-[13px] font-extrabold ${diffColor}`}>
                {report.difference > 0 ? '+' : ''}
                {fmtDH(report.difference)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#64748B]">الحالة</div>
              <div className={`text-[13px] font-extrabold ${diffColor}`}>
                {statusArabic(report.status)}
              </div>
            </div>
          </div>
          {report.note && (
            <div className="text-[10.5px] text-[#334155] pt-1 border-t border-[#EEF2F6]">
              <strong>ملاحظة الإغلاق:</strong> {report.note}
            </div>
          )}
        </div>

        {/* Two signatures */}
        <div className="print-signatures grid grid-cols-2 gap-4 shrink-0 mb-4">
          <div className="signature-box rounded border border-[#94A3B8] bg-transparent h-[60px] px-3 py-1.5 flex flex-col justify-between text-center">
            <span className="text-[11px] font-bold text-[#0F2A4A]">توقيع المسؤول</span>
            <span className="text-[9.5px] text-[#64748B]">{report.closedBy || '—'}</span>
          </div>
          <div className="signature-box rounded border border-[#94A3B8] bg-transparent h-[60px] px-3 py-1.5 flex flex-col justify-between text-center">
            <span className="text-[11px] font-bold text-[#0F2A4A]">توقيع المدير</span>
            <span className="text-[9.5px] text-[#64748B]">الخاتم والتوقيع</span>
          </div>
        </div>
      </div>

      {/* Legal Footer */}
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
