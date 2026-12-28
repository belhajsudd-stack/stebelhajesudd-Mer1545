import React from 'react';
import { BusinessDocument, Client, Language, Product } from '../types';
import {
  EffectiveCompanyInfo,
  OFFICIAL_LETTERHEAD_URL,
  formatOfficialFooterLines,
} from '../utils/companyInfo';
import {
  MISSING_PRICE_MESSAGE,
  computeDocumentFinancials,
} from '../utils/documentTotals';
import {
  amountToFrenchDH,
  formatAmount2,
  formatAmount3,
  formatInvoiceDate,
  formatOfficialDocNumber,
  formatPrice4,
  formatQty3,
  getDocumentClosingSentence,
  getDocumentTitleLabel,
} from '../utils/frenchNumbers';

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
}) => {
  const fin = computeDocumentFinancials(doc, products);
  const tvaRate =
    typeof tvaRateOverride === 'number'
      ? Math.max(0, Math.min(100, tvaRateOverride))
      : fin.tvaRate;

  const montantHT = Math.round(fin.subtotal * 100) / 100;
  const montantTVA = Math.round(montantHT * (tvaRate / 100) * 100) / 100;
  const montantTTC = Math.round((montantHT + fin.deliveryFee + montantTVA) * 100) / 100;

  const docTitle = getDocumentTitleLabel(doc.type);
  const formattedNumber = formatOfficialDocNumber(doc);
  const formattedDate = formatInvoiceDate(doc.date);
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
  const remarkText = doc.notes?.trim() || '';

  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const [footerLine1, footerLine2] = formatOfficialFooterLines(company);

  return (
    <div
      dir="ltr"
      className={`print-only-sheet print-only-a4 relative mx-auto w-full bg-white text-[#111827] border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] ${
        compactPreview ? 'max-w-[520px] text-[8px]' : 'max-w-[740px] text-[10.5px]'
      } print:w-[210mm] print:h-[297mm] print:max-w-none print:aspect-auto print:border-0 print:rounded-none print:shadow-none`}
    >
      {/* 100% Exact Official PDF Letterhead (logo, STE BELHAJ SUD NEGOCES, golden waves, centered watermark, exact legal footer) */}
      <img
        src={letterheadUrl}
        alt="Entête officiel STE BELHAJ SUD NEGOCES"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill z-0"
      />

      {/* Safe content area positioned with absolute height-% so top wave (0..15.5%) and bottom wave/footer (86..100%) NEVER overlap */}
      <div className="absolute top-[16.8%] bottom-[14.5%] left-[4.5%] right-[4.5%] z-10 flex flex-col justify-between">
        {/* Unused blRef removed since column B.L is replaced by N° */}

        {/* TOP SECTION: META + REMARK & CLIENT BOXES + COMPACT TABLE */}
        <div className="shrink-0 flex flex-col">
          {/* Top meta row: Document N° left, Le + Page right on same line */}
          <div className={`grid grid-cols-12 items-center ${compactPreview ? 'gap-1.5' : 'gap-2.5'}`}>
            <div className="col-span-6">
              <div
                className={`rounded-md border border-[#94A3B8] bg-white/95 px-2.5 font-bold text-[#111827] flex items-center w-full ${
                  compactPreview ? 'py-1 text-[8px]' : 'py-1.5 text-[11.5px]'
                }`}
              >
                <span className="truncate">
                  {docTitle} N° :{' '}
                  <span className="tabular-nums font-extrabold text-[#0B3D91]">
                    {formattedNumber}
                  </span>
                </span>
              </div>
            </div>
            <div className={`col-span-6 grid grid-cols-12 ${compactPreview ? 'gap-1' : 'gap-2'}`}>
              <div
                className={`col-span-8 rounded-md border border-[#94A3B8] bg-white/95 px-2 text-center font-semibold tabular-nums ${
                  compactPreview ? 'py-1 text-[8px]' : 'py-1.5 text-[10.5px]'
                }`}
              >
                Le : <strong>{formattedDate}</strong>
              </div>
              <div
                className={`col-span-4 rounded-md border border-[#94A3B8] bg-white/95 px-1.5 text-center font-semibold tabular-nums whitespace-nowrap ${
                  compactPreview ? 'py-1 text-[8px]' : 'py-1.5 text-[10.5px]'
                }`}
              >
                Page {pageNumber} / {totalPages}
              </div>
            </div>
          </div>

          {/* Remarque (left) + Client box (right) */}
          <div className={`grid grid-cols-12 items-stretch ${compactPreview ? 'gap-1.5 mt-1.5' : 'gap-2.5 mt-2'}`}>
            <div className="col-span-6">
              <div
                className={`h-full rounded-md border border-[#94A3B8] bg-white/85 text-[#334155] ${
                  compactPreview ? 'px-2 py-1 min-h-[42px] text-[7px]' : 'px-3 py-1.5 min-h-[62px] text-[9.5px]'
                }`}
              >
                {remarkText ? (
                  <div className="whitespace-pre-wrap">{remarkText}</div>
                ) : doc.sourceDocNumber ? (
                  <div>Réf. : {doc.sourceDocNumber}</div>
                ) : (
                  <span className="text-[#94A3B8]">&nbsp;</span>
                )}
              </div>
            </div>

            <div className="col-span-6">
              <div className="h-full rounded-md border border-[#64748B] bg-white/92 flex flex-col justify-between overflow-hidden">
                <div className={compactPreview ? 'px-2 py-1' : 'px-3 py-1.5'}>
                  <div
                    className={`font-extrabold text-[#111827] text-center uppercase ${
                      compactPreview ? 'text-[8.5px]' : 'text-[11.5px]'
                    }`}
                  >
                    {doc.partyName}
                  </div>
                  <div
                    className={`text-[#334155] mt-0.5 leading-snug ${
                      compactPreview ? 'text-[7px]' : 'text-[9.5px]'
                    }`}
                  >
                    {clientAddress || '—'}
                  </div>
                  {clientPhone && (
                    <div
                      className={`text-[#334155] tabular-nums ${
                        compactPreview ? 'text-[7px]' : 'text-[9.5px]'
                      }`}
                    >
                      Tél : {clientPhone}
                    </div>
                  )}
                </div>
                <div
                  className={`border-t border-[#94A3B8] bg-[#F8FAFC]/95 text-[#111827] font-semibold tabular-nums flex justify-end ${
                    compactPreview ? 'px-2 py-0.5 text-[7px]' : 'px-3 py-0.5 text-[9.5px]'
                  }`}
                >
                  ICE : {clientIce || '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Missing price warning banner (only when any variant has price 0) */}
          {fin.hasMissingPrices && (
            <div
              className={`rounded-md border border-red-400 bg-red-50/95 text-red-700 font-bold text-center ${
                compactPreview ? 'mt-1 px-2 py-0.5 text-[7px]' : 'mt-2 px-3 py-1 text-[10.5px]'
              }`}
            >
              ⚠ {MISSING_PRICE_MESSAGE}
            </div>
          )}

          {/* COMPACT TABLE — N° | Désignation | Quantité | Prix HT | Total */}
          <div
            className={`rounded-md border border-[#64748B] overflow-hidden bg-white/85 ${
              compactPreview ? 'mt-2' : 'mt-3'
            }`}
          >
            {/* Header row */}
            <div
              className={`grid grid-cols-[8%_53%_12%_13%_14%] items-center bg-[#E2E6EC] border-b border-[#64748B] font-bold text-[#111827] ${
                compactPreview ? 'text-[7.5px] min-h-[24px]' : 'text-[11px] min-h-[32px]'
              }`}
            >
              <div className={`border-r border-[#94A3B8] text-center ${compactPreview ? 'p-1' : 'p-[6px]'}`}>
                N°
              </div>
              <div className={`border-r border-[#94A3B8] text-start ${compactPreview ? 'p-1' : 'p-[6px]'}`}>
                Désignation
              </div>
              <div className={`border-r border-[#94A3B8] text-end ${compactPreview ? 'p-1' : 'p-[6px]'}`}>
                Quantité
              </div>
              <div className={`border-r border-[#94A3B8] text-end ${compactPreview ? 'p-1' : 'p-[6px]'}`}>
                Prix HT
              </div>
              <div className={`text-end ${compactPreview ? 'p-1' : 'p-[6px]'}`}>Total</div>
            </div>

            {/* Product rows + compact empty rows (5 small empty rows if 1-2 items, auto-grows when many items) */}
            <div className="flex flex-col divide-y divide-[#CBD5E1]">
              {fin.items.map((it, idx) => (
                <div
                  key={idx}
                  className={`grid grid-cols-[8%_53%_12%_13%_14%] items-center text-[#111827] ${
                    compactPreview ? 'text-[7.5px] min-h-[24px]' : 'text-[11px] min-h-[32px]'
                  }`}
                >
                  <div
                    className={`border-r border-[#CBD5E1] text-center tabular-nums font-medium self-stretch flex items-center justify-center ${
                      compactPreview ? 'p-1' : 'p-[6px]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-start font-medium leading-snug self-stretch flex flex-col justify-center ${
                      compactPreview ? 'p-1' : 'p-[6px]'
                    }`}
                  >
                    <div>{it.name}</div>
                    {it.missingPrice && (
                      <div className="text-red-600 font-bold text-[0.85em] mt-0.5">
                        {MISSING_PRICE_MESSAGE}
                      </div>
                    )}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-end tabular-nums font-medium self-stretch flex items-center justify-end ${
                      compactPreview ? 'p-1' : 'p-[6px]'
                    }`}
                  >
                    {formatQty3(it.qty)}
                  </div>
                  <div
                    className={`border-r border-[#CBD5E1] text-end tabular-nums self-stretch flex items-center justify-end ${
                      compactPreview ? 'p-1' : 'p-[6px]'
                    } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                  >
                    {formatPrice4(it.unitPrice)}
                  </div>
                  <div
                    className={`text-end tabular-nums font-semibold self-stretch flex items-center justify-end ${
                      compactPreview ? 'p-1' : 'p-[6px]'
                    } ${it.missingPrice ? 'text-red-600 font-bold' : ''}`}
                  >
                    {formatAmount3(it.lineTotal)}
                  </div>
                </div>
              ))}

              {Array.from({
                length: fin.items.length <= 2 ? 5 : Math.max(0, 6 - fin.items.length),
              }).map((_, emptyIdx) => (
                <div
                  key={`empty-${emptyIdx}`}
                  aria-hidden="true"
                  className={`grid grid-cols-[8%_53%_12%_13%_14%] ${
                    compactPreview ? 'h-[22px]' : 'h-[32px]'
                  }`}
                >
                  <div className="border-r border-[#CBD5E1]">&nbsp;</div>
                  <div className="border-r border-[#CBD5E1]">&nbsp;</div>
                  <div className="border-r border-[#CBD5E1]">&nbsp;</div>
                  <div className="border-r border-[#CBD5E1]">&nbsp;</div>
                  <div>&nbsp;</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* BOTTOM SUMMARY + STAMP BOX (strictly above the PDF's golden footer band & legal text) */}
        <div className={`shrink-0 ${compactPreview ? 'mt-1.5 space-y-1.5' : 'mt-2.5 space-y-2'}`}>
          <div className={`grid grid-cols-12 items-start ${compactPreview ? 'gap-1.5' : 'gap-2.5'}`}>
            {/* Left: Closing phrase + amount in French words (max 2 lines) */}
            <div className="col-span-5 rounded-md bg-white/85 px-1.5 py-1">
              <div
                className={`font-bold text-[#111827] underline underline-offset-2 leading-snug ${
                  compactPreview ? 'text-[7px]' : 'text-[9.5px]'
                }`}
              >
                {closingSentence} :
              </div>
              <div
                className={`font-extrabold mt-0.5 leading-snug line-clamp-2 ${
                  fin.hasMissingPrices && montantTTC === 0 ? 'text-red-600' : 'text-[#111827]'
                } ${compactPreview ? 'text-[7.5px]' : 'text-[10px]'}`}
              >
                {amountWords}
              </div>
              {fin.deliveryFee > 0 && (
                <div
                  className={`text-[#475569] mt-0.5 ${
                    compactPreview ? 'text-[6.5px]' : 'text-[8.5px]'
                  }`}
                >
                  (Dont livraison : {formatAmount2(fin.deliveryFee)} DH)
                </div>
              )}
            </div>

            {/* Middle: Taux | H.T | T.v.a */}
            <div className="col-span-3">
              <div className="rounded-md border border-[#64748B] bg-white/95 overflow-hidden">
                <div
                  className={`grid grid-cols-3 bg-[#E2E6EC] border-b border-[#64748B] font-bold text-[#111827] text-center ${
                    compactPreview ? 'text-[6.5px] py-0.5' : 'text-[9px] py-0.5'
                  }`}
                >
                  <div>Taux</div>
                  <div>H.T</div>
                  <div>T.v.a</div>
                </div>
                <div
                  className={`grid grid-cols-3 text-center tabular-nums text-[#111827] ${
                    compactPreview ? 'text-[6.5px] py-1 px-0.5' : 'text-[9px] py-1 px-1'
                  }`}
                >
                  <div className="font-semibold">{tvaRate} %</div>
                  <div>{formatAmount2(montantHT)}</div>
                  <div>{formatAmount2(montantTVA)}</div>
                </div>
              </div>
            </div>

            {/* Right: 3 stacked aligned boxes (2 decimals: 2 640,00) */}
            <div className={`col-span-4 flex flex-col ${compactPreview ? 'gap-0.5' : 'gap-1'}`}>
              <div
                className={`rounded-md border border-[#94A3B8] bg-white/95 flex items-center justify-between tabular-nums ${
                  compactPreview ? 'px-1.5 py-0.5 text-[7px]' : 'px-2.5 py-0.5 text-[10px]'
                }`}
              >
                <span className="font-medium text-[#334155]">Montant H.T</span>
                <span className="font-semibold text-[#111827]">{formatAmount2(montantHT)}</span>
              </div>
              <div
                className={`rounded-md border border-[#94A3B8] bg-white/95 flex items-center justify-between tabular-nums ${
                  compactPreview ? 'px-1.5 py-0.5 text-[7px]' : 'px-2.5 py-0.5 text-[10px]'
                }`}
              >
                <span className="font-medium text-[#334155]">Montant T.V.A</span>
                <span className="font-semibold text-[#111827]">{formatAmount2(montantTVA)}</span>
              </div>
              <div
                className={`rounded-md border border-[#0B3D91] bg-[#F8FAFC]/95 flex items-center justify-between tabular-nums ${
                  compactPreview ? 'px-1.5 py-0.5 text-[7.5px]' : 'px-2.5 py-1 text-[10.5px]'
                }`}
              >
                <span className="font-extrabold text-[#0B3D91]">Montant T.T.C</span>
                <span className="font-extrabold text-[#0B3D91]">{formatAmount2(montantTTC)}</span>
              </div>
            </div>
          </div>

          {/* Cachet & Signature empty box — bottom right */}
          <div className="flex justify-end">
            <div
              className={`rounded-md border border-dashed border-[#94A3B8] bg-white/85 flex flex-col items-center justify-between ${
                compactPreview ? 'w-[155px] h-[44px] p-1' : 'w-[210px] h-[64px] p-1.5'
              }`}
            >
              <span
                className={`font-semibold text-[#64748B] ${
                  compactPreview ? 'text-[6.5px]' : 'text-[8.5px]'
                }`}
              >
                Cachet & Signature
              </span>
              {doc.signatureDataUrl ? (
                <img
                  src={doc.signatureDataUrl}
                  alt="Signature"
                  className={compactPreview ? 'h-7 object-contain' : 'h-10 object-contain'}
                />
              ) : (
                <span>&nbsp;</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dynamic Legal Footer linked live to "Mon Entreprise" (seamlessly replaces baked PDF text) */}
      <div
        className={`pointer-events-none absolute bottom-0 left-0 right-0 h-[7.6%] z-20 flex flex-col items-center justify-center text-center px-[3%] text-[#005398] font-medium bg-gradient-to-b from-[#fcd79e] via-[#ffdda4] to-[#ffe49e] ${
          compactPreview ? 'text-[5px] leading-[1.25]' : 'text-[7.2px] sm:text-[7.8px] leading-[1.28]'
        } print:text-[7.6px]`}
      >
        <div className="w-full break-words">{footerLine1}</div>
        <div className="w-full break-words">{footerLine2}</div>
      </div>
    </div>
  );
};
