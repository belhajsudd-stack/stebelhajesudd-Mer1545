import React, { useState } from 'react';
import { Printer, MessageCircle, FileText, Receipt } from 'lucide-react';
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
import { OfficialDocumentSheet } from './OfficialDocumentSheet';

export const PrintModal: React.FC = () => {
  const { printDoc, setPrintDoc, state, language, t } = useApp();
  const [paper, setPaper] = useState<'Thermal 58mm' | 'Thermal 80mm' | 'A4'>('A4');
  const [copies, setCopies] = useState<1 | 2>(1);
  const [tvaRate, setTvaRate] = useState<number>(20);

  React.useEffect(() => {
    if (!printDoc) return;
    if (typeof printDoc.tvaRate === 'number' && printDoc.tvaRate > 0) {
      setTvaRate(printDoc.tvaRate);
    } else if (printDoc.type === 'Facture') {
      setTvaRate(state.settings.tvaEnabled ? state.settings.tvaRate || 20 : 20);
    } else {
      setTvaRate(0);
    }
  }, [printDoc, state.settings.tvaEnabled, state.settings.tvaRate]);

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

  const whatsappText = encodeURIComponent(
    `${company.name} - ${docTypeLabel} ${printDoc.number}\n` +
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
      `${t('Paiement', 'الدفع', 'Payment')}: ${paymentLabel}\n` +
      `${t('Tél', 'الهاتف', 'Tel')}: ${company.phone} / ${company.mobilePhone}\n${company.address}`
  );

  const isTicket = paper !== 'A4';
  const sheetWidth =
    paper === 'Thermal 58mm' ? 'max-w-[270px]' : paper === 'Thermal 80mm' ? 'max-w-[340px]' : 'max-w-3xl';
  const copyLabel =
    copies === 1
      ? t('1 copie', 'نسخة واحدة', '1 copy')
      : t('2 copies', 'نسختان', '2 copies');

  const subtitleSpaced = formatSpacedSubtitle(company.subtitle);
  const footerLine = formatOfficialFooterLine(company);

  return (
    <ModalPortal
      onClose={() => setPrintDoc(null)}
      ariaLabel={`${t('Aperçu impression', 'معاينة الطباعة', 'Print Preview')} · ${printDoc.number}`}
      overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[calc(100dvh-12px)] sm:max-h-[96vh] bg-white dark:bg-[#1B1B1B] rounded-[24px] border border-[#D6E2F0] shadow-2xl overflow-hidden flex flex-col print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:border-0"
      >
        <div className="no-print sticky top-0 z-10 shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 sm:py-3 border-b border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#161616]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Printer className="w-5 h-5 text-[#0F2A4A] dark:text-neutral-300 shrink-0" />
            <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] text-start truncate">
              {t('Aperçu officiel', 'معاينة رسمية', 'Official Preview')} · {printDoc.number}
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
              onClick={() => setCopies(copies === 1 ? 2 : 1)}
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
          {Array.from({ length: copies }).map((_, copyIdx) => {
            const cLabel =
              copyIdx === 0
                ? t('Exemplaire Client', 'نسخة العميل', 'Customer Copy')
                : t('Exemplaire Société', 'نسخة الشركة', 'Company Copy');

            if (!isTicket) {
              return (
                <OfficialDocumentSheet
                  key={copyIdx}
                  doc={printDoc}
                  company={company}
                  products={state.products}
                  matchedClient={matchedClient}
                  language={language}
                  copyLabel={cLabel}
                  tvaRateOverride={tvaRate}
                  pageNumber={1}
                  totalPages={1}
                  t={t}
                />
              );
            }

            return (
              <div
                key={copyIdx}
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
                      {docTypeLabel} · {printDoc.number}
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
                    <div className="text-[10px] text-slate-600 pt-0.5">
                      {t('Paiement', 'الدفع', 'Payment')} : <strong className="text-[#0F2A4A]">{paymentLabel}</strong>
                    </div>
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
          })}
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-t border-[#E2EAF4] dark:border-white/10 bg-white dark:bg-[#1B1B1B]">
          <span className="text-xs text-[#777777] dark:text-neutral-300">
            {t('Format', 'التنسيق', 'Format')} : {translateTerm(paper, language)} · {copyLabel}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/${printDoc.phone.replace(/\D/g, '') || state.settings.whatsapp}?text=${whatsappText}`}
              target="_blank"
              rel="noreferrer"
              className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 text-[#1A3A7A]" /> {t('Envoyer WhatsApp', 'إرسال عبر واتساب', 'Send WhatsApp')}
            </a>
            <button
              onClick={() => window.print()}
              className="mx-btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> {t('Imprimer / PDF', 'طباعة / PDF', 'Print / PDF')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
