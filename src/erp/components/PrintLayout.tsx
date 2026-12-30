import React from 'react';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';

export interface PrintLayoutProps {
  company: EffectiveCompanyInfo;
  /** Document title shown in the fixed top header bar on EVERY page (e.g. "Facture N° : FAC 0000160 /2026") */
  headerLeft: string;
  /** Date shown in the fixed top header bar on EVERY page (e.g. "Agadir, Le : 29/12/2026") */
  headerCenter: string;
  /** 1-based page number */
  pageNumber: number;
  /** Total number of pages */
  totalPages: number;
  /** Optional text direction ('ltr' by default, 'rtl' for Arabic target reports) */
  dir?: 'ltr' | 'rtl';
  /** Optional compact preview sizing for embedded previews */
  compactPreview?: boolean;
  /** Optional continuation note override on intermediate pages */
  continuationText?: string;
  children: React.ReactNode;
}

/**
 * Global A4 Print Layout for STE BELHAJ SUD (210mm x 297mm).
 *
 * Strict Safety Zone (Rule 1 & Rule 3):
 * - Header (official logo wave): 0mm -> 45mm (15.15%)
 * - Content Safe Zone: 45mm -> 245mm (15.15% -> bottom 17.51%) — NEVER touches the bottom wave or footer!
 * - Bottom decorative wave + safety gap: 245mm -> 273mm (~28mm decorative zone above footer box, >=35mm clearance from footer text)
 * - Fixed Official Footer: 273mm -> 297mm (bottom 0, height 8.08% / 24mm) on EVERY page.
 */
export const PrintLayout: React.FC<PrintLayoutProps> = ({
  company,
  headerLeft,
  headerCenter,
  pageNumber,
  totalPages,
  dir = 'ltr',
  compactPreview = false,
  continuationText = 'Suite page suivante...',
  children,
}) => {
  const letterheadUrl = company.officialLetterheadUrl?.trim() || OFFICIAL_LETTERHEAD_URL;
  const watermarkUrl = company.logoUrl?.trim() || '/assets/ste-belhaj-sud-logo.png';
  const isLastPage = pageNumber >= totalPages;

  return (
    <div
      dir={dir}
      className={`print-page print-only-sheet print-only-a4 ${
        compactPreview ? 'max-w-[520px] text-[9px]' : 'max-w-[794px] text-[13px]'
      }`}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#000000',
        fontFamily: dir === 'rtl' ? 'Cairo, Arial, Helvetica, sans-serif' : 'Arial, Helvetica, sans-serif',
      }}
    >
      {/* Layer 0: Official STE BELHAJ SUD full-page A4 letterhead (fixed header logo + decorative waves) */}
      <img
        src={letterheadUrl}
        alt="Entête officiel STE BELHAJ SUD NEGOCES"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-fill"
        style={{ zIndex: 0 }}
      />

      {/* Layer 1: Clean pure-white content mask strictly ABOVE the green safety line (45mm -> 245mm) + faint watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 flex items-center justify-center overflow-hidden"
        style={{
          top: '15.15%',
          bottom: '17.51%',
          backgroundColor: '#FFFFFF',
          zIndex: 1,
        }}
      >
        <img
          src={watermarkUrl}
          alt=""
          className={compactPreview ? 'w-[240px] max-w-[240px] object-contain' : 'w-[380px] max-w-[380px] object-contain'}
          style={{ opacity: 0.05, zIndex: 0 }}
        />
      </div>

      {/* Layer 10: Fixed Safe Content Zone — strictly 45mm (top 15.15%) to 245mm (bottom 17.51%) */}
      <div
        dir={dir}
        className="print-safe-zone absolute flex flex-col justify-between overflow-hidden"
        style={{
          top: '15.15%',
          bottom: '17.51%',
          left: '4.3%',
          right: '4.3%',
          zIndex: 10,
          color: '#000000',
          backgroundColor: 'transparent',
        }}
      >
        <div className="flex flex-col flex-1 min-h-0" style={{ color: '#000000' }}>
          {/* FIXED TOP SUB-HEADER BAR ON EVERY PAGE: Ref/N° | Date | Page X / Y */}
          <div
            dir="ltr"
            className={`grid grid-cols-12 items-stretch shrink-0 ${
              compactPreview ? 'gap-1 mb-1 mt-[2px]' : 'gap-2 mb-2 mt-[4px]'
            }`}
          >
            <div
              className={`col-span-5 rounded-sm border border-[#0B3D91] bg-white px-2 text-center font-bold tabular-nums truncate flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7px] leading-[1.2]' : 'py-[3px] text-[12px] leading-[1.25]'
              }`}
              style={{ color: '#000000', backgroundColor: '#FFFFFF' }}
            >
              {headerLeft}
            </div>
            <div
              className={`col-span-4 rounded-sm border border-[#0B3D91] bg-white px-2 text-center font-bold tabular-nums whitespace-nowrap flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7px] leading-[1.2]' : 'py-[3px] text-[12px] leading-[1.25]'
              }`}
              style={{ color: '#000000', backgroundColor: '#FFFFFF' }}
            >
              {headerCenter}
            </div>
            <div
              className={`col-span-3 rounded-sm border border-[#0B3D91] bg-white px-2 text-center font-bold tabular-nums whitespace-nowrap flex items-center justify-center ${
                compactPreview ? 'py-[1.5px] text-[7px] leading-[1.2]' : 'py-[3px] text-[12px] leading-[1.25]'
              }`}
              style={{ color: '#000000', backgroundColor: '#FFFFFF' }}
            >
              Page {pageNumber} / {totalPages}
            </div>
          </div>

          {/* Page Body */}
          <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden" style={{ color: '#000000' }}>
            {children}
          </div>
        </div>

        {/* Intermediate page continuation indicator right above the green safety line */}
        {!isLastPage && (
          <div
            className={`shrink-0 text-end font-bold border-t border-dashed border-[#94A3B8] ${
              compactPreview ? 'pt-0.5 text-[7px]' : 'pt-1 text-[10.5px]'
            }`}
            style={{ color: '#000000' }}
          >
            {continuationText}
          </div>
        )}
      </div>

      {/* Layer 20: FIXED OFFICIAL FOOTER ON EVERY PAGE (exact legal info, #0B3D91 on warm yellow bar) */}
      <div
        className={`official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] bg-gradient-to-b from-[#fcd79e] via-[#ffdda4] to-[#ffe49e] ${
          compactPreview
            ? 'h-[8.1%] min-h-[38px] px-1.5 py-0.5 text-[6.8px] leading-[1.3]'
            : 'h-[8.1%] min-h-[60px] px-[4mm] py-[2mm] text-[11px] leading-[1.35]'
        }`}
        style={{
          zIndex: 20,
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
        }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
