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
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const clampedPct = Math.min(100, Math.max(0, Number(item.pct) || 0));

  return (
    <div
      dir="rtl"
      className="print-only-sheet print-only-a4 print-page relative mx-auto w-full max-w-[780px] bg-white border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none print:break-after-page last:print:break-after-auto"
      style={{
        fontFamily: 'Cairo, Arial, Helvetica, sans-serif',
        backgroundColor: '#FFFFFF',
        color: '#000000',
      }}
    >
      {/* Full A4 Official STE BELHAJ SUD Letterhead as background (never pushes content down) */}
      <img
        src={letterheadUrl}
        alt={company.name || 'STE BELHAJ SUD'}
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill"
        style={{ zIndex: 0 }}
      />

      {/* Clean white center mask + faint watermark strictly behind middle text (exposes golden wave!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-[15.6%] bottom-[24.2%] left-0 right-0 flex items-center justify-center overflow-hidden"
        style={{ backgroundColor: '#FFFFFF', zIndex: 1 }}
      >
        <img
          src={watermarkUrl}
          alt=""
          className="w-[380px] max-w-[380px] object-contain"
          style={{ opacity: 0.05, zIndex: 0 }}
        />
      </div>

      {/* Main Content strictly between header wave and top edge of golden footer wave */}
      <div
        className="print-content absolute top-[16%] bottom-[15%] left-[5%] right-[5%] flex flex-col justify-start gap-4"
        style={{
          zIndex: 10,
          color: '#000000',
          backgroundColor: 'transparent',
          padding: '6px 4px 0 4px',
        }}
      >
        <div className="space-y-2.5" style={{ position: 'relative', zIndex: 10, color: '#000000' }}>
          {/* Title Banner */}
          <div className="print-header-info text-center border-b-2 border-[#FF7A00] pb-2" style={{ background: 'transparent' }}>
            <h1
              className="font-extrabold leading-tight"
              style={{
                color: '#000000',
                fontSize: '24px',
                textAlign: 'center',
                margin: 0,
              }}
            >
              تقرير الهدف
            </h1>
            <div
              className="mt-0.5 flex items-center justify-center gap-4 text-[11px] font-semibold"
              style={{ color: '#000000' }}
            >
              <span>تاريخ الطباعة: {printDate}</span>
              {typeof pageIndex === 'number' && typeof totalPages === 'number' && totalPages > 1 && (
                <span>
                  صفحة {pageIndex + 1} / {totalPages}
                </span>
              )}
            </div>
          </div>

          {/* Target Name (BOLD) */}
          <div
            className="rounded-xl border border-[#CBD5E1] px-4 py-2.5 text-center space-y-1"
            style={{ backgroundColor: 'rgba(248, 250, 253, 0.92)' }}
          >
            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-bold"
              style={{ color: '#000000' }}
            >
              <Target className="w-4 h-4 text-[#FF7A00]" />
              <span>اسم الهدف (Nom)</span>
            </div>
            <h2
              className="font-black leading-snug break-words"
              style={{
                color: '#000000',
                fontSize: '22px',
                textAlign: 'center',
                margin: 0,
              }}
            >
              {item.title}
            </h2>
          </div>

          {/* Metadata Row: Type | Employee | Period */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div
              className="rounded-xl border border-[#CBD5E1] px-3 py-2"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.94)', color: '#000000' }}
            >
              <div className="text-[11px] font-semibold" style={{ color: '#000000' }}>
                النوع (Type)
              </div>
              <div className="mt-0.5 text-sm font-bold" style={{ color: '#000000' }}>
                {item.typeLabel}
              </div>
            </div>
            <div
              className="rounded-xl border border-[#CBD5E1] px-3 py-2"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.94)', color: '#000000' }}
            >
              <div
                className="text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                style={{ color: '#000000' }}
              >
                <User className="w-3.5 h-3.5 text-[#1A3A7A]" />
                <span>الموظف (Employé)</span>
              </div>
              <div className="mt-0.5 text-sm font-bold break-words" style={{ color: '#000000' }}>
                {item.employeeName}
              </div>
            </div>
            <div
              className="rounded-xl border border-[#CBD5E1] px-3 py-2"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.94)', color: '#000000' }}
            >
              <div
                className="text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                style={{ color: '#000000' }}
              >
                <Calendar className="w-3.5 h-3.5 text-[#1A3A7A]" />
                <span>الفترة ({item.periodLabel})</span>
              </div>
              <div className="mt-0.5 text-xs font-bold tabular-nums" style={{ color: '#000000' }}>
                {hasPeriod
                  ? `${item.startDateFormatted} → ${item.endDateFormatted}`
                  : 'غير محددة'}
              </div>
            </div>
          </div>

          {/* Goal & Current KPIs */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-xl border-2 border-[#1A3A7A]/35 px-4 py-3 text-center"
              style={{
                backgroundColor: '#EEF4FC',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div className="text-xs font-bold" style={{ color: '#000000' }}>
                الهدف المطلوب (Objectif)
              </div>
              <div
                className="mt-1 text-[22px] font-black tabular-nums"
                style={{ color: '#000000' }}
              >
                {item.goalFormatted}
              </div>
            </div>
            <div
              className="rounded-xl border-2 border-[#FF7A00]/45 px-4 py-3 text-center"
              style={{
                backgroundColor: '#FFF4E8',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div className="text-xs font-bold" style={{ color: '#000000' }}>
                القيمة الحالية (Actuel)
              </div>
              <div
                className="mt-1 text-[22px] font-black tabular-nums"
                style={{ color: '#000000' }}
              >
                {item.currentFormatted}
              </div>
            </div>
          </div>

          {/* Progress Bar Block */}
          <div
            className="rounded-xl border border-[#CBD5E1] p-3.5 space-y-2"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.96)', color: '#000000' }}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold" style={{ color: '#000000' }}>
                نسبة التحقيق (Pourcentage)
              </span>
              <span
                className="text-[26px] font-black leading-none tabular-nums"
                style={{ color: '#000000' }}
              >
                {clampedPct}%
              </span>
            </div>

            <div
              className="w-full h-5 rounded-full overflow-hidden border border-[#94A3B8]"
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

            <div className="flex items-center justify-between gap-2 text-sm font-bold pt-0.5">
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: '#000000' }}
              >
                {item.achieved ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>تم تحقيق الهدف بنجاح</span>
                  </>
                ) : (
                  <span>باقي (Reste) : {item.remainingFormatted}</span>
                )}
              </span>
              {item.daysLeftText && (
                <span className="text-xs font-semibold tabular-nums" style={{ color: '#000000' }}>
                  {item.daysLeftText}
                </span>
              )}
            </div>
          </div>

          {/* Reward & Status */}
          <div className="grid grid-cols-3 gap-2.5">
            <div
              className="rounded-xl border border-amber-300 px-3.5 py-2.5 col-span-2 flex items-center gap-2"
              style={{
                backgroundColor: '#FFFBEB',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <Gift className="w-5 h-5 text-[#FF7A00] shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold" style={{ color: '#000000' }}>
                  المكافأة (Récompense)
                </div>
                <div className="text-sm font-bold break-words" style={{ color: '#000000' }}>
                  {item.reward && item.reward.trim() ? item.reward : 'غير محددة'}
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-center"
              style={{ backgroundColor: 'rgba(248, 250, 253, 0.96)' }}
            >
              <div className="text-[11px] font-semibold" style={{ color: '#000000' }}>
                الحالة (Statut)
              </div>
              <div className="mt-1 flex items-center justify-center">
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-bold border ${item.statusClass}`}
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
            className="rounded-xl border border-[#CBD5E1] px-4 py-2.5 min-h-[60px]"
            style={{ backgroundColor: 'rgba(248, 250, 253, 0.96)', color: '#000000' }}
          >
            <div className="text-xs font-bold mb-1" style={{ color: '#000000' }}>
              الوصف (Description)
            </div>
            <p
              className="text-sm leading-relaxed whitespace-pre-wrap break-words"
              style={{ color: '#000000', margin: 0 }}
            >
              {item.description && item.description.trim()
                ? item.description
                : 'لا توجد ملاحظات إضافية.'}
            </p>
          </div>
        </div>

        {/* Signatures Zone — transparent thin borders, >10mm above footer */}
        <div
          className="print-signatures grid grid-cols-2 gap-5 pt-2.5 border-t border-dashed border-[#94A3B8]"
          style={{ position: 'relative', zIndex: 10, color: '#000000', background: 'transparent' }}
        >
          <div
            className="signature-box rounded-xl border border-[#94A3B8] px-4 pt-2 pb-10 text-center"
            style={{ background: 'transparent' }}
          >
            <div className="text-xs font-bold" style={{ color: '#000000' }}>
              توقيع الموظف (Employé)
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: '#000000' }}>
              {item.employeeName}
            </div>
          </div>
          <div
            className="signature-box rounded-xl border border-[#94A3B8] px-4 pt-2 pb-10 text-center"
            style={{ background: 'transparent' }}
          >
            <div className="text-xs font-bold" style={{ color: '#000000' }}>
              توقيع المدير (Directeur)
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: '#000000' }}>
              {company.name || 'STE BELHAJ SUD'}
            </div>
          </div>
        </div>
      </div>

      {/* Official STE BELHAJ SUD Footer over official golden wave image */}
      <div
        className="print-footer official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35] print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]"
        style={{
          backgroundColor: 'transparent',
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
        }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
