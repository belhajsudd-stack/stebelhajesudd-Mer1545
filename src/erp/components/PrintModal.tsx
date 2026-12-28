import React, { useState } from 'react';
import { Printer, MessageCircle, FileText, Receipt } from 'lucide-react';
import { useApp } from '../store';
import { getCurrencySymbol, isRtlLanguage, translateTerm } from '../i18n';
import { OFFICIAL_LOGO_URL, formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

export const PrintModal: React.FC = () => {
  const { printDoc, setPrintDoc, state, language, t } = useApp();
  const [paper, setPaper] = useState<'Thermal 58mm' | 'Thermal 80mm' | 'A4'>(state.settings.printerType);
  const [copies, setCopies] = useState<1 | 2>(state.settings.printCopies);

  if (!printDoc) return null;

  const s = state.settings;
  const formattedAddress = s.address.toLowerCase().includes(s.city.toLowerCase())
    ? s.address
    : `${s.address}, ${s.city}`;
  const displayWa = s.alertPhone.startsWith('212') && s.alertPhone.length === 12
    ? `0${s.alertPhone.slice(3).replace(/(\d)(\d{2})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4 $5')}`
    : s.alertPhone;
  const docTypeLabel = translateTerm(printDoc.type, language);
  const paymentLabel = translateTerm(printDoc.payment, language);
  const partyTypeLabel = translateTerm(printDoc.partyType, language);
  const toComplete = t('à compléter', 'قيد الاستكمال', 'to complete');
  const companyName = s.name || 'STE BELHAJ SUD';
  const whatsappText = encodeURIComponent(
    `${companyName} - ${docTypeLabel} ${printDoc.number}\n` +
      `${t('Client', 'العميل', 'Client')}: ${printDoc.partyName}\n` +
      `${t('Ville', 'المدينة', 'City')}: ${printDoc.city}\n` +
      printDoc.items.map((it) => `- ${it.name} ×${it.qty} : ${it.unitPrice > 0 ? formatMAD(it.qty * it.unitPrice) : toComplete}`).join('\n') +
      `\n${t('Livraison', 'التوصيل', 'Delivery')}: ${formatMAD(printDoc.deliveryFee)}\n` +
      `${t('TOTAL', 'الإجمالي', 'TOTAL')}: ${formatMAD(printDoc.total)}\n` +
      `${t('Paiement', 'الدفع', 'Payment')}: ${paymentLabel}\n` +
      `${t('Tél', 'الهاتف', 'Tel')}: ${s.phone} | WhatsApp: ${displayWa}\n${formattedAddress}`
  );

  const isTicket = paper !== 'A4';
  const sheetWidth = paper === 'Thermal 58mm' ? 'max-w-[270px]' : paper === 'Thermal 80mm' ? 'max-w-[340px]' : 'max-w-2xl';
  const copyLabel = copies === 1
    ? t('1 copie', 'نسخة واحدة', '1 copy')
    : t('2 copies', 'نسختان', '2 copies');

  return (
    <ModalPortal
      onClose={() => setPrintDoc(null)}
      ariaLabel={`${t('Aperçu impression', 'معاينة الطباعة', 'Print Preview')} · ${printDoc.number}`}
      overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] bg-white dark:bg-[#1B1B1B] rounded-[24px] border border-[#D6E2F0] shadow-2xl overflow-hidden flex flex-col print:max-w-none print:max-h-none print:shadow-none print:rounded-none"
      >
        <div className="no-print sticky top-0 z-10 shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#161616]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Printer className="w-5 h-5 text-[#000000] dark:text-neutral-300 shrink-0" />
            <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] text-start truncate">
              {t('Aperçu impression', 'معاينة الطباعة', 'Print Preview')} · {printDoc.number}
            </h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {(['Thermal 58mm', 'Thermal 80mm', 'A4'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaper(mode)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${ paper === mode ? 'bg-[#FF7A00] text-white' : 'bg-white border border-[#D6E2F0] text-[#000000]' }`}
              >
                {mode === 'A4' ? <FileText className="w-3.5 h-3.5" /> : <Receipt className="w-3.5 h-3.5" />}
                {translateTerm(mode, language)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCopies(copies === 1 ? 2 : 1)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-[#D6E2F0] text-[#000000] whitespace-nowrap cursor-pointer"
            >
              {copyLabel}
            </button>
            <ModalCloseButton
              onClick={() => setPrintDoc(null)}
              label={t('Fermer', 'إغلاق', 'Close')}
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-5 bg-[#F2F6FC] dark:bg-[#0F2349] overflow-y-auto space-y-5">
          {Array.from({ length: copies }).map((_, copyIdx) => (
            <div
              key={copyIdx}
              dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
              className={`print-only-sheet mx-auto bg-white text-[#0F172A] border border-[#D6E2F0] rounded-2xl shadow-sm p-5 ${sheetWidth} ${ isTicket ? 'text-[11px] ' : 'text-sm' }`}
            >
              <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#D6E2F0] pb-3 mb-3">
                <div className="logo flex items-center gap-3">
                  <img
                    src={OFFICIAL_LOGO_URL}
                    alt={companyName}
                    className={`mx-logo-img block h-auto object-contain shrink-0 ${isTicket ? 'w-[108px]' : 'w-[168px]'}`}
                  />
                  <div className="font-bold text-[#0F2A4A] text-xs sm:text-sm leading-tight">
                    {companyName}
                  </div>
                </div>
                <div className="text-end">
                  <div className="font-bold text-[#000000] uppercase text-xs">{docTypeLabel}</div>
                  <div className="tabular-nums font-semibold">{printDoc.number}</div>
                  <div className="text-[10px] text-slate-500">
                    {copyIdx === 0
                      ? t('Exemplaire Client', 'نسخة العميل', 'Customer Copy')
                      : t('Exemplaire Société', 'نسخة الشركة', 'Company Copy')}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] border-b border-[#D6E2F0] pb-3 mb-3">
                <div>
                  <div className="font-semibold text-[#000000]">{formattedAddress}</div>
                  <div>{t('Tél', 'الهاتف', 'Tel')} : {s.phone}{displayWa ? ` · WA : ${displayWa}` : ''}</div>
                  <div>{t('Email', 'البريد الإلكتروني', 'Email')} : {s.email}</div>
                  <div className="text-[10px] text-slate-500">
                    ICE: {s.ice || toComplete} · RC: {s.rc || toComplete} · IF: {s.ifNumber || toComplete}
                  </div>
                </div>
                <div className="sm:text-end">
                  <div className="text-[10px] text-slate-500">{partyTypeLabel}</div>
                  <div className="font-bold text-[#0F172A]">{printDoc.partyName}</div>
                  <div>{printDoc.address} · {printDoc.city}</div>
                  <div dir="ltr" className={isRtlLanguage(language) ? 'text-right' : ''}>{printDoc.phone}</div>
                  <div>{t('Date', 'التاريخ', 'Date')} : {printDoc.date}</div>
                </div>
              </div>

              <table className="w-full text-start border-collapse mb-3">
                <thead>
                  <tr className="border-b border-[#000000]/20 text-[#000000] text-[13px] uppercase">
                    <th className="py-1.5 text-start">{t('Article', 'المنتج', 'Item')}</th>
                    <th className="py-1.5 text-end">{t('Qté', 'الكمية', 'Qty')}</th>
                    <th className="py-1.5 text-end">{t('P.U', 'سعر الوحدة', 'Unit Price')}</th>
                    <th className="py-1.5 text-end">{t('Total', 'الإجمالي', 'Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {printDoc.items.map((it, i) => (
                    <tr key={i} className="border-b border-slate-100">
                      <td className="py-1.5 pe-2 font-medium">{it.name}</td>
                      <td className="py-1.5 text-end tabular-nums">{it.qty}</td>
                      <td className="py-1.5 text-end tabular-nums">
                        {it.unitPrice > 0 ? `${it.unitPrice} ${getCurrencySymbol(language)}` : toComplete}
                      </td>
                      <td className="py-1.5 text-end tabular-nums font-semibold">
                        {it.unitPrice > 0 ? `${it.qty * it.unitPrice} ${getCurrencySymbol(language)}` : toComplete}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-col items-end space-y-1 text-xs border-t border-[#D6E2F0] pt-2">
                <div className="flex justify-between w-48 tabular-nums">
                  <span className="text-slate-600">{t('Sous-total', 'المجموع الفرعي', 'Subtotal')}</span>
                  <span>{formatMAD(printDoc.subtotal)}</span>
                </div>
                {printDoc.deliveryFee > 0 && (
                  <div className="flex justify-between w-48 tabular-nums">
                    <span className="text-slate-600">{t('Livraison', 'التوصيل', 'Delivery')}</span>
                    <span>{formatMAD(printDoc.deliveryFee)}</span>
                  </div>
                )}
                {printDoc.tvaAmount > 0 && (
                  <div className="flex justify-between w-48 tabular-nums">
                    <span className="text-slate-600">{t('TVA', 'ضريبة القيمة المضافة', 'VAT')} ({printDoc.tvaRate}%)</span>
                    <span>{formatMAD(printDoc.tvaAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between w-48 font-bold text-sm text-[#000000] border-t border-[#000000]/30 pt-1 tabular-nums">
                  <span>{t('TOTAL', 'الإجمالي', 'TOTAL')}</span>
                  <span>{formatMAD(printDoc.total)}</span>
                </div>
                <div className="text-[11px] text-slate-600 pt-1">
                  {t('Paiement', 'الدفع', 'Payment')} : <strong className="text-[#000000]">{paymentLabel}</strong>
                </div>
              </div>

              {printDoc.signatureDataUrl && (
                <div className="mt-3 pt-2 border-t border-dashed border-slate-300 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">{t('Signature client :', 'توقيع العميل:', 'Customer signature:')}</span>
                  <img src={printDoc.signatureDataUrl} alt={t('Signature', 'التوقيع', 'Signature')} className="h-12 object-contain" />
                </div>
              )}

              <div className="mt-3 pt-2 border-t border-slate-200 text-center text-[10px] text-slate-500">
                RIB : {s.rib || toComplete} · {t('Imprimante', 'الطابعة', 'Printer')} : {s.printerName}
                <div className="mt-0.5 text-[#1A3A7A] font-medium">
                  {t(`Merci pour votre confiance — ${companyName}`, `شكرًا لثقتكم — ${companyName}`, `Thank you for your trust — ${companyName}`)}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-[#E2EAF4] dark:border-white/10 bg-white dark:bg-[#1B1B1B]">
          <span className="text-xs text-[#777777] dark:text-neutral-300">
            {t('Format', 'التنسيق', 'Format')} : {translateTerm(paper, language)} · {copyLabel}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/${printDoc.phone.replace(/\D/g, '') || s.whatsapp}?text=${whatsappText}`}
              target="_blank"
              rel="noreferrer"
              className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 text-[#1A3A7A]" /> {t('Envoyer WhatsApp', 'إرسال عبر واتساب', 'Send WhatsApp')}
            </a>
            <button
              onClick={() => window.print()}
              className="mx-btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> {t('Imprimer maintenant', 'طباعة الآن', 'Print Now')}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
