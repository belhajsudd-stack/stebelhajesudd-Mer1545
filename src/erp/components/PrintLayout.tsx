import React, { useMemo, useRef } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import { ModalPortal } from './ModalPortal';

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Shared print window engine used by the reference Documents page (PrintModal)
 * and by the global <PrintLayout> component across the entire app.
 * Opens a clean A4 print window with the exact official letterhead styles,
 * golden wave footer background, transparency rules, and Ctrl+P fallback.
 */
export function openOfficialPrintWindow(
  newWindow: Window,
  contentHtml: string,
  title: string,
  format: 'a4' | 'ticket' = 'a4',
  orientation: 'portrait' | 'landscape' = 'portrait'
): void {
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
  const a4W = isLandscape ? '277mm' : '190mm';
  const a4H = isLandscape ? '190mm' : '277mm';

  const pageCss =
    format === 'ticket'
      ? '@page { size: 80mm auto; margin: 0; }'
      : `@page { size: A4${isLandscape ? ' landscape' : ''}; margin: 10mm; }`;

  const bodySizeCss =
    format === 'ticket'
      ? `body { width: 80mm; margin: 0 auto; padding: 0; background: #FFFFFF; zoom: 1 !important; }`
      : `body { width: ${a4W}; margin: 0 auto; padding: 0; background: #FFFFFF; zoom: 1 !important; }`;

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
    .print-only-sheet,
    .print-page {
      display: flex !important;
      flex-direction: column !important;
      justify-content: space-between !important;
      margin: 0 auto !important;
      padding: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      transform: none !important;
      zoom: 1 !important;
      page-break-after: always;
      break-after: page;
    }
    .print-content {
      flex: 1 !important;
    }
    tr {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
    }
    .print-only-a4 {
      width: ${a4W} !important;
      height: ${a4H} !important;
      max-width: ${a4W} !important;
      padding: 0 !important;
    }
    .print-footer,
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
      height: 8.8% !important;
      min-height: 22mm !important;
      padding: 2mm 3mm !important;
      background-image: url('/footer-bg.png') !important;
      background-size: 100% 100% !important;
      background-position: bottom center !important;
      background-repeat: no-repeat !important;
      background-color: transparent !important;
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
    .print-footer *,
    .official-print-footer *,
    .print-signatures,
    .print-signatures *,
    .signature-box,
    .signature-box *,
    .print-header-info,
    .print-header-info * {
      background: transparent !important;
      background-color: transparent !important;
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
      background: transparent !important;
    }
    .official-print-footer span {
      display: inline-block !important;
      white-space: nowrap !important;
      color: #0B3D91 !important;
      background: transparent !important;
    }
    .official-print-footer strong {
      font-weight: 700 !important;
      color: #0B3D91 !important;
      background: transparent !important;
    }
    body.format-ticket .print-only-sheet {
      width: 80mm !important;
      max-width: 80mm !important;
      padding: 3mm !important;
    }
    .print-only-sheet:last-child,
    .print-page:last-child { page-break-after: auto; break-after: auto; }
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

/**
 * Helper to trigger official print window from a ref container,
 * falling back cleanly to window.print() if popups are blocked.
 */
export function triggerOfficialPrint(
  container: HTMLElement | null,
  title: string,
  format: 'a4' | 'ticket' = 'a4',
  orientation: 'portrait' | 'landscape' = 'portrait'
): void {
  if (!container || container.getBoundingClientRect().height === 0 || !container.innerText.trim()) {
    return;
  }
  let newWindow: Window | null = null;
  try {
    newWindow = window.open('', '_blank');
  } catch {
    newWindow = null;
  }
  if (newWindow) {
    openOfficialPrintWindow(newWindow, container.innerHTML, title, format, orientation);
    return;
  }
  try {
    window.print();
  } catch {
    // user can press Ctrl + P
  }
}

/**
 * Paginate arbitrary rows into A4 pages cleanly up to the top of the golden wave footer.
 * Supports unlimited pages without splitting any row.
 */
export function paginatePrintRows<T>(
  rows: T[],
  options: {
    firstPageBudget?: number;
    contPageBudget?: number;
    signaturesHeight?: number;
    estimateRowHeight?: (row: T) => number;
  } = {}
): { rows: T[]; showSignatures: boolean }[] {
  const firstBudget = options.firstPageBudget ?? 580;
  const contBudget = options.contPageBudget ?? 630;
  const sigH = options.signaturesHeight ?? 72;
  const est = options.estimateRowHeight ?? (() => 24);

  if (rows.length === 0) {
    return [{ rows: [], showSignatures: true }];
  }

  const pages: { rows: T[]; showSignatures: boolean }[] = [];
  let current: T[] = [];
  let used = 0;

  for (const row of rows) {
    const budget = pages.length === 0 ? firstBudget : contBudget;
    const rh = est(row);
    if (current.length > 0 && used + rh > budget) {
      pages.push({ rows: current, showSignatures: false });
      current = [row];
      used = rh;
    } else {
      current.push(row);
      used += rh;
    }
  }

  const lastBudget = pages.length === 0 ? firstBudget : contBudget;
  if (used + sigH > lastBudget) {
    pages.push({ rows: current, showSignatures: false });
    pages.push({ rows: [], showSignatures: true });
  } else {
    pages.push({ rows: current, showSignatures: true });
  }

  return pages;
}

export interface PrintLayoutSheetProps {
  company: EffectiveCompanyInfo;
  pageNumber: number;
  totalPages: number;
  headerLeft?: string;
  headerCenter?: string;
  title?: string;
  subtitle?: string;
  dir?: 'ltr' | 'rtl';
  showHeaderBar?: boolean;
  showSignatures?: boolean;
  leftSignatureLabel?: string;
  rightSignatureLabel?: string;
  children: React.ReactNode;
}

/**
 * Single A4 Official Sheet matching the exact Documents page model:
 * - Official STE BELHAJ SUD NEGOCES letterhead background (untouched)
 * - Clean white middle mask + faint watermark exposing the golden wave footer
 * - Transparent .print-header-info with Page X / Y on every page
 * - Content strictly between top header wave and golden footer wave (~225mm)
 * - Transparent 2-box signatures ~2 lines after content on the last page only
 * - Golden wave .official-print-footer pinned at the bottom of every page
 */
export const PrintLayoutSheet: React.FC<PrintLayoutSheetProps> = ({
  company,
  pageNumber,
  totalPages,
  headerLeft,
  headerCenter,
  title,
  subtitle,
  dir = 'ltr',
  showHeaderBar = true,
  showSignatures = false,
  leftSignatureLabel = 'Responsable · المسؤول',
  rightSignatureLabel,
  children,
}) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const isFirstPage = pageNumber <= 1;
  const printDate = useMemo(() => new Date().toLocaleDateString('fr-FR'), []);
  const resolvedRightSig =
    rightSignatureLabel || `Direction ${company.name || 'STE BELHAJ SUD'} · الإدارة`;

  return (
    <div
      dir={dir}
      className="print-only-sheet print-only-a4 print-page relative mx-auto w-full max-w-[780px] bg-white border border-[#CBD5E1] rounded-lg shadow-sm overflow-hidden aspect-[1240/1754] print:w-[190mm] print:h-[277mm] print:max-w-[190mm] print:aspect-auto print:border-0 print:rounded-none print:shadow-none"
      style={{
        backgroundColor: '#FFFFFF',
        color: '#000000',
        fontFamily: 'Cairo, Arial, Helvetica, sans-serif',
      }}
    >
      {/* Full A4 Official Letterhead background — untouched */}
      <img
        src={letterheadUrl}
        alt={company.name || 'STE BELHAJ SUD'}
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill"
        style={{ zIndex: 0 }}
      />

      {/* Clean white center mask + faint watermark strictly behind middle text (exposes golden wave) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute top-[15.6%] bottom-[24.2%] left-0 right-0 flex items-center justify-center overflow-hidden"
        style={{ backgroundColor: '#FFFFFF', zIndex: 1 }}
      >
        <img
          src={watermarkUrl}
          alt=""
          className="w-[400px] max-w-[400px] object-contain"
          style={{ opacity: 0.05, zIndex: 0 }}
        />
      </div>

      {/* Content strictly between top header wave and top edge of golden wave footer */}
      <div
        className="print-content absolute top-[16%] bottom-[15%] left-[4%] right-[4%] flex flex-col justify-start gap-2"
        style={{ zIndex: 10, color: '#000000', background: 'transparent' }}
      >
        {showHeaderBar && (
          <div
            className="print-header-info grid grid-cols-12 items-stretch gap-2 mt-[4px]"
            style={{ background: 'transparent' }}
          >
            <div
              className="col-span-6 rounded-sm border border-[#0B3D91] px-2 py-[3px] text-center font-bold tabular-nums truncate flex items-center justify-center text-[11.5px] leading-[1.25]"
              style={{ background: 'transparent', color: '#0F2A4A' }}
            >
              {headerLeft || title || company.name || 'STE BELHAJ SUD'}
            </div>
            <div
              className="col-span-4 rounded-sm border border-[#0B3D91] px-2 py-[3px] text-center font-bold tabular-nums whitespace-nowrap flex items-center justify-center text-[11.5px] leading-[1.25]"
              style={{ background: 'transparent', color: '#0F2A4A' }}
            >
              {headerCenter || `Agadir, Le : ${printDate}`}
            </div>
            <div
              className="col-span-2 rounded-sm border border-[#0B3D91] px-1.5 py-[3px] text-center font-bold tabular-nums whitespace-nowrap flex items-center justify-center text-[11.5px] leading-[1.25]"
              style={{ background: 'transparent', color: '#0F2A4A' }}
            >
              Page {pageNumber} / {totalPages}
            </div>
          </div>
        )}

        {isFirstPage && title && (
          <div
            className="print-header-info text-center border-b-2 border-[#FF7A00] pb-1"
            style={{ background: 'transparent' }}
          >
            <h1
              className="font-extrabold leading-tight"
              style={{ color: '#000000', fontSize: '18px', textAlign: 'center', margin: 0 }}
            >
              {title}
            </h1>
            {subtitle && (
              <div
                className="text-[10.5px] font-semibold mt-0.5 leading-[1.2]"
                style={{ color: '#000000' }}
              >
                {subtitle}
              </div>
            )}
          </div>
        )}

        <div className="w-full" style={{ color: '#000000', background: 'transparent' }}>
          {children}
        </div>

        {showSignatures && (
          <div
            className="print-signatures mt-4 grid grid-cols-2 gap-6 pt-2 border-t border-dashed border-[#94A3B8]"
            style={{ position: 'relative', zIndex: 10, background: 'transparent' }}
          >
            <div
              className="signature-box rounded-lg border border-[#94A3B8] px-3 pt-1.5 pb-6 text-center"
              style={{ background: 'transparent' }}
            >
              <div className="text-[10px] font-bold leading-[1.2]" style={{ color: '#000000' }}>
                {leftSignatureLabel}
              </div>
            </div>
            <div
              className="signature-box rounded-lg border border-[#94A3B8] px-3 pt-1.5 pb-6 text-center"
              style={{ background: 'transparent' }}
            >
              <div className="text-[10px] font-bold leading-[1.2]" style={{ color: '#000000' }}>
                {resolvedRightSig}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Official golden wave footer pinned at the bottom of EVERY page */}
      <div
        className="print-footer official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35] print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]"
        style={{ backgroundColor: 'transparent', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};

export interface PrintLayoutProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  previewLabel?: string;
  pageCountLabel?: string;
  printButtonLabel?: string;
  backButtonLabel?: string;
  extraHeaderActions?: React.ReactNode;
  children: React.ReactNode;
  zIndexClass?: string;
  orientation?: 'portrait' | 'landscape';
}

/**
 * Unified Print Preview + Windows Print Engine modeled directly on the reference Documents page.
 * Shows the exact A4 sheets visibly on screen before printing, then opens the clean print window
 * (with automatic window.print() fallback if popups are blocked).
 */
export const PrintLayout: React.FC<PrintLayoutProps> = ({
  isOpen,
  onClose,
  title,
  previewLabel,
  pageCountLabel,
  printButtonLabel = 'Imprimer / PDF · طباعة',
  backButtonLabel = 'Retour · رجوع',
  extraHeaderActions,
  children,
  zIndexClass = 'z-[140]',
  orientation = 'portrait',
}) => {
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  if (!isOpen) return null;

  const handlePrint = () => {
    triggerOfficialPrint(printAreaRef.current, title, 'a4', orientation);
  };

  return (
    <ModalPortal
      onClose={onClose}
      zIndexClass={zIndexClass}
      ariaLabel={title}
      overlayClassName="mx-print-portal bg-[#E9EEF5] flex flex-col overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
    >
      {/* Top Print Toolbar matching the Documents page model */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="no-print sticky top-0 z-50 shrink-0 bg-white border-b border-[#D6E2F0] shadow-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="text-xs sm:text-sm font-bold text-[#0F2A4A] truncate">
          {previewLabel || title}
          {pageCountLabel && (
            <span className="ms-2 text-[#64748B] font-semibold">({pageCountLabel})</span>
          )}
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            {extraHeaderActions}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2A4A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#F2F6FC]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backButtonLabel}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="mx-btn-primary px-4 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{printButtonLabel}</span>
            </button>
          </div>
          <span className="text-[11px] text-[#64748B]">
            Si le bouton ne marche pas, appuie sur Ctrl + P
          </span>
        </div>
      </div>

      {/* Visible A4 Sheets Preview Area */}
      <div
        ref={printAreaRef}
        onClick={(e) => e.stopPropagation()}
        className="print-area flex-1 w-full py-4 px-2 space-y-6 flex flex-col items-center print:bg-white print:p-0 print:space-y-0"
      >
        {children}
      </div>
    </ModalPortal>
  );
};
