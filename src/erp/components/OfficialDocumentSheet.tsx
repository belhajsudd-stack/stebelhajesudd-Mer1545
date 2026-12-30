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

export const DOCUMENT_ROWS_PER_PAGE = 19;
const CONTINUATION_ROWS_PER_PAGE = 23;
const LAST_PAGE_MAX_SINGLE = 13;
const LAST_PAGE_MAX_MULTI = 16;

/**
 * Smart A4 pagination up to the golden wave footer limit:
 * - Non-last Page 1 (with client box): up to 19 rows
 * - Non-last continuation pages (no client box): up to 23 rows
 * - Last page (with TVA recap + Totals + Arrêté + signature):
 *   up to 13 rows if single page, up to 16 rows if continuation page.
 * Each row stays intact on a single page (never split).
 */
export function paginateDocumentItems(
  items: ResolvedDocumentItem[],
  _hasMissingPrices = false
): ResolvedDocumentItem[][] {
  if (items.length === 0) return [[]];
  if (items.length <= LAST_PAGE_MAX_SINGLE) {
    return [items];
  }

  const pages: ResolvedDocumentItem[][] = [];
  let cursor = 0;

  while (cursor < items.length) {
    const remaining = items.length - cursor;
    const isFirst = pages.length === 0;
    const lastCap = isFirst ? LAST_PAGE_MAX_SINGLE : LAST_PAGE_MAX_MULTI;
    const fullCap = isFirst ? DOCUMENT_ROWS_PER_PAGE : CONTINUATION_ROWS_PER_PAGE;

    if (remaining <= lastCap) {
      pages.push(items.slice(cursor));
      break;
    }

    if (remaining <= fullCap) {
      // Leave at least 1 row for the final page so totals + signature sit cleanly above the golden wave
      pages.push(items.slice(cursor, cursor + Math.max(1, remaining - 1)));
      cursor += Math.max(1, remaining - 1);
    } else {
      pages.push(items.slice(cursor, cursor + fullCap));
      cursor += fullCap;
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
  const amountWords = amountToFrenchDH(montantTTC);

  const clientCity = (doc.city || matchedClient?.city || '').trim() || 'Marrakech';
  const clientIce = (matchedClient?.ice || '').trim() || '-';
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
      className={`print-only-sheet print-only-a4 print-page relative mx-auto w-full bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] ${
        compactPreview ? 'max-w-[520px] text-[9.5px]' : 'max-w-[780px] text-[14px]'
      } print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none`}
    >
      {/* 100% Exact Official PDF Letterhead & Watermark — on EVERY page */}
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

      {/* Content area positioned strictly between official header and golden footer wave */}
      <div
        className={`print-content absolute top-[16%] left-[4%] right-[4%] z-10 flex flex-col justify-start ${
          isLastPage ? 'bottom-[14.2%]' : 'bottom-[15%]'
        }`}
      >
        {isFirstPage ? (
          /* Page 1: Document N° | Agadir, Le | Page 1 / Y */
          <div
            className={`print-header-info grid grid-cols-12 items-stretch ${
              compactPreview ? 'mt-[2px] gap-1.5' : 'mt-[6px] gap-2'
            }`}
          >
            <div
              className={`col-span-5 rounded-sm border border-[#0B3D91] bg-transparent px-2 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
              }`}
            >
              {docTitle} N° : {formattedNumber}
            </div>
            <div
              className={`col-span-4 rounded-sm border border-[#0B3D91] bg-transparent px-2 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
              }`}
            >
              Agadir, Le : {formattedDate}
            </div>
            <div
              className={`col-span-3 rounded-sm border border-[#0B3D91] bg-transparent px-2 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
              }`}
            >
              Page {pageNumber} / {totalPages}
            </div>
          </div>
        ) : (
          /* Pages 2+: ONLY "Page X / Y" at top right */
          <div className={`print-header-info flex justify-end ${compactPreview ? 'mb-1' : 'mb-2'}`}>
            <div
              className={`rounded-sm border border-[#0B3D91] bg-transparent px-3 text-center font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7.5px] leading-[1.25]' : 'py-[3px] text-[13px] leading-[1.3]'
              }`}
            >
              Page {pageNumber} / {totalPages}
            </div>
          </div>
        )}

        {/* Left: 2 stacked small boxes (Adresse clients + Mode de paiement) | Right: Client name ONLY centered bold */}
        {isFirstPage && (
          <div className={`grid grid-cols-12 items-stretch ${compactPreview ? 'gap-1.5 mt-1' : 'gap-2.5 mt-1.5'}`}>
            <div className={`col-span-5 flex flex-col ${compactPreview ? 'gap-1' : 'gap-1.5'}`}>
              {/* Box 1: Adresse clients (ville seulement, Marrakech par défaut) */}
              <div
                className={`rounded-md border border-[#64748B] bg-white/85 ${
                  doc.type === 'Facture' ? '' : 'flex-1 flex flex-col justify-center'
                } ${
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

              {/* Box 2: Mode de paiement (uniquement pour Facture) */}
              {doc.type === 'Facture' && (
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
              )}
            </div>

            <div className={`col-span-7 flex flex-col ${compactPreview ? 'gap-1' : 'gap-1.5'}`}>
              {/* Encadré 1 (haut): Nom du client en gras centré */}
              <div
                className={`flex-1 rounded-md border border-[#0B3D91] bg-white/85 flex items-center justify-center px-3 ${
                  compactPreview ? 'py-1' : 'py-1.5'
                }`}
              >
                <div
                  className={`font-bold text-[#111827] text-center uppercase leading-tight ${
                    compactPreview ? 'text-[10.5px]' : 'text-[15px]'
                  }`}
                >
                  {doc.partyName}
                </div>
              </div>

              {/* Encadré 2 (bas): ICE du client */}
              <div
                className={`rounded-md border border-[#0B3D91] bg-white/85 flex items-center justify-center px-3 tabular-nums ${
                  compactPreview ? 'py-1 leading-tight' : 'py-1.5 leading-snug'
                }`}
              >
                <div
                  className={`font-bold text-[#111827] text-center ${
                    compactPreview ? 'text-[8.5px]' : 'text-[12.5px]'
                  }`}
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
              const matchedProd = products.find((p) => p.id === it.productId);
              const { productName, variantLabel } = splitProductDesignationAndVariant(
                it.name,
                matchedProd?.size
              );
              const displayUnit = resolveDisplayUnit(it, variantLabel, matchedProd);
              const lineHT2 = Math.round(it.lineTotal * 100) / 100;
              return (
                <div
                  key={itemStartIndex + idx}
                  className={`break-inside-avoid grid grid-cols-[7%_43%_10%_10%_14%_16%] items-center text-[#111827] bg-transparent ${
                    isLastRow ? '' : 'border-b border-[#CBD5E1]'
                  } ${
                    compactPreview ? 'text-[7.5px] min-h-[19px]' : 'text-[11.5px] min-h-[25px]'
                  }`}
                >
                  <div
                    className={`border-r border-[#CBD5E1] text-center tabular-nums font-medium self-stretch flex items-center justify-center bg-transparent ${
                      compactPreview ? 'px-0.5 py-[2px]' : 'px-1 py-[3.5px]'
                    }`}
                  >
                    {itemStartIndex + idx + 1}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-start leading-tight self-stretch flex flex-col justify-center bg-transparent ${
                      compactPreview ? 'px-1 py-[2px]' : 'px-2 py-[3.5px]'
                    }`}
                  >
                    <div className="font-bold text-[#111827]">
                      {productName || it.name}
                    </div>
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-center font-semibold uppercase self-stretch flex items-center justify-center bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-[2px]' : 'px-1 py-[3.5px]'
                    }`}
                  >
                    {displayUnit}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-center tabular-nums self-stretch flex items-center justify-center bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-[2px]' : 'px-1 py-[3.5px]'
                    }`}
                  >
                    {formatAmount2(it.qty)}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-end tabular-nums self-stretch flex items-center justify-end bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-[2px]' : 'px-1.5 py-[3.5px]'
                    } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                  >
                    {formatAmount2(it.unitPrice)}
                  </div>
                  <div
                    className={`text-end tabular-nums font-semibold self-stretch flex items-center justify-end bg-transparent whitespace-nowrap ${
                      compactPreview ? 'px-0.5 py-[2px]' : 'px-1.5 py-[3.5px]'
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
          <div
            className={`shrink-0 ${
              compactPreview
                ? displayedItems.length >= 13
                  ? 'mt-2 space-y-1.5'
                  : 'mt-3 space-y-2'
                : displayedItems.length >= 13
                  ? 'mt-3 space-y-2'
                  : 'mt-[22px] space-y-3'
            }`}
          >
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
                  <span className="font-bold text-[#000000]">Montant T.T.C</span>
                  <span className="font-bold text-[#000000]">{formatAmount2(montantTTC)}</span>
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
                className={`font-extrabold mt-0.5 leading-snug text-[#111827] ${
                  compactPreview ? 'text-[9px]' : 'text-[14px]'
                }`}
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

      {/* Official Legal Footer over golden wave image — on EVERY page */}
      <div
        className={`print-footer official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] ${
          compactPreview
            ? 'h-[8.8%] min-h-[42px] px-1.5 py-1 text-[7.2px] leading-[1.35]'
            : 'h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35]'
        } print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]`}
        style={{ backgroundColor: 'transparent' }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
