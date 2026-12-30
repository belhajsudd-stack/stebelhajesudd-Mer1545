import React from 'react';
import { BusinessDocument, Client, Language, Product } from '../types';
import { EffectiveCompanyInfo } from '../utils/companyInfo';
import { PrintLayout } from './PrintLayout';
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

function resolveDisplayUnit(
  item: ResolvedDocumentItem,
  variantLabel: string,
  matchedProd?: Product
): string {
  const prodUnit = (matchedProd?.unit || item.unit || '').trim();
  const prodUpper = prodUnit.toUpperCase();
  const isGenericPiece =
    !prodUpper ||
    prodUpper === 'PIECE' ||
    prodUpper === 'PIÈCE' ||
    prodUpper === 'PIECES' ||
    prodUpper === 'PIÈCES';

  // If the product has a specific unit (5L, 1L, 20L, 200L, KG, M, L, CARTON, LOT, custom...), show it exactly
  if (!isGenericPiece) {
    return prodUnit;
  }

  // Otherwise if the line item carries a variant capacity like (5L) or (1L), display it in Unité
  if (variantLabel.trim()) {
    return variantLabel.trim();
  }

  return prodUnit || 'PIECE';
}

/**
 * Split a document item name into:
 * - productName (Line 1: bold black)
 * - variantLabel (Line 2: smaller red, e.g. "5L", "1L", "200L", "1Kg")
 */
function splitProductDesignationAndVariant(
  rawName: string,
  fallbackSize?: string
): { productName: string; variantLabel: string } {
  const cleaned = cleanDesignationWithoutPiece(rawName);
  if (!cleaned) {
    return { productName: '', variantLabel: (fallbackSize || '').trim() };
  }

  // Case 1: trailing parenthesized variant e.g. "MOTORXIA 10W-40 CH-4 (5L)"
  const parenMatch = cleaned.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (parenMatch && parenMatch[1].trim() && parenMatch[2].trim()) {
    return {
      productName: parenMatch[1].trim(),
      variantLabel: parenMatch[2].trim(),
    };
  }

  // Case 2: inline parenthesized capacity anywhere e.g. "Motorxia (5L) API SN"
  const anyParenCapacity = cleaned.match(
    /\(\s*(\d+(?:[.,]\d+)?\s*(?:ml|cl|dl|litres?|litre|l|kgs?|kg|gm|g|t|gal|b|u|fl\.?\s*oz))\s*\)/i
  );
  if (anyParenCapacity?.[1]) {
    const withoutParen = cleaned
      .replace(anyParenCapacity[0], ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (withoutParen) {
      return {
        productName: withoutParen,
        variantLabel: anyParenCapacity[1].replace(/\s+/g, '').toUpperCase(),
      };
    }
  }

  // Case 3: trailing unparenthesized capacity e.g. "Motorxia oil 5W30 API SN ACEA A3/B4 1L"
  const trailingCapMatch = cleaned.match(
    /^(.*?)\s+(\d+(?:[.,]\d+)?\s*(?:ml|cl|dl|litres?|litre|l|kgs?|kg|gm|g))\s*$/i
  );
  if (trailingCapMatch && trailingCapMatch[1].trim() && trailingCapMatch[2].trim()) {
    return {
      productName: trailingCapMatch[1].trim(),
      variantLabel: trailingCapMatch[2].replace(/\s+/g, '').toUpperCase(),
    };
  }

  return {
    productName: cleaned,
    variantLabel: (fallbackSize || '').trim(),
  };
}

export const DOCUMENT_SINGLE_PAGE_MAX_ROWS = 12;
export const DOCUMENT_ROWS_PER_PAGE = 18;
export const DOCUMENT_LAST_PAGE_WITH_TOTALS_MAX_ROWS = 15;

/**
 * Automatic A4 pagination keeping content strictly inside 45mm -> 245mm:
 * - <= 12 rows: 1 page (Client box + table + totals + signatures fit safely above the green line)
 * - > 12 rows: 18 rows per page (e.g. 30 rows -> 18 on Page 1, 12 on Page 2)
 * - If the final chunk has > 15 rows, adds a final page solely for totals, amount in words & signatures.
 */
export function paginateDocumentItems(
  items: ResolvedDocumentItem[],
  _hasMissingPrices = false
): ResolvedDocumentItem[][] {
  if (items.length === 0) return [[]];
  if (items.length <= DOCUMENT_SINGLE_PAGE_MAX_ROWS) return [items];

  const pages: ResolvedDocumentItem[][] = [];
  for (let i = 0; i < items.length; i += DOCUMENT_ROWS_PER_PAGE) {
    pages.push(items.slice(i, i + DOCUMENT_ROWS_PER_PAGE));
  }
  const last = pages[pages.length - 1];
  if (last.length > DOCUMENT_LAST_PAGE_WITH_TOTALS_MAX_ROWS) {
    pages.push([]);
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
  const amountWords = amountToFrenchDH(montantTTC);

  const clientCity = (doc.city || matchedClient?.city || '').trim() || 'Marrakech';
  const clientIce = (matchedClient?.ice || '').trim() || '-';
  const displayPaymentText = formatPaymentWithRef(
    doc.payment,
    doc.paymentReference,
    'invoice'
  );

  return (
    <PrintLayout
      company={company}
      headerLeft={`${docTitle} N° : ${formattedNumber}`}
      headerCenter={`Agadir, Le : ${formattedDate}`}
      pageNumber={pageNumber}
      totalPages={totalPages}
      dir="ltr"
      compactPreview={compactPreview}
      continuationText="Suite page suivante..."
    >
      <div className="flex flex-col flex-1 min-h-0 justify-start">
        {/* Client / Payment / ICE Box — Page 1 only */}
        {isFirstPage && (
          <div className={`grid grid-cols-12 items-stretch shrink-0 ${compactPreview ? 'gap-1 mb-1' : 'gap-2 mb-1.5'}`}>
            <div className={`col-span-5 flex flex-col ${compactPreview ? 'gap-0.5' : 'gap-1'}`}>
              <div
                className={`rounded-md border border-[#64748B] bg-white/90 ${
                  doc.type === 'Facture' ? '' : 'flex-1 flex flex-col justify-center'
                } ${compactPreview ? 'px-1.5 py-0.5 leading-tight' : 'px-2.5 py-1 leading-snug'}`}
              >
                <div className={`font-semibold ${compactPreview ? 'text-[6.5px]' : 'text-[10px]'}`} style={{ color: '#000000' }}>
                  Adresse clients :
                </div>
                <div className={`font-bold ${compactPreview ? 'text-[7.5px]' : 'text-[11px]'}`} style={{ color: '#000000' }}>
                  {clientCity}
                </div>
              </div>

              {doc.type === 'Facture' && (
                <div
                  className={`rounded-md border border-[#64748B] bg-white/90 ${
                    compactPreview ? 'px-1.5 py-0.5 leading-tight' : 'px-2.5 py-1 leading-snug'
                  }`}
                >
                  <div className={`font-semibold ${compactPreview ? 'text-[6.5px]' : 'text-[10px]'}`} style={{ color: '#000000' }}>
                    Mode de paiement :
                  </div>
                  <div className={`font-bold tabular-nums ${compactPreview ? 'text-[7.5px]' : 'text-[11px]'}`} style={{ color: '#000000' }}>
                    {displayPaymentText}
                  </div>
                </div>
              )}
            </div>

            <div className={`col-span-7 flex flex-col ${compactPreview ? 'gap-0.5' : 'gap-1'}`}>
              <div
                className={`flex-1 rounded-md border border-[#0B3D91] bg-white/90 flex items-center justify-center px-2 ${
                  compactPreview ? 'py-0.5' : 'py-1'
                }`}
              >
                <div
                  className={`font-bold text-center uppercase leading-tight ${
                    compactPreview ? 'text-[9px]' : 'text-[13.5px]'
                  }`}
                  style={{ color: '#000000' }}
                >
                  {doc.partyName}
                </div>
              </div>

              <div
                className={`rounded-md border border-[#0B3D91] bg-white/90 flex items-center justify-center px-2 tabular-nums ${
                  compactPreview ? 'py-0.5 leading-tight' : 'py-1 leading-snug'
                }`}
              >
                <div
                  className={`font-bold text-center ${compactPreview ? 'text-[7.5px]' : 'text-[11px]'}`}
                  style={{ color: '#000000' }}
                >
                  ICE : {clientIce}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Missing price warning banner (only on Page 1 when any variant has price 0) */}
        {isFirstPage && fin.hasMissingPrices && (
          <div
            className={`shrink-0 rounded-md border border-red-400 bg-red-50 font-bold text-center ${
              compactPreview ? 'mb-1 px-1.5 py-0.5 text-[6.5px]' : 'mb-1.5 px-2.5 py-1 text-[10.5px]'
            }`}
            style={{ color: '#B91C1C' }}
          >
            ⚠ {MISSING_PRICE_MESSAGE}
          </div>
        )}

        {/* Real HTML Table with repeating thead & non-splitting rows */}
        {displayedItems.length > 0 && (
          <div className="shrink-0 rounded-sm border border-[#0B3D91] overflow-hidden bg-transparent">
            <table className="print-table" style={{ color: '#000000' }}>
              <thead>
                <tr
                  className="bg-[#E2E6EC] border-b border-[#0B3D91]"
                  style={{
                    backgroundColor: '#E2E6EC',
                    WebkitPrintColorAdjust: 'exact',
                    printColorAdjust: 'exact',
                  }}
                >
                  <th
                    className={`border-r border-[#94A3B8] text-center font-bold whitespace-nowrap ${
                      compactPreview ? 'text-[6.5px] px-0.5 py-0.5 w-[7%]' : 'text-[10.5px] px-1 py-[4px] w-[7%]'
                    }`}
                    style={{ color: '#000000' }}
                  >
                    N°
                  </th>
                  <th
                    className={`border-r border-[#94A3B8] text-start font-bold ${
                      compactPreview ? 'text-[6.5px] px-1 py-0.5 w-[43%]' : 'text-[10.5px] px-2 py-[4px] w-[43%]'
                    }`}
                    style={{ color: '#000000' }}
                  >
                    Designation
                  </th>
                  <th
                    className={`border-r border-[#94A3B8] text-center font-bold whitespace-nowrap ${
                      compactPreview ? 'text-[6.5px] px-0.5 py-0.5 w-[10%]' : 'text-[10.5px] px-1 py-[4px] w-[10%]'
                    }`}
                    style={{ color: '#000000' }}
                  >
                    Unité
                  </th>
                  <th
                    className={`border-r border-[#94A3B8] text-center font-bold whitespace-nowrap ${
                      compactPreview ? 'text-[6.5px] px-0.5 py-0.5 w-[10%]' : 'text-[10.5px] px-1 py-[4px] w-[10%]'
                    }`}
                    style={{ color: '#000000' }}
                  >
                    Qté
                  </th>
                  <th
                    className={`border-r border-[#94A3B8] text-end font-bold whitespace-nowrap ${
                      compactPreview ? 'text-[6.5px] px-0.5 py-0.5 w-[14%]' : 'text-[10.5px] px-1.5 py-[4px] w-[14%]'
                    }`}
                    style={{ color: '#000000' }}
                  >
                    Prix Unit.
                  </th>
                  <th
                    className={`text-end font-bold whitespace-nowrap ${
                      compactPreview ? 'text-[6.5px] px-0.5 py-0.5 w-[16%]' : 'text-[10.5px] px-1.5 py-[4px] w-[16%]'
                    }`}
                    style={{ color: '#000000' }}
                  >
                    Montant H.T
                  </th>
                </tr>
              </thead>
              <tbody>
                {displayedItems.map((it, idx) => {
                  const isLastRow = idx === displayedItems.length - 1;
                  const matchedProd = products.find((p) => p.id === it.productId);
                  const { productName, variantLabel } = splitProductDesignationAndVariant(
                    it.name,
                    matchedProd?.size
                  );
                  const displayUnit = resolveDisplayUnit(it, variantLabel, matchedProd);
                  const lineHT2 = Math.round(it.lineTotal * 100) / 100;
                  return (
                    <tr
                      key={itemStartIndex + idx}
                      className={isLastRow ? '' : 'border-b border-[#CBD5E1]'}
                      style={{ pageBreakInside: 'avoid', breakInside: 'avoid', color: '#000000' }}
                    >
                      <td
                        className={`border-r border-[#CBD5E1] text-center tabular-nums font-medium ${
                          compactPreview ? 'text-[6.5px] px-0.5 py-[1.5px]' : 'text-[10.5px] px-1 py-[3px]'
                        }`}
                        style={{ color: '#000000' }}
                      >
                        {itemStartIndex + idx + 1}
                      </td>
                      <td
                        className={`border-r border-[#CBD5E1] text-start font-bold leading-tight ${
                          compactPreview ? 'text-[6.5px] px-1 py-[1.5px]' : 'text-[10.5px] px-2 py-[3px]'
                        }`}
                        style={{ color: '#000000' }}
                      >
                        {productName || it.name}
                      </td>
                      <td
                        className={`border-r border-[#CBD5E1] text-center font-semibold uppercase whitespace-nowrap ${
                          compactPreview ? 'text-[6.5px] px-0.5 py-[1.5px]' : 'text-[10.5px] px-1 py-[3px]'
                        }`}
                        style={{ color: '#000000' }}
                      >
                        {displayUnit}
                      </td>
                      <td
                        className={`border-r border-[#CBD5E1] text-center tabular-nums whitespace-nowrap ${
                          compactPreview ? 'text-[6.5px] px-0.5 py-[1.5px]' : 'text-[10.5px] px-1 py-[3px]'
                        }`}
                        style={{ color: '#000000' }}
                      >
                        {formatAmount2(it.qty)}
                      </td>
                      <td
                        className={`border-r border-[#CBD5E1] text-end tabular-nums whitespace-nowrap ${
                          compactPreview ? 'text-[6.5px] px-0.5 py-[1.5px]' : 'text-[10.5px] px-1.5 py-[3px]'
                        } ${it.missingPrice ? 'font-bold' : ''}`}
                        style={{ color: it.missingPrice ? '#DC2626' : '#000000' }}
                      >
                        {formatAmount2(it.unitPrice)}
                      </td>
                      <td
                        className={`text-end tabular-nums font-semibold whitespace-nowrap ${
                          compactPreview ? 'text-[6.5px] px-0.5 py-[1.5px]' : 'text-[10.5px] px-1.5 py-[3px]'
                        } ${it.missingPrice ? 'font-bold' : ''}`}
                        style={{ color: it.missingPrice ? '#DC2626' : '#000000' }}
                      >
                        {formatAmount2(lineHT2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TOTALS, RÉCAP TVA, "ARRÊTÉE..." & SIGNATURES — LAST PAGE ONLY (Rule 4) */}
        {isLastPage && (
          <div className={`shrink-0 ${compactPreview ? 'mt-2 space-y-1' : 'mt-3 space-y-2'}`}>
            <div className={`grid grid-cols-12 items-start ${compactPreview ? 'gap-1.5' : 'gap-3'}`}>
              {/* Left: Récap TVA table */}
              <div className="col-span-6">
                <div className="rounded-sm border border-[#0B3D91] bg-white/95 overflow-hidden">
                  <div
                    className={`grid grid-cols-3 bg-[#E2E6EC] border-b border-[#0B3D91] font-bold text-center ${
                      compactPreview ? 'text-[6.5px] py-0.5' : 'text-[10.5px] py-1'
                    }`}
                    style={{
                      color: '#000000',
                      backgroundColor: '#E2E6EC',
                      WebkitPrintColorAdjust: 'exact',
                      printColorAdjust: 'exact',
                    }}
                  >
                    <div className="border-r border-[#94A3B8]">Taux</div>
                    <div className="border-r border-[#94A3B8]">Base H.T</div>
                    <div>Montant TVA</div>
                  </div>
                  {tvaRecapRows.map((row, idx) => (
                    <div
                      key={row.rate}
                      className={`grid grid-cols-3 text-center tabular-nums ${
                        idx < tvaRecapRows.length - 1 ? 'border-b border-[#CBD5E1]' : ''
                      } ${compactPreview ? 'text-[7px] py-0.5' : 'text-[11px] py-1'}`}
                      style={{ color: '#000000' }}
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
              <div className={`col-span-5 col-start-8 flex flex-col ${compactPreview ? 'gap-0.5' : 'gap-1'}`}>
                <div
                  className={`rounded-sm border border-[#0B3D91] bg-white/95 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[7px]' : 'px-2.5 py-1 text-[11.5px]'
                  }`}
                  style={{ color: '#000000' }}
                >
                  <span className="font-bold">Montant H.T</span>
                  <span className="font-bold">{formatAmount2(montantHT)}</span>
                </div>
                <div
                  className={`rounded-sm border border-[#0B3D91] bg-white/95 flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[7px]' : 'px-2.5 py-1 text-[11.5px]'
                  }`}
                  style={{ color: '#000000' }}
                >
                  <span className="font-bold">Montant T.V.A</span>
                  <span className="font-bold">{formatAmount2(montantTVA)}</span>
                </div>
                <div
                  className={`rounded-sm border border-[#0B3D91] bg-[#F8FAFC] flex items-center justify-between tabular-nums ${
                    compactPreview ? 'px-1.5 py-0.5 text-[7.5px]' : 'px-2.5 py-1 text-[12.5px]'
                  }`}
                  style={{
                    color: '#000000',
                    backgroundColor: '#F8FAFC',
                    WebkitPrintColorAdjust: 'exact',
                    printColorAdjust: 'exact',
                  }}
                >
                  <span className="font-bold">Montant T.T.C</span>
                  <span className="font-bold">{formatAmount2(montantTTC)}</span>
                </div>
              </div>
            </div>

            {/* Amount in words */}
            <div className={compactPreview ? 'px-1' : 'px-1.5'} style={{ color: '#000000' }}>
              <div className={`font-bold underline underline-offset-2 leading-snug ${compactPreview ? 'text-[7px]' : 'text-[11.5px]'}`}>
                {closingSentence} :
              </div>
              <div className={`font-extrabold mt-0.5 leading-snug ${compactPreview ? 'text-[7.5px]' : 'text-[12px]'}`}>
                {amountWords}
              </div>
              {fin.deliveryFee > 0 && (
                <div className={`mt-0.5 ${compactPreview ? 'text-[6.5px]' : 'text-[10px]'}`}>
                  (Dont livraison : {formatAmount2(fin.deliveryFee)} DH)
                </div>
              )}
            </div>

            {/* Signatures & Stamp — LAST page only */}
            <div className={`grid grid-cols-2 items-end ${compactPreview ? 'gap-2 pt-1' : 'gap-6 pt-1.5'}`}>
              <div className={`text-center border-t border-dashed border-[#94A3B8] ${compactPreview ? 'pt-1 text-[6.5px]' : 'pt-1 text-[10px]'}`} style={{ color: '#000000' }}>
                Signature Client
              </div>
              <div className={`text-center border-t border-dashed border-[#94A3B8] flex flex-col items-center justify-end ${compactPreview ? 'pt-1 min-h-[26px] text-[6.5px]' : 'pt-1 min-h-[38px] text-[10px]'}`} style={{ color: '#000000' }}>
                {doc.signatureDataUrl ? (
                  <img
                    src={doc.signatureDataUrl}
                    alt=""
                    className={compactPreview ? 'h-6 object-contain mb-0.5' : 'h-10 object-contain mb-0.5'}
                  />
                ) : null}
                <span>Cachet &amp; Signature {company.name || 'STE BELHAJ SUD'}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </PrintLayout>
  );
};
