import React from 'react';
import { Gift, Calendar, User, Target, CheckCircle2 } from 'lucide-react';
import { EffectiveCompanyInfo } from '../utils/companyInfo';
import { PrintLayout } from './PrintLayout';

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

function getPrintBarColor(pct: number): { barBg: string; trackBg: string } {
  if (pct >= 80) {
    return { barBg: '#10B981', trackBg: '#D1FAE5' };
  }
  if (pct >= 50) {
    return { barBg: '#FF7A00', trackBg: '#FFEDD5' };
  }
  return { barBg: '#EF4444', trackBg: '#FEE2E2' };
}

export const TargetReportSheet: React.FC<TargetReportSheetProps> = ({
  item,
  company,
  pageIndex = 0,
  totalPages = 1,
}) => {
  const barColors = getPrintBarColor(item.pct);
  const printDate = new Date().toLocaleDateString('fr-FR');
  const hasPeriod = Boolean(item.startDateFormatted || item.endDateFormatted);
  const clampedPct = Math.min(100, Math.max(0, Number(item.pct) || 0));

  return (
    <PrintLayout
      company={company}
      headerLeft={`تقرير الهدف · ${item.title}`}
      headerCenter={`Agadir, Le : ${printDate}`}
      pageNumber={pageIndex + 1}
      totalPages={totalPages}
      dir="rtl"
      continuationText="Suite page suivante..."
    >
      <div className="flex flex-col flex-1 min-h-0 justify-between gap-2" style={{ color: '#000000' }}>
        <div className="space-y-2.5" style={{ color: '#000000' }}>
          {/* Title Banner */}
          <div className="text-center border-b-2 border-[#FF7A00] pb-1.5">
            <h1
              className="font-extrabold leading-tight"
              style={{ color: '#000000', fontSize: '21px', textAlign: 'center', margin: 0 }}
            >
              تقرير الهدف
            </h1>
          </div>

          {/* Target Name */}
          <div
            className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-center space-y-0.5"
            style={{ backgroundColor: 'rgba(248, 250, 253, 0.94)' }}
          >
            <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold" style={{ color: '#000000' }}>
              <Target className="w-3.5 h-3.5 text-[#FF7A00]" />
              <span>اسم الهدف (Nom)</span>
            </div>
            <h2
              className="font-black leading-snug break-words"
              style={{ color: '#000000', fontSize: '19px', textAlign: 'center', margin: 0 }}
            >
              {item.title}
            </h2>
          </div>

          {/* Metadata Row: Type | Employee | Period */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div
              className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000' }}
            >
              <div className="text-[10px] font-semibold" style={{ color: '#000000' }}>
                النوع (Type)
              </div>
              <div className="mt-0.5 text-xs font-bold" style={{ color: '#000000' }}>
                {item.typeLabel}
              </div>
            </div>
            <div
              className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000' }}
            >
              <div
                className="text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                style={{ color: '#000000' }}
              >
                <User className="w-3 h-3 text-[#1A3A7A]" />
                <span>الموظف (Employé)</span>
              </div>
              <div className="mt-0.5 text-xs font-bold break-words" style={{ color: '#000000' }}>
                {item.employeeName}
              </div>
            </div>
            <div
              className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000' }}
            >
              <div
                className="text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                style={{ color: '#000000' }}
              >
                <Calendar className="w-3 h-3 text-[#1A3A7A]" />
                <span>الفترة ({item.periodLabel})</span>
              </div>
              <div className="mt-0.5 text-[11px] font-bold tabular-nums" style={{ color: '#000000' }}>
                {hasPeriod
                  ? `${item.startDateFormatted} → ${item.endDateFormatted}`
                  : 'غير محددة'}
              </div>
            </div>
          </div>

          {/* Goal & Current KPIs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div
              className="rounded-lg border-2 border-[#1A3A7A]/35 px-3 py-2.5 text-center"
              style={{
                backgroundColor: '#EEF4FC',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div className="text-[11px] font-bold" style={{ color: '#000000' }}>
                الهدف المطلوب (Objectif)
              </div>
              <div className="mt-0.5 text-[20px] font-black tabular-nums" style={{ color: '#000000' }}>
                {item.goalFormatted}
              </div>
            </div>
            <div
              className="rounded-lg border-2 border-[#FF7A00]/45 px-3 py-2.5 text-center"
              style={{
                backgroundColor: '#FFF4E8',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div className="text-[11px] font-bold" style={{ color: '#000000' }}>
                القيمة الحالية (Actuel)
              </div>
              <div className="mt-0.5 text-[20px] font-black tabular-nums" style={{ color: '#000000' }}>
                {item.currentFormatted}
              </div>
            </div>
          </div>

          {/* Progress Bar Block */}
          <div
            className="rounded-lg border border-[#CBD5E1] p-3 space-y-1.5"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.96)', color: '#000000' }}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold" style={{ color: '#000000' }}>
                نسبة التحقيق (Pourcentage)
              </span>
              <span className="text-[22px] font-black leading-none tabular-nums" style={{ color: '#000000' }}>
                {clampedPct}%
              </span>
            </div>

            <div
              className="w-full h-4 rounded-full overflow-hidden border border-[#94A3B8]"
              style={{
                backgroundColor: barColors.trackBg,
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${clampedPct}%`,
                  backgroundColor: barColors.barBg,
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1" style={{ color: '#000000' }}>
                {item.achieved ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>تم تحقيق الهدف بنجاح</span>
                  </>
                ) : (
                  <span>باقي (Reste) : {item.remainingFormatted}</span>
                )}
              </span>
              {item.daysLeftText && (
                <span className="text-[11px] font-semibold tabular-nums" style={{ color: '#000000' }}>
                  {item.daysLeftText}
                </span>
              )}
            </div>
          </div>

          {/* Reward & Status */}
          <div className="grid grid-cols-3 gap-2">
            <div
              className="rounded-lg border border-amber-300 px-3 py-2 col-span-2 flex items-center gap-2"
              style={{
                backgroundColor: '#FFFBEB',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <Gift className="w-4 h-4 text-[#FF7A00] shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] font-bold" style={{ color: '#000000' }}>
                  المكافأة (Récompense)
                </div>
                <div className="text-xs font-bold break-words" style={{ color: '#000000' }}>
                  {item.reward && item.reward.trim() ? item.reward : 'غير محددة'}
                </div>
              </div>
            </div>
            <div
              className="rounded-lg border border-[#CBD5E1] px-2.5 py-2 text-center"
              style={{ backgroundColor: 'rgba(248, 250, 253, 0.96)' }}
            >
              <div className="text-[10px] font-semibold" style={{ color: '#000000' }}>
                الحالة (Statut)
              </div>
              <div className="mt-0.5 flex items-center justify-center">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${item.statusClass}`}
                  style={{
                    color: '#000000',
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
          <div
            className="rounded-lg border border-[#CBD5E1] px-3 py-2 min-h-[48px]"
            style={{ backgroundColor: 'rgba(248, 250, 253, 0.96)', color: '#000000' }}
          >
            <div className="text-[10.5px] font-bold mb-0.5" style={{ color: '#000000' }}>
              الوصف (Description)
            </div>
            <p className="text-xs leading-relaxed whitespace-pre-wrap break-words" style={{ color: '#000000', margin: 0 }}>
              {item.description && item.description.trim()
                ? item.description
                : 'لا توجد ملاحظات إضافية.'}
            </p>
          </div>
        </div>

        {/* Signatures Zone */}
        <div
          className="grid grid-cols-2 gap-4 pt-2 border-t border-dashed border-[#94A3B8] shrink-0"
          style={{ color: '#000000' }}
        >
          <div
            className="rounded-lg border border-[#94A3B8] px-3 pt-1.5 pb-8 text-center"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.96)' }}
          >
            <div className="text-[11px] font-bold" style={{ color: '#000000' }}>
              توقيع الموظف (Employé)
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: '#000000' }}>
              {item.employeeName}
            </div>
          </div>
          <div
            className="rounded-lg border border-[#94A3B8] px-3 pt-1.5 pb-8 text-center"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.96)' }}
          >
            <div className="text-[11px] font-bold" style={{ color: '#000000' }}>
              توقيع المدير (Directeur)
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: '#000000' }}>
              {company.name || 'STE BELHAJ SUD'}
            </div>
          </div>
        </div>
      </div>
    </PrintLayout>
  );
};
