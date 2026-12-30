import React from 'react';
import { Gift, Tag, Calendar, Users, Sparkles } from 'lucide-react';
import { OfferRecord } from '../types';
import { EffectiveCompanyInfo, OFFICIAL_LETTERHEAD_URL } from '../utils/companyInfo';
import { OfficialFooterText } from './OfficialFooterText';
import {
  computePromoDiscount,
  formatDateDMY,
  formatOfferAmount,
  getOfferStatus,
  isOfferAllProducts,
} from '../utils/promoPricing';

interface OfferFlyerSheetProps {
  offer: OfferRecord;
  company: EffectiveCompanyInfo;
  productImage?: string;
}

export const OfferFlyerSheet: React.FC<OfferFlyerSheetProps> = ({
  offer,
  company,
  productImage,
}) => {
  const allProducts = isOfferAllProducts(offer);
  const disc = computePromoDiscount(offer);
  const status = getOfferStatus(offer);
  const showPriceBlock = !allProducts && offer.originalPrice > 0;

  return (
    <div
      dir="rtl"
      className="relative w-[210mm] min-h-[297mm] bg-white text-[#0F2A4A] shadow-xl overflow-hidden flex flex-col print:shadow-none print:w-[210mm] print:min-h-[297mm]"
      style={{ fontFamily: 'Cairo, Arial, Helvetica, sans-serif' }}
    >
      {/* Official Header Letterhead */}
      <div className="w-full shrink-0">
        <img
          src={company.officialLetterheadUrl || OFFICIAL_LETTERHEAD_URL}
          alt={company.name}
          className="w-full h-auto block object-cover"
        />
      </div>

      {/* Main Flyer Body */}
      <div className="flex-1 px-[14mm] pt-[8mm] pb-[32mm] flex flex-col items-center justify-between gap-6">
        {/* Top Tag */}
        <div className="w-full flex items-center justify-between border-b-2 border-[#FF7A00]/30 pb-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold px-3.5 py-1.5 rounded-full bg-[#FFF4E8] text-[#FF7A00] border border-[#FF7A00]/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>عرض خاص وتخفيض محدود</span>
          </div>
          <div className="text-xs font-semibold text-[#64748B] tabular-nums">
            {status.isExpired ? 'عرض منتهي' : `صالح إلى غاية ${formatDateDMY(offer.endsAt)}`}
          </div>
        </div>

        {/* Central Promo Showcase */}
        <div className="w-full rounded-[24px] border-2 border-[#FF7A00]/25 bg-gradient-to-b from-[#FFFBF5] via-white to-[#F7FAFF] p-8 flex flex-col items-center text-center gap-5 shadow-sm">
          {/* Discount Pill */}
          <div className="inline-flex items-center gap-2 px-6 py-2 rounded-full bg-[#FF7A00] text-white text-2xl font-extrabold shadow-md tabular-nums">
            <Tag className="w-6 h-6" />
            <span dir="ltr">{disc.badgeAr}</span>
          </div>

          {/* Title */}
          <h1 className="text-[36px] font-extrabold text-[#0F2A4A] leading-tight">
            {offer.title}
          </h1>

          {/* Product Name */}
          <div className="text-lg font-bold text-[#1A3A7A] bg-[#EEF4FF] px-5 py-2 rounded-xl border border-[#D4E1F5]">
            {allProducts ? 'يشمل جميع المنتجات' : offer.productName}
          </div>

          {/* Product Visual */}
          {productImage && !allProducts ? (
            <div className="w-56 h-56 rounded-2xl bg-white border border-[#E2E8F0] p-3 flex items-center justify-center shadow-inner">
              <img
                src={productImage}
                alt={offer.productName}
                className="max-w-full max-h-full object-contain rounded-xl"
              />
            </div>
          ) : (
            <div className="w-36 h-36 rounded-3xl bg-gradient-to-br from-[#FFF4E8] to-[#FFE2C2] border border-[#FF7A00]/30 flex items-center justify-center">
              <Gift className="w-16 h-16 text-[#FF7A00]" />
            </div>
          )}

          {/* Price Comparison */}
          {showPriceBlock ? (
            <div className="flex flex-col items-center gap-1 pt-2">
              <div className="text-lg font-semibold text-[#94A3B8] line-through tabular-nums">
                السعر الأصلي: {formatOfferAmount(offer.originalPrice)} درهم
              </div>
              <div className="text-[48px] font-black text-emerald-600 leading-none tabular-nums">
                {formatOfferAmount(disc.finalPrice)}{' '}
                <span className="text-2xl font-bold">درهم</span>
              </div>
              <div className="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-1 rounded-full mt-2 tabular-nums">
                توفير {formatOfferAmount(disc.discountAmount)} درهم للوحدة
              </div>
            </div>
          ) : (
            <div className="py-2">
              <div className="text-3xl font-black text-emerald-600 tabular-nums">
                تخفيض فوري بقيمة <span dir="ltr">{disc.badgeAr}</span>
              </div>
              <p className="text-sm text-[#64748B] mt-1 font-medium">
                {allProducts
                  ? 'يطبق تلقائياً على جميع منتجاتنا عند الشراء خلال فترة العرض'
                  : 'يطبق تلقائياً في الفاتورة خلال فترة العرض'}
              </p>
            </div>
          )}

          {/* Short Description */}
          {offer.description && offer.description.trim() && (
            <p className="max-w-lg text-sm font-medium text-[#475569] leading-relaxed bg-white/80 px-5 py-3 rounded-xl border border-[#E2E8F0]">
              {offer.description.trim()}
            </p>
          )}
        </div>

        {/* Validity & Target Info Strip */}
        <div className="w-full grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0F2A4A] text-white flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#64748B]">فترة صلاحية العرض</div>
              <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums" dir="ltr">
                {formatDateDMY(offer.startsAt)} → {formatDateDMY(offer.endsAt)}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FF7A00] text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#64748B]">العرض موجه إلى</div>
              <div className="text-sm font-extrabold text-[#0F2A4A]">
                {offer.targetType === 'client' && offer.targetClientName
                  ? offer.targetClientName
                  : 'جميع الزبناء الكرام'}
              </div>
            </div>
          </div>
        </div>

        {/* Call to action strip */}
        <div className="w-full rounded-2xl bg-[#0F2A4A] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-base font-extrabold">اطلب الآن واستفد من العرض!</div>
            <div className="text-xs text-white/80 mt-0.5">{company.name} — {company.address}</div>
          </div>
          <div className="text-end tabular-nums" dir="ltr">
            <div className="text-lg font-extrabold text-[#FFBE76]">{company.mobilePhone}</div>
            <div className="text-xs text-white/80">{company.phone}</div>
          </div>
        </div>
      </div>

      {/* Official corporate footer */}
      <div
        dir="ltr"
        className="print-footer official-print-footer pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto box-border flex flex-col items-center justify-center text-center text-[#0B3D91] font-normal font-[Arial,Helvetica,sans-serif] h-[8.8%] min-h-[64px] px-[3mm] py-[2mm] text-[11px] leading-[1.35] print:w-[190mm] print:max-w-[190mm] print:px-[3mm] print:py-[2mm] print:text-[11px] print:font-normal print:text-[#0B3D91] print:leading-[1.35]"
        style={{ backgroundColor: 'transparent' }}
      >
        <OfficialFooterText info={company} />
      </div>
    </div>
  );
};
