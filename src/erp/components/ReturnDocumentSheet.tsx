import React from 'react';
import { ReturnItemLine, ReturnRecord } from '../types';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { amountToFrenchDH, formatAmount2, formatInvoiceDate } from '../utils/frenchNumbers';
import { formatDocNumberDisplay } from '../utils/docCounters';
const RETURN_ROWS_FIRST_PAGE = 17;
const RETURN_ROWS_CONT_PAGE = 21;
const RETURN_LAST_MAX_SINGLE = 10;
const RETURN_LAST_MAX_MULTI = 13;

export function paginateReturnItems(items: ReturnItemLine[]): ReturnItemLine[][] {
  if (!items || items.length === 0) return [[]];
  if (items.length <= RETURN_LAST_MAX_SINGLE) return [items];

  const pages: ReturnItemLine[][] = [];
  let idx = 0;

  while (idx < items.length) {
    const isFirst = pages.length === 0;
    const remaining = items.length - idx;
    const maxNonLast = isFirst ? RETURN_ROWS_FIRST_PAGE : RETURN_ROWS_CONT_PAGE;
    const maxLast = isFirst ? RETURN_LAST_MAX_SINGLE : RETURN_LAST_MAX_MULTI;

    if (remaining <= maxLast) {
      pages.push(items.slice(idx));
      break;
    }

    let take = maxNonLast;
    if (remaining <= maxNonLast) {
      // Split so totals + signatures fit on the next page without leaving it empty
      take = Math.max(1, remaining - 1);
    }
    pages.push(items.slice(idx, idx + take));
    idx += take;
  }

  return pages;
}

export function getReturnItemsForPrint(record: ReturnRecord): ReturnItemLine[] {
  if (Array.isArray(record.items) && record.items.length > 0) {
    return record.items;
  }
  // Backward compatibility for legacy single-item return records stored in localStorage
  const rawName = record.productName || '';
  const parenMatch = rawName.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  const cleanName = parenMatch ? parenMatch[1].trim() : rawName;
  const variantSize = parenMatch ? parenMatch[2].trim() : '';
  const cond: ReturnItemLine['condition'] =
    record.condition === 'Endommagé'
      ? 'Défectueux'
      : record.condition === 'Défectueux' ||
          record.condition === 'Ouvert' ||
          record.condition === 'Cassé'
        ? record.condition
        : 'Bon état';

  return [
    {
      productId: record.productId,
      productName: cleanName || rawName,
      variantSize,
      unit: variantSize || 'PIECE',
      qty: record.qty || 1,
      unitPrice: record.unitPrice || 0,
      lineTotal: record.totalAmount || (record.qty || 1) * (record.unitPrice || 0),
      condition: cond,
    },
  ];
}

interface ReturnDocumentSheetProps {
  record: ReturnRecord;
  company: EffectiveCompanyInfo;
  pageNumber: number;
  totalPages: number;
  itemsOverride: ReturnItemLine[];
  itemStartIndex: number;
}

export const ReturnDocumentSheet: React.FC<ReturnDocumentSheetProps> = ({
  record,
  company,
  pageNumber,
  totalPages,
  itemsOverride,
  itemStartIndex,
}) => {
  const isFirstPage = pageNumber === 1;
  const isLastPage = pageNumber === totalPages;

  const formattedNumber = formatDocNumberDisplay('Bon Retour', record.number, record.date);
  const formattedDate = formatInvoiceDate(record.date);
  const isSupplier = record.returnType === 'Fournisseur';
  const partyLabel = isSupplier ? 'Fournisseur' : 'Client';
  const decisionLabel =
    record.decision ||
    (record.refundMethod === 'Cash'
      ? 'Remboursement'
      : record.refundMethod === 'Échange'
        ? 'Échange'
        : 'Avoir');

  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const totalAmount = Number(record.totalAmount) || 0;
  const amountWords = amountToFrenchDH(totalAmount);

  const conditionBadgeClass = (cond: ReturnItemLine['condition']) => {
    switch (cond) {
      case 'Bon état':
        return 'text-emerald-800 bg-emerald-50 border-emerald-200';
      case 'Ouvert':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'Cassé':
      case 'Défectueux':
      default:
        return 'text-red-800 bg-red-50 border-red-200';
    }
  };

  return (
    <div
      dir="ltr"
      className="print-only-sheet print-only-a4 print-page relative mx-auto w-full max-w-[780px] bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] text-[13px] print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none"
    >
      {/* Official STE BELHAJ SUD NEGOCES Letterhead on EVERY page */}
      <img
        src={letterheadUrl}
        alt="Entête officiel STE BELHAJ SUD NEGOCES"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill z-0"
      />

      {/* Clean center mask + subtle centered watermark */}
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

      {/* Main content area strictly above golden wave footer */}
      <div
        className="print-content absolute top-[16%] bottom-[15%] left-[4%] right-[4%] z-10 flex flex-col justify-start"
      >
        {isFirstPage ? (
          <>
            {/* Top title row */}
            <div className="print-header-info grid grid-cols-12 items-stretch gap-2 mt-[6px]">
              <div className="col-span-6 rounded-sm border border-[#0B3D91] bg-transparent px-2.5 py-[4px] text-center font-extrabold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center text-[13px]">
                BON DE RETOUR N° : {formattedNumber}
              </div>
              <div className="col-span-3 rounded-sm border border-[#0B3D91] bg-transparent px-2 py-[4px] text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center text-[12.5px]">
                Date : {formattedDate}
              </div>
              <div className="col-span-3 rounded-sm border border-[#0B3D91] bg-transparent px-2 py-[4px] text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center text-[12.5px]">
                Page {pageNumber} / {totalPages}
              </div>
            </div>

            {/* Client / Fournisseur + Document d'origine + Motif */}
            <div className="grid grid-cols-12 items-stretch gap-2.5 mt-2">
              <div className="col-span-5 flex flex-col gap-1.5">
                <div className="rounded-md border border-[#64748B] bg-white/90 px-3 py-1.5 leading-snug">
                  <div className="text-[10.5px] font-semibold text-[#475569]">
                    Document d&apos;origine :
                  </div>
                  <div className="text-[12px] font-bold text-[#111827] tabular-nums">
                    {record.sourceDocNumber || '—'}
                  </div>
                </div>
                <div className="rounded-md border border-[#64748B] bg-white/90 px-3 py-1.5 leading-snug">
                  <div className="text-[10.5px] font-semibold text-[#475569]">
                    Motif du retour :
                  </div>
                  <div className="text-[12px] font-bold text-[#111827]">
                    {record.reason || '—'}
                  </div>
                </div>
              </div>

              <div className="col-span-7 flex flex-col gap-1.5">
                <div className="flex-1 rounded-md border border-[#0B3D91] bg-white/90 flex flex-col items-center justify-center px-3 py-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-[#475569]">
                    {partyLabel}
                  </div>
                  <div className="font-bold text-[#111827] text-center uppercase leading-tight text-[14.5px]">
                    {record.clientName}
                  </div>
                  {(record.partyCity || record.partyPhone) && (
                    <div className="text-[11px] text-[#475569] mt-0.5 tabular-nums">
                      {[record.partyCity, record.partyPhone].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
                <div className="rounded-md border border-[#0B3D91] bg-white/90 flex items-center justify-center px-3 py-1.5 tabular-nums">
                  <span className="font-bold text-[#111827] text-[12px]">
                    ICE : {record.partyIce || '—'}
                  </span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex justify-end mb-2 mt-[6px]">
            <div className="rounded-sm border border-[#0B3D91] bg-white px-3 py-[3px] text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center text-[13px]">
              Page {pageNumber} / {totalPages}
            </div>
          </div>
        )}

        {/* Table of returned products */}
        <div className={`${isFirstPage ? 'mt-3' : 'mt-1'} flex-1`}>
          <table className="w-full border-collapse border border-[#0B3D91] bg-white/95 text-[11.5px]">
            <thead>
              <tr className="bg-[#E2E6EC] text-[#0F2A4A] border-b border-[#0B3D91]">
                <th className="border-r border-[#94A3B8] py-1.5 px-1.5 text-center font-bold w-[34px]">
                  N°
                </th>
                <th className="border-r border-[#94A3B8] py-1.5 px-2 text-start font-bold">
                  Désignation
                </th>
                <th className="border-r border-[#94A3B8] py-1.5 px-1.5 text-center font-bold w-[60px]">
                  Unité
                </th>
                <th className="border-r border-[#94A3B8] py-1.5 px-1.5 text-center font-bold w-[52px]">
                  Qté
                </th>
                <th className="border-r border-[#94A3B8] py-1.5 px-2 text-end font-bold w-[82px]">
                  Prix Unit.
                </th>
                <th className="border-r border-[#94A3B8] py-1.5 px-2 text-end font-bold w-[88px]">
                  Montant
                </th>
                <th className="py-1.5 px-1.5 text-center font-bold w-[84px]">
                  État
                </th>
              </tr>
            </thead>
            <tbody>
              {itemsOverride.map((it, idx) => {
                const rowNum = itemStartIndex + idx + 1;
                return (
                  <tr
                    key={`${rowNum}-${it.productId}`}
                    className="border-b border-[#CBD5E1] last:border-b-0 break-inside-avoid"
                  >
                    <td className="border-r border-[#CBD5E1] py-1.5 px-1.5 text-center tabular-nums text-[#475569]">
                      {rowNum}
                    </td>
                    <td className="border-r border-[#CBD5E1] py-1.5 px-2 font-semibold text-[#111827] leading-tight">
                      {it.productName}
                    </td>
                    <td className="border-r border-[#CBD5E1] py-1.5 px-1.5 text-center font-semibold text-[#111827] uppercase">
                      {it.unit || it.variantSize || 'PIECE'}
                    </td>
                    <td className="border-r border-[#CBD5E1] py-1.5 px-1.5 text-center font-bold tabular-nums text-[#111827]">
                      {it.qty}
                    </td>
                    <td className="border-r border-[#CBD5E1] py-1.5 px-2 text-end tabular-nums text-[#111827]">
                      {formatAmount2(it.unitPrice)}
                    </td>
                    <td className="border-r border-[#CBD5E1] py-1.5 px-2 text-end font-bold tabular-nums text-[#111827]">
                      {formatAmount2(it.lineTotal)}
                    </td>
                    <td className="py-1 px-1 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${conditionBadgeClass(
                          it.condition
                        )}`}
                      >
                        {it.condition}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Last page summary: Decision + Total + Observation + Signatures */}
        {isLastPage && (
          <div className="shrink-0 mt-3 space-y-2.5">
            <div className="grid grid-cols-12 items-start gap-3">
              {/* Left: Decision & Notes */}
              <div className="col-span-7 space-y-2">
                <div className="rounded-sm border border-[#0B3D91] bg-white/95 px-3 py-2">
                  <div className="text-[10.5px] font-bold uppercase text-[#475569]">
                    Décision retenue
                  </div>
                  <div className="text-[13px] font-extrabold text-[#0F2A4A] mt-0.5">
                    {decisionLabel}
                  </div>
                </div>
                {record.notes && (
                  <div className="rounded-sm border border-[#94A3B8] bg-white/95 px-3 py-1.5">
                    <div className="text-[10.5px] font-bold uppercase text-[#475569]">
                      Observation / Note
                    </div>
                    <div className="text-[11.5px] text-[#111827] whitespace-pre-wrap leading-snug mt-0.5">
                      {record.notes}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Total du retour */}
              <div className="col-span-5">
                <div className="rounded-sm border border-[#0B3D91] bg-[#F8FAFC] px-3 py-2.5 flex items-center justify-between tabular-nums">
                  <span className="font-extrabold text-[13px] text-[#000000]">
                    Total du retour
                  </span>
                  <span className="font-extrabold text-[15px] text-[#000000]">
                    {formatAmount2(totalAmount)} DH
                  </span>
                </div>
              </div>
            </div>

            {/* Amount in French words */}
            <div className="px-1">
              <div className="font-bold text-[#111827] underline underline-offset-2 text-[12px]">
                Arrêté le présent Bon de Retour à la somme de :
              </div>
              <div className="font-extrabold text-[#111827] text-[12.5px] mt-0.5">
                {amountWords}
              </div>
            </div>

            {/* Two signature zones */}
            <div className="print-signatures grid grid-cols-2 gap-4 pt-1 mb-5">
              <div className="signature-box rounded-sm border border-[#94A3B8] bg-transparent h-[66px] px-3 py-1.5 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[#0F2A4A] text-center">
                  Signature {partyLabel}
                </span>
                <span className="text-[9.5px] text-[#64748B] text-center">
                  Cachet &amp; Signature
                </span>
              </div>
              <div className="signature-box rounded-sm border border-[#94A3B8] bg-transparent h-[66px] px-3 py-1.5 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[#0F2A4A] text-center">
                  Signature STE BELHAJ SUD
                </span>
                <span className="text-[9.5px] text-[#64748B] text-center">
                  Cachet &amp; Signature
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Official Legal Footer — on EVERY page */}
      <div
        className="print-footer official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35] print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]"
        style={{ backgroundColor: 'transparent' }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
