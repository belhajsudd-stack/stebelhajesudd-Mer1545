import React from 'react';
import { Client } from '../types';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { amountToFrenchDH, formatInvoiceDate } from '../utils/frenchNumbers';
import { amountToArabicDH } from './ExpenseVoucherSheet';

export interface PaymentReceiptData {
  receiptNumber: string;
  date: string;
  clientName: string;
  clientCity?: string;
  clientPhone?: string;
  clientIce?: string;
  amount: number;
  paymentMode: 'Espèces' | 'Chèque' | 'Virement' | 'Traite';
  chequeNumber?: string;
  chequeDueDate?: string;
  debtBefore: number;
  debtAfter: number;
  collectedBy: string;
}

export interface UnpaidInvoiceRow {
  id: string;
  number: string;
  date: string;
  paymentMode: string;
  totalAmount: number;
  remainingAmount: number;
  status: string;
}

export interface ClientPaymentRow {
  date: string;
  summary: string;
  amount: number;
}

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} DH`;
}

function modeLabelArabic(mode: PaymentReceiptData['paymentMode']): string {
  if (mode === 'Espèces') return 'نقدا';
  if (mode === 'Chèque') return 'شيك';
  if (mode === 'Virement') return 'تحويل بنكي';
  return 'كمبيالة';
}

/* ---------------- A) PAYMENT RECEIPT A4 ---------------- */
export const PaymentReceiptSheet: React.FC<{
  receipt: PaymentReceiptData;
  company: EffectiveCompanyInfo;
}> = ({ receipt, company }) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const displayDate = formatInvoiceDate(receipt.date);
  const amountFr = amountToFrenchDH(receipt.amount).replace(/\s*TTC$/i, '');
  const amountAr = amountToArabicDH(receipt.amount);

  return (
    <div
      dir="ltr"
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

      {/* Body */}
      <div className="absolute top-[16.6%] bottom-[10.5%] left-[5%] right-[5%] z-10 flex flex-col gap-4">
        {/* Title Bar */}
        <div className="rounded-md border-2 border-[#0F2A4A] bg-white/95 px-5 py-3 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[18px] font-extrabold text-[#0F2A4A] leading-tight">
              REÇU DE PAIEMENT
            </h2>
            <div dir="rtl" className="text-[13px] font-bold text-[#FF7A00] mt-0.5">
              وصل أداء
            </div>
          </div>
          <div className="text-right tabular-nums">
            <div className="inline-block rounded border border-[#0F2A4A] bg-[#F8FAFD] px-3 py-1 text-[13px] font-extrabold text-[#0F2A4A]">
              N° {receipt.receiptNumber}
            </div>
            <div className="text-[11px] text-[#475569] mt-1">
              Date : <strong className="text-[#0F2A4A]">{displayDate}</strong>
            </div>
          </div>
        </div>

        {/* Client Info */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-4 py-3 grid grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
              Reçu de / استُلم من العميل
            </div>
            <div className="text-[15px] font-extrabold text-[#0F2A4A] mt-0.5">
              {receipt.clientName}
            </div>
            {receipt.clientCity && (
              <div className="text-[11px] text-[#475569]">{receipt.clientCity}</div>
            )}
          </div>
          <div className="text-right space-y-0.5">
            {receipt.clientPhone && (
              <div className="text-[11px] text-[#475569] tabular-nums">
                Tél : <strong className="text-[#0F2A4A]">{receipt.clientPhone}</strong>
              </div>
            )}
            {receipt.clientIce && (
              <div className="text-[11px] text-[#475569] tabular-nums">
                ICE : <strong className="text-[#0F2A4A]">{receipt.clientIce}</strong>
              </div>
            )}
            <div className="text-[11px] text-[#475569]">
              Encaissé par : <strong className="text-[#0F2A4A]">{receipt.collectedBy}</strong>
            </div>
          </div>
        </div>

        {/* Amount Box (Figures + Letters FR & AR) */}
        <div className="rounded-md border-2 border-[#16A34A] bg-emerald-50/90 px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-800">
              Montant encaissé / المبلغ المؤدى
            </div>
            <div className="text-[12px] font-bold text-[#0F2A4A] leading-snug capitalize">
              {amountFr}
            </div>
            <div dir="rtl" className="text-[12px] font-bold text-[#0F2A4A] text-right leading-snug">
              {amountAr} فقط لا غير
            </div>
          </div>
          <div className="shrink-0 rounded-md border-2 border-[#16A34A] bg-white px-5 py-2.5 text-center tabular-nums">
            <div className="text-[22px] font-extrabold text-emerald-700 leading-none">
              {fmtDH(receipt.amount)}
            </div>
            <div className="text-[9.5px] font-semibold text-[#64748B] mt-1">PAYÉ / مؤدى</div>
          </div>
        </div>

        {/* Payment Mode */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 px-4 py-3 grid grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] font-semibold text-[#64748B]">
              Mode de paiement / طريقة الدفع
            </div>
            <div className="text-[13.5px] font-extrabold text-[#0F2A4A] mt-0.5">
              {receipt.paymentMode} <span className="text-[11px] font-semibold text-[#64748B]">({modeLabelArabic(receipt.paymentMode)})</span>
            </div>
          </div>
          <div className="text-right">
            {receipt.paymentMode === 'Chèque' ? (
              <div className="space-y-0.5 tabular-nums">
                <div className="text-[11.5px] text-[#0F2A4A]">
                  <strong>N° Chèque :</strong> {receipt.chequeNumber || '—'}
                </div>
                <div className="text-[11.5px] text-[#475569]">
                  <strong>Échéance :</strong> {receipt.chequeDueDate ? formatInvoiceDate(receipt.chequeDueDate) : '—'}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-[#64748B] pt-3">
                Règlement partiel / total de créance client
              </div>
            )}
          </div>
        </div>

        {/* Debt Before / Paid / Remaining After */}
        <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
          <div className="rounded-md border border-[#CBD5E1] bg-white/95 p-3">
            <div className="text-[10px] font-semibold text-[#64748B]">
              Dette avant / الدين السابق
            </div>
            <div className="text-[16px] font-extrabold text-[#0F2A4A] mt-1">
              {fmtDH(receipt.debtBefore)}
            </div>
          </div>
          <div className="rounded-md border border-emerald-300 bg-emerald-50/90 p-3">
            <div className="text-[10px] font-semibold text-emerald-800">
              Montant payé / المبلغ المؤدى
            </div>
            <div className="text-[16px] font-extrabold text-emerald-700 mt-1">
              −{fmtDH(receipt.amount)}
            </div>
          </div>
          <div className="rounded-md border border-[#FF7A00] bg-[#FFF7ED] p-3">
            <div className="text-[10px] font-semibold text-[#9A3412]">
              Reste après / الباقي بعد الأداء
            </div>
            <div className="text-[16px] font-extrabold text-[#C2410C] mt-1">
              {fmtDH(receipt.debtAfter)}
            </div>
          </div>
        </div>

        {/* Spacer */}
        <div className="flex-1 min-h-[24px]" />

        {/* Note */}
        <div className="text-[10.5px] text-[#475569] text-center italic border-t border-dashed border-[#CBD5E1] pt-2">
          Ce reçu certifie l’encaissement du montant ci-dessus au profit de STE BELHAJ SUD NEGOCES.
        </div>

        {/* Signatures */}
        <div className="print-signatures grid grid-cols-2 gap-6 mb-5">
          <div className="signature-box rounded-md border border-[#94A3B8] bg-transparent p-3 text-center min-h-[100px] flex flex-col justify-between">
            <div className="text-[11.5px] font-bold text-[#0F2A4A]">
              Signature Client / توقيع العميل
            </div>
            <div className="text-[10px] text-[#64748B] border-t border-dashed border-[#CBD5E1] pt-1">
              {receipt.clientName}
            </div>
          </div>
          <div className="signature-box rounded-md border border-[#94A3B8] bg-transparent p-3 text-center min-h-[100px] flex flex-col justify-between">
            <div className="text-[11.5px] font-bold text-[#0F2A4A]">
              Signature STE BELHAJ SUD / توقيع وختم الشركة
            </div>
            <div className="text-[10px] text-[#64748B] border-t border-dashed border-[#CBD5E1] pt-1">
              Cachet & Signature
            </div>
          </div>
        </div>
      </div>

      {/* Official Footer */}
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

/* ---------------- B) CLIENT STATEMENT A4 ---------------- */
export const ClientStatementSheet: React.FC<{
  client: Client;
  unpaidInvoices: UnpaidInvoiceRow[];
  payments: ClientPaymentRow[];
  company: EffectiveCompanyInfo;
  printDate: string;
}> = ({ client, unpaidInvoices, payments, company, printDate }) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const totalPayments = payments.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const amountFr = amountToFrenchDH(client.debt).replace(/\s*TTC$/i, '');

  return (
    <div
      dir="ltr"
      className="print-only-sheet print-only-a4 relative mx-auto w-full max-w-[780px] bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] text-[11.5px] print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none"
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

      {/* Body */}
      <div className="absolute top-[16.4%] bottom-[10%] left-[4.5%] right-[4.5%] z-10 flex flex-col gap-3">
        {/* Title Bar */}
        <div className="rounded-md border-2 border-[#0F2A4A] bg-white/95 px-4 py-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-extrabold text-[#0F2A4A] leading-tight">
              RELEVÉ DE COMPTE CLIENT
            </h2>
            <div dir="rtl" className="text-[11.5px] font-bold text-[#FF7A00]">
              كشف حساب العميل
            </div>
          </div>
          <div className="text-right text-[11px] tabular-nums">
            <div className="text-[#475569]">
              Édité le : <strong className="text-[#0F2A4A]">{formatInvoiceDate(printDate)}</strong>
            </div>
            <div className="text-[#475569]">
              Depuis : <strong className="text-[#0F2A4A]">{client.debtSince ? formatInvoiceDate(client.debtSince) : '—'}</strong>
            </div>
          </div>
        </div>

        {/* Client + ICE Info */}
        <div className="grid grid-cols-2 gap-3 rounded-md border border-[#CBD5E1] bg-white/95 px-4 py-2.5 text-[11px]">
          <div>
            <div className="text-[9.5px] uppercase font-bold text-[#64748B]">Client</div>
            <div className="text-[14px] font-extrabold text-[#0F2A4A]">{client.name}</div>
            <div className="text-[#475569]">
              {client.address ? `${client.address}, ` : ''}{client.city}
            </div>
          </div>
          <div className="text-right space-y-0.5 tabular-nums">
            <div><strong>ICE :</strong> {client.ice || '—'}</div>
            <div><strong>Tél :</strong> {client.phone || '—'}</div>
            <div><strong>Plafond crédit :</strong> {fmtDH(client.creditLimit)}</div>
          </div>
        </div>

        {/* Unpaid Invoices Table */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 overflow-hidden">
          <div className="bg-[#0F2A4A] text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-between">
            <span>Factures / Documents impayés ({unpaidInvoices.length})</span>
            <span dir="rtl">الفواتير غير المؤداة</span>
          </div>
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-[#F2F6FC] border-b border-[#CBD5E1] text-[#0F2A4A]">
                <th className="py-1.5 px-2.5 text-left">N° Facture</th>
                <th className="py-1.5 px-2 text-left">Date</th>
                <th className="py-1.5 px-2 text-left">Statut</th>
                <th className="py-1.5 px-2 text-right">Montant</th>
                <th className="py-1.5 px-2.5 text-right">Reste à payer</th>
              </tr>
            </thead>
            <tbody>
              {unpaidInvoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-3 text-center text-[#64748B]">
                    Aucune facture impayée enregistrée.
                  </td>
                </tr>
              ) : (
                unpaidInvoices.slice(0, 12).map((inv) => (
                  <tr key={inv.id} className="border-b border-[#E2E8F0] last:border-0">
                    <td className="py-1.5 px-2.5 font-bold text-[#0F2A4A] tabular-nums">{inv.number}</td>
                    <td className="py-1.5 px-2 tabular-nums">{formatInvoiceDate(inv.date)}</td>
                    <td className="py-1.5 px-2">{inv.status}</td>
                    <td className="py-1.5 px-2 text-right tabular-nums">{fmtDH(inv.totalAmount)}</td>
                    <td className="py-1.5 px-2.5 text-right font-bold text-red-700 tabular-nums">{fmtDH(inv.remainingAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Payments History Table */}
        <div className="rounded-md border border-[#CBD5E1] bg-white/95 overflow-hidden">
          <div className="bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-between">
            <span>Historique des paiements ({payments.length})</span>
            <span>Total encaissé : {fmtDH(totalPayments)}</span>
          </div>
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="bg-emerald-50 border-b border-emerald-200 text-emerald-900">
                <th className="py-1.5 px-2.5 text-left">Date</th>
                <th className="py-1.5 px-2 text-left">Détail / Mode</th>
                <th className="py-1.5 px-2.5 text-right">Montant payé</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-3 text-center text-[#64748B]">
                    Aucun paiement enregistré pour ce client.
                  </td>
                </tr>
              ) : (
                payments.slice(0, 10).map((p, idx) => (
                  <tr key={`${p.date}-${idx}`} className="border-b border-[#E2E8F0] last:border-0">
                    <td className="py-1.5 px-2.5 tabular-nums whitespace-nowrap">{formatInvoiceDate(p.date)}</td>
                    <td className="py-1.5 px-2">{p.summary}</td>
                    <td className="py-1.5 px-2.5 text-right font-bold text-emerald-700 tabular-nums">−{fmtDH(p.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Total Debt Summary Box */}
        <div className="rounded-md border-2 border-red-600 bg-red-50/90 px-4 py-3 flex items-center justify-between gap-4">
          <div>
            <div className="text-[10px] font-bold uppercase text-red-800">
              Total dette restante / إجمالي الدين المتبقي
            </div>
            <div className="text-[11px] italic text-[#334155] mt-0.5">
              Arrêté à la somme de : <strong>{amountFr}</strong>
            </div>
          </div>
          <div className="text-[20px] font-extrabold text-red-700 tabular-nums shrink-0">
            {fmtDH(client.debt)}
          </div>
        </div>

        <div className="flex-1 min-h-[12px]" />

        {/* Signatures */}
        <div className="print-signatures grid grid-cols-2 gap-6 mb-5">
          <div className="signature-box rounded-md border border-[#94A3B8] bg-transparent p-2.5 text-center min-h-[76px] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#0F2A4A]">Signature Client</div>
            <div className="text-[9.5px] text-[#64748B] border-t border-dashed border-[#CBD5E1] pt-1">
              Lu et approuvé
            </div>
          </div>
          <div className="signature-box rounded-md border border-[#94A3B8] bg-transparent p-2.5 text-center min-h-[76px] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#0F2A4A]">STE BELHAJ SUD NEGOCES</div>
            <div className="text-[9.5px] text-[#64748B] border-t border-dashed border-[#CBD5E1] pt-1">
              Cachet & Signature
            </div>
          </div>
        </div>
      </div>

      {/* Official Footer */}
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
