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
  formatInvoiceDate,
  formatOfficialDocNumber,
  getDocumentClosingSentence,
  getDocumentTitleLabel,
} from '../utils/frenchNumbers';
import { formatPaymentWithRef } from '../utils/paymentHelpers';

/** Strip standalone word PIECE / PIÈCE / PIECES / PIÈCES from Designation so it appears only in Unité */
function cleanDesignationWithoutPiece(name: string): string {
  return (name || '')
    .replace(/\(\s*PI[EÈ]CES?\s*\)/gi, '')
    .replace(/\bPI[EÈ]CES?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
}

function resolveDisplayUnit(item: ResolvedDocumentItem): string {
  const fromItem = (item.unit || '').trim().toUpperCase();
  if (fromItem === 'PIÈCE' || fromItem === 'PIECES' || fromItem === 'PIÈCES') return 'PIECE';
  if (fromItem) return fromItem;
  if (/\bPI[EÈ]CES?\b/i.test(item.name || '')) return 'PIECE';
  return 'PIECE';
}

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
  // Safe row-area height budgets for A4 (190x277mm) content frame (accounting for 3 stacked top-right boxes)
  const page1WithSummary = Math.max(120, 270 - warningOverhead);
  const page1NoSummary = Math.max(200, 470 - warningOverhead);
  const contWithSummary = Math.max(180, 370 - warningOverhead);
  const contNoSummary = Math.max(260, 570 - warningOverhead);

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

  // Build per-rate TVA recap cleanly so 1 or multiple distinct TVA rates appear accurately
  const hasMultipleProductRates =
    new Set(
      fin.items
        .map((it) => (typeof it.tvaRate === 'number' ? it.tvaRate : tvaRate))
        .filter((r) => Number.isFinite(r) && r >= 0)
    ).size > 1;

  const getItemTvaRate = (it: ResolvedDocumentItem): number => {
    if (typeof tvaRateOverride === 'number' && tvaRateOverride === 0) return 0;
    if (hasMultipleProductRates && typeof it.tvaRate === 'number' && it.tvaRate >= 0) {
      return it.tvaRate;
    }
    return tvaRate;
  };

  const tvaBuckets = new Map<number, number>();
  if (fin.items.length > 0) {
    for (const it of fin.items) {
      const rate = getItemTvaRate(it);
      const lineHT = Math.round(it.lineTotal * 100) / 100;
      tvaBuckets.set(rate, Math.round(((tvaBuckets.get(rate) || 0) + lineHT) * 100) / 100);
    }
  } else {
    const rawBase = Math.round(fin.subtotal * 100) / 100;
    tvaBuckets.set(tvaRate, rawBase);
  }

  const tvaRecapRows = Array.from(tvaBuckets.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([rate, baseHT]) => {
      const roundedBase = Math.round(baseHT * 100) / 100;
      const tvaVal = Math.round(roundedBase * (rate / 100) * 100) / 100;
      return { rate, baseHT: roundedBase, tvaAmount: tvaVal };
    });

  const montantHT = Math.round(
    tvaRecapRows.reduce((sum, r) => sum + r.baseHT, 0) * 100
  ) / 100;
  const montantTVA = Math.round(
    tvaRecapRows.reduce((sum, r) => sum + r.tvaAmount, 0) * 100
  ) / 100;
  const montantTTC = Math.round((montantHT + fin.deliveryFee + montantTVA) * 100) / 100;

  const docTitle = getDocumentTitleLabel(doc.type);
  const formattedNumber = formatOfficialDocNumber(doc);
  const formattedDate = formatInvoiceDate(doc.date);
  const closingSentence = getDocumentClosingSentence(doc.type);
  const amountWords =
    fin.hasMissingPrices && montantTTC === 0
      ? MISSING_PRICE_MESSAGE
      : amountToFrenchDH(montantTTC);

  const clientCity = (doc.city || matchedClient?.city || '').trim() || 'Marrakech';
  const displayPaymentText = formatPaymentWithRef(
    doc.payment,
    doc.paymentReference,
    'invoice'
  );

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
        {/* Single clean horizontal row right above the client block: Document N° | Agadir, Le | Page X / Y */}
        <div
          className={`grid grid-cols-12 items-stretch ${
            compactPreview ? 'mt-[2px] gap-1.5' : 'mt-[6px] gap-2'
          }`}
        >
          <div
            className={`col-span-5 rounded-sm border border-[#0B3D91] bg-white px-2 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
              compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
            }`}
          >
            {docTitle} N° : {formattedNumber}
          </div>
          <div
            className={`col-span-4 rounded-sm border border-[#0B3D91] bg-white px-2 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
              compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
            }`}
          >
            Agadir, Le : {formattedDate}
          </div>
          <div
            className={`col-span-3 rounded-sm border border-[#0B3D91] bg-white px-2 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
              compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
            }`}
          >
            Page {pageNumber} / {totalPages}
          </div>
        </div>

        {/* Left: 2 stacked small boxes (Adresse clients + Mode de paiement) | Right: Client name ONLY centered bold */}
        {isFirstPage && (
          <div className={`grid grid-cols-12 items-stretch ${compactPreview ? 'gap-1.5 mt-1' : 'gap-2.5 mt-1.5'}`}>
            <div className={`col-span-5 flex flex-col ${compactPreview ? 'gap-1' : 'gap-1.5'}`}>
              {/* Box 1: Adresse clients (ville seulement, Marrakech par défaut) */}
              <div
                className={`rounded-md border border-[#64748B] bg-white/85 ${
                  compactPreview ? 'px-2 py-1 leading-tight' : 'px-3 py-1.5 leading-snug'
                }`}
              >
                <div
                  className={`font-semibold text-[#475569] ${
                    compactPreview ? 'text-[7.5px]' : 'text-[11.5px]'
                  }`}
                >
                  Adresse clients :
                </div>
                <div
                  className={`font-bold text-[#111827] ${
                    compactPreview ? 'text-[8.5px]' : 'text-[12.5px]'
                  }`}
                >
                  {clientCity}
                </div>
              </div>

              {/* Box 2: Mode de paiement (+ N° / Réf selon le mode) */}
              <div
                className={`rounded-md border border-[#64748B] bg-white/85 ${
                  compactPreview ? 'px-2 py-1 leading-tight' : 'px-3 py-1.5 leading-snug'
                }`}
              >
                <div
                  className={`font-semibold text-[#475569] ${
                    compactPreview ? 'text-[7.5px]' : 'text-[11.5px]'
                  }`}
                >
                  Mode de paiement :
                </div>
                <div
                  className={`font-bold text-[#111827] tabular-nums ${
                    compactPreview ? 'text-[8.5px]' : 'text-[12.5px]'
                  }`}
                >
                  {displayPaymentText}
                </div>
              </div>
            </div>

            <div className="col-span-7">
              <div className="h-full rounded-md border border-[#64748B] bg-white/85 flex items-center justify-center px-3 py-2">
                <div
                  className={`font-bold text-[#111827] text-center uppercase ${
                    compactPreview ? 'text-[11px]' : 'text-[16px]'
                  }`}
                >
                  {doc.partyName}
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

        {/* DYNAMIC TRANSPARENT TABLE — 6 columns, no horizontal lines for empty rows */}
        <div
          className={`rounded-md border border-[#0B3D91] overflow-hidden bg-transparent ${
            compactPreview ? 'mt-1.5' : isFirstPage ? 'mt-2.5' : 'mt-1.5'
          }`}
        >
          {/* Header row: N° / Designation / Unité / Qté / Prix Unit. / Montant H.T */}
          <div
            className={`grid grid-cols-[7%_43%_10%_10%_14%_16%] items-center bg-[#E2E6EC]/90 border-b border-[#0B3D91] font-bold text-[#0F2A4A] ${
              compactPreview ? 'text-[7.5px] min-h-[22px]' : 'text-[12px] min-h-[32px]'
            }`}
          >
            <div className={`border-r border-[#94A3B8] text-center bg-transparent whitespace-nowrap ${compactPreview ? 'px-0.5 py-1' : 'px-1 py-[6px]'}`}>
              N°
            </div>
            <div className={`border-r border-[#94A3B8] text-start bg-transparent ${compactPreview ? 'px-1 py-1' : 'px-2 py-[6px]'}`}>
              Designation
            </div>
            <div className={`border-r border-[#94A3B8] text-center bg-transparent whitespace-nowrap ${compactPreview ? 'px-0.5 py-1' : 'px-1 py-[6px]'}`}>
              Unité
            </div>
            <div className={`border-r border-[#94A3B8] text-center bg-transparent whitespace-nowrap ${compactPreview ? 'px-0.5 py-1' : 'px-1 py-[6px]'}`}>
              Qté
            </div>
            <div className={`border-r border-[#94A3B8] text-end bg-transparent whitespace-nowrap ${compactPreview ? 'px-0.5 py-1' : 'px-1.5 py-[6px]'}`}>
              Prix Unit.
            </div>
            <div className={`text-end bg-transparent whitespace-nowrap ${compactPreview ? 'px-0.5 py-1' : 'px-1.5 py-[6px]'}`}>
              Montant H.T
            </div>
          </div>

          {/* Real product rows ONLY — no empty rows, no extra horizontal borders */}
          <div className="flex flex-col bg-transparent">
            {displayedItems.map((it, idx) => {
              const isLastRow = idx === displayedItems.length - 1;
              const cleanedName = cleanDesignationWithoutPiece(it.name);
              const displayUnit = resolveDisplayUnit(it);
              const lineHT2 = Math.round(it.lineTotal * 100) / 100;
              return (
                <div
                  key={itemStartIndex + idx}
                  className={`break-inside-avoid grid grid-cols-[7%_43%_10%_10%_14%_16%] items-center text-[#111827] bg-transparent ${
                    isLastRow ? '' : 'border-b border-[#CBD5E1]'
                  } ${
                    compactPreview ? 'text-[7.5px] min-h-[22px]' : 'text-[12px] min-h-[30px]'
                  }`}
                >
                  <div
                    className={`border-r border-[#CBD5E1] text-center tabular-nums font-medium self-stretch flex items-center justify-center bg-transparent ${
                      compactPreview ? 'px-0.5 py-1' : 'px-1 py-[5px]'
                    }`}
                  >
                    {itemStartIndex + idx + 1}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-start font-medium leading-snug self-stretch flex flex-col justify-center bg-transparent ${
                      compactPreview ? 'px-1 py-1' : 'px-2 py-[5px]'
                    }`}
                  >
                    <div>{cleanedName || it.name}</div>
                    {it.missingPrice && (
                      <div className="text-red-600 font-bold text-[0.8em] mt-0.5">
                        {MISSING_PRICE_MESSAGE}
                      </div>
                    )}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-center font-semibold uppercase self-stretch flex items-center justify-center bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-1' : 'px-1 py-[5px]'
                    }`}
                  >
                    {displayUnit}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-center tabular-nums self-stretch flex items-center justify-center bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-1' : 'px-1 py-[5px]'
                    }`}
                  >
                    {formatAmount2(it.qty)}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-end tabular-nums self-stretch flex items-center justify-end bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-1' : 'px-1.5 py-[5px]'
                    } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                  >
                    {formatAmount2(it.unitPrice)}
                  </div>
                  <div
                    className={`text-end tabular-nums font-semibold self-stretch flex items-center justify-end bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-1' : 'px-1.5 py-[5px]'
                    } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                  >
                    {formatAmount2(lineHT2)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* BOTTOM: RÉCAP TVA (left) + TOTALS (right) aligned at same level + SINGLE "Arrêté..." BELOW — LAST page only */}
        {isLastPage && (
          <div className={`shrink-0 ${compactPreview ? 'mt-3 space-y-2' : 'mt-[22px] space-y-3'}`}>
            <div className={`grid grid-cols-12 items-start ${compactPreview ? 'gap-2' : 'gap-4'}`}>
              {/* Left: Récap TVA table | Taux | Base H.T | Montant TVA | */}
              <div className="col-span-6">
                <div className="rounded-sm border border-[#0B3D91] bg-white/90 overflow-hidden">
                  <div
                    className={`grid grid-cols-3 bg-[#E2E6EC] border-b border-[#0B3D91] font-bold text-[#0F2A4A] text-center ${
                      compactPreview ? 'text-[7.5px] py-1' : 'text-[12px] py-1.5'
                    }`}
                  >
                    <div className="border-r border-[#94A3B8]">Taux</div>
                    <div className="border-r border-[#94A3B8]">Base H.T</div>
                    <div>Montant TVA</div>
                  </div>
                  {tvaRecapRows.map((row, idx) => (
                    <div
                      key={row.rate}
                      className={`grid grid-cols-3 text-center tabular-nums text-[#111827] ${
                        idx < tvaRecapRows.length - 1 ? 'border-b border-[#CBD5E1]' : ''
                      } ${
                        compactPreview ? 'text-[8px] py-1' : 'text-[12.5px] py-1.5'
                      }`}
                    >
                      <div className="border-r border-[#CBD5E1] font-semibold">
                        {formatAmount2(row.rate)} %
                      </div>
                      <div className="border-r border-[#CBD5E1]">
                        {formatAmount2(row.baseHT)}
                      </div>
                      <div className="font-semibold">
                        {formatAmount2(row.tvaAmount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Montant H.T / Montant T.V.A / Montant T.T.C */}
              <div className={`col-span-5 col-start-8 flex flex-col ${compactPreview ? 'gap-0.5' : 'gap-1.5'}`}>
                <div
                  className={`rounded-sm border border-[#0B3D91] bg-white/90 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-2.5 py-1 text-[13.5px]'
                  }`}
                >
                  <span className="font-bold text-[#334155]">Montant H.T</span>
                  <span className="font-bold text-[#111827]">{formatAmount2(montantHT)}</span>
                </div>
                <div
                  className={`rounded-sm border border-[#0B3D91] bg-white/90 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-2.5 py-1 text-[13.5px]'
                  }`}
                >
                  <span className="font-bold text-[#334155]">Montant T.V.A</span>
                  <span className="font-bold text-[#111827]">{formatAmount2(montantTVA)}</span>
                </div>
                <div
                  className={`rounded-sm border border-[#0B3D91] bg-[#F8FAFC]/95 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1.5 text-[14px]'
                  }`}
                >
                  <span className="font-bold text-[#0B3D91]">Montant T.T.C</span>
                  <span className="font-bold text-[#0B3D91]">{formatAmount2(montantTTC)}</span>
                </div>
              </div>
            </div>

            {/* Single "Arrêté le présent..." block placed cleanly below totals, above footer */}
            <div className={compactPreview ? 'px-1.5' : 'px-2'}>
              <div
                className={`font-bold text-[#111827] underline underline-offset-2 leading-snug ${
                  compactPreview ? 'text-[8.5px]' : 'text-[14px]'
                }`}
              >
                {closingSentence} :
              </div>
              <div
                className={`font-extrabold mt-0.5 leading-snug ${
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

            {/* Free space for handwritten stamp & signature */}
            <div className={compactPreview ? 'h-[36px] flex justify-end items-center' : 'h-[48px] flex justify-end items-center'}>
              {doc.signatureDataUrl ? (
                <img
                  src={doc.signatureDataUrl}
                  alt=""
                  className={compactPreview ? 'h-8 object-contain' : 'h-12 object-contain'}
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
