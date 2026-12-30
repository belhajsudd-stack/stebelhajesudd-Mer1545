import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Gift,
  Plus,
  Clock,
  Wallet,
  Calendar,
  Tag,
  Pencil,
  PauseCircle,
  PlayCircle,
  Printer,
  MessageCircle,
  RefreshCw,
  Search,
  Users,
  Package,
  Layers,
  Trash2,
  X,
  Check,
  Sparkles,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../store';
import { OfferPlacement, OfferRecord, OfferSectionPosition, Product } from '../types';
import { getCompanyInfo } from '../utils/companyInfo';
import {
  addDaysIso,
  computePromoDiscount,
  formatDateDMY,
  formatOfferAmount,
  getOfferStatus,
  getTodayIso,
  isOfferAllProducts,
  offerMatchesDate,
  offerOverlapsMonth,
  parseIsoDateLocal,
  roundMoney,
} from '../utils/promoPricing';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { OfferFlyerSheet } from './OfferFlyerSheet';

type StatusFilter = 'all' | 'active' | 'expiring' | 'expired' | 'paused';
type ModalMode = 'create' | 'edit' | 'renew';

interface PromoSiteOption {
  id: string;
  nom: string;
  url: string;
  isMain?: boolean;
}

const WEBSITES_STORAGE_KEY = 'websites';
const LEGACY_SITES_STORAGE_KEY = 'mx_offer_sites_v1';

const PLACEMENT_OPTIONS: {
  id: OfferPlacement;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'home_banner', label: 'الصفحة الرئيسية - بانر كبير في الأعلى', shortLabel: 'الصفحة الرئيسية (بانر)' },
  { id: 'product_card', label: 'صفحة المنتج نفسه - badge على بطاقة المنتج', shortLabel: 'صفحة المنتج' },
  { id: 'category_page', label: 'صفحة القسم / Catégorie (مثال: Huiles Moteur)', shortLabel: 'صفحة القسم' },
  { id: 'popup', label: 'نافذة منبثقة Popup عند دخول الزبون للموقع', shortLabel: 'نافذة Popup' },
  { id: 'top_bar', label: 'شريط علوي Top Bar', shortLabel: 'شريط علوي' },
  { id: 'offers_page', label: 'قسم "العروض" - صفحة خاصة بالعروض', shortLabel: 'قسم العروض' },
  { id: 'internal_only', label: 'لا يظهر في الموقع - فقط في الفواتير / داخلي', shortLabel: 'داخلي فقط' },
];

const SECTION_OPTIONS = [
  'القسم الرئيسي',
  'زيوت المحرك',
  'زيوت ناقل الحركة',
  'سوائل التبريد',
  'فلاتر',
  'إكسسوارات',
  'الكل',
];

const SECTION_POSITION_OPTIONS: { id: OfferSectionPosition; label: string }[] = [
  { id: 'first', label: 'في الأول' },
  { id: 'middle', label: 'في الوسط' },
  { id: 'last', label: 'في الأخير' },
];

function normalizeSiteRecord(raw: unknown): PromoSiteOption | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const nom =
    typeof obj.nom === 'string' && obj.nom.trim()
      ? obj.nom.trim()
      : typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim()
        : '';
  const url = typeof obj.url === 'string' ? obj.url.trim() : '';
  if (!id || !nom) return null;
  return { id, nom, url };
}

function loadCustomSites(): PromoSiteOption[] {
  try {
    const rawPrimary = window.localStorage.getItem(WEBSITES_STORAGE_KEY);
    if (rawPrimary) {
      const parsed = JSON.parse(rawPrimary);
      if (Array.isArray(parsed)) {
        return parsed.map(normalizeSiteRecord).filter((x): x is PromoSiteOption => Boolean(x));
      }
    }
    const rawLegacy = window.localStorage.getItem(LEGACY_SITES_STORAGE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      if (Array.isArray(parsed)) {
        const migrated = parsed
          .map(normalizeSiteRecord)
          .filter((x): x is PromoSiteOption => Boolean(x));
        if (migrated.length > 0) {
          window.localStorage.setItem(WEBSITES_STORAGE_KEY, JSON.stringify(migrated));
        }
        return migrated;
      }
    }
    return [];
  } catch {
    return [];
  }
}

function saveCustomSites(sites: PromoSiteOption[]): void {
  try {
    const clean = sites.map(({ id, nom, url }) => ({ id, nom, url }));
    window.localStorage.setItem(WEBSITES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
}

const PROMOTIONS_STORAGE_KEY = 'promotions';

function syncPromotionsToStorage(offers: OfferRecord[]): void {
  try {
    const mapped = (offers || []).map((o) => {
      const disc = computePromoDiscount(o);
      const isAll = isOfferAllProducts(o);
      const pls = Array.isArray(o.placements) && o.placements.length > 0 ? o.placements : ['product_card'];
      return {
        id: o.id,
        nom: o.title || '',
        produitId: isAll ? '__ALL__' : o.productId,
        type: disc.discountType,
        valeur: disc.discountValue,
        prixAvant: Math.max(0, Number(o.originalPrice) || 0),
        prixApres: Math.max(0, Number(o.promoPrice) || 0),
        dateDebut: o.startsAt || '',
        dateFin: o.endsAt || '',
        pourQui: o.targetType === 'client' ? o.targetClientName || o.targetClientId || 'زبون معين' : 'الكل',
        website: o.siteName || 'steoulhajsud',
        placements: pls.map((id) => PLACEMENT_OPTIONS.find((p) => p.id === id)?.shortLabel || id),
        priorité: Number(o.priority) >= 1 ? Math.floor(Number(o.priority)) : 1,
        statut: o.activeOnSite1 ? 'نشط' : 'متوقف',
      };
    });
    window.localStorage.setItem(PROMOTIONS_STORAGE_KEY, JSON.stringify(mapped));
  } catch {
    // ignore storage quota errors
  }
}

function getOfferPlacements(offer: OfferRecord): OfferPlacement[] {
  if (Array.isArray(offer.placements) && offer.placements.length > 0) {
    return offer.placements;
  }
  return ['home_banner', 'product_card'];
}

function getPlacementShortSummary(offer: OfferRecord): string {
  const pls = getOfferPlacements(offer);
  if (pls.includes('internal_only')) return 'داخلي فقط (الفواتير)';
  return pls
    .map((id) => PLACEMENT_OPTIONS.find((p) => p.id === id)?.shortLabel || id)
    .join(' + ');
}

function getProductImage(prod: Product | undefined): string | undefined {
  if (!prod) return undefined;
  const primaryGallery = prod.images?.find((img) => img.isPrimary)?.url;
  if (primaryGallery) return primaryGallery;
  if (prod.images?.[0]?.url) return prod.images[0].url;
  if (prod.image && prod.image.trim()) return prod.image;
  return undefined;
}

function buildWhatsAppHref(offer: OfferRecord, clientPhone?: string, companyName?: string): string {
  const allProducts = isOfferAllProducts(offer);
  const disc = computePromoDiscount(offer);
  const lines: string[] = [
    `🎁 *${offer.title}*`,
    companyName ? `من ${companyName}` : '',
    allProducts ? '📦 يشمل جميع المنتجات' : `📦 المنتج: ${offer.productName}`,
    !allProducts && offer.originalPrice > 0
      ? `💰 السعر قبل العرض: ${formatOfferAmount(offer.originalPrice)} درهم\n✅ سعر العرض: ${formatOfferAmount(disc.finalPrice)} درهم (${disc.badgeAr})`
      : `🔥 تخفيض: ${disc.badgeAr}`,
    `📅 صالح من ${formatDateDMY(offer.startsAt)} إلى ${formatDateDMY(offer.endsAt)}`,
    offer.description?.trim() ? `📝 ${offer.description.trim()}` : '',
  ].filter(Boolean);

  const text = encodeURIComponent(lines.join('\n'));
  const cleanPhone = (clientPhone || '').replace(/\D+/g, '');
  if (cleanPhone.length >= 9) {
    const intl = cleanPhone.startsWith('0')
      ? `212${cleanPhone.slice(1)}`
      : cleanPhone.startsWith('212')
        ? cleanPhone
        : `212${cleanPhone}`;
    return `https://wa.me/${intl}?text=${text}`;
  }
  return `https://wa.me/?text=${text}`;
}

export const OffersView: React.FC = () => {
  const { state, setState, showToast, setActivePage } = useApp();
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const todayStr = getTodayIso();

  // Websites list (main default site + any custom sites persisted separately in localStorage key "websites")
  const mainSite: PromoSiteOption = useMemo(() => {
    const rawName = (company.name || 'STE BELHAJ SUD').trim();
    const fullLabel = `الموقع الرئيسي - ${rawName}`;
    return { id: 'main', nom: fullLabel, url: '', isMain: true };
  }, [company.name]);

  const [customSites, setCustomSites] = useState<PromoSiteOption[]>(() => loadCustomSites());
  const availableSites = useMemo(() => [mainSite, ...customSites], [mainSite, customSites]);

  // Filters
  const [dateFilter, setDateFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('create');
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [applyToAllProducts, setApplyToAllProducts] = useState(false);
  const [productId, setProductId] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
  const [discountValue, setDiscountValue] = useState<string>('10');
  const [startsAt, setStartsAt] = useState(todayStr);
  const [endsAt, setEndsAt] = useState(addDaysIso(todayStr, 14));
  const [targetType, setTargetType] = useState<'all' | 'client'>('all');
  const [targetClientId, setTargetClientId] = useState('');
  const [description, setDescription] = useState('');
  const [showInCatalog, setShowInCatalog] = useState(true);
  const [applyAutoInDocs, setApplyAutoInDocs] = useState(true);
  // Website placement fields
  const [siteId, setSiteId] = useState<string>('main');
  const [addingSite, setAddingSite] = useState(false);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteUrl, setNewSiteUrl] = useState('');
  const [siteInlineError, setSiteInlineError] = useState<string | null>(null);
  const [siteSuccessBanner, setSiteSuccessBanner] = useState<string | null>(null);
  const [deleteSiteTarget, setDeleteSiteTarget] = useState<PromoSiteOption | null>(null);
  const [placements, setPlacements] = useState<OfferPlacement[]>(['home_banner', 'product_card']);
  const [displaySection, setDisplaySection] = useState<string>('القسم الرئيسي');
  const [sectionPosition, setSectionPosition] = useState<OfferSectionPosition>('first');
  const [priority, setPriority] = useState<string>('1');

  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    product?: string;
    discountValue?: string;
  }>({});
  const [isSavingOffer, setIsSavingOffer] = useState(false);
  const [pageSuccessBanner, setPageSuccessBanner] = useState<string | null>(null);
  const prodComboRef = useRef<HTMLDivElement | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  // Print, Site Preview & Delete state
  const [printingOffer, setPrintingOffer] = useState<OfferRecord | null>(null);
  const [sitePreviewOffer, setSitePreviewOffer] = useState<OfferRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OfferRecord | null>(null);

  // Close product search dropdown on outside click
  useEffect(() => {
    if (!modalOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (prodComboRef.current && !prodComboRef.current.contains(e.target as Node)) {
        setProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [modalOpen]);

  // Clean deduped offers list (no duplicates, no empty broken cards)
  const cleanOffers = useMemo(() => {
    const seen = new Set<string>();
    const out: OfferRecord[] = [];
    for (const o of state.offers || []) {
      if (!o || !o.id) continue;
      if (seen.has(o.id)) continue;
      const hasContent = Boolean((o.title || '').trim() || (o.productName || '').trim() || o.applyToAllProducts);
      if (!hasContent) continue;
      seen.add(o.id);
      out.push(o);
    }
    return out;
  }, [state.offers]);

  // Reference month for KPI 3 ("قيمة الخصومات هذا الشهر")
  const refDateObj = useMemo(
    () => parseIsoDateLocal(dateFilter || todayStr) || new Date(),
    [dateFilter, todayStr]
  );

  // KPI calculations from REAL saved offers
  const kpis = useMemo(() => {
    let activeCount = 0;
    let expiringThisWeekCount = 0;
    let monthDiscountValue = 0;

    const avgProductPrice =
      state.products.length > 0
        ? state.products.reduce((s, p) => s + Math.max(0, Number(p.salePrice) || 0), 0) /
          state.products.length
        : 0;

    for (const offer of cleanOffers) {
      const st = getOfferStatus(offer, todayStr);
      if (st.isRunning) activeCount += 1;
      if (st.isExpiringSoon) expiringThisWeekCount += 1;

      if (offerOverlapsMonth(offer, refDateObj.getFullYear(), refDateObj.getMonth())) {
        const allProds = isOfferAllProducts(offer);
        const prod = !allProds ? state.products.find((p) => p.id === offer.productId) : undefined;
        const base =
          offer.originalPrice > 0
            ? offer.originalPrice
            : prod?.salePrice && prod.salePrice > 0
              ? prod.salePrice
              : allProds
                ? avgProductPrice
                : 0;
        const disc = computePromoDiscount(offer, base);
        if (offer.activeOnSite1 || st.isExpired) {
          monthDiscountValue += disc.discountAmount;
        }
      }
    }

    return {
      activeCount,
      expiringThisWeekCount,
      monthDiscountValue: roundMoney(monthDiscountValue),
    };
  }, [cleanOffers, state.products, todayStr, refDateObj]);

  // Enriched offers with status & product image
  const enrichedOffers = useMemo(() => {
    const statusOrder: Record<string, number> = {
      expiring: 0,
      active: 1,
      scheduled: 2,
      paused: 3,
      expired: 4,
    };
    return cleanOffers
      .map((offer) => {
        const status = getOfferStatus(offer, todayStr);
        const allProducts = isOfferAllProducts(offer);
        const product = !allProducts ? state.products.find((p) => p.id === offer.productId) : undefined;
        const effectiveOrig =
          offer.originalPrice > 0 ? offer.originalPrice : product?.salePrice || 0;
        const disc = computePromoDiscount(offer, effectiveOrig);
        const client =
          offer.targetType === 'client' && offer.targetClientId
            ? state.clients.find((c) => c.id === offer.targetClientId)
            : undefined;
        return {
          offer,
          status,
          allProducts,
          product,
          productImage: getProductImage(product),
          effectiveOrig,
          disc,
          clientPhone: client?.phone,
        };
      })
      .sort((a, b) => {
        const sDiff = (statusOrder[a.status.key] ?? 9) - (statusOrder[b.status.key] ?? 9);
        if (sDiff !== 0) return sDiff;
        const pA = Number(a.offer.priority) >= 1 ? Number(a.offer.priority) : 999;
        const pB = Number(b.offer.priority) >= 1 ? Number(b.offer.priority) : 999;
        return pA - pB;
      });
  }, [cleanOffers, state.products, state.clients, todayStr]);

  // Status counts for filter tabs
  const counts = useMemo(() => {
    const byDate = dateFilter
      ? enrichedOffers.filter((item) => offerMatchesDate(item.offer, dateFilter))
      : enrichedOffers;
    return {
      all: byDate.length,
      active: byDate.filter((i) => i.status.isRunning).length,
      expiring: byDate.filter((i) => i.status.isExpiringSoon).length,
      expired: byDate.filter((i) => i.status.isExpired).length,
      paused: byDate.filter((i) => i.status.key === 'paused').length,
    };
  }, [enrichedOffers, dateFilter]);

  const filteredOffers = useMemo(() => {
    return enrichedOffers.filter((item) => {
      if (dateFilter && !offerMatchesDate(item.offer, dateFilter)) return false;
      if (statusFilter === 'active') return item.status.isRunning;
      if (statusFilter === 'expiring') return item.status.isExpiringSoon;
      if (statusFilter === 'expired') return item.status.isExpired;
      if (statusFilter === 'paused') return item.status.key === 'paused';
      return true;
    });
  }, [enrichedOffers, dateFilter, statusFilter]);

  // Filtered products inside modal search
  const selectedModalProduct = useMemo(
    () => state.products.find((p) => p.id === productId),
    [state.products, productId]
  );

  const filteredModalProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q || (selectedModalProduct && productSearch === selectedModalProduct.name)) {
      return state.products.slice(0, 40);
    }
    return state.products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q) ||
          (p.size || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [state.products, productSearch, selectedModalProduct]);

  // Live preview calculation inside modal
  const previewCalc = useMemo(() => {
    const numericVal = Math.max(0, Number(discountValue) || 0);
    const sampleBase = !applyToAllProducts && selectedModalProduct
      ? Math.max(0, Number(selectedModalProduct.salePrice) || 0)
      : 100;

    let discAmt = 0;
    let finalPrice = sampleBase;
    let pct = 0;

    if (discountType === 'percent') {
      const clamped = Math.min(100, numericVal);
      discAmt = roundMoney(sampleBase * (clamped / 100));
      finalPrice = Math.max(0, roundMoney(sampleBase - discAmt));
      pct = Math.round(clamped);
    } else {
      discAmt = sampleBase > 0 ? roundMoney(Math.min(sampleBase, numericVal)) : roundMoney(numericVal);
      finalPrice = sampleBase > 0 ? Math.max(0, roundMoney(sampleBase - discAmt)) : 0;
      pct = sampleBase > 0 ? Math.round((discAmt / sampleBase) * 100) : 0;
    }

    const displayVal = Number.isInteger(numericVal) ? String(numericVal) : numericVal.toFixed(2);
    return {
      sampleBase,
      discAmt,
      finalPrice,
      pct,
      isPlaceholderBase: applyToAllProducts || !selectedModalProduct || selectedModalProduct.salePrice <= 0,
      badgeAr: discountType === 'percent' ? `-${displayVal}%` : `-${displayVal} درهم`,
    };
  }, [discountType, discountValue, applyToAllProducts, selectedModalProduct]);

  // Modal openers
  const openCreateModal = () => {
    const firstProd = state.products[0];
    setModalMode('create');
    setEditingOfferId(null);
    setTitle('');
    setApplyToAllProducts(false);
    setProductId(firstProd?.id || '');
    setProductSearch(firstProd?.name || '');
    setDiscountType('percent');
    setDiscountValue('10');
    setStartsAt(todayStr);
    setEndsAt(addDaysIso(todayStr, 14));
    setTargetType('all');
    setTargetClientId(state.clients[0]?.id || '');
    setDescription('');
    setShowInCatalog(true);
    setApplyAutoInDocs(true);
    setSiteId('main');
    setAddingSite(false);
    setNewSiteName('');
    setNewSiteUrl('');
    setSiteInlineError(null);
    setSiteSuccessBanner(null);
    setPlacements(['home_banner', 'product_card']);
    setDisplaySection('القسم الرئيسي');
    setSectionPosition('first');
    setPriority('1');
    setFormError(null);
    setFieldErrors({});
    setIsSavingOffer(false);
    setProductDropdownOpen(false);
    setModalOpen(true);
  };

  const openEditModal = (offer: OfferRecord, mode: ModalMode = 'edit') => {
    const allProds = isOfferAllProducts(offer);
    const prod = !allProds ? state.products.find((p) => p.id === offer.productId) : undefined;
    const disc = computePromoDiscount(offer, prod?.salePrice || offer.originalPrice);

    setModalMode(mode);
    setEditingOfferId(offer.id);
    setTitle(offer.title || '');
    setApplyToAllProducts(allProds);
    setProductId(allProds ? '' : offer.productId);
    setProductSearch(allProds ? '' : prod?.name || offer.productName || '');
    setDiscountType(disc.discountType);
    setDiscountValue(String(disc.discountValue));
    if (mode === 'renew') {
      setStartsAt(todayStr);
      setEndsAt(addDaysIso(todayStr, 15));
    } else {
      setStartsAt(offer.startsAt || todayStr);
      setEndsAt(offer.endsAt || addDaysIso(todayStr, 14));
    }
    setTargetType(offer.targetType === 'client' ? 'client' : 'all');
    setTargetClientId(offer.targetClientId || state.clients[0]?.id || '');
    setDescription(offer.description || '');
    setShowInCatalog(offer.showInCatalog !== false);
    setApplyAutoInDocs(offer.applyAutoInDocs !== false);
    setSiteId(offer.siteId || 'main');
    setAddingSite(false);
    setNewSiteName('');
    setNewSiteUrl('');
    setSiteInlineError(null);
    setSiteSuccessBanner(null);
    setPlacements(getOfferPlacements(offer));
    setDisplaySection(offer.displaySection || 'القسم الرئيسي');
    setSectionPosition(offer.sectionPosition || 'first');
    setPriority(String(Number(offer.priority) >= 1 ? Math.floor(Number(offer.priority)) : 1));
    setFormError(null);
    setFieldErrors({});
    setIsSavingOffer(false);
    setProductDropdownOpen(false);
    setModalOpen(true);
  };

  const togglePlacement = (id: OfferPlacement) => {
    setPlacements((prev) => {
      if (id === 'internal_only') {
        return prev.includes('internal_only') ? ['product_card'] : ['internal_only'];
      }
      const withoutInternal = prev.filter((p) => p !== 'internal_only');
      if (withoutInternal.includes(id)) {
        const next = withoutInternal.filter((p) => p !== id);
        return next.length > 0 ? next : ['internal_only'];
      }
      return [...withoutInternal, id];
    });
  };

  const handleAddNewSite = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const cleanName = newSiteName.trim();
    const cleanUrl = newSiteUrl.trim();
    if (!cleanName || !cleanUrl) {
      setSiteInlineError('عمر اسم الموقع والرابط');
      setSiteSuccessBanner(null);
      return;
    }
    const normalizedUrl = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
    const newSite: PromoSiteOption = {
      id: `site-${Date.now()}`,
      nom: cleanName,
      url: normalizedUrl,
    };
    const nextSites = [...customSites, newSite];
    setCustomSites(nextSites);
    saveCustomSites(nextSites);
    setSiteId(newSite.id);
    setAddingSite(false);
    setNewSiteName('');
    setNewSiteUrl('');
    setSiteInlineError(null);
    setFormError(null);
    setSiteSuccessBanner('✅ تمت إضافة الموقع بنجاح');
    showToast('✅ تمت إضافة الموقع بنجاح', 'success');
    window.setTimeout(() => {
      setSiteSuccessBanner((prev) => (prev === '✅ تمت إضافة الموقع بنجاح' ? null : prev));
    }, 5000);
  };

  const handleConfirmDeleteSite = () => {
    if (!deleteSiteTarget) return;
    const nextSites = customSites.filter((s) => s.id !== deleteSiteTarget.id);
    setCustomSites(nextSites);
    saveCustomSites(nextSites);
    if (siteId === deleteSiteTarget.id) {
      setSiteId('main');
    }
    setDeleteSiteTarget(null);
    setSiteSuccessBanner('تم حذف الموقع بنجاح');
    showToast('تم حذف الموقع بنجاح', 'info');
    window.setTimeout(() => {
      setSiteSuccessBanner((prev) => (prev === 'تم حذف الموقع بنجاح' ? null : prev));
    }, 4000);
  };

  const resetOfferForm = () => {
    setTitle('');
    setApplyToAllProducts(false);
    setProductId('');
    setProductSearch('');
    setDiscountType('percent');
    setDiscountValue('10');
    setStartsAt(todayStr);
    setEndsAt(addDaysIso(todayStr, 14));
    setTargetType('all');
    setTargetClientId(state.clients[0]?.id || '');
    setDescription('');
    setShowInCatalog(true);
    setApplyAutoInDocs(true);
    setSiteId('main');
    setAddingSite(false);
    setNewSiteName('');
    setNewSiteUrl('');
    setSiteInlineError(null);
    setSiteSuccessBanner(null);
    setPlacements(['product_card']);
    setDisplaySection('القسم الرئيسي');
    setSectionPosition('first');
    setPriority('1');
    setFormError(null);
    setFieldErrors({});
    setProductDropdownOpen(false);
  };

  const handleSaveOffer = (e?: React.FormEvent | React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSavingOffer) return;

    try {
      const cleanTitle = (title || '').trim();

      // Match product by selected ID, or fallback to exact/case-insensitive name typed in search
      const matchedBySearch = !applyToAllProducts && (productSearch || '').trim()
        ? state.products.find(
            (p) => p.name.trim().toLowerCase() === (productSearch || '').trim().toLowerCase()
          )
        : undefined;
      const effectiveProduct = !applyToAllProducts
        ? selectedModalProduct || matchedBySearch
        : undefined;

      const normalizedDiscountStr = String(discountValue ?? '').replace(',', '.').trim();
      const parsedDiscount = Number(normalizedDiscountStr);
      const rawVal = Number.isFinite(parsedDiscount) ? parsedDiscount : 0;

      const nextErrors: { title?: string; product?: string; discountValue?: string } = {};
      if (!cleanTitle) {
        nextErrors.title = 'عمر اسم العرض';
      }
      if (!applyToAllProducts && !effectiveProduct) {
        nextErrors.product = 'ختار المنتج';
      }
      if (!normalizedDiscountStr || rawVal <= 0) {
        nextErrors.discountValue = 'دخل قيمة التخفيض';
      } else if (discountType === 'percent' && rawVal > 100) {
        nextErrors.discountValue = 'نسبة التخفيض لا يمكن أن تتجاوز 100%';
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        const firstMsg = nextErrors.title || nextErrors.product || nextErrors.discountValue || '';
        setFormError(firstMsg);
        modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setFieldErrors({});
      setFormError(null);
      setIsSavingOffer(true);

      // Safe defaults for ALL optional fields so nothing blocks saving
      const safeStartsAt = (startsAt || '').trim() || todayStr;
      const rawEndsAt = (endsAt || '').trim();
      const safeEndsAt = !rawEndsAt || rawEndsAt < safeStartsAt ? addDaysIso(safeStartsAt, 14) : rawEndsAt;

      const chosenClient =
        targetType === 'client' ? state.clients.find((c) => c.id === targetClientId) : undefined;
      const safeTargetType: 'all' | 'client' = chosenClient ? 'client' : 'all';

      const origPrice = !applyToAllProducts && effectiveProduct
        ? Math.max(0, Number(effectiveProduct.salePrice) || 0)
        : 0;

      let promoPrice = origPrice;
      if (origPrice > 0) {
        if (discountType === 'percent') {
          promoPrice = Math.max(0, roundMoney(origPrice * (1 - Math.min(100, rawVal) / 100)));
        } else {
          promoPrice = Math.max(0, roundMoney(origPrice - rawVal));
        }
      }

      const safeSiteList = Array.isArray(availableSites) ? availableSites : [mainSite];
      const selectedSite = safeSiteList.find((s) => s.id === siteId) || mainSite || {
        id: 'main',
        nom: 'steoulhajsud',
        url: '',
      };

      const parsedPriorityNum = Number(String(priority ?? '').trim());
      const safePriority =
        Number.isFinite(parsedPriorityNum) && parsedPriorityNum >= 1
          ? Math.floor(parsedPriorityNum)
          : 1;

      const safePlacements: OfferPlacement[] =
        Array.isArray(placements) && placements.length > 0 ? placements : ['product_card'];
      const isInternalOnly = safePlacements.includes('internal_only');

      const record: OfferRecord = {
        id: modalMode === 'create' || !editingOfferId ? `off-${Date.now()}` : editingOfferId,
        title: cleanTitle,
        productId: applyToAllProducts ? '__ALL__' : effectiveProduct!.id,
        productName: applyToAllProducts ? 'كل المنتجات' : effectiveProduct!.name,
        originalPrice: origPrice,
        promoPrice,
        startsAt: safeStartsAt,
        endsAt: safeEndsAt,
        activeOnSite1:
          modalMode === 'renew' || modalMode === 'create'
            ? true
            : (state.offers.find((o) => o.id === editingOfferId)?.activeOnSite1 ?? true),
        autoRemove: true,
        applyToAllProducts,
        discountType,
        discountValue: roundMoney(rawVal),
        targetType: safeTargetType,
        targetClientId: chosenClient?.id,
        targetClientName: chosenClient?.name,
        description: (description || '').trim() || undefined,
        showInCatalog: isInternalOnly ? false : Boolean(showInCatalog),
        applyAutoInDocs: Boolean(applyAutoInDocs),
        siteId: selectedSite.id || 'main',
        siteName: (selectedSite.nom || '').trim() || 'steoulhajsud',
        siteUrl: selectedSite.url || undefined,
        placements: safePlacements,
        displaySection:
          safePlacements.includes('category_page') || safePlacements.includes('home_banner')
            ? displaySection || 'القسم الرئيسي'
            : undefined,
        sectionPosition:
          safePlacements.includes('category_page') || safePlacements.includes('home_banner')
            ? sectionPosition || 'first'
            : undefined,
        priority: safePriority,
      };

      const isCreate = modalMode === 'create' || !editingOfferId;

      window.setTimeout(() => {
        try {
          setState((prev) => {
            const nextOffers = isCreate
              ? [record, ...(prev.offers || [])]
              : (prev.offers || []).map((o) => (o.id === editingOfferId ? record : o));
            syncPromotionsToStorage(nextOffers);
            return { ...prev, offers: nextOffers };
          });

          setStatusFilter('all');
          setDateFilter('');
          setModalOpen(false);
          resetOfferForm();
          setIsSavingOffer(false);
          setPageSuccessBanner('✅ تم حفظ العرض بنجاح');
          showToast('✅ تم حفظ العرض بنجاح', 'success');
          window.setTimeout(() => {
            setPageSuccessBanner((prev) => (prev === '✅ تم حفظ العرض بنجاح' ? null : prev));
          }, 5000);
        } catch (innerErr) {
          console.error('Error persisting offer:', innerErr);
          setIsSavingOffer(false);
          setFormError('وقع خطأ أثناء حفظ العرض، المرجو المحاولة مرة أخرى');
        }
      }, 120);
    } catch (err) {
      console.error('Error saving offer:', err);
      setIsSavingOffer(false);
      setFormError('وقع خطأ أثناء حفظ العرض، المرجو المحاولة مرة أخرى');
    }
  };

  const toggleOfferActive = (offer: OfferRecord) => {
    const nextActive = !offer.activeOnSite1;
    setState((prev) => {
      const nextOffers = (prev.offers || []).map((o) =>
        o.id === offer.id ? { ...o, activeOnSite1: nextActive } : o
      );
      syncPromotionsToStorage(nextOffers);
      return { ...prev, offers: nextOffers };
    });
    showToast(nextActive ? 'تم تفعيل العرض بنجاح' : 'تم إيقاف العرض مؤقتاً', 'success');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setState((prev) => {
      const nextOffers = (prev.offers || []).filter((o) => o.id !== deleteTarget.id);
      syncPromotionsToStorage(nextOffers);
      return { ...prev, offers: nextOffers };
    });
    setDeleteTarget(null);
    setModalOpen(false);
    showToast('تم حذف العرض', 'info');
  };

  const handleOpenPrint = (offer: OfferRecord) => {
    setPrintingOffer(offer);
  };

  const renderDaysLabel = (status: ReturnType<typeof getOfferStatus>) => {
    if (status.isExpired) {
      const ago = Math.abs(status.daysLeft);
      return ago === 0 ? 'انتهى اليوم' : `انتهى منذ ${ago} يوم`;
    }
    if (status.key === 'scheduled') {
      return `يبدأ بعد ${status.daysUntilStart} يوم`;
    }
    if (status.daysLeft === 0) return 'ينتهي اليوم';
    if (status.daysLeft === 1) return 'متبقي يوم واحد';
    return `متبقي ${status.daysLeft} يوم`;
  };

  const printingProductImage = useMemo(() => {
    if (!printingOffer || isOfferAllProducts(printingOffer)) return undefined;
    return getProductImage(state.products.find((p) => p.id === printingOffer.productId));
  }, [printingOffer, state.products]);

  const monthNamesAr = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو',
    'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر',
  ];
  const currentMonthLabel = `${monthNamesAr[refDateObj.getMonth()]} ${refDateObj.getFullYear()}`;

  return (
    <div dir="rtl" className="space-y-6 pb-8">
      {/* 1. CLEAN HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] sm:text-[30px] font-extrabold text-[#0F2A4A] dark:text-white leading-tight">
            العروض والتخفيضات
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-300 font-medium">
            أنشئ عروضك وزد مبيعاتك — تطبق التخفيضات النشطة تلقائياً عند إنشاء الفاتورة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date filter */}
          <div className="flex items-center gap-2 bg-white dark:bg-[#163063] border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 h-11 shadow-xs">
            <Calendar className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="تصفية حسب التاريخ"
              className="bg-transparent text-xs sm:text-sm font-semibold text-[#0F2A4A] dark:text-white focus:outline-none tabular-nums"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                title="إلغاء فلتر التاريخ"
                className="w-6 h-6 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Primary Orange "+ عرض جديد" Button */}
          <button
            type="button"
            onClick={openCreateModal}
            className="h-11 px-5 rounded-xl bg-[#FF7A00] hover:bg-[#EA6B00] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4.5 h-4.5" />
            <span>عرض جديد</span>
          </button>
        </div>
      </div>

      {/* Top Success Banner */}
      {pageSuccessBanner && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-5 py-3 text-sm font-extrabold text-emerald-700 flex items-center justify-between gap-3 shadow-xs">
          <span>{pageSuccessBanner}</span>
          <button
            type="button"
            onClick={() => setPageSuccessBanner(null)}
            className="w-7 h-7 rounded-full hover:bg-emerald-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. TOP 3 REAL-DATA KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* Card 1: عروض نشطة */}
        <div className="mx-card p-5 sm:p-6 flex items-center justify-between gap-4 border border-[#E2E8F0] dark:border-white/10">
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-[#64748B] dark:text-slate-300">
              عروض نشطة
            </div>
            <div className="text-[28px] sm:text-[32px] font-black text-[#0F2A4A] dark:text-white leading-none tabular-nums">
              {kpis.activeCount}{' '}
              <span className="text-sm font-bold text-[#64748B]">عرض</span>
            </div>
            <div className="text-[11px] font-medium text-[#94A3B8]">
              سارية اليوم ومفعّلة في الفواتير
            </div>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-[#EEF4FF] dark:bg-white/10 text-[#1A3A7A] dark:text-white flex items-center justify-center shrink-0">
            <Gift className="w-7 h-7" />
          </div>
        </div>

        {/* Card 2: تنتهي هذا الأسبوع */}
        <div
          className={`mx-card p-5 sm:p-6 flex items-center justify-between gap-4 border ${
            kpis.expiringThisWeekCount > 0
              ? 'border-[#FF7A00]/45 bg-[#FFFBF6] dark:bg-[#FF7A00]/10'
              : 'border-[#E2E8F0] dark:border-white/10'
          }`}
        >
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-[#C25A00] dark:text-[#FFBE76]">
              تنتهي هذا الأسبوع
            </div>
            <div className="text-[28px] sm:text-[32px] font-black text-[#FF7A00] leading-none tabular-nums">
              {kpis.expiringThisWeekCount}{' '}
              <span className="text-sm font-bold text-[#C25A00]/80 dark:text-[#FFBE76]/80">عرض</span>
            </div>
            <div className="text-[11px] font-medium text-[#94A3B8]">
              خلال 7 أيام القادمة
            </div>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-[#FFF4E8] dark:bg-[#FF7A00]/20 text-[#FF7A00] flex items-center justify-center shrink-0">
            <Clock className="w-7 h-7" />
          </div>
        </div>

        {/* Card 3: قيمة الخصومات هذا الشهر */}
        <div className="mx-card p-5 sm:p-6 flex items-center justify-between gap-4 border border-emerald-200/80 dark:border-emerald-400/20 bg-emerald-50/40 dark:bg-emerald-950/20">
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              قيمة الخصومات هذا الشهر
            </div>
            <div className="text-[28px] sm:text-[32px] font-black text-emerald-600 dark:text-emerald-400 leading-none tabular-nums">
              {formatOfferAmount(kpis.monthDiscountValue)}{' '}
              <span className="text-sm font-bold">درهم</span>
            </div>
            <div className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
              {currentMonthLabel}
            </div>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Wallet className="w-7 h-7" />
          </div>
        </div>
      </div>

      {/* 3. SUBTLE STATUS FILTER STRIP */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'الكل', count: counts.all },
            { id: 'active', label: 'نشطة', count: counts.active },
            { id: 'expiring', label: 'تنتهي قريبا', count: counts.expiring },
            { id: 'paused', label: 'متوقفة', count: counts.paused },
            { id: 'expired', label: 'منتهية', count: counts.expired },
          ] as { id: StatusFilter; label: string; count: number }[]
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F2A4A] text-white shadow-xs'
                  : 'bg-white dark:bg-[#163063] text-[#475569] dark:text-slate-200 border border-[#E2E8F0] dark:border-white/10 hover:bg-[#F8FAFC]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] dark:bg-white/10 text-[#64748B] dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4. CLEAN HORIZONTAL OFFER CARDS */}
      {filteredOffers.length === 0 ? (
        <div className="mx-card p-12 text-center space-y-4 border border-dashed border-[#CBD5E1] dark:border-white/15">
          <div className="w-16 h-16 rounded-2xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center mx-auto">
            <Gift className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#0F2A4A] dark:text-white">
              لا توجد عروض مطابقة حالياً
            </h3>
            <p className="text-sm text-[#64748B] dark:text-slate-300">
              {dateFilter || statusFilter !== 'all'
                ? 'جرّب تغيير الفلتر أو إنشاء عرض جديد.'
                : 'أنشئ أول عرض ترويجي لتزيد مبيعاتك وتطبّقه تلقائياً في الفواتير.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            {(dateFilter || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('');
                  setStatusFilter('all');
                }}
                className="mx-btn-outline px-4 py-2.5 text-xs font-bold cursor-pointer"
              >
                عرض الكل
              </button>
            )}
            <button
              type="button"
              onClick={openCreateModal}
              className="px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#EA6B00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> عرض جديد
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOffers.map(({ offer, status, allProducts, productImage, effectiveOrig, disc, clientPhone }) => {
            const isExpired = status.isExpired;
            const isExpiring = status.isExpiringSoon;
            const isPaused = status.key === 'paused';

            const cardBorderClass = isExpired
              ? 'border-[#CBD5E1] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/5 opacity-85'
              : isExpiring
                ? 'border-2 border-[#FF7A00] bg-white dark:bg-[#163063]'
                : isPaused
                  ? 'border-[#E2E8F0] dark:border-white/10 bg-white/90 dark:bg-[#163063]/80'
                  : 'border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-[#163063] hover:border-[#1A3A7A]/30';

            const waHref = buildWhatsAppHref(offer, clientPhone, company.name);

            return (
              <div
                key={offer.id}
                className={`rounded-[20px] shadow-xs transition-all p-4 sm:p-5 ${cardBorderClass}`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
                  {/* RIGHT (START in RTL): Product Image / Icon */}
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div
                      className={`w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 flex items-center justify-center overflow-hidden border ${
                        isExpired
                          ? 'bg-slate-200/60 border-slate-300 grayscale'
                          : allProducts
                            ? 'bg-gradient-to-br from-[#FFF4E8] to-[#FFE2C2] border-[#FF7A00]/25'
                            : 'bg-[#F8FAFC] border-[#E2E8F0]'
                      }`}
                    >
                      {productImage && !allProducts ? (
                        <img
                          src={productImage}
                          alt={offer.productName}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : allProducts ? (
                        <Layers className={`w-9 h-9 ${isExpired ? 'text-slate-500' : 'text-[#FF7A00]'}`} />
                      ) : (
                        <Package className={`w-9 h-9 ${isExpired ? 'text-slate-500' : 'text-[#1A3A7A]'}`} />
                      )}
                    </div>

                    {/* MIDDLE: Title, Product, Target, Dates */}
                    <div className="flex-1 min-w-0 space-y-2">
                      {/* Title & Status Badge */}
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-base sm:text-lg font-extrabold leading-snug ${
                            isExpired ? 'text-slate-600 dark:text-slate-300' : 'text-[#0F2A4A] dark:text-white'
                          }`}
                        >
                          {offer.title}
                        </h3>

                        {status.key === 'expired' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700">
                            منتهي
                          </span>
                        )}
                        {status.key === 'expiring' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF4E8] text-[#EA580C] border border-[#FF7A00]/40">
                            <Clock className="w-3 h-3" /> ينتهي قريبا
                          </span>
                        )}
                        {status.key === 'active' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Check className="w-3 h-3" /> نشط
                          </span>
                        )}
                        {status.key === 'paused' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            متوقف
                          </span>
                        )}
                        {status.key === 'scheduled' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            مبرمج
                          </span>
                        )}
                      </div>

                      {/* Target Product + Audience */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm font-medium text-[#475569] dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                          <span className="font-semibold text-[#1A3A7A] dark:text-sky-200">
                            {allProducts ? 'كل المنتجات' : offer.productName}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                          <span>
                            لـ:{' '}
                            <strong className="font-semibold text-[#0F2A4A] dark:text-white">
                              {offer.targetType === 'client' && offer.targetClientName
                                ? offer.targetClientName
                                : 'الكل'}
                            </strong>
                          </span>
                        </span>
                      </div>

                      {/* Dates + Days Remaining */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5 tabular-nums" dir="ltr">
                          <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                          <span>
                            {formatDateDMY(offer.startsAt)} → {formatDateDMY(offer.endsAt)}
                          </span>
                        </span>
                        <span className="text-[#CBD5E1]">•</span>
                        <span
                          className={`font-bold ${
                            isExpired
                              ? 'text-slate-500'
                              : isExpiring
                                ? 'text-[#EA580C]'
                                : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {renderDaysLabel(status)}
                        </span>
                      </div>

                      {/* Website Placement Line + Preview Button */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0F7FF] dark:bg-white/10 border border-[#D4E4F7] dark:border-white/15 text-[11px] font-bold text-[#0F2A4A] dark:text-sky-100">
                          <Globe className="w-3.5 h-3.5 text-[#1A3A7A] dark:text-sky-300 shrink-0" />
                          <span>
                            يظهر في :{' '}
                            {getOfferPlacements(offer).includes('internal_only')
                              ? 'لا يظهر في الموقع - داخلي فقط (الفواتير)'
                              : `${offer.siteName || 'الموقع الرئيسي'} - ${getPlacementShortSummary(offer)}`}
                          </span>
                          {Number(offer.priority) >= 1 && (
                            <span className="ms-1 px-1.5 py-0.5 rounded bg-[#FF7A00]/15 text-[#C25A00] text-[10px] font-black tabular-nums">
                              #{Math.floor(Number(offer.priority))}
                            </span>
                          )}
                        </span>

                        {!getOfferPlacements(offer).includes('internal_only') && (
                          offer.siteUrl ? (
                            <a
                              href={offer.siteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#1A3A7A]/25 bg-white hover:bg-[#EEF4FF] text-[#1A3A7A] text-[11px] font-bold transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>معاينة في الموقع</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSitePreviewOffer(offer)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#1A3A7A]/25 bg-white hover:bg-[#EEF4FF] text-[#1A3A7A] text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>معاينة في الموقع</span>
                            </button>
                          )
                        )}
                      </div>

                      {offer.description && offer.description.trim() && (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                          {offer.description.trim()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* LEFT (END in RTL): Price Block + Discount Badge + Action Buttons */}
                  <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center justify-between gap-4 border-t lg:border-t-0 lg:border-s border-[#E2E8F0] dark:border-white/10 pt-3.5 lg:pt-0 lg:ps-5 shrink-0">
                    {/* Price & Orange Badge */}
                    <div className="flex items-center gap-3">
                      <span
                        dir="ltr"
                        className={`px-3 py-1.5 rounded-xl text-sm font-black tabular-nums shadow-xs ${
                          isExpired
                            ? 'bg-slate-300 text-slate-700'
                            : 'bg-[#FF7A00] text-white'
                        }`}
                      >
                        {disc.badgeAr}
                      </span>

                      {!allProducts && effectiveOrig > 0 ? (
                        <div className="text-start tabular-nums">
                          <div className="text-xs text-[#94A3B8] line-through font-semibold">
                            {formatOfferAmount(effectiveOrig)} درهم
                          </div>
                          <div
                            className={`text-xl sm:text-2xl font-black leading-tight ${
                              isExpired ? 'text-slate-500' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatOfferAmount(disc.finalPrice)}{' '}
                            <span className="text-xs font-bold">درهم</span>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs font-bold text-[#475569] dark:text-slate-200 leading-snug">
                          تخفيض تلقائي
                          <div className="text-[11px] font-medium text-[#64748B]">
                            على كل الفواتير
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isExpired ? (
                        <button
                          type="button"
                          onClick={() => openEditModal(offer, 'renew')}
                          className="h-9 px-3.5 rounded-xl bg-[#FF7A00] hover:bg-[#EA6B00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>تجديد</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleOfferActive(offer)}
                          className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors border ${
                            offer.activeOnSite1
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {offer.activeOnSite1 ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>إيقاف</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>تفعيل</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(offer, 'edit')}
                        className="h-9 px-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] dark:bg-white/10 dark:hover:bg-white/20 text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenPrint(offer)}
                        className="h-9 px-3 rounded-xl bg-[#EEF4FF] hover:bg-[#DCE7FA] text-[#1A3A7A] border border-[#D4E1F5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>طباعة</span>
                      </button>

                      {!isExpired && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3 rounded-xl bg-[#25D366]/12 hover:bg-[#25D366]/20 text-[#128C43] border border-[#25D366]/35 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. SINGLE CLEAN MODAL: "عرض جديد" / "تعديل عرض" / "تجديد عرض" */}
      {modalOpen && (
        <ModalPortal
          onClose={() => setModalOpen(false)}
          zIndexClass="z-[110]"
          ariaLabel={modalMode === 'create' ? 'عرض جديد' : modalMode === 'renew' ? 'تجديد عرض' : 'تعديل عرض'}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <form
            dir="rtl"
            noValidate
            onSubmit={handleSaveOffer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-[#163063] rounded-[24px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 overflow-hidden my-auto"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-white/10 flex items-center justify-between bg-[#F8FAFC] dark:bg-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FF7A00] text-white flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#0F2A4A] dark:text-white leading-tight">
                    {modalMode === 'create'
                      ? 'عرض جديد'
                      : modalMode === 'renew'
                        ? 'تجديد العرض'
                        : 'تعديل العرض'}
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-300 font-medium">
                    لا يتم تغيير السعر الأصلي للمنتج — يُطبَّق العرض تلقائياً عند الفوترة
                  </p>
                </div>
              </div>
              <ModalCloseButton onClick={() => setModalOpen(false)} />
            </div>

            {/* Modal Body */}
            <div ref={modalBodyRef} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700">
                  {formError}
                </div>
              )}

              {/* Offer Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  اسم العرض <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setFormError(null);
                    if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  placeholder="مثال: Promo Hiver"
                  className={`mx-input w-full h-11 px-3.5 rounded-xl text-sm font-semibold ${
                    fieldErrors.title ? 'border-red-500 ring-1 ring-red-300' : ''
                  }`}
                />
                {fieldErrors.title && (
                  <p className="text-xs font-bold text-red-600">{fieldErrors.title}</p>
                )}
              </div>

              {/* Product Selector + "كل المنتجات" Checkbox */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                    المنتج
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1A3A7A] dark:text-sky-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={applyToAllProducts}
                      onChange={(e) => {
                        setApplyToAllProducts(e.target.checked);
                        setFormError(null);
                        if (fieldErrors.product) setFieldErrors((prev) => ({ ...prev, product: undefined }));
                      }}
                      className="w-4 h-4 rounded accent-[#FF7A00] cursor-pointer"
                    />
                    <span>كل المنتجات</span>
                  </label>
                </div>

                {!applyToAllProducts ? (
                  <div ref={prodComboRef} className="relative">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={productSearch}
                        onFocus={() => setProductDropdownOpen(true)}
                        onChange={(e) => {
                          setProductSearch(e.target.value);
                          setProductDropdownOpen(true);
                          setFormError(null);
                          if (fieldErrors.product) setFieldErrors((prev) => ({ ...prev, product: undefined }));
                        }}
                        placeholder="ابحث عن منتج بالاسم أو الرمز..."
                        className={`mx-input w-full h-11 ps-10 pe-3.5 rounded-xl text-sm font-semibold ${
                          fieldErrors.product ? 'border-red-500 ring-1 ring-red-300' : ''
                        }`}
                      />
                    </div>
                    {fieldErrors.product && (
                      <p className="mt-1 text-xs font-bold text-red-600">{fieldErrors.product}</p>
                    )}
                    {productDropdownOpen && (
                      <div className="absolute z-30 mt-1.5 w-full max-h-52 overflow-y-auto bg-white dark:bg-[#0F2A4A] border border-[#CBD5E1] dark:border-white/20 rounded-xl shadow-xl divide-y divide-[#F1F5F9] dark:divide-white/10">
                        {filteredModalProducts.length === 0 ? (
                          <div className="px-4 py-3 text-xs text-[#64748B]">
                            لا يوجد منتج مطابق
                          </div>
                        ) : (
                          filteredModalProducts.map((p) => {
                            const active = p.id === productId;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setProductId(p.id);
                                  setProductSearch(p.name);
                                  setProductDropdownOpen(false);
                                  setFormError(null);
                                }}
                                className={`w-full px-4 py-2.5 text-start flex items-center justify-between gap-3 text-xs hover:bg-[#F8FAFC] dark:hover:bg-white/10 cursor-pointer ${
                                  active ? 'bg-[#FFF4E8] dark:bg-[#FF7A00]/20' : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[#0F2A4A] dark:text-white truncate">
                                    {p.name}
                                  </div>
                                  <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                                    {p.size} {p.sku ? `· ${p.sku}` : ''}
                                  </div>
                                </div>
                                <span className="font-bold text-emerald-600 tabular-nums shrink-0">
                                  {formatOfferAmount(p.salePrice)} درهم
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-11 px-4 rounded-xl bg-[#FFF4E8] border border-[#FF7A00]/30 text-xs font-bold text-[#C25A00] flex items-center gap-2">
                    <Layers className="w-4 h-4 shrink-0" />
                    <span>سيطبق هذا التخفيض تلقائياً على جميع المنتجات في الفاتورة</span>
                  </div>
                )}
              </div>

              {/* Discount Type Toggle + Value */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    نوع التخفيض
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F5F9] dark:bg-white/10">
                    <button
                      type="button"
                      onClick={() => setDiscountType('percent')}
                      className={`h-9 rounded-lg text-sm font-extrabold transition-all cursor-pointer ${
                        discountType === 'percent'
                          ? 'bg-[#FF7A00] text-white shadow-xs'
                          : 'text-[#475569] dark:text-slate-200 hover:bg-white/60'
                      }`}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('amount')}
                      className={`h-9 rounded-lg text-sm font-extrabold transition-all cursor-pointer ${
                        discountType === 'amount'
                          ? 'bg-[#FF7A00] text-white shadow-xs'
                          : 'text-[#475569] dark:text-slate-200 hover:bg-white/60'
                      }`}
                    >
                      درهم
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    قيمة التخفيض <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={discountValue}
                      onChange={(e) => {
                        setDiscountValue(e.target.value);
                        setFormError(null);
                        if (fieldErrors.discountValue) {
                          setFieldErrors((prev) => ({ ...prev, discountValue: undefined }));
                        }
                      }}
                      className={`mx-input w-full h-11 px-3.5 pe-14 rounded-xl text-sm font-extrabold tabular-nums ${
                        fieldErrors.discountValue ? 'border-red-500 ring-1 ring-red-300' : ''
                      }`}
                    />
                    <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B]">
                      {discountType === 'percent' ? '%' : 'درهم'}
                    </span>
                  </div>
                  {fieldErrors.discountValue && (
                    <p className="text-xs font-bold text-red-600">{fieldErrors.discountValue}</p>
                  )}
                </div>
              </div>

              {/* Live Auto-Calculation Preview Strip */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-400/20 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                  <span>
                    السعر قبل:{' '}
                    <span className="line-through text-[#64748B]">
                      {formatOfferAmount(previewCalc.sampleBase)}
                    </span>{' '}
                    درهم
                  </span>
                  <span className="text-[#FF7A00] font-black">←</span>
                  <span>
                    السعر بعد:{' '}
                    <span className="text-emerald-600 dark:text-emerald-400 text-lg font-black">
                      {formatOfferAmount(previewCalc.finalPrice)}
                    </span>{' '}
                    درهم
                  </span>
                  {previewCalc.isPlaceholderBase && (
                    <span className="text-[11px] font-medium text-[#64748B]">
                      (مثال على منتج بسعر 100 درهم)
                    </span>
                  )}
                </div>
                <span
                  dir="ltr"
                  className="px-2.5 py-1 rounded-lg bg-[#FF7A00] text-white text-xs font-black tabular-nums"
                >
                  {previewCalc.badgeAr}
                </span>
              </div>

              {/* Dates: من / إلى */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    من <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={startsAt}
                    onChange={(e) => {
                      setStartsAt(e.target.value);
                      setFormError(null);
                    }}
                    className="mx-input w-full h-11 px-3.5 rounded-xl text-sm font-semibold tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    إلى <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={endsAt}
                    onChange={(e) => {
                      setEndsAt(e.target.value);
                      setFormError(null);
                    }}
                    className="mx-input w-full h-11 px-3.5 rounded-xl text-sm font-semibold tabular-nums"
                  />
                </div>
              </div>

              {/* Audience: لمن ؟ */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  لمن ؟
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTargetType('all')}
                    className={`h-11 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                      targetType === 'all'
                        ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                        : 'bg-white dark:bg-white/5 text-[#475569] dark:text-slate-200 border-[#E2E8F0] dark:border-white/15 hover:bg-[#F8FAFC]'
                    }`}
                  >
                    الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetType('client');
                      if (!targetClientId && state.clients[0]) {
                        setTargetClientId(state.clients[0].id);
                      }
                    }}
                    className={`h-11 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                      targetType === 'client'
                        ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                        : 'bg-white dark:bg-white/5 text-[#475569] dark:text-slate-200 border-[#E2E8F0] dark:border-white/15 hover:bg-[#F8FAFC]'
                    }`}
                  >
                    زبون معين
                  </button>
                </div>

                {targetType === 'client' && (
                  <select
                    value={targetClientId}
                    onChange={(e) => setTargetClientId(e.target.value)}
                    className="mx-input w-full h-11 px-3.5 rounded-xl text-sm font-semibold mt-2"
                  >
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.city ? `— ${c.city}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* ── SECTION: أين سيظهر العرض في الموقع ؟ ── */}
              <div className="rounded-2xl border-2 border-[#1A3A7A]/15 bg-[#F6F9FE] dark:bg-white/5 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE7F5] dark:border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-[#0F2A4A] text-white flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-[#0F2A4A] dark:text-white">
                      🌐 أين سيظهر العرض في الموقع ؟
                    </h3>
                  </div>
                </div>

                {/* 1. أشمن موقع ؟ */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                      1. أشمن موقع ؟
                    </label>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setAddingSite((prev) => !prev);
                        setSiteInlineError(null);
                      }}
                      className="text-[11px] font-extrabold text-[#FF7A00] hover:underline cursor-pointer"
                    >
                      {addingSite ? 'إلغاء الإضافة' : '+ إضافة موقع جديد'}
                    </button>
                  </div>

                  {siteSuccessBanner && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2 text-xs font-bold text-emerald-700">
                      {siteSuccessBanner}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <select
                      value={addingSite ? '__NEW__' : siteId}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__NEW__') {
                          setAddingSite(true);
                          setSiteInlineError(null);
                        } else {
                          setAddingSite(false);
                          setSiteInlineError(null);
                          setSiteId(val);
                        }
                      }}
                      className="mx-input flex-1 min-w-0 h-11 px-3.5 rounded-xl text-sm font-semibold bg-white text-[#0F2A4A] dark:bg-[#0F2A4A] dark:text-white"
                    >
                      {availableSites.map((s) => (
                        <option
                          key={s.id}
                          value={s.id}
                          className="bg-white text-[#0F2A4A] dark:bg-[#0F2A4A] dark:text-white"
                        >
                          {s.nom}
                        </option>
                      ))}
                      <option
                        value="__NEW__"
                        className="bg-white text-[#FF7A00] font-bold"
                      >
                        + إضافة موقع جديد
                      </option>
                    </select>

                    {!addingSite && siteId !== 'main' && (() => {
                      const sel = customSites.find((s) => s.id === siteId);
                      if (!sel) return null;
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDeleteSiteTarget(sel);
                          }}
                          title="حذف الموقع المحدد"
                          aria-label="حذف الموقع المحدد"
                          className="h-11 w-11 shrink-0 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      );
                    })()}
                  </div>

                  {/* Saved custom sites chips with quick delete [🗑️] button */}
                  {customSites.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {customSites.map((s) => {
                        const isSelected = !addingSite && siteId === s.id;
                        return (
                          <div
                            key={s.id}
                            className={`inline-flex items-center gap-1.5 ps-2.5 pe-1.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                              isSelected
                                ? 'bg-[#FFF4E8] border-[#FF7A00] text-[#0F2A4A]'
                                : 'bg-white border-[#E2E8F0] text-[#475569]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setAddingSite(false);
                                setSiteId(s.id);
                              }}
                              className="cursor-pointer hover:underline truncate max-w-[180px]"
                              title={s.url || s.nom}
                            >
                              {s.nom}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDeleteSiteTarget(s);
                              }}
                              title={`حذف ${s.nom}`}
                              aria-label={`حذف ${s.nom}`}
                              className="w-5 h-5 rounded-md hover:bg-red-100 text-red-500 flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {addingSite && (
                    <div className="rounded-xl border border-[#FF7A00]/45 bg-white dark:bg-[#0F2A4A] p-3.5 space-y-2.5 shadow-xs">
                      <div className="text-xs font-extrabold text-[#C25A00]">
                        إضافة موقع إلكتروني جديد
                      </div>
                      {siteInlineError && (
                        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
                          {siteInlineError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={newSiteName}
                          onChange={(e) => {
                            setNewSiteName(e.target.value);
                            setSiteInlineError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddNewSite(e);
                          }}
                          placeholder="اسم الموقع (مثال: متجر أكادير)"
                          className="mx-input h-10 px-3 rounded-xl text-xs font-semibold bg-white text-[#0F2A4A]"
                        />
                        <input
                          type="text"
                          value={newSiteUrl}
                          onChange={(e) => {
                            setNewSiteUrl(e.target.value);
                            setSiteInlineError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddNewSite(e);
                          }}
                          placeholder="https://stebelhajsud.vercel.app/"
                          dir="ltr"
                          className="mx-input h-10 px-3 rounded-xl text-xs font-semibold bg-white text-[#0F2A4A]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setAddingSite(false);
                            setNewSiteName('');
                            setNewSiteUrl('');
                            setSiteInlineError(null);
                          }}
                          className="h-8 px-3 rounded-lg border border-[#CBD5E1] text-xs font-bold text-[#475569] cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          onClick={handleAddNewSite}
                          className="h-8 px-4 rounded-lg bg-[#FF7A00] hover:bg-[#EA6B00] text-white text-xs font-bold cursor-pointer shadow-xs"
                        >
                          إضافة الموقع
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. فـ أشمن بلاصة وسط الموقع ؟ */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    2. فـ أشمن بلاصة وسط الموقع ؟{' '}
                    <span className="font-medium text-[#64748B]">(يمكنك اختيار أكثر من مكان)</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {PLACEMENT_OPTIONS.map((opt) => {
                      const checked = placements.includes(opt.id);
                      const isInternal = opt.id === 'internal_only';
                      const liveLabel =
                        opt.id === 'top_bar'
                          ? `شريط علوي Top Bar - "${title.trim() || 'Promo'} ${previewCalc.badgeAr}${endsAt ? ` حتى ${formatDateDMY(endsAt)}` : ''}"`
                          : opt.id === 'product_card'
                            ? `صفحة المنتج نفسه - badge ${previewCalc.badgeAr} على بطاقة المنتج`
                            : opt.label;
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer select-none transition-colors ${
                            isInternal ? 'sm:col-span-2' : ''
                          } ${
                            checked
                              ? isInternal
                                ? 'bg-slate-100 border-slate-400 text-slate-800 dark:bg-white/15 dark:text-white'
                                : 'bg-[#FFF4E8] border-[#FF7A00] text-[#0F2A4A] dark:bg-[#FF7A00]/20 dark:text-white'
                              : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1] dark:bg-[#0F2A4A]/40 dark:text-slate-200 dark:border-white/10'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePlacement(opt.id)}
                            className="w-4 h-4 mt-0.5 rounded accent-[#FF7A00] cursor-pointer shrink-0"
                          />
                          <span className="leading-snug">{liveLabel}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* 3. فـ أشمن قسم ؟ (visible when category_page or home_banner checked) */}
                {(placements.includes('category_page') || placements.includes('home_banner')) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                        3. فـ أشمن قسم ؟
                      </label>
                      <select
                        value={displaySection}
                        onChange={(e) => setDisplaySection(e.target.value)}
                        className="mx-input w-full h-11 px-3.5 rounded-xl text-sm font-semibold bg-white dark:bg-[#0F2A4A]"
                      >
                        {SECTION_OPTIONS.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                        الترتيب داخل القسم
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white border border-[#E2E8F0] dark:bg-[#0F2A4A] dark:border-white/15">
                        {SECTION_POSITION_OPTIONS.map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setSectionPosition(pos.id)}
                            className={`h-9 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                              sectionPosition === pos.id
                                ? 'bg-[#0F2A4A] text-white'
                                : 'text-[#475569] dark:text-slate-200 hover:bg-[#F1F5F9]'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. ترتيب العرض / الأولوية */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                  <div className="space-y-1 sm:w-44 shrink-0">
                    <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                      4. ترتيب العرض (الأولوية)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      step={1}
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="mx-input w-full h-10 px-3.5 rounded-xl text-sm font-black tabular-nums bg-white dark:bg-[#0F2A4A]"
                    />
                  </div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 leading-relaxed sm:pt-5">
                    1 = الأهم (يظهر أولاً). إذا كان هناك عرضان على نفس المنتج، فالعرض ذو الأولوية 1 هو الذي يظهر.
                  </p>
                </div>

                {/* 5. Aperçu en direct du placement */}
                <div className="rounded-xl border border-[#1A3A7A]/20 bg-white dark:bg-[#0F2A4A]/60 px-4 py-3 text-xs font-bold text-[#0F2A4A] dark:text-white leading-relaxed">
                  <span className="text-[#FF7A00] font-extrabold">معاينة فورية : </span>
                  {placements.includes('internal_only') ? (
                    <span>
                      هاد العرض غادي يبقى داخلي فقط (الفواتير / عروض الأسعار) ولن يظهر في الموقع.
                    </span>
                  ) : (
                    <span>
                      هاد العرض غادي يبان : في{' '}
                      <strong className="text-[#1A3A7A] dark:text-sky-300">
                        {(availableSites.find((s) => s.id === siteId) || mainSite).nom}
                      </strong>{' '}
                      ←{' '}
                      {placements
                        .map((id) => {
                          if (id === 'product_card') {
                            const pLabel = applyToAllProducts
                              ? 'كل المنتجات'
                              : selectedModalProduct?.name || productSearch || 'المنتج';
                            return `صفحة المنتج ${pLabel} ← Badge ${previewCalc.badgeAr}`;
                          }
                          if (id === 'category_page') {
                            return `صفحة القسم (${displaySection})`;
                          }
                          if (id === 'home_banner') {
                            const posLabel =
                              SECTION_POSITION_OPTIONS.find((x) => x.id === sectionPosition)?.label || '';
                            return `الصفحة الرئيسية (بانر - ${posLabel})`;
                          }
                          return PLACEMENT_OPTIONS.find((p) => p.id === id)?.shortLabel || id;
                        })
                        .join(' + ')}
                    </span>
                  )}
                </div>
              </div>

              {/* Short description */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  وصف قصير
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="تفاصيل مختصرة عن العرض أو شروط الاستفادة (اختياري)..."
                  className="mx-input w-full px-3.5 py-2.5 rounded-xl text-sm font-medium resize-none"
                />
              </div>

              {/* Catalog & Auto-Invoice Checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-white/5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showInCatalog}
                    onChange={(e) => setShowInCatalog(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#FF7A00] cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-bold text-[#0F2A4A] dark:text-white leading-snug" dir="ltr">
                    Afficher l&apos;offre sur le produit dans le catalogue
                  </span>
                </label>

                <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-white/5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyAutoInDocs}
                    onChange={(e) => setApplyAutoInDocs(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#FF7A00] cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-bold text-[#0F2A4A] dark:text-white leading-snug" dir="ltr">
                    Appliquer auto dans les Factures / Devis
                  </span>
                </label>
              </div>

              {/* Live Preview Box */}
              <div
                dir="ltr"
                className="rounded-xl border border-[#FF7A00]/35 bg-[#FFFBF5] dark:bg-[#FF7A00]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-[#0F2A4A] dark:text-white font-semibold">
                  <span className="text-[#FF7A00] font-extrabold">Aperçu :</span>
                  <span>
                    Le produit{' '}
                    <strong className="font-extrabold">
                      {applyToAllProducts
                        ? 'Tous les produits'
                        : selectedModalProduct?.name || productSearch || '—'}
                    </strong>{' '}
                    va s&apos;afficher comme ça :
                  </span>
                  <span className="text-[#94A3B8] line-through tabular-nums">
                    {formatOfferAmount(previewCalc.sampleBase)} DH
                  </span>
                  <span className="text-[#FF7A00] font-black">→</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-black tabular-nums">
                    {formatOfferAmount(previewCalc.finalPrice)} DH
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-black tabular-nums">
                    {discountType === 'percent'
                      ? `-${Number.isInteger(Math.max(0, Number(discountValue) || 0)) ? Math.max(0, Number(discountValue) || 0) : (Math.max(0, Number(discountValue) || 0)).toFixed(2)}%`
                      : `-${formatOfferAmount(Math.max(0, Number(discountValue) || 0))} DH`}
                  </span>
                </div>
                {endsAt && (
                  <span className="text-[11px] text-[#64748B] font-semibold tabular-nums">
                    Jusqu&apos;au {formatDateDMY(endsAt)}
                  </span>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-[#E2E8F0] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/5 flex items-center justify-between gap-3">
              <div>
                {modalMode === 'edit' && editingOfferId && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = state.offers.find((o) => o.id === editingOfferId);
                      if (target) setDeleteTarget(target);
                    }}
                    className="h-10 px-3 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 border border-red-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {formError && (
                  <span className="hidden sm:inline text-xs font-bold text-red-600 max-w-[240px] truncate">
                    {formError}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={isSavingOffer}
                  className="h-10 px-5 rounded-xl border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-transparent text-xs sm:text-sm font-bold text-[#475569] dark:text-slate-200 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={isSavingOffer}
                  onClick={handleSaveOffer}
                  className="h-10 px-6 rounded-xl bg-[#FF7A00] hover:bg-[#EA6B00] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer disabled:opacity-70 disabled:cursor-wait transition-opacity"
                >
                  {isSavingOffer ? 'جارٍ الحفظ...' : 'حفظ العرض'}
                </button>
              </div>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Delete Website Confirmation */}
      <ConfirmActionModal
        open={Boolean(deleteSiteTarget)}
        variant="danger"
        zIndexClass="z-[150]"
        title="حذف الموقع؟"
        message="واش متأكد بغيتي تحذف هاد الموقع ؟"
        details={deleteSiteTarget ? `${deleteSiteTarget.nom}${deleteSiteTarget.url ? ` · ${deleteSiteTarget.url}` : ''}` : undefined}
        cancelLabel="إلغاء"
        confirmLabel="نعم، حذف"
        onCancel={() => setDeleteSiteTarget(null)}
        onConfirm={handleConfirmDeleteSite}
      />

      {/* Delete Confirmation */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="حذف العرض؟"
        message={deleteTarget ? `هل أنت متأكد من حذف العرض "${deleteTarget.title}"؟` : ''}
        cancelLabel="إلغاء"
        confirmLabel="نعم، حذف"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* A4 Promo Flyer Print Portal */}
      {printingOffer && (
        <ModalPortal
          onClose={() => setPrintingOffer(null)}
          zIndexClass="z-[120]"
          ariaLabel={`طباعة العرض ${printingOffer.title}`}
          overlayClassName="mx-print-portal bg-slate-100 flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              طباعة ملصق العرض — {printingOffer.title}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> طباعة / PDF
              </button>
              <button
                type="button"
                onClick={() => setPrintingOffer(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full py-6 px-2 flex flex-col items-center print:p-0"
          >
            <OfferFlyerSheet
              offer={printingOffer}
              company={company}
              productImage={printingProductImage}
            />
          </div>
        </ModalPortal>
      )}

      {/* In-App Site Placement Preview Modal */}
      {sitePreviewOffer && (() => {
        const previewPls = getOfferPlacements(sitePreviewOffer);
        const previewDisc = computePromoDiscount(sitePreviewOffer);
        const previewAll = isOfferAllProducts(sitePreviewOffer);
        const previewProd = !previewAll
          ? state.products.find((p) => p.id === sitePreviewOffer.productId)
          : undefined;
        const previewImg = getProductImage(previewProd);
        return (
          <ModalPortal
            onClose={() => setSitePreviewOffer(null)}
            zIndexClass="z-[130]"
            ariaLabel={`معاينة في الموقع — ${sitePreviewOffer.title}`}
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white dark:bg-[#163063] rounded-[24px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 overflow-hidden my-auto"
            >
              <div className="px-5 py-3.5 bg-[#0F2A4A] text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    🌐 معاينة في الموقع — {sitePreviewOffer.siteName || mainSite.nom}
                  </div>
                  <div className="text-[11px] text-white/75 truncate">
                    {getPlacementShortSummary(sitePreviewOffer)}
                    {sitePreviewOffer.displaySection ? ` · ${sitePreviewOffer.displaySection}` : ''}
                  </div>
                </div>
                <ModalCloseButton onClick={() => setSitePreviewOffer(null)} />
              </div>

              <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                {previewPls.includes('top_bar') && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[#64748B]">شريط علوي Top Bar</div>
                    <div className="rounded-xl bg-[#FF7A00] text-white px-4 py-2 text-xs font-extrabold text-center shadow-xs">
                      🔥 {sitePreviewOffer.title} {previewDisc.badgeAr} — صالح إلى {formatDateDMY(sitePreviewOffer.endsAt)}
                    </div>
                  </div>
                )}

                {previewPls.includes('home_banner') && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[#64748B]">
                      الصفحة الرئيسية — بانر كبير ({sitePreviewOffer.displaySection || 'القسم الرئيسي'})
                    </div>
                    <div className="rounded-2xl bg-gradient-to-l from-[#0F2A4A] via-[#1A3A7A] to-[#FF7A00] text-white p-5 flex items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-white text-[#FF7A00] text-xs font-black" dir="ltr">
                          {previewDisc.badgeAr}
                        </span>
                        <div className="text-xl font-black">{sitePreviewOffer.title}</div>
                        <div className="text-xs text-white/85">
                          {previewAll ? 'على جميع المنتجات' : sitePreviewOffer.productName} · إلى غاية {formatDateDMY(sitePreviewOffer.endsAt)}
                        </div>
                      </div>
                      {previewImg && !previewAll && (
                        <img
                          src={previewImg}
                          alt={sitePreviewOffer.productName}
                          className="w-20 h-20 object-contain rounded-xl bg-white p-1.5 shrink-0"
                        />
                      )}
                    </div>
                  </div>
                )}

                {(previewPls.includes('product_card') || previewPls.includes('category_page') || previewPls.includes('offers_page')) && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[#64748B]">بطاقة المنتج في الكتالوج</div>
                    <div className="max-w-xs rounded-2xl border-2 border-[#FF7A00]/60 bg-white p-3.5 shadow-sm relative space-y-2">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-black" dir="ltr">
                        {previewDisc.badgeShort} PROMO
                      </span>
                      <div className="text-sm font-extrabold text-[#0F2A4A]">
                        {previewAll ? 'كل المنتجات' : sitePreviewOffer.productName}
                      </div>
                      {!previewAll && sitePreviewOffer.originalPrice > 0 && (
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-xs text-[#94A3B8] line-through">
                            {formatOfferAmount(sitePreviewOffer.originalPrice)} DH
                          </span>
                          <span className="text-base font-black text-emerald-600">
                            {formatOfferAmount(previewDisc.finalPrice)} DH
                          </span>
                        </div>
                      )}
                      <div className="text-[10px] text-[#64748B]">
                        Jusqu&apos;au {formatDateDMY(sitePreviewOffer.endsAt)}
                      </div>
                    </div>
                  </div>
                )}

                {previewPls.includes('popup') && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[#64748B]">نافذة منبثقة Popup</div>
                    <div className="rounded-2xl border border-[#CBD5E1] bg-[#FFFBF5] p-5 text-center space-y-2 shadow-inner">
                      <div className="text-xs font-black text-[#FF7A00]">🎁 عرض خاص لك اليوم!</div>
                      <div className="text-lg font-extrabold text-[#0F2A4A]">{sitePreviewOffer.title}</div>
                      <div className="text-sm font-black text-emerald-600" dir="ltr">{previewDisc.badgeAr}</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-white/10 bg-[#F8FAFC] dark:bg-white/5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSitePreviewOffer(null);
                    setActivePage('products');
                  }}
                  className="h-9 px-4 rounded-xl bg-[#FF7A00] hover:bg-[#EA6B00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح صفحة المنتجات / الكتالوج</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSitePreviewOffer(null)}
                  className="h-9 px-4 rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#475569] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </ModalPortal>
        );
      })()}
    </div>
  );
};
