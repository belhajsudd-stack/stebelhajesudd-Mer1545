import React from 'react';
import { BusinessDocument, Client, Language, Product } from '../types';
import {
  EffectiveCompanyInfo,
  OFFICIAL_LETTERHEAD_URL,
} from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import {
  MISSING_PRICE_MESSAGE,
  ResolvedDocumentItem,
  computeDocumentFinancials,
} from '../utils/documentTotals';
import {
  amountToFrenchDH,
  formatAmount2,
  formatAmount3,
  formatPrice4,
  formatQty3,
  getDocumentClosingSentence,
} from '../utils/frenchNumbers';

/**
 * Estimate rendered row height in pixels on A4 portrait so pagination
 * never splits a product line or overflows the bottom wave.
 */
function estimateDocumentRowHeightPx(item: ResolvedDocumentItem): number {
  const nameLen = (item.name || '').trim().length;
  const wrappedLines = Math.max(1, Math.ceil(nameLen / 38));
  const warningExtra = item.missingPrice ? 15 : 0;
  return Math.max(32, 12 + wrappedLines * 20 + warningExtra);
}

/**
 * Split document line items across A4 pages.
 * - Intermediate pages hold only the product table (no totals, no "Arrêtée...", no footer).
 * - The last page holds the remaining rows + "Arrêtée..." + Totals + Stamp + Legal footer.
 */
export function paginateDocumentItems(
  items: ResolvedDocumentItem[],
  hasMissingPrices = false
): ResolvedDocumentItem[][] {
  if (items.length === 0) return [[]];

  const warningOverhead = hasMissingPrices ? 38 : 0;
  // Safe row-area height budgets for A4 (190x277mm) content frame
  const page1WithSummary = Math.max(120, 315 - warningOverhead);
  const page1NoSummary = Math.max(200, 515 - warningOverhead);
  const contWithSummary = Math.max(180, 415 - warningOverhead);
  const contNoSummary = Math.max(260, 615 - warningOverhead);

  const rowHeights = items.map((it) => estimateDocumentRowHeightPx(it));
  const totalHeight = rowHeights.reduce((sum, h) => sum + h, 0);

  if (totalHeight <= page1WithSummary) {
    return [items];
  }

  const pages: ResolvedDocumentItem[][] = [];
  let cursor = 0;

  while (cursor < items.length) {
    const isFirstPage = pages.length === 0;
    const maxWithSummary = isFirstPage ? page1WithSummary : contWithSummary;
    const maxNoSummary = isFirstPage ? page1NoSummary : contNoSummary;

    const remainingHeight = rowHeights
      .slice(cursor)
      .reduce((sum, h) => sum + h, 0);

    if (remainingHeight <= maxWithSummary) {
      pages.push(items.slice(cursor));
      break;
    }

    let used = 0;
    let end = cursor;
    while (end < items.length) {
      const nextH = rowHeights[end];
      if (end > cursor && used + nextH > maxNoSummary) {
        break;
      }
      used += nextH;
      end += 1;
    }

    // Keep at least 1 product row for the final page so Totals always accompany product rows
    if (end >= items.length && end - cursor > 1) {
      end = items.length - 1;
    }

    pages.push(items.slice(cursor, end));
    cursor = end;

    if (cursor >= items.length) {
      pages.push([]);
    }
  }

  return pages;
}

interface OfficialDocumentSheetProps {
  doc: BusinessDocument;
  company: EffectiveCompanyInfo;
  products?: Product[];
  matchedClient?: Client;
  language: Language;
  copyLabel?: string;
  compactPreview?: boolean;
  tvaRateOverride?: number;
  pageNumber?: number;
  totalPages?: number;
  itemsOverride?: ResolvedDocumentItem[];
  itemStartIndex?: number;
  t: (fr: string, ar: string, en: string) => string;
}

export const OfficialDocumentSheet: React.FC<OfficialDocumentSheetProps> = ({
  doc,
  company,
  products = [],
  matchedClient,
  compactPreview = false,
  tvaRateOverride,
  pageNumber = 1,
  totalPages = 1,
  itemsOverride,
  itemStartIndex = 0,
}) => {
  const fin = computeDocumentFinancials(doc, products);
  const tvaRate =
    typeof tvaRateOverride === 'number'
      ? Math.max(0, Math.min(100, tvaRateOverride))
      : fin.tvaRate;

  const displayedItems = itemsOverride ?? fin.items;
  const isFirstPage = pageNumber <= 1;
  const isLastPage = pageNumber >= totalPages;

  const montantHT = Math.round(fin.subtotal * 100) / 100;
  const montantTVA = Math.round(montantHT * (tvaRate / 100) * 100) / 100;
  const montantTTC = Math.round((montantHT + fin.deliveryFee + montantTVA) * 100) / 100;

  const closingSentence = getDocumentClosingSentence(doc.type);
  const amountWords =
    fin.hasMissingPrices && montantTTC === 0
      ? MISSING_PRICE_MESSAGE
      : amountToFrenchDH(montantTTC);

  const clientAddress = [doc.address || matchedClient?.address, doc.city || matchedClient?.city]
    .filter(Boolean)
    .join(', ');
  const clientPhone = doc.phone || matchedClient?.phone || '';
  const clientIce = matchedClient?.ice?.trim() || '';

  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';

  return (
    <div
      dir="ltr"
      className={`print-only-sheet print-only-a4 relative mx-auto w-full bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] ${
        compactPreview ? 'max-w-[520px] text-[9.5px]' : 'max-w-[780px] text-[14px]'
      } print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none`}
    >
      {/* 100% Exact Official PDF Letterhead (top header/wave & bottom wave band) */}
      <img
        src={letterheadUrl}
        alt="Entête officiel STE BELHAJ SUD NEGOCES"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill z-0"
      />

      {/* Clean center mask + centered 420px watermark at 6% opacity */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-[15.6%] bottom-[24.2%] left-0 right-0 bg-white z-[1] flex items-center justify-center overflow-hidden"
      >
        <img
          src={watermarkUrl}
          alt=""
          className={`object-contain opacity-[0.06] ${
            compactPreview ? 'w-[280px] max-w-[280px]' : 'w-[420px] max-w-[420px]'
          }`}
        />
      </div>

      {/* Content area positioned cleanly below top wave */}
      <div className="absolute top-[16%] bottom-[13.5%] left-[4%] right-[4%] z-10 flex flex-col justify-start">
        {/* Top right page indicator only — document number & date stay saved in system */}
        <div className={`flex items-center justify-end ${compactPreview ? 'mt-[2px]' : 'mt-[4px]'}`}>
          <div
            className={`shrink-0 rounded-md border border-[#94A3B8] bg-white px-2.5 text-center font-semibold tabular-nums whitespace-nowrap ${
              compactPreview ? 'py-0.5 text-[8.5px]' : 'py-1 text-[13px]'
            }`}
          >
            Page {pageNumber} / {totalPages}
          </div>
        </div>

        {/* Left Client box (5 lines: À :, Name bold, Address, Tél, ICE) + Right Client box — shown on Page 1 */}
        {isFirstPage && (
          <div className={`grid grid-cols-12 items-stretch ${compactPreview ? 'gap-1.5 mt-1' : 'gap-2.5 mt-1.5'}`}>
            <div className="col-span-5">
              <div className="h-full rounded-md border border-[#64748B] bg-white/85 flex flex-col justify-between overflow-hidden">
                <div className={compactPreview ? 'px-2 py-1 leading-tight' : 'px-3 py-1.5 leading-snug'}>
                  <div
                    className={`font-semibold text-[#475569] ${
                      compactPreview ? 'text-[7.5px]' : 'text-[11.5px]'
                    }`}
                  >
                    À :
                  </div>
                  <div
                    className={`font-bold text-[#111827] uppercase ${
                      compactPreview ? 'text-[9px]' : 'text-[13px]'
                    }`}
                  >
                    {doc.partyName}
                  </div>
                  <div
                    className={`text-[#334155] ${
                      compactPreview ? 'text-[7.5px]' : 'text-[11.5px]'
                    }`}
                  >
                    {clientAddress || '—'}
                  </div>
                  <div
                    className={`text-[#334155] tabular-nums ${
                      compactPreview ? 'text-[7.5px]' : 'text-[11.5px]'
                    }`}
                  >
                    Tél : {clientPhone || '—'}
                  </div>
                </div>
                <div
                  className={`border-t border-[#94A3B8] bg-[#F8FAFC]/80 text-[#111827] font-semibold tabular-nums flex justify-start ${
                    compactPreview ? 'px-2 py-0.5 text-[7.5px]' : 'px-3 py-0.5 text-[11.5px]'
                  }`}
                >
                  ICE : {clientIce || '—'}
                </div>
              </div>
            </div>

            <div className="col-span-7">
              <div className="h-full rounded-md border border-[#64748B] bg-white/85 flex flex-col justify-between overflow-hidden">
                <div className={compactPreview ? 'px-2.5 py-1' : 'px-3 py-1.5'}>
                  <div
                    className={`font-bold text-[#111827] text-center uppercase ${
                      compactPreview ? 'text-[10px]' : 'text-[14.5px]'
                    }`}
                  >
                    {doc.partyName}
                  </div>
                  <div
                    className={`text-[#334155] mt-0.5 leading-snug ${
                      compactPreview ? 'text-[8px]' : 'text-[12.5px]'
                    }`}
                  >
                    {clientAddress || '—'}
                  </div>
                  {clientPhone && (
                    <div
                      className={`text-[#334155] tabular-nums ${
                        compactPreview ? 'text-[8px]' : 'text-[12.5px]'
                      }`}
                    >
                      Tél : {clientPhone}
                    </div>
                  )}
                </div>
                <div
                  className={`border-t border-[#94A3B8] bg-[#F8FAFC]/80 text-[#111827] font-semibold tabular-nums flex justify-end ${
                    compactPreview ? 'px-2.5 py-0.5 text-[8px]' : 'px-3 py-0.5 text-[12.5px]'
                  }`}
                >
                  ICE : {clientIce || '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Missing price warning banner (only on Page 1 when any variant has price 0) */}
        {isFirstPage && fin.hasMissingPrices && (
          <div
            className={`rounded-md border border-red-400 bg-red-50 text-red-700 font-bold text-center ${
              compactPreview ? 'mt-1.5 px-2 py-1 text-[7.5px]' : 'mt-2 px-3 py-1.5 text-[11.5px]'
            }`}
          >
            ⚠ {MISSING_PRICE_MESSAGE}
          </div>
        )}

        {/* DYNAMIC TRANSPARENT TABLE — watermark shows clearly through every row */}
        <div
          className={`rounded-md border border-[#64748B] overflow-hidden bg-transparent ${
            compactPreview ? 'mt-1.5' : isFirstPage ? 'mt-2.5' : 'mt-1.5'
          }`}
        >
          {/* Header row */}
          <div
            className={`grid grid-cols-[7%_47%_14%_15%_17%] items-center bg-[#E2E6EC]/85 border-b border-[#64748B] font-bold text-[#111827] ${
              compactPreview ? 'text-[8.5px] min-h-[24px]' : 'text-[13px] min-h-[34px]'
            }`}
          >
            <div className={`border-r border-[#94A3B8] text-center bg-transparent ${compactPreview ? 'p-1' : 'px-[8px] py-[6px]'}`}>
              N°
            </div>
            <div className={`border-r border-[#94A3B8] text-start bg-transparent ${compactPreview ? 'p-1' : 'px-[8px] py-[6px]'}`}>
              Désignation
            </div>
            <div className={`border-r border-[#94A3B8] text-end bg-transparent ${compactPreview ? 'p-1' : 'px-[8px] py-[6px]'}`}>
              Quantité
            </div>
            <div className={`border-r border-[#94A3B8] text-end bg-transparent ${compactPreview ? 'p-1' : 'px-[8px] py-[6px]'}`}>
              Prix HT
            </div>
            <div className={`text-end bg-transparent ${compactPreview ? 'p-1' : 'px-[8px] py-[6px]'}`}>Total</div>
          </div>

          {/* Transparent real product rows (break-inside-avoid) */}
          <div className="flex flex-col divide-y divide-[#CBD5E1] bg-transparent">
            {displayedItems.map((it, idx) => (
              <div
                key={itemStartIndex + idx}
                className={`break-inside-avoid grid grid-cols-[7%_47%_14%_15%_17%] items-center text-[#111827] bg-transparent ${
                  compactPreview ? 'text-[8.5px] min-h-[24px]' : 'text-[13.5px] min-h-[32px]'
                }`}
              >
                <div
                  className={`border-r border-[#CBD5E1] text-center tabular-nums font-medium self-stretch flex items-center justify-center bg-transparent ${
                    compactPreview ? 'p-1' : 'px-[8px] py-[5px]'
                  }`}
                >
                  {itemStartIndex + idx + 1}
                </div>
                <div
                  className={`border-r border-[#CBD5E1] text-start font-medium leading-snug self-stretch flex flex-col justify-center bg-transparent ${
                    compactPreview ? 'p-1' : 'px-[8px] py-[5px]'
                  }`}
                >
                  <div>{it.name}</div>
                  {it.missingPrice && (
                    <div className="text-red-600 font-bold text-[0.8em] mt-0.5">
                      {MISSING_PRICE_MESSAGE}
                    </div>
                  )}
                </div>
                <div
                  className={`border-r border-[#CBD5E1] text-end tabular-nums self-stretch flex items-center justify-end bg-transparent ${
                    compactPreview ? 'p-1' : 'px-[8px] py-[5px]'
                  }`}
                >
                  {formatQty3(it.qty)}
                </div>
                <div
                  className={`border-r border-[#CBD5E1] text-end tabular-nums self-stretch flex items-center justify-end bg-transparent ${
                    compactPreview ? 'p-1' : 'px-[8px] py-[5px]'
                  } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                >
                  {formatPrice4(it.unitPrice)}
                </div>
                <div
                  className={`text-end tabular-nums font-semibold self-stretch flex items-center justify-end bg-transparent ${
                    compactPreview ? 'p-1' : 'px-[8px] py-[5px]'
                  } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                >
                  {formatAmount3(it.lineTotal)}
                </div>
              </div>
            ))}

            {/* 2 small transparent handwriting rows — only on the last page */}
            {isLastPage &&
              Array.from({ length: 2 }).map((_, emptyIdx) => (
                <div
                  key={`empty-${emptyIdx}`}
                  aria-hidden="true"
                  className={`grid grid-cols-[7%_47%_14%_15%_17%] bg-transparent ${
                    compactPreview ? 'h-[18px]' : 'h-[24px]'
                  }`}
                >
                  <div className="border-r border-[#CBD5E1] bg-transparent">&nbsp;</div>
                  <div className="border-r border-[#CBD5E1] bg-transparent">&nbsp;</div>
                  <div className="border-r border-[#CBD5E1] bg-transparent">&nbsp;</div>
                  <div className="border-r border-[#CBD5E1] bg-transparent">&nbsp;</div>
                  <div className="bg-transparent">&nbsp;</div>
                </div>
              ))}
          </div>
        </div>

        {/* BOTTOM SUMMARY + STAMP BOX — ONLY on the LAST page (no middle Taux/H.T/T.v.a table) */}
        {isLastPage && (
          <div className={`shrink-0 ${compactPreview ? 'mt-3 space-y-2' : 'mt-[20px] space-y-2.5'}`}>
            <div className={`grid grid-cols-12 items-start ${compactPreview ? 'gap-2' : 'gap-4'}`}>
              {/* Left: "Arrêtée la présente..." + amount in French words */}
              <div
                className={`col-span-7 rounded-md bg-transparent py-1.5 pr-1 ${
                  compactPreview ? 'pl-[6px]' : 'ml-[10px] pl-[10px]'
                }`}
              >
                <div
                  className={`font-bold text-[#111827] underline underline-offset-2 leading-snug ${
                    compactPreview ? 'text-[8.5px]' : 'text-[14px]'
                  }`}
                >
                  {closingSentence} :
                </div>
                <div
                  className={`font-extrabold mt-1 leading-snug ${
                    fin.hasMissingPrices && montantTTC === 0 ? 'text-red-600' : 'text-[#111827]'
                  } ${compactPreview ? 'text-[9px]' : 'text-[14px]'}`}
                >
                  {amountWords}
                </div>
                {fin.deliveryFee > 0 && (
                  <div
                    className={`text-[#475569] mt-0.5 ${
                      compactPreview ? 'text-[7.5px]' : 'text-[12px]'
                    }`}
                  >
                    (Dont livraison : {formatAmount2(fin.deliveryFee)} DH)
                  </div>
                )}
              </div>

              {/* Right ONLY: 3 stacked aligned boxes (Montant H.T / Montant T.V.A / Montant T.T.C) */}
              <div className={`col-span-5 flex flex-col ${compactPreview ? 'gap-0.5' : 'gap-1.5'}`}>
                <div
                  className={`rounded-md border border-[#94A3B8] bg-white/85 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-2.5 py-1 text-[14px]'
                  }`}
                >
                  <span className="font-bold text-[#334155]">Montant H.T</span>
                  <span className="font-bold text-[#111827]">{formatAmount2(montantHT)}</span>
                </div>
                <div
                  className={`rounded-md border border-[#94A3B8] bg-white/85 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-2.5 py-1 text-[14px]'
                  }`}
                >
                  <span className="font-bold text-[#334155]">Montant T.V.A</span>
                  <span className="font-bold text-[#111827]">{formatAmount2(montantTVA)}</span>
                </div>
                <div
                  className={`rounded-md border border-[#0B3D91] bg-[#F8FAFC]/90 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1.5 text-[14px]'
                  }`}
                >
                  <span className="font-bold text-[#0B3D91]">Montant T.T.C</span>
                  <span className="font-bold text-[#0B3D91]">{formatAmount2(montantTTC)}</span>
                </div>
              </div>
            </div>

            {/* Free space for handwritten stamp & signature */}
            <div className={compactPreview ? 'h-[46px] flex justify-end items-center' : 'h-[60px] flex justify-end items-center'}>
              {doc.signatureDataUrl ? (
                <img
                  src={doc.signatureDataUrl}
                  alt=""
                  className={compactPreview ? 'h-10 object-contain' : 'h-14 object-contain'}
                />
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Legal Footer — ONLY on the LAST page (3 forced lines, 11px, #0B3D91, exact bold keywords) */}
      {isLastPage && (
        <div
          className={`official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] bg-gradient-to-b from-[#fcd79e] via-[#ffdda4] to-[#ffe49e] ${
            compactPreview
              ? 'h-[8.8%] min-h-[42px] px-1.5 py-1 text-[7.2px] leading-[1.35]'
              : 'h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35]'
          } print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]`}
        >
          <OfficialFooterText info={company} />
        </div>
      )}
    </div>
  );
};
