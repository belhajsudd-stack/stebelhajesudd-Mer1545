import { OfferRecord } from '../types';

export interface OfferStatusInfo {
  key: 'active' | 'expiring' | 'scheduled' | 'paused' | 'expired';
  daysLeft: number;
  daysUntilStart: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
  isRunning: boolean;
}

export interface ComputedPromoDiscount {
  discountType: 'percent' | 'amount';
  discountValue: number;
  discountAmount: number;
  finalPrice: number;
  percent: number;
  badgeShort: string; // e.g. "-10%" or "-20 DH"
  badgeAr: string; // e.g. "-10%" or "-20 درهم"
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(dateStr: string, days: number): string {
  const parsed = parseIsoDateLocal(dateStr) || new Date();
  parsed.setDate(parsed.getDate() + days);
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const clean = dateStr.trim().slice(0, 10);
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const dt = new Date(year, month, day);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

export function formatDateDMY(dateStr?: string): string {
  const dt = parseIsoDateLocal(dateStr);
  if (!dt) return dateStr || '—';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

export function isOfferAllProducts(offer: OfferRecord): boolean {
  return Boolean(offer.applyToAllProducts || offer.productId === '__ALL__');
}

export function getOfferStatus(offer: OfferRecord, referenceDateStr?: string): OfferStatusInfo {
  const refDate = parseIsoDateLocal(referenceDateStr || getTodayIso()) || new Date();
  const startDate = parseIsoDateLocal(offer.startsAt);
  const endDate = parseIsoDateLocal(offer.endsAt);

  const msPerDay = 86400000;
  const daysLeft = endDate ? Math.round((endDate.getTime() - refDate.getTime()) / msPerDay) : 0;
  const daysUntilStart = startDate ? Math.round((startDate.getTime() - refDate.getTime()) / msPerDay) : 0;

  const isExpired = Boolean(endDate && daysLeft < 0);
  const isScheduled = Boolean(startDate && daysUntilStart > 0 && !isExpired);
  const isRunning = Boolean(offer.activeOnSite1 && !isExpired && !isScheduled);
  const isExpiringSoon = Boolean(isRunning && endDate && daysLeft >= 0 && daysLeft <= 7);

  if (isExpired) {
    return { key: 'expired', daysLeft, daysUntilStart, isExpired: true, isExpiringSoon: false, isRunning: false };
  }
  if (!offer.activeOnSite1) {
    return { key: 'paused', daysLeft, daysUntilStart, isExpired: false, isExpiringSoon: false, isRunning: false };
  }
  if (isScheduled) {
    return { key: 'scheduled', daysLeft, daysUntilStart, isExpired: false, isExpiringSoon: false, isRunning: false };
  }
  if (isExpiringSoon) {
    return { key: 'expiring', daysLeft, daysUntilStart, isExpired: false, isExpiringSoon: true, isRunning: true };
  }
  return { key: 'active', daysLeft, daysUntilStart, isExpired: false, isExpiringSoon: false, isRunning: true };
}

export function roundMoney(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

export function formatOfferAmount(val: number): string {
  const rounded = roundMoney(val);
  if (Number.isInteger(rounded)) {
    return rounded.toLocaleString('fr-FR');
  }
  return rounded.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function computePromoDiscount(offer: OfferRecord, overrideBasePrice?: number): ComputedPromoDiscount {
  const base =
    typeof overrideBasePrice === 'number' && overrideBasePrice > 0
      ? overrideBasePrice
      : Math.max(0, Number(offer.originalPrice) || 0);

  let discountType: 'percent' | 'amount' = offer.discountType || 'amount';
  let discountValue = typeof offer.discountValue === 'number' && offer.discountValue >= 0 ? offer.discountValue : 0;

  if (!offer.discountType || typeof offer.discountValue !== 'number') {
    const legacyOrig = Math.max(0, Number(offer.originalPrice) || 0);
    const legacyPromo = Math.max(0, Number(offer.promoPrice) || 0);
    const diff = Math.max(0, legacyOrig - legacyPromo);
    if (legacyOrig > 0 && diff > 0) {
      discountType = 'percent';
      discountValue = Math.round((diff / legacyOrig) * 100);
    } else {
      discountType = 'amount';
      discountValue = roundMoney(diff);
    }
  }

  let discountAmount = 0;
  let finalPrice = base;
  let percent = 0;

  if (discountType === 'percent') {
    const clampedPct = Math.min(100, Math.max(0, discountValue));
    discountValue = roundMoney(clampedPct);
    percent = Math.round(clampedPct);
    discountAmount = base > 0 ? roundMoney(base * (clampedPct / 100)) : 0;
    finalPrice = base > 0 ? Math.max(0, roundMoney(base - discountAmount)) : 0;
  } else {
    const rawAmt = Math.max(0, discountValue);
    discountValue = roundMoney(rawAmt);
    discountAmount = base > 0 ? roundMoney(Math.min(base, rawAmt)) : roundMoney(rawAmt);
    finalPrice = base > 0 ? Math.max(0, roundMoney(base - discountAmount)) : 0;
    percent = base > 0 ? Math.round((discountAmount / base) * 100) : 0;
  }

  const displayVal = Number.isInteger(discountValue) ? String(discountValue) : discountValue.toFixed(2);
  const badgeShort = discountType === 'percent' ? `-${displayVal}%` : `-${displayVal} DH`;
  const badgeAr = discountType === 'percent' ? `-${displayVal}%` : `-${displayVal} درهم`;

  return {
    discountType,
    discountValue,
    discountAmount,
    finalPrice,
    percent,
    badgeShort,
    badgeAr,
  };
}

export function offerMatchesDate(offer: OfferRecord, targetDateStr: string): boolean {
  const target = parseIsoDateLocal(targetDateStr);
  if (!target) return true;
  const start = parseIsoDateLocal(offer.startsAt);
  const end = parseIsoDateLocal(offer.endsAt);
  if (start && target < start) return false;
  if (end && target > end) return false;
  return true;
}

export function offerOverlapsMonth(offer: OfferRecord, year: number, monthIndex: number): boolean {
  const monthStart = new Date(year, monthIndex, 1);
  const monthEnd = new Date(year, monthIndex + 1, 0);
  const start = parseIsoDateLocal(offer.startsAt);
  const end = parseIsoDateLocal(offer.endsAt);
  if (!start && !end) return true;
  if (start && start > monthEnd) return false;
  if (end && end < monthStart) return false;
  return true;
}

export interface AppliedPromo {
  offer: OfferRecord;
  originalPrice: number;
  promoPrice: number;
  discountAmount: number;
  discountPercent: number;
  badgeShort: string; // e.g. "-10%" or "-20 DH"
  badgeLabel: string; // e.g. "Promo -10%" or "Promo -20 DH"
  endsAtFormatted: string; // e.g. "13/01/2027"
  isClientTargeted: boolean;
}

function getOfferPriorityRank(offer: OfferRecord): number {
  const p = Number(offer.priority);
  return Number.isFinite(p) && p >= 1 ? Math.floor(p) : 999;
}

export function getActivePromoForProduct(
  offers: OfferRecord[] | undefined,
  productId: string,
  originalPrice: number,
  dateStr?: string,
  clientId?: string,
  clientName?: string,
  options?: { respectDocFlag?: boolean }
): AppliedPromo | null {
  if (!offers || offers.length === 0 || !productId || originalPrice <= 0) return null;
  const refDateStr = (dateStr || getTodayIso()).slice(0, 10);
  const respectDocFlag = options?.respectDocFlag !== false;

  let best: { applied: AppliedPromo; priority: number; specificity: number } | null = null;

  for (const offer of offers) {
    if (!offer || !offer.activeOnSite1) continue;
    if (respectDocFlag && offer.applyAutoInDocs === false) continue;
    if (!offerMatchesDate(offer, refDateStr)) continue;

    const allProds = isOfferAllProducts(offer);
    if (!allProds && offer.productId !== productId) continue;

    const isClientTargeted = offer.targetType === 'client' && Boolean(offer.targetClientId || offer.targetClientName);
    if (isClientTargeted) {
      const idMatch = Boolean(clientId && offer.targetClientId && offer.targetClientId === clientId);
      const nameMatch = Boolean(
        clientName &&
          offer.targetClientName &&
          offer.targetClientName.trim().toLowerCase() === clientName.trim().toLowerCase()
      );
      if (!idMatch && !nameMatch) continue;
    }

    const computed = computePromoDiscount(offer, originalPrice);
    if (computed.discountAmount <= 0) continue;

    const priority = getOfferPriorityRank(offer);
    const specificity = (allProds ? 0 : 1) + (isClientTargeted ? 2 : 0);
    const applied: AppliedPromo = {
      offer,
      originalPrice: roundMoney(originalPrice),
      promoPrice: computed.finalPrice,
      discountAmount: computed.discountAmount,
      discountPercent: computed.percent,
      badgeShort: computed.badgeShort,
      badgeLabel: `Promo ${computed.badgeShort}`,
      endsAtFormatted: formatDateDMY(offer.endsAt),
      isClientTargeted,
    };

    const isBetter =
      !best ||
      priority < best.priority ||
      (priority === best.priority && specificity > best.specificity) ||
      (priority === best.priority &&
        specificity === best.specificity &&
        applied.discountAmount > best.applied.discountAmount);

    if (isBetter) {
      best = { applied, priority, specificity };
    }
  }

  return best ? best.applied : null;
}

export function getCatalogPromoForProduct(
  offers: OfferRecord[] | undefined,
  productId: string,
  originalPrice: number,
  dateStr?: string
): AppliedPromo | null {
  if (!offers || offers.length === 0 || !productId || originalPrice <= 0) return null;
  const refDateStr = (dateStr || getTodayIso()).slice(0, 10);

  let best: { applied: AppliedPromo; priority: number; specificity: number } | null = null;

  for (const offer of offers) {
    if (!offer || !offer.activeOnSite1) continue;
    if (offer.showInCatalog === false) continue;
    if (
      Array.isArray(offer.placements) &&
      offer.placements.length > 0 &&
      offer.placements.includes('internal_only')
    ) {
      continue;
    }
    if (!offerMatchesDate(offer, refDateStr)) continue;

    const allProds = isOfferAllProducts(offer);
    if (!allProds && offer.productId !== productId) continue;

    const isClientTargeted = offer.targetType === 'client' && Boolean(offer.targetClientId || offer.targetClientName);
    const computed = computePromoDiscount(offer, originalPrice);
    if (computed.discountAmount <= 0) continue;

    const priority = getOfferPriorityRank(offer);
    // Prefer general ("الكل") product-specific promos on catalog cards; still display client promos if no general promo exists
    const specificity = (allProds ? 0 : 2) + (isClientTargeted ? 0 : 1);
    const applied: AppliedPromo = {
      offer,
      originalPrice: roundMoney(originalPrice),
      promoPrice: computed.finalPrice,
      discountAmount: computed.discountAmount,
      discountPercent: computed.percent,
      badgeShort: computed.badgeShort,
      badgeLabel: `Promo ${computed.badgeShort}`,
      endsAtFormatted: formatDateDMY(offer.endsAt),
      isClientTargeted,
    };

    const isBetter =
      !best ||
      priority < best.priority ||
      (priority === best.priority && specificity > best.specificity) ||
      (priority === best.priority &&
        specificity === best.specificity &&
        applied.discountAmount > best.applied.discountAmount);

    if (isBetter) {
      best = { applied, priority, specificity };
    }
  }

  return best ? best.applied : null;
}
