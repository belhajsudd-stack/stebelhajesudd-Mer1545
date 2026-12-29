import React, { useEffect, useMemo, useRef } from 'react';
import { Printer, X } from 'lucide-react';
import { useApp } from '../store';
import { BusinessDocument } from '../types';
import { getCurrencySymbol, isRtlLanguage, translateTerm } from '../i18n';
import { formatMAD } from './Brand';
import {
  formatOfficialFooterLine,
  formatSpacedSubtitle,
  getCompanyInfo,
} from '../utils/companyInfo';
import { computeDocumentFinancials } from '../utils/documentTotals';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { OfficialDocumentSheet, paginateDocumentItems } from './OfficialDocumentSheet';

const STORAGE_KEY = 'motorxia_erp_site2_v2_catalog';
const PENDING_PRINT_KEY = 'mx_pending_print_doc';
const PRINT_DOCS_MAP_KEY = 'mx_print_docs_map';

interface PendingPrintPayload {
  doc?: BusinessDocument;
  tvaRate?: number;
  format?: 'a4' | 'ticket';
  orientation?: 'portrait' | 'landscape';
  copies?: string | number;
  savedAt?: number;
}

function readPendingPrintPayload(): PendingPrintPayload | null {
  try {
    const raw = localStorage.getItem(PENDING_PRINT_KEY);
    if (raw) {
      return JSON.parse(raw) as PendingPrintPayload;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function readPrintDocFromMap(docId: string): PendingPrintPayload | null {
  if (!docId) return null;
  try {
    const raw = localStorage.getItem(PRINT_DOCS_MAP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, PendingPrintPayload>;
      const entry = parsed?.[docId];
      if (entry?.doc?.id === docId) {
        return entry;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function readDocFromRawStorage(docId: string): BusinessDocument | undefined {
  if (!docId) return undefined;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { documents?: BusinessDocument[] };
      if (Array.isArray(parsed.documents)) {
        return parsed.documents.find((d) => d.id === docId);
      }
    }
  } catch {
    // ignore storage errors
  }
  return undefined;
}

function applyStandalonePageStyle(format: 'a4' | 'ticket', orientation: 'portrait' | 'landscape') {
  const id = 'mx-dynamic-print-page';
  let styleEl = document.getElementById(id) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = id;
    document.head.appendChild(styleEl);
  }
  if (format === 'ticket') {
    styleEl.textContent = '@page { size: 80mm auto; margin: 0; }';
  } else {
    styleEl.textContent = `@page { size: A4 ${orientation}; margin: 10mm; }`;
  }
}

export const StandalonePrintView: React.FC = () => {
  const { state, language, t } = useApp();
  const autoPrintedRef = useRef(false);

  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const docId = (params.get('doc') || '').trim();
  const rawPending = useMemo(() => readPendingPrintPayload(), []);
  const mappedEntry = useMemo(() => readPrintDocFromMap(docId), [docId]);

  const matchedPending: PendingPrintPayload | null = useMemo(() => {
    if (!docId) return null;
    if (mappedEntry?.doc?.id === docId) return mappedEntry;
    if (rawPending?.doc?.id === docId) return rawPending;
    return null;
  }, [docId, mappedEntry, rawPending]);

  const format: 'a4' | 'ticket' =
    params.get('format') === 'ticket' ||
    (!params.get('format') && matchedPending?.format === 'ticket')
      ? 'ticket'
      : 'a4';

  const orientation: 'portrait' | 'landscape' =
    params.get('orient') === 'landscape' ||
    (!params.get('orient') && matchedPending?.orientation === 'landscape')
      ? 'landscape'
      : 'portrait';

  const rawCopies = Number(params.get('copies') || matchedPending?.copies || 1);
  const copies: 1 | 2 | 3 = rawCopies === 2 || rawCopies === 3 ? rawCopies : 1;

  const doc: BusinessDocument | undefined = useMemo(() => {
    if (!docId) return undefined;
    const fromState = state.documents.find((d) => d.id === docId);
    if (fromState) return fromState;
    const fromStorage = readDocFromRawStorage(docId);
    if (fromStorage) return fromStorage;
    if (mappedEntry?.doc?.id === docId) return mappedEntry.doc;
    if (rawPending?.doc?.id === docId) return rawPending.doc;
    return undefined;
  }, [docId, state.documents, mappedEntry, rawPending]);

  const tvaRate = useMemo(() => {
    const qTva = params.get('tva');
    if (qTva !== null && qTva !== '') {
      const n = Number(qTva);
      if (Number.isFinite(n) && n >= 0) return n;
    }
    if (typeof matchedPending?.tvaRate === 'number' && matchedPending.tvaRate >= 0) {
      return matchedPending.tvaRate;
    }
    if (doc && typeof doc.tvaRate === 'number' && doc.tvaRate > 0) return doc.tvaRate;
    if (doc?.type === 'Facture') return state.settings.tvaEnabled ? state.settings.tvaRate || 20 : 20;
    return 0;
  }, [params, matchedPending, doc, state.settings.tvaEnabled, state.settings.tvaRate]);

  useEffect(() => {
    document.body.classList.remove('format-a4', 'format-ticket', 'orient-portrait', 'orient-landscape');
    document.body.classList.add('format-' + format, 'orient-' + orientation);
    applyStandalonePageStyle(format, orientation);
  }, [format, orientation]);

  useEffect(() => {
    if (!doc) return;
    document.title = `Impression · ${formatDocNumberDisplay(doc.type, doc.number, doc.date)}`;
  }, [doc]);

  useEffect(() => {
    if (!doc || autoPrintedRef.current) return;
    autoPrintedRef.current = true;
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // user can click the Print button manually if blocked
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [doc]);

  if (!doc) {
    return (
      <div className="min-h-screen bg-[#F2F6FC] flex items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-2xl bg-white border border-[#D6E2F0] p-6 shadow-sm space-y-3">
          <div className="text-base font-bold text-[#0F2A4A]">Document introuvable</div>
          <p className="text-xs text-[#64748B]">
            Retourne sur la page Documents et clique sur « Imprimer / PDF » sur le document souhaité.
          </p>
          {docId && (
            <p className="text-[11px] text-[#94A3B8] font-mono">ID : {docId}</p>
          )}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => window.close()}
              className="px-4 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2A4A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#F2F6FC]"
            >
              <X className="w-3.5 h-3.5" /> Fermer
            </button>
          </div>
        </div>
      </div>
    );
  }

  const company = getCompanyInfo(state.settings);
  const fin = computeDocumentFinancials(doc, state.products);
  const matchedClient = state.clients.find(
    (c) => c.name.trim().toLowerCase() === doc.partyName.trim().toLowerCase()
  );
  const docTypeLabel = translateTerm(doc.type, language);
  const paymentLabel = translateTerm(doc.payment, language);
  const partyTypeLabel = translateTerm(doc.partyType, language);
  const currency = getCurrencySymbol(language);
  const subtitleSpaced = formatSpacedSubtitle(company.subtitle);
  const footerLine = formatOfficialFooterLine(company);

  const displayDocNumber = formatDocNumberDisplay(doc.type, doc.number, doc.date);

  return (
    <div className="min-h-screen bg-[#E9EEF5] print:bg-white">
      {/* Compact toolbar hidden during printing */}
      <div className="no-print sticky top-0 z-50 bg-white border-b border-[#D6E2F0] shadow-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm font-bold text-[#0F2A4A]">
          Impression · {displayDocNumber} ({format === 'ticket' ? 'Ticket 80mm' : `A4 ${orientation === 'landscape' ? 'Paysage' : 'Portrait'}`})
          {copies >= 2 && (
            <span className="ms-2 text-[#C2410C] font-semibold">
              — Imprimer en {copies} exemplaires (choisis {copies} copies dans la fenêtre Windows)
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="mx-btn-primary px-4 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Imprimer / PDF
          </button>
          <button
            type="button"
            onClick={() => window.close()}
            className="px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2A4A] text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#F2F6FC]"
          >
            <X className="w-3.5 h-3.5" /> Fermer
          </button>
        </div>
      </div>

      <div className="py-4 px-2 space-y-6 print:p-0 print:space-y-0">
        {Array.from({ length: copies }).flatMap((_, copyIdx) => {
          const cLabel =
            copyIdx === 0
              ? t('Exemplaire Client', 'نسخة العميل', 'Customer Copy')
              : copyIdx === 1
                ? t('Exemplaire Société', 'نسخة الشركة', 'Company Copy')
                : `Copie ${copyIdx + 1}`;

          if (format !== 'ticket') {
            const pages = paginateDocumentItems(fin.items, fin.hasMissingPrices);
            let runningStart = 0;
            return pages.map((pageItems, pageIdx) => {
              const startIdx = runningStart;
              runningStart += pageItems.length;
              return (
                <OfficialDocumentSheet
                  key={`${doc.id}-${copyIdx}-p${pageIdx + 1}`}
                  doc={doc}
                  company={company}
                  products={state.products}
                  matchedClient={matchedClient}
                  language={language}
                  copyLabel={cLabel}
                  tvaRateOverride={tvaRate}
                  pageNumber={pageIdx + 1}
                  totalPages={pages.length}
                  itemsOverride={pageItems}
                  itemStartIndex={startIdx}
                  t={t}
                />
              );
            });
          }

          return (
            <div
              key={copyIdx}
              dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
              className="print-only-sheet relative mx-auto bg-white text-[#0F172A] border border-[#D6E2F0] rounded-xl shadow-sm p-4 overflow-hidden max-w-[340px] text-[11px] print:border-0 print:rounded-none print:shadow-none"
            >
              <div className="relative z-10">
                <div className="flex flex-col items-center text-center border-b-2 border-[#D4A017] pb-2 mb-2">
                  <div className="font-extrabold text-[#0F2A4A] text-sm uppercase leading-tight">
                    {company.name}
                  </div>
                  <div className="text-[9px] font-bold text-[#FF7A00] uppercase">
                    {subtitleSpaced}
                  </div>
                  <div className="mt-1 text-[10px] font-bold text-[#0F2A4A] uppercase">
                    {docTypeLabel} · {displayDocNumber}
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {doc.date} · {cLabel}
                  </div>
                </div>

                <div className="text-[10px] border-b border-dashed border-[#D6E2F0] pb-2 mb-2 space-y-0.5">
                  <div className="font-bold text-[#0F2A4A]">
                    {partyTypeLabel} : {doc.partyName}
                  </div>
                  <div>{doc.address}{doc.city ? `, ${doc.city}` : ''}</div>
                  <div dir="ltr">{doc.phone}</div>
                </div>

                <table className="w-full text-start border-collapse mb-2">
                  <thead>
                    <tr className="border-b border-[#0F2A4A]/25 text-[#0F2A4A] text-[10px] uppercase">
                      <th className="py-1 text-start">{t('Article', 'المنتج', 'Item')}</th>
                      <th className="py-1 text-end">{t('Qté', 'الكمية', 'Qty')}</th>
                      <th className="py-1 text-end">{t('Total', 'الإجمالي', 'Total')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fin.items.map((it, i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-1 pe-1 font-medium">
                          <div>{it.name}</div>
                          {it.unitPrice > 0 && (
                            <div className="text-[9px] text-slate-500 tabular-nums">
                              {it.unitPrice} {currency} / u
                            </div>
                          )}
                        </td>
                        <td className="py-1 text-end tabular-nums">{it.qty}</td>
                        <td className="py-1 text-end tabular-nums font-semibold">
                          {it.lineTotal > 0 ? `${it.lineTotal} ${currency}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="space-y-0.5 text-[11px] border-t border-[#D6E2F0] pt-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t('Sous-total', 'المجموع الفرعي', 'Subtotal')}</span>
                    <span>{formatMAD(fin.subtotal)}</span>
                  </div>
                  {fin.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">{t('Livraison', 'التوصيل', 'Delivery')}</span>
                      <span>{formatMAD(fin.deliveryFee)}</span>
                    </div>
                  )}
                  {tvaRate > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">TVA ({tvaRate}%)</span>
                      <span>{formatMAD(Math.round(fin.subtotal * (tvaRate / 100) * 100) / 100)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-xs text-[#0F2A4A] border-t border-[#D4A017] pt-1">
                    <span>{t('TOTAL', 'الإجمالي', 'TOTAL')}</span>
                    <span className="text-[#FF7A00]">
                      {formatMAD(Math.round((fin.subtotal + fin.deliveryFee + Math.round(fin.subtotal * (tvaRate / 100) * 100) / 100) * 100) / 100)}
                    </span>
                  </div>
                  {doc.type === 'Facture' && (
                    <div className="text-[10px] text-slate-600 pt-0.5">
                      {t('Paiement', 'الدفع', 'Payment')} : <strong className="text-[#0F2A4A]">{paymentLabel}</strong>
                    </div>
                  )}
                </div>

                <div className="mt-2 pt-2 border-t border-[#D4A017]/60 text-center text-[8px] text-[#0F2A4A] leading-snug">
                  {footerLine}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
