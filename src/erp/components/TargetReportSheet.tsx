import React from 'react';
import { Gift, Calendar, User, Target, CheckCircle2 } from 'lucide-react';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';

export interface PrintableTargetItem {
  id: string;
  title: string;
  typeLabel: string;
  unit: string;
  employeeName: string;
  periodLabel: string;
  startDateFormatted: string;
  endDateFormatted: string;
  goalFormatted: string;
  currentFormatted: string;
  remainingFormatted: string;
  pct: number;
  achieved: boolean;
  reward?: string;
  description?: string;
  statusLabel: string;
  statusClass: string;
  priorityLabel: string;
  daysLeftText?: string;
}

interface TargetReportSheetProps {
  item: PrintableTargetItem;
  company: EffectiveCompanyInfo;
  pageIndex?: number;
  totalPages?: number;
}

function getPrintBarColor(pct: number): { barBg: string; textHex: string; trackBg: string } {
  if (pct >= 80) {
    return { barBg: '#10B981', textHex: '#059669', trackBg: '#D1FAE5' };
  }
  if (pct >= 50) {
    return { barBg: '#FF7A00', textHex: '#E06800', trackBg: '#FFEDD5' };
  }
  return { barBg: '#EF4444', textHex: '#DC2626', trackBg: '#FEE2E2' };
}

export const TargetReportSheet: React.FC<TargetReportSheetProps> = ({
  item,
  company,
  pageIndex,
  totalPages,
}) => {
  const barColors = getPrintBarColor(item.pct);
  const printDate = new Date().toLocaleDateString('fr-FR');
  const hasPeriod = Boolean(item.startDateFormatted || item.endDateFormatted);

  return (
    <div
      dir="rtl"
      className="print-only-sheet print-only-a4 relative mx-auto w-full max-w-[780px] bg-white text-[#0F2A4A] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] flex flex-col print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none print:break-after-page last:print:break-after-auto"
      style={{ fontFamily: 'Cairo, Arial, Helvetica, sans-serif' }}
    >
      {/* Official STE BELHAJ SUD Letterhead */}
      <div className="w-full shrink-0">
        <img
          src={company.officialLetterheadUrl || OFFICIAL_LETTERHEAD_URL}
          alt={company.name}
          className="w-full h-auto block object-cover"
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 px-[12mm] pt-[5mm] pb-[26mm] flex flex-col justify-between gap-3">
        <div className="space-y-3">
          {/* Title Banner */}
          <div className="text-center border-b-2 border-[#FF7A00] pb-3">
            <h1 className="text-[24px] font-extrabold text-[#0F2A4A] leading-tight">
              تقرير الهدف / Rapport Objectif
            </h1>
            <div className="mt-1 flex items-center justify-center gap-4 text-[11px] font-semibold text-[#64748B]">
              <span>تاريخ الطباعة: {printDate}</span>
              {typeof pageIndex === 'number' && typeof totalPages === 'number' && totalPages > 1 && (
                <span>
                  صفحة {pageIndex + 1} / {totalPages}
                </span>
              )}
            </div>
          </div>

          {/* Target Name (BOLD) */}
          <div className="rounded-xl bg-[#F8FAFD] border border-[#D4E2F5] px-5 py-4 text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1A3A7A]">
              <Target className="w-4 h-4 text-[#FF7A00]" />
              <span>اسم الهدف</span>
            </div>
            <h2 className="text-[26px] font-black text-[#0F2A4A] leading-snug break-words">
              {item.title}
            </h2>
          </div>

          {/* Metadata Row: Type | Employee | Period */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-3">
              <div className="text-[11px] font-semibold text-[#64748B]">النوع</div>
              <div className="mt-1 text-sm font-bold text-[#0F2A4A]">{item.typeLabel}</div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-3">
              <div className="text-[11px] font-semibold text-[#64748B] inline-flex items-center justify-center gap-1">
                <User className="w-3.5 h-3.5 text-[#1A3A7A]" />
                <span>الموظف</span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#0F2A4A] break-words">
                {item.employeeName}
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-3">
              <div className="text-[11px] font-semibold text-[#64748B] inline-flex items-center justify-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#1A3A7A]" />
                <span>الفترة ({item.periodLabel})</span>
              </div>
              <div className="mt-1 text-xs font-bold text-[#0F2A4A] tabular-nums">
                {hasPeriod
                  ? `${item.startDateFormatted} → ${item.endDateFormatted}`
                  : 'غير محددة'}
              </div>
            </div>
          </div>

          {/* Goal & Current KPIs */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border-2 border-[#1A3A7A]/20 bg-[#EEF4FC]/50 px-5 py-4 text-center">
              <div className="text-xs font-bold text-[#1A3A7A]">الهدف المطلوب</div>
              <div className="mt-1.5 text-[24px] font-black text-[#0F2A4A] tabular-nums">
                {item.goalFormatted}
              </div>
            </div>
            <div className="rounded-xl border-2 border-[#FF7A00]/25 bg-[#FFF4E8]/50 px-5 py-4 text-center">
              <div className="text-xs font-bold text-[#C85A00]">القيمة الحالية</div>
              <div
                className="mt-1.5 text-[24px] font-black tabular-nums"
                style={{ color: barColors.textHex }}
              >
                {item.currentFormatted}
              </div>
            </div>
          </div>

          {/* Progress Bar Block */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-[#0F2A4A]">نسبة التحقيق</span>
              <span
                className="text-[28px] font-black leading-none tabular-nums"
                style={{ color: barColors.textHex }}
              >
                {item.pct}%
              </span>
            </div>

            <div
              className="w-full h-5 rounded-full overflow-hidden border border-slate-200/80"
              style={{
                backgroundColor: barColors.trackBg,
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.max(0, item.pct))}%`,
                  backgroundColor: barColors.barBg,
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-sm font-bold pt-0.5">
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: item.achieved ? '#059669' : '#0F2A4A' }}
              >
                {item.achieved ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>تم تحقيق الهدف بنجاح</span>
                  </>
                ) : (
                  <span>باقي : {item.remainingFormatted} لتحقيق الهدف</span>
                )}
              </span>
              {item.daysLeftText && (
                <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                  {item.daysLeftText}
                </span>
              )}
            </div>
          </div>

          {/* Reward, Status, Priority */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 col-span-2 flex items-center gap-2.5">
              <Gift className="w-5 h-5 text-[#FF7A00] shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#7C4A03]">المكافأة</div>
                <div className="text-sm font-bold text-[#0F2A4A] break-words">
                  {item.reward && item.reward.trim() ? item.reward : 'غير محددة'}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] px-4 py-3 text-center">
              <div className="text-[11px] font-semibold text-[#64748B]">الحالة</div>
              <div className="mt-1 flex items-center justify-center">
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-bold border ${item.statusClass}`}
                  style={{
                    WebkitPrintColorAdjust: 'exact',
                    printColorAdjust: 'exact',
                  }}
                >
                  {item.statusLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] px-5 py-3.5 min-h-[70px]">
            <div className="text-xs font-bold text-[#1A3A7A] mb-1">الوصف</div>
            <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap break-words">
              {item.description && item.description.trim()
                ? item.description
                : 'لا توجد ملاحظات إضافية.'}
            </p>
          </div>
        </div>

        {/* Signatures Zone */}
        <div className="grid grid-cols-2 gap-6 pt-4 border-t border-dashed border-[#CBD5E1]">
          <div className="rounded-xl border border-[#CBD5E1] bg-white px-4 pt-3 pb-14 text-center">
            <div className="text-xs font-bold text-[#0F2A4A]">توقيع الموظف</div>
            <div className="text-[11px] text-[#64748B] mt-0.5">{item.employeeName}</div>
          </div>
          <div className="rounded-xl border border-[#CBD5E1] bg-white px-4 pt-3 pb-14 text-center">
            <div className="text-xs font-bold text-[#0F2A4A]">توقيع المدير</div>
            <div className="text-[11px] text-[#64748B] mt-0.5">
              {company.name || 'STE BELHAJ SUD'}
            </div>
          </div>
        </div>
      </div>

      {/* Official STE BELHAJ SUD Footer */}
      <div
        className="official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] bg-gradient-to-b from-[#fcd79e] via-[#ffdda4] to-[#ffe49e] h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35] print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]"
        style={{
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
        }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
