import React, { useState } from 'react';
import { ArrowLeft, Printer, MessageCircle, FileText, Receipt } from 'lucide-react';
import { useApp } from '../store';
import { getCurrencySymbol, isRtlLanguage, translateTerm } from '../i18n';
import { formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  formatOfficialFooterLine,
  formatSpacedSubtitle,
  getCompanyInfo,
} from '../utils/companyInfo';
import { computeDocumentFinancials } from '../utils/documentTotals';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { OfficialDocumentSheet, paginateDocumentItems } from './OfficialDocumentSheet';

const DEFAULT_WINDOWS_PRINTER = "Utiliser l'imprimante par défaut de Windows";

interface SavedPrinterSettings {
  imprimante: string;
  copies: string;
  format: 'a4' | 'ticket';
  orientation?: 'portrait' | 'landscape';
}

function readSavedPrinterSettings(): SavedPrinterSettings {
  try {
    const raw = localStorage.getItem('printerSettings');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPrinterSettings>;
      return {
        imprimante: DEFAULT_WINDOWS_PRINTER,
        copies:
          parsed.copies === '2' || parsed.copies === '3' ? parsed.copies : '1',
        format: parsed.format === 'ticket' ? 'ticket' : 'a4',
        orientation: parsed.orientation === 'landscape' ? 'landscape' : 'portrait',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    imprimante: DEFAULT_WINDOWS_PRINTER,
    copies: '1',
    format: 'a4',
    orientation: 'portrait',
  };
}

function applyPrintPageStyle(format: 'a4' | 'ticket', orientation: 'portrait' | 'landscape') {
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
    styleEl.textContent = `@page { size: A4 ${orientation}; margin: 0; }`;
  }
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function writeFullInvoiceToPrintWindow(
  newWindow: Window,
  contentHtml: string,
  title: string,
  format: 'a4' | 'ticket',
  orientation: 'portrait' | 'landscape'
) {
  const headStyles: string[] = [];
  document.head.querySelectorAll('link[rel="stylesheet"]').forEach((node) => {
    const link = node as HTMLLinkElement;
    if (link.href) {
      headStyles.push(`<link rel="stylesheet" href="${escapeHtmlText(link.href)}" />`);
    }
  });
  document.head.querySelectorAll('style').forEach((node) => {
    if (node.id === 'mx-dynamic-print-page') return;
    if (node.textContent) {
      headStyles.push(`<style>${node.textContent}</style>`);
    }
  });

  const isLandscape = orientation === 'landscape';
  const a4W = isLandscape ? '297mm' : '210mm';
  const a4H = isLandscape ? '210mm' : '297mm';

  const pageCss =
    format === 'ticket'
      ? '@page { size: 80mm auto; margin: 0; }'
      : `@page { size: A4${isLandscape ? ' landscape' : ''}; margin: 0; }`;

  const bodySizeCss =
    format === 'ticket'
      ? `body { width: 80mm; margin: 0 auto; padding: 0; background: #FFFFFF; zoom: 1 !important; }`
      : `body { width: ${a4W}; margin: 0 auto; padding: 0; background: #FFFFFF; zoom: 1 !important; color: #000000; }`;

  const safeOrigin = escapeHtmlText(window.location.origin);
  const safeTitle = escapeHtmlText(title);

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <base href="${safeOrigin}/" />
  <title>${safeTitle}</title>
  ${headStyles.join('\n  ')}
  <style>
    ${pageCss}
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
    html, ${bodySizeCss}
    .print-page, .print-only-sheet {
      display: flex !important;
      flex-direction: column !important;
      position: relative !important;
      overflow: hidden !important;
      margin: 0 auto !important;
      padding: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      transform: none !important;
      zoom: 1 !important;
      background: #FFFFFF !important;
      color: #000000 !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .print-page, .print-only-a4 {
      width: ${a4W} !important;
      height: ${a4H} !important;
      max-width: ${a4W} !important;
      max-height: ${a4H} !important;
      padding: 0 !important;
    }
    .print-page:last-child, .print-only-sheet:last-child {
      page-break-after: avoid !important;
      break-after: auto !important;
    }
    .print-safe-zone {
      top: 45mm !important;
      bottom: 52mm !important;
      left: 9mm !important;
      right: 9mm !important;
    }
    .print-table { width: 100%; border-collapse: collapse; }
    .print-table thead { display: table-header-group; }
    .print-table tr { page-break-inside: avoid; break-inside: avoid; }
    .official-print-footer {
      position: absolute !important;
      bottom: 0 !important;
      left: 0 !important;
      right: 0 !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: center !important;
      align-items: center !important;
      margin: 0 auto !important;
      box-sizing: border-box !important;
      width: ${a4W} !important;
      max-width: ${a4W} !important;
      height: 24mm !important;
      min-height: 22mm !important;
      padding: 2mm 4mm !important;
      font-family: Arial, Helvetica, sans-serif !important;
      font-size: 11px !important;
      font-weight: 400 !important;
      letter-spacing: -0.015em !important;
      color: #0B3D91 !important;
      line-height: 1.35 !important;
      text-align: center !important;
      writing-mode: horizontal-tb !important;
      direction: ltr !important;
      transform: none !important;
      zoom: 1 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .official-print-footer p {
      display: block !important;
      width: 100% !important;
      margin: 0 auto !important;
      text-align: center !important;
      font-family: Arial, Helvetica, sans-serif !important;
      font-weight: 400 !important;
      letter-spacing: -0.015em !important;
      color: #0B3D91 !important;
    }
    .official-print-footer span {
      display: inline-block !important;
      white-space: nowrap !important;
      color: #0B3D91 !important;
    }
    .official-print-footer strong {
      font-weight: 700 !important;
      color: #0B3D91 !important;
    }
    body.format-ticket .print-only-sheet {
      width: 80mm !important;
      max-width: 80mm !important;
      padding: 3mm !important;
    }
    .print-only-sheet:last-child { page-break-after: auto; }
    .no-print { display: none !important; }
  </style>
</head>
<body class="format-${format} orient-${orientation}">
  ${contentHtml}
</body>
</html>`;

  const wDoc = newWindow.document;
  wDoc.open();
  wDoc.write(html);
  wDoc.close();

  window.setTimeout(() => {
    try {
      newWindow.focus();
      newWindow.print();
    } catch {
      // ignore if browser blocks programmatic print
    }
  }, 500);
}

export const PrintModal: React.FC = () => {
  const { printDoc, setPrintDoc, state, language, t } = useApp();
  const [paper, setPaper] = useState<'Thermal 58mm' | 'Thermal 80mm' | 'A4'>(() =>
    readSavedPrinterSettings().format === 'ticket' ? 'Thermal 80mm' : 'A4'
  );
  const [copies, setCopies] = useState<1 | 2 | 3>(() => {
    const c = Number(readSavedPrinterSettings().copies);
    return c === 2 || c === 3 ? c : 1;
  });
  const [tvaRate, setTvaRate] = useState<number>(20);

  // "Paramètres d'Impression" popup state
  const [printPopupOpen, setPrintPopupOpen] = useState(false);
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [popupCopies, setPopupCopies] = useState<'1' | '2' | '3'>(
    () => (readSavedPrinterSettings().copies as '1' | '2' | '3') || '1'
  );
  const [popupFormat, setPopupFormat] = useState<'a4' | 'ticket'>(
    () => readSavedPrinterSettings().format
  );
  const [popupOrientation, setPopupOrientation] = useState<'portrait' | 'landscape'>(
    () => readSavedPrinterSettings().orientation || 'portrait'
  );
  const printTimerRef = React.useRef<number | null>(null);
  const printAreaRef = React.useRef<HTMLDivElement | null>(null);
  const pendingPrintWinRef = React.useRef<{
    win: Window;
    format: 'a4' | 'ticket';
    orientation: 'portrait' | 'landscape';
  } | null>(null);

  React.useEffect(() => {
    const saved = readSavedPrinterSettings();
    setPopupCopies((saved.copies as '1' | '2' | '3') || '1');
    setPopupFormat(saved.format);
    setPopupOrientation(saved.orientation || 'portrait');
    setPaper(saved.format === 'ticket' ? 'Thermal 80mm' : 'A4');
    const c = Number(saved.copies);
    setCopies(c === 2 || c === 3 ? c : 1);
    document.body.classList.remove('format-a4', 'format-ticket');
    document.body.classList.add('format-' + saved.format);
  }, []);

  React.useEffect(() => {
    if (!printDoc) {
      setFullscreenPreview(false);
      setPrintPopupOpen(false);
      document.body.classList.remove('mx-printing-modal');
      return;
    }
    document.body.classList.add('mx-printing-modal');
    setFullscreenPreview(false);
    if (typeof printDoc.tvaRate === 'number' && printDoc.tvaRate > 0) {
      setTvaRate(printDoc.tvaRate);
    } else if (printDoc.type === 'Facture') {
      setTvaRate(state.settings.tvaEnabled ? state.settings.tvaRate || 20 : 20);
    } else {
      setTvaRate(0);
    }
    return () => {
      document.body.classList.remove('mx-printing-modal');
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
        printTimerRef.current = null;
      }
      pendingPrintWinRef.current = null;
    };
  }, [printDoc, state.settings.tvaEnabled, state.settings.tvaRate]);

  React.useEffect(() => {
    if (!fullscreenPreview || !pendingPrintWinRef.current || !printDoc) return;
    const container = printAreaRef.current;
    if (!container) return;
    const pending = pendingPrintWinRef.current;
    pendingPrintWinRef.current = null;
    writeFullInvoiceToPrintWindow(
      pending.win,
      container.innerHTML,
      `${printDoc.type} ${formatDocNumberDisplay(printDoc.type, printDoc.number, printDoc.date)}`,
      pending.format,
      pending.orientation
    );
  }, [fullscreenPreview, paper, copies, popupFormat, popupOrientation, tvaRate, printDoc]);

  if (!printDoc) return null;

  const company = getCompanyInfo(state.settings);
  const fin = computeDocumentFinancials(printDoc, state.products);
  const effTvaAmount = Math.round(fin.subtotal * (tvaRate / 100) * 100) / 100;
  const effTotal = Math.round((fin.subtotal + fin.deliveryFee + effTvaAmount) * 100) / 100;
  const matchedClient = state.clients.find(
    (c) => c.name.trim().toLowerCase() === printDoc.partyName.trim().toLowerCase()
  );
  const docTypeLabel = translateTerm(printDoc.type, language);
  const paymentLabel = translateTerm(printDoc.payment, language);
  const partyTypeLabel = translateTerm(printDoc.partyType, language);
  const toComplete = t('à compléter', 'قيد الاستكمال', 'to complete');
  const currency = getCurrencySymbol(language);

  const displayDocNumber = formatDocNumberDisplay(printDoc.type, printDoc.number, printDoc.date);

  const whatsappText = encodeURIComponent(
    `${company.name} - ${docTypeLabel} ${displayDocNumber}\n` +
      `${t('Client', 'العميل', 'Client')}: ${printDoc.partyName}\n` +
      `${t('Ville', 'المدينة', 'City')}: ${printDoc.city}\n` +
      fin.items
        .map(
          (it) =>
            `- ${it.name} ×${it.qty} : ${
              it.lineTotal > 0 ? formatMAD(it.lineTotal) : toComplete
            }`
        )
        .join('\n') +
      `\n${t('Livraison', 'التوصيل', 'Delivery')}: ${formatMAD(fin.deliveryFee)}\n` +
      `TVA (${tvaRate}%): ${formatMAD(effTvaAmount)}\n` +
      `${t('TOTAL TTC', 'الإجمالي', 'TOTAL TTC')}: ${formatMAD(effTotal)}\n` +
      (printDoc.type === 'Facture' ? `${t('Paiement', 'الدفع', 'Payment')}: ${paymentLabel}\n` : '') +
      `${t('Tél', 'الهاتف', 'Tel')}: ${company.phone} / ${company.mobilePhone}\n${company.address}`
  );

  const isTicket = paper !== 'A4';
  const sheetWidth =
    paper === 'Thermal 58mm' ? 'max-w-[270px]' : paper === 'Thermal 80mm' ? 'max-w-[340px]' : 'max-w-3xl';
  const copyLabel =
    copies === 1
      ? t('1 copie', 'نسخة واحدة', '1 copy')
      : copies === 2
        ? t('2 copies', 'نسختان', '2 copies')
        : t('3 copies', '3 نسخ', '3 copies');

  const subtitleSpaced = formatSpacedSubtitle(company.subtitle);
  const footerLine = formatOfficialFooterLine(company);

  const openPrintPopup = () => {
    const saved = readSavedPrinterSettings();
    setPopupCopies((saved.copies as '1' | '2' | '3') || '1');
    setPopupFormat(paper === 'Thermal 80mm' ? 'ticket' : 'a4');
    setPopupOrientation(saved.orientation || 'portrait');
    setPrintPopupOpen(true);
  };

  const closePrintPopup = () => {
    setPrintPopupOpen(false);
  };

  const handleStartInPagePrint = () => {
    const selectedCopies = popupCopies;
    const format = popupFormat;
    const orientation = popupOrientation;
    const numericCopies = Number(selectedCopies);

    // Open blank window synchronously inside click handler so popup blockers allow it
    let newWindow: Window | null = null;
    try {
      newWindow = window.open('', '_blank');
    } catch {
      newWindow = null;
    }

    try {
      localStorage.setItem(
        'printerSettings',
        JSON.stringify({
          imprimante: DEFAULT_WINDOWS_PRINTER,
          copies: selectedCopies,
          format,
          orientation,
        })
      );
      sessionStorage.setItem('printDoc', JSON.stringify(printDoc));
    } catch {
      // ignore storage errors
    }

    document.body.classList.remove('format-a4', 'format-ticket', 'orient-portrait', 'orient-landscape');
    document.body.classList.add('format-' + format, 'orient-' + orientation);

    setPaper(format === 'ticket' ? 'Thermal 80mm' : 'A4');
    setCopies(numericCopies === 2 || numericCopies === 3 ? numericCopies : 1);
    applyPrintPageStyle(format, orientation);

    closePrintPopup();

    if (newWindow) {
      pendingPrintWinRef.current = { win: newWindow, format, orientation };
    }

    setFullscreenPreview(true);

    if (!newWindow) {
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
      printTimerRef.current = window.setTimeout(() => {
        printTimerRef.current = null;
        try {
          window.print();
        } catch {
          // user can press Ctrl + P
        }
      }, 250);
    }
  };

  const handlePrintFromFullscreen = () => {
    let newWindow: Window | null = null;
    try {
      newWindow = window.open('', '_blank');
    } catch {
      newWindow = null;
    }

    if (newWindow && printAreaRef.current) {
      writeFullInvoiceToPrintWindow(
        newWindow,
        printAreaRef.current.innerHTML,
        `${printDoc.type} ${displayDocNumber}`,
        popupFormat,
        popupOrientation
      );
      return;
    }

    try {
      window.print();
    } catch {
      // user can press Ctrl + P
    }
  };

  const handleModalClose = () => {
    if (printPopupOpen) {
      setPrintPopupOpen(false);
    } else if (fullscreenPreview) {
      setFullscreenPreview(false);
    } else {
      setPrintDoc(null);
    }
  };

  const paginatedPages = paginateDocumentItems(fin.items, fin.hasMissingPrices);

  const renderedSheets = Array.from({ length: copies }).flatMap((_, copyIdx) => {
    const cLabel =
      copyIdx === 0
        ? t('Exemplaire Client', 'نسخة العميل', 'Customer Copy')
        : t('Exemplaire Société', 'نسخة الشركة', 'Company Copy');

    if (!isTicket) {
      let runningStart = 0;
      return paginatedPages.map((pageItems, pageIdx) => {
        const startIdx = runningStart;
        runningStart += pageItems.length;
        return (
          <OfficialDocumentSheet
            key={`${printDoc.id}-${copyIdx}-p${pageIdx + 1}`}
            doc={printDoc}
            company={company}
            products={state.products}
            matchedClient={matchedClient}
            language={language}
            copyLabel={cLabel}
            tvaRateOverride={tvaRate}
            pageNumber={pageIdx + 1}
            totalPages={paginatedPages.length}
            itemsOverride={pageItems}
            itemStartIndex={startIdx}
            t={t}
          />
        );
      });
    }

    return (
      <div
        key={`${printDoc.id}-${copyIdx}`}
        dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
        className={`print-only-sheet relative mx-auto bg-white text-[#0F172A] border border-[#D6E2F0] rounded-2xl shadow-sm p-4 overflow-hidden ${sheetWidth} text-[11px]`}
      >
        {/* Faint watermark */}
        <img
          src={company.logoUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none mx-logo-img absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 object-contain opacity-[0.06] z-0"
        />

        <div className="relative z-10">
          <div className="flex flex-col items-center text-center border-b-2 border-[#D4A017] pb-2.5 mb-2.5">
            <img
              src={company.logoUrl}
              alt={company.name}
              className="mx-logo-img h-12 w-auto object-contain mb-1"
            />
            <div className="font-extrabold text-[#0F2A4A] text-sm uppercase leading-tight">
              {company.name}
            </div>
            <div className="text-[9px] font-bold text-[#FF7A00] uppercase">
              {subtitleSpaced}
            </div>
            <div className="mt-1.5 text-[10px] font-bold text-[#0F2A4A] uppercase">
              {docTypeLabel} · {displayDocNumber}
            </div>
            <div className="text-[9px] text-slate-500">
              {printDoc.date} · {cLabel}
            </div>
          </div>

          <div className="text-[10px] border-b border-dashed border-[#D6E2F0] pb-2 mb-2 space-y-0.5">
            <div className="font-bold text-[#0F2A4A]">
              {partyTypeLabel} : {printDoc.partyName}
            </div>
            <div>
              {printDoc.address}
              {printDoc.city ? `, ${printDoc.city}` : ''}
            </div>
            <div dir="ltr" className={isRtlLanguage(language) ? 'text-right' : ''}>
              {printDoc.phone}
            </div>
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
            {fin.tvaAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600">TVA ({fin.tvaRate}%)</span>
                <span>{formatMAD(fin.tvaAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-xs text-[#0F2A4A] border-t border-[#D4A017] pt-1">
              <span>{t('TOTAL', 'الإجمالي', 'TOTAL')}</span>
              <span className="text-[#FF7A00]">{formatMAD(fin.total)}</span>
            </div>
            {printDoc.type === 'Facture' && (
              <div className="text-[10px] text-slate-600 pt-0.5">
                {t('Paiement', 'الدفع', 'Payment')} : <strong className="text-[#0F2A4A]">{paymentLabel}</strong>
              </div>
            )}
          </div>

          {printDoc.signatureDataUrl && (
            <div className="mt-2 pt-1.5 border-t border-dashed border-slate-300 flex items-center justify-between">
              <span className="text-[9px] text-slate-500">{t('Signature :', 'التوقيع:', 'Signature:')}</span>
              <img src={printDoc.signatureDataUrl} alt="" className="h-10 object-contain" />
            </div>
          )}

          <div className="mt-2.5 pt-2 border-t border-[#D4A017]/60 text-center text-[8px] text-[#0F2A4A] leading-snug">
            {footerLine}
          </div>
        </div>
      </div>
    );
  });

  if (fullscreenPreview) {
    return (
      <ModalPortal
        onClose={handleModalClose}
        zIndexClass="z-[120]"
        ariaLabel={`${t('Aperçu impression', 'معاينة الطباعة', 'Print Preview')} · ${displayDocNumber}`}
        overlayClassName="mx-print-portal bg-[#E9EEF5] flex flex-col overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="no-print sticky top-0 z-50 shrink-0 bg-white border-b border-[#D6E2F0] shadow-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="text-xs sm:text-sm font-bold text-[#0F2A4A]">
            Impression · {displayDocNumber} (
            {popupFormat === 'ticket'
              ? 'Ticket 80mm'
              : `A4 ${popupOrientation === 'landscape' ? 'Paysage' : 'Portrait'}`}
            )
            {copies >= 2 && (
              <span className="ms-2 text-[#C2410C] font-semibold">
                — Imprimer en {copies} exemplaires (choisis {copies} copies dans la fenêtre Windows)
              </span>
            )}
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFullscreenPreview(false)}
                className="px-3.5 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2A4A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F2F6FC]"
              >
                <ArrowLeft className="w-4 h-4" /> Retour
              </button>
              <button
                type="button"
                onClick={handlePrintFromFullscreen}
                className="mx-btn-primary px-4 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Imprimer - Ouvrir la fenêtre Windows
              </button>
            </div>
            <span className="text-[11px] text-[#64748B]">
              Si le bouton ne marche pas, appuie sur Ctrl + P
            </span>
          </div>
        </div>
        <div
          ref={printAreaRef}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 py-4 px-2 space-y-6 print:p-0 print:space-y-0"
        >
          {renderedSheets}
        </div>
      </ModalPortal>
    );
  }

  return (
    <ModalPortal
      onClose={handleModalClose}
      ariaLabel={`${t('Aperçu impression', 'معاينة الطباعة', 'Print Preview')} · ${displayDocNumber}`}
      overlayClassName="mx-print-portal bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[calc(100dvh-12px)] sm:max-h-[96vh] bg-white dark:bg-[#1B1B1B] rounded-[24px] border border-[#D6E2F0] shadow-2xl overflow-hidden flex flex-col print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:border-0"
      >
        <div className="no-print sticky top-0 z-10 shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 sm:py-3 border-b border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#161616]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Printer className="w-5 h-5 text-[#0F2A4A] dark:text-neutral-300 shrink-0" />
            <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] text-start truncate">
              {t('Aperçu officiel', 'معاينة رسمية', 'Official Preview')} · {displayDocNumber}
            </h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {(['Thermal 58mm', 'Thermal 80mm', 'A4'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaper(mode)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  paper === mode
                    ? 'bg-[#FF7A00] text-white'
                    : 'bg-white border border-[#D6E2F0] text-[#0F2A4A]'
                }`}
              >
                {mode === 'A4' ? (
                  <FileText className="w-3.5 h-3.5" />
                ) : (
                  <Receipt className="w-3.5 h-3.5" />
                )}
                {translateTerm(mode, language)}
              </button>
            ))}
            <div className="inline-flex items-center gap-1 rounded-full bg-white border border-[#D6E2F0] p-0.5">
              {[20, 0].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setTvaRate(rate)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    tvaRate === rate
                      ? 'bg-[#004785] text-white'
                      : 'text-[#0F2A4A] hover:bg-[#F2F6FC]'
                  }`}
                >
                  TVA {rate}%
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCopies(copies === 1 ? 2 : copies === 2 ? 3 : 1)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-[#D6E2F0] text-[#0F2A4A] whitespace-nowrap cursor-pointer"
            >
              {copyLabel}
            </button>
            <ModalCloseButton
              onClick={() => setPrintDoc(null)}
              label={t('Fermer', 'إغلاق', 'Close')}
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 p-2.5 sm:p-3 bg-[#F2F6FC] dark:bg-[#0F2349] overflow-y-auto space-y-4 print:p-0 print:bg-white print:overflow-visible">
          {renderedSheets}
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-t border-[#E2EAF4] dark:border-white/10 bg-white dark:bg-[#1B1B1B]">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-[#777777] dark:text-neutral-300">
              {t('Format', 'التنسيق', 'Format')} : {translateTerm(paper, language)} · {copyLabel}
            </span>
            {copies >= 2 && (
              <span className="text-[11px] font-semibold text-[#C2410C]">
                Imprimer en {copies} exemplaires - choisis le nombre de copies dans la fenêtre Windows
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`https://wa.me/${printDoc.phone.replace(/\D/g, '') || state.settings.whatsapp}?text=${whatsappText}`}
              target="_blank"
              rel="noreferrer"
              className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 text-[#1A3A7A]" /> {t('Envoyer WhatsApp', 'إرسال عبر واتساب', 'Send WhatsApp')}
            </a>
            <button
              type="button"
              onClick={openPrintPopup}
              className="mx-btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> {t('Imprimer / PDF', 'طباعة / PDF', 'Print / PDF')}
            </button>
          </div>
        </div>
      </div>

      {/* Popup "Paramètres d'Impression" */}
      {printPopupOpen && (
        <div
          onClick={closePrintPopup}
          className="no-print fixed inset-0 z-[130] bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#163063] border border-[#D6E2F0] dark:border-white/15 shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-[#0F2A4A] dark:text-white">
                <Printer className="w-4 h-4 text-[#FF7A00]" />
                <span>Paramètres d'Impression</span>
              </div>
              <ModalCloseButton onClick={closePrintPopup} label="Annuler" />
            </div>

            <div className="p-5 space-y-4">
              {/* Information Windows */}
              <div className="rounded-xl border border-[#C7D6EA] bg-[#F2F6FC] px-3 py-2.5 text-[11px] font-medium text-[#0F2A4A] leading-snug">
                Ton imprimante branchée au PC (USB / WiFi / Bluetooth) va apparaître dans la fenêtre Windows qui va s'ouvrir. Assure-toi qu'elle est branchée et allumée.
              </div>

              {/* Choix Imprimante */}
              <div className="space-y-1.5">
                <span className="font-bold text-[#0F2A4A] dark:text-white block">
                  Choix Imprimante
                </span>
                <input id="printerSelect" type="hidden" value={DEFAULT_WINDOWS_PRINTER} />
                <button
                  type="button"
                  className="w-full py-2.5 px-3 rounded-xl border border-[#0F2A4A] bg-[#0F2A4A] text-white font-bold text-xs text-center cursor-default"
                >
                  {DEFAULT_WINDOWS_PRINTER}
                </button>
              </div>

              {/* Nombre de copies */}
              <div className="space-y-1.5">
                <label htmlFor="copiesSelect" className="font-bold text-[#0F2A4A] dark:text-white block">
                  Nombre de copies
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['1', '2', '3'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPopupCopies(c)}
                      className={`py-2 rounded-xl border font-bold cursor-pointer transition-colors ${
                        popupCopies === c
                          ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                          : 'bg-white text-[#0F2A4A] border-[#CBD5E1] hover:bg-[#F2F6FC]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <select
                  id="copiesSelect"
                  value={popupCopies}
                  onChange={(e) => setPopupCopies((e.target.value as '1' | '2' | '3') || '1')}
                  className="sr-only"
                  aria-label="Nombre de copies"
                >
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
                {(popupCopies === '2' || popupCopies === '3') && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#C2410C]">
                    Imprimer en {popupCopies} exemplaires - choisis le nombre de copies dans la fenêtre Windows
                  </div>
                )}
              </div>

              {/* Format papier */}
              <div className="space-y-1.5">
                <label htmlFor="formatSelect" className="font-bold text-[#0F2A4A] dark:text-white block">
                  Format papier
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'a4' as const, label: 'A4' },
                    { value: 'ticket' as const, label: 'Ticket 80mm' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPopupFormat(opt.value)}
                      className={`py-2 rounded-xl border font-bold cursor-pointer transition-colors ${
                        popupFormat === opt.value
                          ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                          : 'bg-white text-[#0F2A4A] border-[#CBD5E1] hover:bg-[#F2F6FC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <select
                  id="formatSelect"
                  value={popupFormat}
                  onChange={(e) => setPopupFormat(e.target.value === 'ticket' ? 'ticket' : 'a4')}
                  className="sr-only"
                  aria-label="Format papier"
                >
                  <option value="a4">A4</option>
                  <option value="ticket">Ticket 80mm</option>
                </select>
              </div>

              {/* Orientation */}
              <div className="space-y-1.5">
                <span className="font-bold text-[#0F2A4A] dark:text-white block">Orientation</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: 'portrait' as const, label: 'Portrait' },
                    { value: 'landscape' as const, label: 'Paysage' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPopupOrientation(opt.value)}
                      className={`py-2 rounded-xl border font-bold cursor-pointer transition-colors ${
                        popupOrientation === opt.value
                          ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                          : 'bg-white text-[#0F2A4A] border-[#CBD5E1] hover:bg-[#F2F6FC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {/* Petit aide Bluetooth */}
              <p className="text-[10.5px] text-[#64748B] leading-snug pt-1 border-t border-[#E8ECF1]">
                Astuce : Pour Bluetooth, va d'abord dans Windows &gt; Paramètres &gt; Bluetooth &gt; Ajouter un appareil, appaire ton imprimante, puis elle apparaîtra dans la fenêtre Windows.
              </p>
            </div>

            <div className="px-5 py-3 border-t border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] flex flex-col items-end gap-1">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closePrintPopup}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2A4A] font-bold cursor-pointer hover:bg-[#F2F6FC]"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleStartInPagePrint}
                  className="mx-btn-primary px-4 py-2 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Imprimer - Ouvrir la fenêtre Windows
                </button>
              </div>
              <span className="text-[11px] text-[#64748B]">
                Si le bouton ne marche pas, appuie sur Ctrl + P
              </span>
            </div>
          </div>
        </div>
      )}
    </ModalPortal>
  );
};
