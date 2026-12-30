import React from 'react';
import { DeliveryStatus, DeliveryTask } from '../types';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { formatInvoiceDate } from '../utils/frenchNumbers';
import { formatDocNumberDisplay } from '../utils/docCounters';

export const DELIVERY_STATUS_META: Record<
  DeliveryStatus,
  { ar: string; fr: string; badgeClass: string }
> = {
  'Sorti': {
    ar: 'خرج للتوصيل',
    fr: 'Sorti',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  'En Route': {
    ar: 'في الطريق',
    fr: 'En route',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'Arrivé': {
    ar: 'وصل',
    fr: 'Arrivé',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  'Livré': {
    ar: 'تم التوصيل',
    fr: 'Livré',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  'En attente': {
    ar: 'معلق',
    fr: 'En attente',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  'Annulé': {
    ar: 'ملغي',
    fr: 'Annulé',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
  },
};

export function getDisplayDeliveryNumber(task: DeliveryTask, fallbackIdx?: number): string {
  if (task.deliveryNumber && task.deliveryNumber.trim()) return task.deliveryNumber.trim();
  const bn = (task.bonNumber || '').trim();
  const m = bn.match(/(\d+)/);
  const year = (task.deliveryDate || '').slice(0, 4) || new Date().getFullYear();
  if (m) {
    return `LIV ${m[1].padStart(6, '0')} / ${year}`;
  }
  const seq = typeof fallbackIdx === 'number' ? fallbackIdx + 1 : 1;
  return `LIV ${String(seq).padStart(6, '0')} / ${year}`;
}

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

function parseFallbackItems(summary: string): Array<{ name: string; qty: number; unitPrice: number }> {
  if (!summary || !summary.trim()) return [];
  return summary
    .split(/[,،·\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^(.*?)\s*[x×]\s*(\d+(?:\.\d+)?)$/i);
      if (m) return { name: m[1].trim(), qty: Number(m[2]) || 1, unitPrice: 0 };
      const m2 = part.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(.*)$/i);
      if (m2) return { name: m2[2].trim(), qty: Number(m2[1]) || 1, unitPrice: 0 };
      return { name: part, qty: 1, unitPrice: 0 };
    });
}

interface DeliveryVoucherSheetProps {
  task: DeliveryTask;
  deliveryNumber: string;
  displayDate: string;
  company: EffectiveCompanyInfo;
}

export const DeliveryVoucherSheet: React.FC<DeliveryVoucherSheetProps> = ({
  task,
  deliveryNumber,
  displayDate,
  company,
}) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const statusMeta = DELIVERY_STATUS_META[task.status] || DELIVERY_STATUS_META['Sorti'];

  const itemsList =
    Array.isArray(task.items) && task.items.length > 0
      ? task.items
      : parseFallbackItems(task.itemsSummary);

  const productsTotal = itemsList.reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0),
    0
  );
  const deliveryCost = Math.max(0, Number(task.priceTotal) || 0);
  const bearerCost = task.costBearer === 'مجاني' ? 0 : deliveryCost;
  const grandTotal = productsTotal > 0 ? productsTotal + (task.costBearer === 'الزبون' ? bearerCost : 0) : bearerCost;

  const linkedRef =
    task.linkedDocNumber?.trim() ||
    (task.bonNumber ? formatDocNumberDisplay('Bon Livraison', task.bonNumber) : '—');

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
          <div>
            <h2 className="text-[17px] font-extrabold text-[#0F2A4A] leading-tight">
              وصل توصيل
            </h2>
            <div dir="ltr" className="text-[11.5px] font-bold text-[#FF7A00] tracking-wide">
              BON DE LIVRAISON
            </div>
          </div>
          <div className="text-end tabular-nums">
            <div className="inline-block rounded border border-[#0F2A4A] bg-[#F8FAFD] px-3 py-1 text-[13px] font-extrabold text-[#0F2A4A]">
              N° {deliveryNumber}
            </div>
            <div className="text-[10.5px] text-[#475569] mt-1">
              {formatInvoiceDate(displayDate)} — {task.scheduledTime || '—'}
            </div>
          </div>
        </div>

        {/* Client & Linked Document Info */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-bold text-[#64748B]">العميل / Client</div>
            <div className="text-[14px] font-extrabold text-[#0F2A4A]">{task.clientName}</div>
            <div className="text-[11px] text-[#334155] tabular-nums">
              الهاتف / Tél : <strong>{task.phone || '—'}</strong>
            </div>
            <div className="text-[11px] text-[#334155]">
              العنوان / Adresse : {task.city}{task.address ? ` — ${task.address}` : ''}
            </div>
          </div>

          <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-3.5 py-2.5 space-y-1">
            <div className="text-[10px] font-bold text-[#64748B]">تفاصيل التوصيل / Expédition</div>
            <div className="text-[11px] text-[#334155] tabular-nums">
              الوثيقة المرتبطة : <strong className="text-[#0F2A4A]">{linkedRef}</strong>
            </div>
            <div className="text-[11px] text-[#334155]">
              السائق / Chauffeur : <strong className="text-[#0F2A4A]">{task.driverName || '—'}</strong>
            </div>
            <div className="text-[11px] text-[#334155]">
              الوسيلة : <strong>{task.method || 'سيارة الشركة'}</strong> · الحالة : <strong>{statusMeta.ar}</strong>
            </div>
          </div>
        </div>

        {/* Products Table */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 overflow-hidden">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                <th className="py-2 px-2.5 text-center w-10">N°</th>
                <th className="py-2 px-3 text-right">المنتج / Désignation</th>
                <th className="py-2 px-2.5 text-center w-20">الكمية / Qté</th>
                <th className="py-2 px-2.5 text-left w-24">سعر الوحدة</th>
                <th className="py-2 px-3 text-left w-28">المجموع</th>
              </tr>
            </thead>
            <tbody>
              {itemsList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-[#64748B]">
                    {task.itemsSummary || '—'}
                  </td>
                </tr>
              ) : (
                itemsList.map((it, idx) => {
                  const lineTotal = (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
                  return (
                    <tr key={`${it.name}-${idx}`} className="border-b border-[#E2E8F0] last:border-0">
                      <td className="py-1.5 px-2.5 text-center tabular-nums text-[#64748B]">{idx + 1}</td>
                      <td className="py-1.5 px-3 font-semibold text-[#0F2A4A]">{it.name}</td>
                      <td className="py-1.5 px-2.5 text-center font-bold tabular-nums">{it.qty}</td>
                      <td className="py-1.5 px-2.5 text-left tabular-nums">
                        {it.unitPrice > 0 ? fmtDH(it.unitPrice) : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-left font-bold tabular-nums">
                        {lineTotal > 0 ? fmtDH(lineTotal) : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Note to driver if present */}
        {task.note && (
          <div className="rounded-md border border-amber-300 bg-amber-50/90 px-3.5 py-2 text-[11px] text-amber-900">
            <strong>ملاحظة للسائق / Note :</strong> {task.note}
          </div>
        )}

        {/* Cost Summary */}
        <div className="flex justify-end">
          <div className="w-full max-w-[310px] rounded-md border border-[#CBD5E1] bg-white/95 overflow-hidden text-[11.5px] tabular-nums">
            {productsTotal > 0 && (
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#E2E8F0]">
                <span className="text-[#475569]">مجموع المنتجات</span>
                <strong className="text-[#0F2A4A]">{fmtDH(productsTotal)}</strong>
              </div>
            )}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#E2E8F0]">
              <span className="text-[#475569]">
                تكلفة التوصيل ({task.costBearer || 'الزبون'})
              </span>
              <strong className="text-[#0F2A4A]">
                {task.costBearer === 'مجاني' ? 'مجاني (0 درهم)' : fmtDH(deliveryCost)}
              </strong>
            </div>
            <div className="flex items-center justify-between px-3 py-2 bg-[#FFF4E8] text-[#C2410C] font-extrabold text-[13px]">
              <span>المجموع الإجمالي / Total</span>
              <span>{fmtDH(grandTotal)}</span>
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-[16px]" />

        {/* Signatures */}
        <div className="print-signatures grid grid-cols-2 gap-5 mb-5">
          <div className="signature-box rounded-md border border-[#94A3B8] bg-transparent p-3 text-center min-h-[96px] flex flex-col justify-between">
            <div>
              <div className="text-[11.5px] font-bold text-[#0F2A4A]">السائق / Chauffeur</div>
              <div className="text-[10.5px] text-[#475569] mt-0.5">{task.driverName || '—'}</div>
            </div>
            <div className="text-[9.5px] text-[#94A3B8] border-t border-dashed border-[#CBD5E1] pt-1">
              التوقيع / Signature
            </div>
          </div>
          <div className="signature-box rounded-md border border-[#94A3B8] bg-transparent p-3 text-center min-h-[96px] flex flex-col justify-between">
            <div>
              <div className="text-[11.5px] font-bold text-[#0F2A4A]">العميل — تم الاستلام</div>
              <div className="text-[10px] text-[#64748B] mt-0.5">Reçu conforme / Signature Client</div>
            </div>
            <div className="text-[9.5px] text-[#94A3B8] border-t border-dashed border-[#CBD5E1] pt-1">
              {task.clientName}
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
