import React from 'react';
import { ContractKind, ContractPaymentCycle, ContractRecord } from '../types';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { amountToFrenchDH, formatInvoiceDate } from '../utils/frenchNumbers';
import { amountToArabicDH } from './ExpenseVoucherSheet';

export const CONTRACT_TYPE_META: Record<
  ContractKind,
  { ar: string; fr: string; badgeClass: string; defaultClauses: string }
> = {
  Distribution: {
    ar: 'عقد توزيع',
    fr: 'CONTRAT DE DISTRIBUTION',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    defaultClauses:
      'يلتزم الطرف الأول بتوفير البضاعة والمنتجات المتفق عليها بالجودة المطلوبة وفي الآجال المحددة.\nيلتزم الطرف الثاني بتوزيع وتسويق المنتجات داخل المنطقة المحددة واحترام سقف الائتمان وآجال الأداء المتفق عليها.',
  },
  Approvisionnement: {
    ar: 'عقد تموين',
    fr: "CONTRAT D'APPROVISIONNEMENT",
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    defaultClauses:
      'يلتزم الطرف الثاني بتموين الطرف الأول بالبضاعة والمواد حسب الطلبات والكميات الدورية المتفق عليها وبأسعار ثابتة أو متفق عليها مسبقاً.\nيلتزم الطرف الأول بأداء المستحقات حسب طريقة الأداء المحددة بعد تسلم البضاعة ومطابقتها.',
  },
  Location: {
    ar: 'عقد كراء',
    fr: 'CONTRAT DE LOCATION',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    defaultClauses:
      'يضع الطرف الأول العقار أو المعدات موضوع العقد رهن إشارة الطرف الثاني للاستعمال المهني أو التجاري فقط.\nيلتزم الطرف الثاني بأداء واجب الكراء في وقته والحفاظ على العين المكتراة في حالة جيدة.',
  },
  Travail: {
    ar: 'عقد عمل',
    fr: 'CONTRAT DE TRAVAIL',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    defaultClauses:
      'يلتزم الأجير بأداء المهام الموكلة إليه بكل أمانة وإتقان واحترام النظام الداخلي وأوقات العمل للشركة.\nتلتزم الشركة بأداء الأجر الشهري المتفق عليه وضمان الحقوق القانونية المعمول بها في قانون الشغل المغربي.',
  },
  Partenariat: {
    ar: 'عقد شراكة',
    fr: 'CONTRAT DE PARTENARIAT',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    defaultClauses:
      'يتفق الطرفان على التعاون التجاري والتسويقي المشترك لتحقيق الأهداف المحددة وفق مبدأ الشفافية وحسن النية.\nتُحدد نسب المشاركة أو العمولات وآجال التسوية بموجب الملاحق الموقعة بين الطرفين.',
  },
  Maintenance: {
    ar: 'عقد صيانة',
    fr: 'CONTRAT DE MAINTENANCE',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    defaultClauses:
      'يلتزم مقدم الخدمة بإجراء الصيانة الدورية والوقائية والتدخل عند الأعطال في الآجال المتفق عليها.\nيلتزم الطرف الأول بتسهيل الولوج للمعدات وأداء مستحقات الصيانة في تواريخها المحددة.',
  },
};

export const PAYMENT_CYCLE_LABELS: Record<ContractPaymentCycle, { ar: string; fr: string }> = {
  Mensuel: { ar: 'شهري', fr: 'Mensuel' },
  Trimestriel: { ar: 'كل 3 أشهر', fr: 'Trimestriel' },
  Annuel: { ar: 'سنوي', fr: 'Annuel' },
  Unique: { ar: 'دفعة واحدة', fr: 'Paiement unique' },
};

export function getContractNumber(c: ContractRecord, idx?: number): string {
  if (c.number && c.number.trim()) return c.number.trim();
  const digits = (c.id || '').replace(/\D+/g, '');
  const year = (c.startDate || c.contractDate || '').slice(0, 4) || String(new Date().getFullYear());
  if (digits.length > 0 && digits.length <= 6) {
    return `CNT ${digits.padStart(6, '0')} / ${year}`;
  }
  return `CNT ${String((idx ?? 0) + 1).padStart(6, '0')} / ${year}`;
}

export function getContractKind(c: ContractRecord): ContractKind {
  if (c.contractType) return c.contractType;
  if (c.partyType === 'Fournisseur') return 'Approvisionnement';
  if (c.partyType === 'Employé') return 'Travail';
  return 'Distribution';
}

export function computeDurationMonths(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const s = new Date(startDate);
  const e = new Date(endDate);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) return 0;
  const months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  return Math.max(1, months + (e.getDate() >= s.getDate() ? 0 : -1) || 1);
}

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

interface ContractDocumentSheetProps {
  contract: ContractRecord;
  contractNumber: string;
  company: EffectiveCompanyInfo;
}

const PageShell: React.FC<{
  company: EffectiveCompanyInfo;
  pageNumber: number;
  totalPages: number;
  children: React.ReactNode;
}> = ({ company, pageNumber, totalPages, children }) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';

  return (
    <div
      dir="rtl"
      className="print-only-sheet print-only-a4 relative mx-auto w-full max-w-[780px] bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] text-[11.5px] print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none print:break-after-page last:print:break-after-auto"
    >
      {/* Official STE BELHAJ SUD NEGOCES Letterhead on EVERY page */}
      <img
        src={letterheadUrl}
        alt="Entête officiel STE BELHAJ SUD NEGOCES"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill z-0"
      />

      {/* Clean white middle + subtle watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-[15.6%] bottom-[24.2%] left-0 right-0 bg-white z-[1] flex items-center justify-center overflow-hidden"
      >
        <img
          src={watermarkUrl}
          alt=""
          className="object-contain opacity-[0.05] w-[420px] max-w-[420px]"
        />
      </div>

      {/* Page Indicator */}
      <div className="print-header-info absolute top-[15.9%] left-[4.5%] z-20 rounded border border-[#CBD5E1] bg-transparent px-2.5 py-0.5 text-[10px] font-bold text-[#0F2A4A] tabular-nums">
        Page {pageNumber} / {totalPages}
      </div>

      {/* Page Body */}
      <div className="absolute top-[18%] bottom-[13%] left-[4.5%] right-[4.5%] z-10 flex flex-col gap-3">
        {children}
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

export const ContractDocumentSheet: React.FC<ContractDocumentSheetProps> = ({
  contract,
  contractNumber,
  company,
}) => {
  const kind = getContractKind(contract);
  const typeMeta = CONTRACT_TYPE_META[kind];
  const cycle = contract.paymentCycle || 'Mensuel';
  const amount = Number(contract.contractAmount ?? contract.monthlyCommitment ?? 0);
  const durationMonths = computeDurationMonths(contract.startDate, contract.endDate);
  const clausesText = contract.clauses?.trim() || contract.specialPriceNote?.trim() || typeMeta.defaultClauses;
  const issueDate = formatInvoiceDate(contract.contractDate || contract.startDate);
  const amountFr = amount > 0 ? amountToFrenchDH(amount).replace(/\s*TTC$/i, '') : '—';
  const amountAr = amount > 0 ? `${amountToArabicDH(amount)} فقط لا غير` : '—';

  return (
    <>
      {/* PAGE 1: Parties + Articles 1, 2, 3 */}
      <PageShell company={company} pageNumber={1} totalPages={2}>
        {/* Title Banner */}
        <div className="rounded-md border-2 border-[#0F2A4A] bg-white/95 px-4 py-3 text-center space-y-0.5">
          <div dir="ltr" className="text-[12px] font-extrabold tracking-wider text-[#FF7A00]">
            {typeMeta.fr}
          </div>
          <h2 className="text-[18px] font-extrabold text-[#0F2A4A] leading-tight">
            {typeMeta.ar} — {contract.title || typeMeta.ar}
          </h2>
          <div className="text-[11.5px] font-bold text-[#334155] tabular-nums">
            N° {contractNumber} · التاريخ / Date : {issueDate}
          </div>
        </div>

        {/* Entre les soussignés */}
        <div className="space-y-2">
          <div className="text-[11.5px] font-extrabold text-[#0F2A4A] border-b border-[#CBD5E1] pb-1">
            بين الموقعين أسفله / ENTRE LES SOUSSIGNÉS :
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Party 1: STE BELHAJ SUD NEGOCES */}
            <div className="rounded-md border border-[#0F2A4A]/40 bg-[#F8FAFD]/95 p-3 space-y-1">
              <div className="text-[10px] font-extrabold text-[#FF7A00]">الطرف الأول / PREMIÈRE PARTIE</div>
              <div className="text-[13px] font-extrabold text-[#0F2A4A]">{company.name || 'STE BELHAJ SUD NEGOCES'}</div>
              <div className="text-[10.5px] text-[#334155] tabular-nums">
                ICE : <strong>{company.ice || '—'}</strong>
              </div>
              <div className="text-[10.5px] text-[#334155]">
                العنوان : {company.address || '—'} {company.city || ''}
              </div>
              <div className="text-[10.5px] text-[#334155] tabular-nums">
                الهاتف : {company.phone || '—'}
              </div>
              <div className="text-[10.5px] text-[#334155]">
                الممثل القانوني : <strong>الإدارة العامة</strong>
              </div>
            </div>

            {/* Party 2: Client / Supplier / Partner */}
            <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3 space-y-1">
              <div className="text-[10px] font-extrabold text-[#1A3A7A]">الطرف الثاني / DEUXIÈME PARTIE</div>
              <div className="text-[13px] font-extrabold text-[#0F2A4A]">{contract.partyName}</div>
              <div className="text-[10.5px] text-[#334155] tabular-nums">
                ICE / CIN : <strong>{contract.partyIce || '—'}</strong>
              </div>
              <div className="text-[10.5px] text-[#334155]">
                العنوان : {contract.partyAddress || '—'}
              </div>
              <div className="text-[10.5px] text-[#334155] tabular-nums">
                الهاتف : {contract.partyPhone || '—'}
              </div>
              <div className="text-[10.5px] text-[#334155]">
                الممثل القانوني : <strong>{contract.representative || '—'}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Article 1: Objet */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3 space-y-1">
          <h3 className="text-[12.5px] font-extrabold text-[#0F2A4A]">
            البند 1 : موضوع العقد / Article 1 : Objet du contrat
          </h3>
          <p className="text-[11px] leading-relaxed text-[#1F2937]">
            يهدف هذا العقد إلى تنظيم علاقة <strong>{typeMeta.ar} ({typeMeta.fr})</strong> بين الطرف الأول
            <strong> {company.name || 'STE BELHAJ SUD NEGOCES'} </strong> والطرف الثاني
            <strong> {contract.partyName}</strong>، وذلك بخصوص: {contract.title || typeMeta.ar}.
            {contract.commitmentText && (
              <> الالتزام / السقف المتفق عليه: <strong>{contract.commitmentText}</strong>.</>
            )}
          </p>
        </div>

        {/* Article 2: Durée */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3 space-y-1">
          <h3 className="text-[12.5px] font-extrabold text-[#0F2A4A]">
            البند 2 : مدة العقد / Article 2 : Durée du contrat
          </h3>
          <p className="text-[11px] leading-relaxed text-[#1F2937] tabular-nums">
            يسري مفعول هذا العقد ابتداءً من تاريخ <strong>{formatInvoiceDate(contract.startDate)}</strong> إلى غاية{' '}
            <strong>{formatInvoiceDate(contract.endDate)}</strong>، أي لمدة{' '}
            <strong>{durationMonths > 0 ? `${durationMonths} شهر` : 'محددة باتفاق الطرفين'}</strong>.
            يكون العقد قابلاً للتجديد بموافقة كتابية صريحة من الطرفين قبل انتهاء مدته بثلاثين (30) يوماً على الأقل.
          </p>
        </div>

        {/* Article 3: Montant et paiement */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3 space-y-1.5">
          <h3 className="text-[12.5px] font-extrabold text-[#0F2A4A]">
            البند 3 : مبلغ العقد وطريقة الدفع / Article 3 : Montant et modalités de paiement
          </h3>
          <div className="grid grid-cols-2 gap-3 rounded bg-[#FFF7ED] border border-[#FF7A00]/40 p-2.5 text-[11px]">
            <div>
              <div className="text-[10px] font-semibold text-[#9A3412]">المبلغ المتفق عليه / Montant</div>
              <div className="text-[16px] font-extrabold text-[#C2410C] tabular-nums mt-0.5">
                {amount > 0 ? fmtDH(amount) : 'حسب الطلبات / الفواتير'}
              </div>
              {amount > 0 && (
                <>
                  <div className="text-[10px] font-semibold text-[#0F2A4A] mt-0.5">{amountAr}</div>
                  <div dir="ltr" className="text-[9.5px] italic text-[#475569] text-right">{amountFr}</div>
                </>
              )}
            </div>
            <div className="flex flex-col justify-center">
              <div className="text-[10px] font-semibold text-[#9A3412]">طريقة الدفع / Périodicité</div>
              <div className="text-[13px] font-extrabold text-[#0F2A4A] mt-0.5">
                {PAYMENT_CYCLE_LABELS[cycle].ar} ({PAYMENT_CYCLE_LABELS[cycle].fr})
              </div>
              {contract.specialPriceNote && (
                <div className="text-[10px] text-[#475569] mt-0.5">{contract.specialPriceNote}</div>
              )}
            </div>
          </div>
        </div>
      </PageShell>

      {/* PAGE 2: Articles 4, 5, 6 + Signatures */}
      <PageShell company={company} pageNumber={2} totalPages={2}>
        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFD] px-4 py-2 flex items-center justify-between text-[11px] font-bold text-[#0F2A4A]">
          <span>تابع {typeMeta.ar} — {contract.partyName}</span>
          <span className="tabular-nums">N° {contractNumber}</span>
        </div>

        {/* Article 4: Obligations des parties */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3.5 space-y-1.5">
          <h3 className="text-[12.5px] font-extrabold text-[#0F2A4A]">
            البند 4 : التزامات الطرفين والشروط الخاصة / Article 4 : Obligations des parties
          </h3>
          <div className="text-[11px] leading-relaxed text-[#1F2937] whitespace-pre-line">
            {clausesText}
          </div>
        </div>

        {/* Article 5: Résiliation */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3.5 space-y-1">
          <h3 className="text-[12.5px] font-extrabold text-[#0F2A4A]">
            البند 5 : فسخ العقد / Article 5 : Résiliation
          </h3>
          <p className="text-[11px] leading-relaxed text-[#1F2937]">
            يمكن لأي طرف فسخ هذا العقد في حالة إخلال الطرف الآخر بالتزاماته الجوهرية، وذلك بعد إشعار كتابي رسمي
            يُمنح بموجبه أجل خمسة عشر (15) يوماً لتسوية الوضعية. في حالة الفسخ، تظل جميع المستحقات المالية المترتبة
            عن الفترة السابقة واجبة الأداء فوراً.
          </p>
        </div>

        {/* Article 6: Litiges */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3.5 space-y-1">
          <h3 className="text-[12.5px] font-extrabold text-[#0F2A4A]">
            البند 6 : النزاعات والمحكمة المختصة / Article 6 : Litiges et juridiction compétente
          </h3>
          <p className="text-[11px] leading-relaxed text-[#1F2937]">
            يخضع هذا العقد للقوانين الجاري بها العمل في المملكة المغربية. وفي حالة نشوء أي نزاع حول تفسير أو تنفيذ
            أحد بنوده، يسعى الطرفان إلى حله ودياً؛ وإن تعذر ذلك، يُعرض النزاع على المحكمة التجارية المختصة بمقر
            الشركة.
          </p>
        </div>

        {/* Additional Notes */}
        {contract.notes && (
          <div className="rounded-md border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-[11px] text-amber-900">
            <strong>ملاحظات إضافية / Notes :</strong> {contract.notes}
          </div>
        )}

        <div className="flex-1 min-h-[16px]" />

        {/* Date & Signatures */}
        <div className="space-y-3">
          <div className="text-[11px] font-bold text-[#0F2A4A] text-center tabular-nums">
            حرر في {company.city || 'أكادير / مراكش'} بتاريخ : {issueDate} — في نسختين أصليتين بيد كل طرف نسخة
          </div>

          <div className="print-signatures grid grid-cols-2 gap-6">
            <div className="signature-box rounded-md border-2 border-[#0F2A4A]/40 bg-transparent p-3 text-center min-h-[115px] flex flex-col justify-between">
              <div>
                <div className="text-[12px] font-extrabold text-[#0F2A4A]">الطرف الأول / Première Partie</div>
                <div className="text-[10.5px] text-[#475569]">{company.name || 'STE BELHAJ SUD NEGOCES'}</div>
              </div>
              <div className="text-[10px] text-[#94A3B8] border-t border-dashed border-[#CBD5E1] pt-1.5">
                التوقيع والختم / Signature & Cachet
              </div>
            </div>

            <div className="signature-box rounded-md border-2 border-[#0F2A4A]/40 bg-transparent p-3 text-center min-h-[115px] flex flex-col justify-between">
              <div>
                <div className="text-[12px] font-extrabold text-[#0F2A4A]">الطرف الثاني / Deuxième Partie</div>
                <div className="text-[10.5px] text-[#475569]">{contract.partyName}</div>
              </div>
              <div className="text-[10px] text-[#94A3B8] border-t border-dashed border-[#CBD5E1] pt-1.5">
                التوقيع والختم / Lu et approuvé
              </div>
            </div>
          </div>
        </div>
      </PageShell>
    </>
  );
};
