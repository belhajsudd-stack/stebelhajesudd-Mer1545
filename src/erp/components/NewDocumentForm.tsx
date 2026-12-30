import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Package,
  Settings2,
  Plus,
  Minus,
  Trash2,
  Search,
  Eye,
  X,
  UserPlus,
  Calendar,
  Check,
  ChevronDown,
  AlertTriangle,
} from 'lucide-react';
import { BusinessDocument, Client, DocType, OfferRecord, PaymentMethod, Product } from '../types';
import { formatMAD, todayDate } from './Brand';
import { MISSING_PRICE_MESSAGE, parseNumericValue } from '../utils/documentTotals';
import { normSize } from '../utils/variantStock';
import { getActivePromoForProduct } from '../utils/promoPricing';
import {
  extractDocYear,
  getDocYearFromDate,
  getLastDocNumber,
  normalizeDocNumberInput,
  peekNextDocNumber,
} from '../utils/docCounters';
import {
  UNIFIED_PAYMENT_OPTIONS,
  cleanPaymentRef,
  getPaymentRefConfig,
  normalizePaymentDisplay,
  validatePaymentRef,
} from '../utils/paymentHelpers';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

interface SelectableVariant {
  id: string;
  size: string;
  price: number;
  stock: number;
}

function getSelectableVariants(prod: Product): SelectableVariant[] {
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    return prod.variants.map((v) => {
      const vp = parseNumericValue(v.price);
      const fallback = normSize(v.size) === normSize(prod.size) ? parseNumericValue(prod.salePrice) : 0;
      return {
        id: v.id,
        size: v.size,
        price: Math.max(0, vp > 0 ? vp : fallback),
        stock: Math.max(0, parseNumericValue(v.stock)),
      };
    });
  }
  return [
    {
      id: `${prod.id}-${prod.size}`,
      size: prod.size,
      price: Math.max(0, parseNumericValue(prod.salePrice)),
      stock: Math.max(0, (prod.stockShop || 0) + (prod.stockWarehouse || 0)),
    },
  ];
}

function resolveUnitLabel(prod: Product | undefined, sizeLabel: string): string {
  const rawUnit = (prod?.unit || '').trim();
  const upperUnit = rawUnit.toUpperCase();
  const isGenericPiece =
    upperUnit === 'PIECE' ||
    upperUnit === 'PIÈCE' ||
    upperUnit === 'PIECES' ||
    upperUnit === 'PIÈCES';
  if (rawUnit && !isGenericPiece) return upperUnit;
  const trimmedSize = (sizeLabel || '').trim();
  if (trimmedSize) return trimmedSize.toUpperCase();
  return upperUnit || 'PIECE';
}

const DOC_TYPE_OPTIONS: { value: DocType; label: string; dotClass: string; badgeClass: string }[] = [
  { value: 'Devis', label: 'Devis', dotClass: 'bg-blue-500', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'Facture', label: 'Facture', dotClass: 'bg-[#F97316]', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  { value: 'Bon Commande', label: 'Bon Commande', dotClass: 'bg-indigo-500', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { value: 'Bon Livraison', label: 'Bon de Livraison', dotClass: 'bg-emerald-500', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'Bon Sortie', label: 'Bon de Sortie', dotClass: 'bg-amber-500', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'Avoir', label: 'Avoir', dotClass: 'bg-rose-500', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
];

interface DraftLine {
  key: string;
  productId: string;
  productSearch: string;
  variantId: string;
  qty: number;
  unitPrice: number;
  priceEdited?: boolean;
}

interface NewDocumentFormProps {
  initialType: DocType;
  documents: BusinessDocument[];
  sales: { id: string; invoiceNumber: string; date?: string }[];
  clients: Client[];
  products: Product[];
  offers?: OfferRecord[];
  defaultTvaRate?: number;
  createdByName: string;
  onCancel: () => void;
  onPreview: (draftDoc: BusinessDocument) => void;
  onCreate: (created: BusinessDocument, numYear: number) => void;
  onQuickCreateClient: (client: Client) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const NewDocumentForm: React.FC<NewDocumentFormProps> = ({
  initialType,
  documents,
  sales,
  clients,
  products,
  offers = [],
  defaultTvaRate = 20,
  createdByName,
  onCancel,
  onPreview,
  onCreate,
  onQuickCreateClient,
  onNotify,
}) => {
  const [docType, setDocType] = useState<DocType>(initialType);
  const [docDate, setDocDate] = useState<string>(todayDate());
  const activeYear = getDocYearFromDate(docDate);
  const [docNumber, setDocNumber] = useState<string>(() =>
    peekNextDocNumber(initialType, documents, sales, activeYear)
  );
  const [docNumberError, setDocNumberError] = useState<string | null>(null);

  const initialClient = clients[0];
  const [clientId, setClientId] = useState<string>(initialClient?.id || '');
  const [clientSearch, setClientSearch] = useState<string>(initialClient?.name || '');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [clientIce, setClientIce] = useState<string>(initialClient?.ice || '');
  const clientComboRef = useRef<HTMLDivElement | null>(null);

  const [paymentMode, setPaymentMode] = useState<PaymentMethod>('Espèces');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [paymentRefError, setPaymentRefError] = useState<string | null>(null);

  const resolveLineUnitPrice = (
    prod: Product | undefined,
    basePrice: number,
    dateOverride?: string,
    clientOverrideId?: string,
    clientOverrideName?: string
  ): number => {
    if (!prod || basePrice <= 0) return basePrice;
    const promo = getActivePromoForProduct(
      offers,
      prod.id,
      basePrice,
      dateOverride || docDate,
      clientOverrideId ?? clientId,
      clientOverrideName ?? (clients.find((c) => c.id === (clientOverrideId ?? clientId))?.name || '')
    );
    return promo ? promo.promoPrice : basePrice;
  };

  const createEmptyLine = (prod?: Product): DraftLine => {
    const chosen = prod;
    const vs = chosen ? getSelectableVariants(chosen) : [];
    const firstVar = vs[0];
    const basePrice = firstVar
      ? Math.max(0, parseNumericValue(firstVar.price))
      : Math.max(0, parseNumericValue(chosen?.salePrice));
    const price = resolveLineUnitPrice(chosen, basePrice);
    return {
      key: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      productId: chosen?.id || '',
      productSearch: chosen?.name || '',
      variantId: firstVar?.id || '',
      qty: 1,
      unitPrice: price,
      priceEdited: false,
    };
  };

  const [lines, setLines] = useState<DraftLine[]>(() => [createEmptyLine(products[0])]);
  const [openProdLineKey, setOpenProdLineKey] = useState<string | null>(null);

  const [tvaRate, setTvaRate] = useState<number>(
    Number.isFinite(defaultTvaRate) && defaultTvaRate >= 0 ? defaultTvaRate : 20
  );
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [discountUnit, setDiscountUnit] = useState<'DH' | '%'>('DH');
  const [notes, setNotes] = useState<string>('');

  // Quick-add client modal state
  const [quickClientOpen, setQuickClientOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcCity, setQcCity] = useState('Marrakech');
  const [qcPhone, setQcPhone] = useState('');
  const [qcIce, setQcIce] = useState('');
  const [qcAddress, setQcAddress] = useState('');

  const suggestedNextNumber = peekNextDocNumber(docType, documents, sales, activeYear);
  const lastDocNumber = getLastDocNumber(docType, documents, sales, activeYear);
  const paymentRefCfg = getPaymentRefConfig(paymentMode);
  const activeTypeMeta =
    DOC_TYPE_OPTIONS.find((opt) => opt.value === docType) || DOC_TYPE_OPTIONS[0];

  const selectedClient = clients.find((c) => c.id === clientId);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q || (selectedClient && clientSearch === selectedClient.name)) return clients.slice(0, 40);
    return clients
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.city || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.ice || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [clients, clientSearch, selectedClient]);

  // Close client dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (clientComboRef.current && !clientComboRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
      const target = e.target as HTMLElement | null;
      if (target && !target.closest('[data-prod-combo="true"]')) {
        setOpenProdLineKey(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const syncUneditedLinesWithPromos = (nextDate: string, nextClientId: string, nextClientName: string) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.priceEdited || !l.productId) return l;
        const prod = products.find((p) => p.id === l.productId);
        if (!prod) return l;
        const vs = getSelectableVariants(prod);
        const chosen = vs.find((v) => v.id === l.variantId) || vs[0];
        const basePrice = chosen
          ? Math.max(0, parseNumericValue(chosen.price))
          : Math.max(0, parseNumericValue(prod.salePrice));
        const nextPrice = resolveLineUnitPrice(prod, basePrice, nextDate, nextClientId, nextClientName);
        if (nextPrice === l.unitPrice) return l;
        return { ...l, unitPrice: nextPrice };
      })
    );
  };

  const handleSelectClient = (client: Client) => {
    setClientId(client.id);
    setClientSearch(client.name);
    setClientIce(client.ice || '');
    setClientDropdownOpen(false);
    syncUneditedLinesWithPromos(docDate, client.id, client.name);
  };

  const handleTypeChange = (nextType: DocType) => {
    setDocType(nextType);
    setDocNumber(peekNextDocNumber(nextType, documents, sales, activeYear));
    setDocNumberError(null);
    if (nextType !== 'Facture') {
      setPaymentRefError(null);
    }
  };

  const handleDateChange = (nextDate: string) => {
    const prevYear = getDocYearFromDate(docDate);
    setDocDate(nextDate);
    const nextYear = getDocYearFromDate(nextDate);
    if (nextYear !== prevYear) {
      setDocNumber(peekNextDocNumber(docType, documents, sales, nextYear));
    }
    syncUneditedLinesWithPromos(nextDate, clientId, selectedClient?.name || '');
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleSelectProduct = (lineKey: string, prod: Product) => {
    const vs = getSelectableVariants(prod);
    const firstVar = vs[0];
    const basePrice = firstVar
      ? Math.max(0, parseNumericValue(firstVar.price))
      : Math.max(0, parseNumericValue(prod.salePrice));
    const autoPrice = resolveLineUnitPrice(prod, basePrice);
    updateLine(lineKey, {
      productId: prod.id,
      productSearch: prod.name,
      variantId: firstVar?.id || '',
      unitPrice: autoPrice,
      priceEdited: false,
    });
    setOpenProdLineKey(null);
  };

  const handleVariantChange = (lineKey: string, prod: Product | undefined, variantId: string) => {
    if (!prod) {
      updateLine(lineKey, { variantId });
      return;
    }
    const vs = getSelectableVariants(prod);
    const chosen = vs.find((v) => v.id === variantId);
    const basePrice = chosen
      ? Math.max(0, parseNumericValue(chosen.price))
      : Math.max(0, parseNumericValue(prod.salePrice));
    const autoPrice = resolveLineUnitPrice(prod, basePrice);
    updateLine(lineKey, {
      variantId,
      unitPrice: autoPrice,
      priceEdited: false,
    });
  };

  const resolvedLines = lines.map((line) => {
    const prod = products.find((p) => p.id === line.productId);
    const variants = prod ? getSelectableVariants(prod) : [];
    const variant =
      variants.find((v) => v.id === line.variantId) || variants[0] || undefined;
    const basePrice = variant
      ? Math.max(0, parseNumericValue(variant.price))
      : Math.max(0, parseNumericValue(prod?.salePrice));
    const appliedPromo =
      prod && basePrice > 0
        ? getActivePromoForProduct(
            offers,
            prod.id,
            basePrice,
            docDate,
            clientId,
            selectedClient?.name || ''
          )
        : null;
    const sizeLabel = variant?.size || prod?.size || '';
    const unitLabel = prod ? resolveUnitLabel(prod, sizeLabel) : '—';
    const qtyVal = Math.max(1, parseNumericValue(line.qty) || 1);
    const unitPriceVal = Math.max(0, parseNumericValue(line.unitPrice));
    const lineTotal = Math.round(qtyVal * unitPriceVal * 100) / 100;
    const promoMatchesPrice = Boolean(
      appliedPromo && Math.abs(unitPriceVal - appliedPromo.promoPrice) < 0.01
    );
    return {
      line,
      prod,
      variants,
      variant,
      sizeLabel,
      unitLabel,
      qtyVal,
      unitPriceVal,
      lineTotal,
      appliedPromo: promoMatchesPrice ? appliedPromo : null,
    };
  });

  const subtotalHT =
    Math.round(resolvedLines.reduce((sum, r) => sum + r.lineTotal, 0) * 100) / 100;
  const rawDiscount = Math.max(0, parseNumericValue(discountValue));
  const discountAmount =
    discountUnit === '%'
      ? Math.round(subtotalHT * (Math.min(100, rawDiscount) / 100) * 100) / 100
      : Math.round(Math.min(subtotalHT, rawDiscount) * 100) / 100;
  const netHT = Math.max(0, Math.round((subtotalHT - discountAmount) * 100) / 100);
  const tvaAmount =
    tvaRate > 0 ? Math.round(netHT * (tvaRate / 100) * 100) / 100 : 0;
  const totalTTC = Math.round((netHT + tvaAmount) * 100) / 100;
  const hasMissingPrice = resolvedLines.some((r) => r.prod && r.unitPriceVal <= 0);
  const validItemsCount = resolvedLines.filter((r) => r.prod).length;

  const buildDocumentPayload = (): BusinessDocument | null => {
    const useDate = docDate || todayDate();
    const yr = getDocYearFromDate(useDate);
    const chosenNumber = normalizeDocNumberInput(
      docType,
      docNumber.trim() || suggestedNextNumber,
      yr
    );
    if (!chosenNumber) {
      setDocNumberError('Veuillez saisir un numéro de document');
      return null;
    }
    const items = resolvedLines
      .filter((r) => r.prod)
      .map((r) => ({
        productId: r.prod!.id,
        name: `${r.prod!.name} (${r.sizeLabel || r.prod!.size})`,
        qty: r.qtyVal,
        unitPrice: r.unitPriceVal,
      }));
    if (!selectedClient) {
      onNotify('Veuillez sélectionner un client', 'error');
      return null;
    }
    if (items.length === 0) {
      onNotify('Veuillez sélectionner au moins un produit', 'error');
      return null;
    }

    const noteParts: string[] = [];
    if (discountAmount > 0) {
      noteParts.push(
        `Remise globale : ${
          discountUnit === '%' ? `${Math.min(100, rawDiscount)}% (${formatMAD(discountAmount)})` : formatMAD(discountAmount)
        }`
      );
    }
    if (notes.trim()) {
      noteParts.push(notes.trim());
    }

    return {
      id: `doc-${Date.now()}`,
      number: chosenNumber,
      type: docType,
      date: useDate,
      partyName: selectedClient.name,
      partyType: 'Client',
      city: selectedClient.city,
      address: selectedClient.address,
      phone: selectedClient.phone,
      items,
      subtotal: netHT,
      deliveryFee: 0,
      tvaRate,
      tvaAmount,
      total: totalTTC,
      payment: docType === 'Facture' ? paymentMode : 'Espèces',
      paymentReference:
        docType === 'Facture' ? cleanPaymentRef(paymentMode, paymentRef) : undefined,
      driverName: docType === 'Bon Livraison' ? 'Hassan Amrani' : undefined,
      deliveryStatus: docType === 'Bon Livraison' ? 'Sorti' : undefined,
      notes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      createdBy: createdByName || 'Owner',
    };
  };

  const handlePreviewClick = () => {
    const draft = buildDocumentPayload();
    if (!draft) return;
    onPreview(draft);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (docType === 'Facture') {
      if (!paymentMode) {
        onNotify('Veuillez choisir un mode de paiement', 'error');
        return;
      }
      const payErr = validatePaymentRef(paymentMode, paymentRef);
      if (payErr) {
        setPaymentRefError(payErr);
        onNotify(payErr, 'error');
        return;
      }
    }
    setDocNumberError(null);
    setPaymentRefError(null);

    const created = buildDocumentPayload();
    if (!created) return;
    const numYear = extractDocYear(created.number, created.date);
    onCreate(created, numYear);
  };

  const handleQuickCreateClientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcName.trim()) return;
    const createdClient: Client = {
      id: `cl-${Date.now()}`,
      name: qcName.trim(),
      type: 'Garage',
      city: qcCity.trim() || 'Marrakech',
      address: qcAddress.trim() || qcCity.trim() || 'Marrakech',
      phone: qcPhone.trim(),
      ice: qcIce.trim() || undefined,
      creditLimit: 0,
      debt: 0,
      purchasesCount: 0,
      totalSpent: 0,
      loyaltyPoints: 0,
      rating: 0,
      notes: '',
      commercialId: '',
      lastPurchase: '',
      history: [],
    };
    onQuickCreateClient(createdClient);
    handleSelectClient(createdClient);
    setQuickClientOpen(false);
    setQcName('');
    setQcPhone('');
    setQcIce('');
    setQcAddress('');
    setQcCity('Marrakech');
  };

  const fmtNum = (val: number) =>
    val.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const step1Done = Boolean(docNumber.trim() && selectedClient);
  const step2Done = validItemsCount > 0 && !hasMissingPrice;

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="w-full rounded-2xl bg-white dark:bg-[#163063] border border-[#E5EBF2] dark:border-white/15 shadow-[0_12px_40px_rgba(15,42,74,0.08)] overflow-visible"
      >
        {/* CARD HEADER */}
        <div className="px-5 sm:px-8 pt-6 pb-5 border-b border-[#EEF2F6] dark:border-white/10 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F2A4A] dark:text-white tracking-tight">
                Nouveau document
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-bold ${activeTypeMeta.badgeClass}`}
              >
                <span className={`w-2 h-2 rounded-full ${activeTypeMeta.dotClass}`} />
                {activeTypeMeta.label}
              </span>
            </div>
            <p className="text-sm text-[#64748B] dark:text-slate-300">
              Créez un Devis, Facture, BL, Avoir...
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer"
            title="Fermer"
            className="w-10 h-10 rounded-xl border border-[#E2E8F0] dark:border-white/15 text-[#64748B] hover:text-[#0F2A4A] hover:bg-[#F8FAFC] dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 VISUAL STEPS */}
        <div className="px-5 sm:px-8 py-4 bg-[#F8FAFD] dark:bg-white/[0.03] border-b border-[#EEF2F6] dark:border-white/10">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5 shrink-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step1Done ? 'bg-[#F97316] text-white' : 'bg-[#0F2A4A] text-white'
                }`}
              >
                {step1Done ? <Check className="w-4 h-4" /> : '1'}
              </span>
              <span className="font-bold text-[#0F2A4A] dark:text-white">
                Infos document
              </span>
            </div>
            <div className="hidden sm:block flex-1 h-px bg-[#CBD5E1] dark:bg-white/15" />
            <div className="flex items-center gap-2.5 shrink-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step2Done
                    ? 'bg-[#F97316] text-white'
                    : 'bg-[#E2E8F0] text-[#0F2A4A] dark:bg-white/15 dark:text-white'
                }`}
              >
                {step2Done ? <Check className="w-4 h-4" /> : '2'}
              </span>
              <span className="font-bold text-[#0F2A4A] dark:text-white">
                Produits
              </span>
            </div>
            <div className="hidden sm:block flex-1 h-px bg-[#CBD5E1] dark:bg-white/15" />
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="w-7 h-7 rounded-full bg-[#E2E8F0] text-[#0F2A4A] dark:bg-white/15 dark:text-white flex items-center justify-center text-xs font-bold">
                3
              </span>
              <span className="font-bold text-[#0F2A4A] dark:text-white">
                Validation
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-8 space-y-8">
          {/* SECTION 1: INFORMATIONS DU DOCUMENT */}
          <section className="space-y-5">
            <div className="flex items-center gap-2.5 pb-2 border-b border-[#EEF2F6] dark:border-white/10">
              <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <h3 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
                1. Informations du document
              </h3>
            </div>

            {/* Ligne 1: Type | Numéro | Date */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <label className="block space-y-2">
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Type
                </span>
                <div className="relative">
                  <span
                    className={`pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full ${activeTypeMeta.dotClass}`}
                  />
                  <select
                    value={docType}
                    onChange={(e) => handleTypeChange(e.target.value as DocType)}
                    className="mx-input w-full h-12 ps-9 pe-9 text-sm font-semibold text-[#0F2A4A] dark:text-white rounded-xl cursor-pointer appearance-none"
                  >
                    {DOC_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </label>

              <label className="block space-y-2">
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  {docType === 'Facture' ? 'N° Facture' : 'Numéro du document'}
                </span>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => {
                    setDocNumber(e.target.value);
                    setDocNumberError(null);
                  }}
                  onBlur={() => {
                    if (docNumber.trim()) {
                      setDocNumber(normalizeDocNumberInput(docType, docNumber, activeYear));
                    }
                  }}
                  placeholder={suggestedNextNumber}
                  className={`mx-input w-full h-12 px-4 text-sm font-bold tabular-nums rounded-xl ${
                    docNumberError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                />
                <span className="block text-xs text-[#64748B] dark:text-slate-300 tabular-nums">
                  Dernière : <strong className="text-[#0F2A4A] dark:text-white">{lastDocNumber || 'Aucune'}</strong>
                </span>
                {docNumberError && (
                  <span className="block text-xs font-bold text-red-600">
                    {docNumberError}
                  </span>
                )}
              </label>

              <label className="block space-y-2">
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Date
                </span>
                <div className="relative">
                  <Calendar className="pointer-events-none w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="date"
                    value={docDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="mx-input w-full h-12 ps-10 pe-4 text-sm font-semibold tabular-nums rounded-xl"
                  />
                </div>
              </label>
            </div>

            {/* Ligne 2: Client (+ Nouveau client) | ICE Client | Mode de paiement (Facture only) */}
            <div
              className={`grid grid-cols-1 gap-5 ${
                docType === 'Facture' ? 'md:grid-cols-12' : 'md:grid-cols-12'
              }`}
            >
              <div
                ref={clientComboRef}
                className={`space-y-2 relative ${
                  docType === 'Facture' ? 'md:col-span-5' : 'md:col-span-8'
                }`}
              >
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Client
                </span>
                <div className="flex items-stretch gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="pointer-events-none w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clientSearch}
                      onFocus={() => setClientDropdownOpen(true)}
                      onChange={(e) => {
                        setClientSearch(e.target.value);
                        setClientDropdownOpen(true);
                      }}
                      placeholder="Recherche client..."
                      className="mx-input w-full h-12 ps-10 pe-9 text-sm font-semibold rounded-xl"
                    />
                    <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3 top-1/2 -translate-y-1/2" />
                    {clientDropdownOpen && (
                      <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-64 overflow-y-auto rounded-xl bg-white dark:bg-[#163063] border border-[#D6E2F0] dark:border-white/15 shadow-[0_14px_34px_rgba(15,42,74,0.16)] p-1.5">
                        {filteredClients.length === 0 ? (
                          <div className="px-3 py-3 text-xs text-[#64748B] text-center">
                            Aucun client trouvé
                          </div>
                        ) : (
                          filteredClients.map((c) => {
                            const active = c.id === clientId;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleSelectClient(c)}
                                className={`w-full text-start px-3 py-2.5 rounded-lg text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#FFF4E8] text-[#0F2A4A] font-bold'
                                    : 'hover:bg-[#F8FAFD] dark:hover:bg-white/10 text-[#0F2A4A] dark:text-white'
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate font-semibold">{c.name}</span>
                                  <span className="block text-xs text-[#64748B] dark:text-slate-300 truncate">
                                    {c.city || '—'}{c.ice ? ` · ICE: ${c.ice}` : ''}
                                  </span>
                                </span>
                                {active && <Check className="w-4 h-4 text-[#F97316] shrink-0" />}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickClientOpen(true)}
                    className="h-12 px-3.5 rounded-xl border border-[#F97316]/40 bg-[#FFF4E8] hover:bg-[#FFEAD2] text-[#0F2A4A] text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <UserPlus className="w-4 h-4 text-[#F97316]" />
                    <span className="hidden sm:inline">+ Nouveau client</span>
                    <span className="sm:hidden">+ Client</span>
                  </button>
                </div>
              </div>

              <label
                className={`block space-y-2 ${
                  docType === 'Facture' ? 'md:col-span-3' : 'md:col-span-4'
                }`}
              >
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  ICE Client
                </span>
                <input
                  type="text"
                  value={clientIce}
                  onChange={(e) => setClientIce(e.target.value)}
                  placeholder="Auto-rempli (modifiable)"
                  className="mx-input w-full h-12 px-4 text-sm font-semibold tabular-nums rounded-xl"
                />
              </label>

              {docType === 'Facture' && (
                <label className="block space-y-2 md:col-span-4">
                  <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                    Mode de paiement <span className="text-red-600">*</span>
                  </span>
                  <div className="relative">
                    <select
                      required
                      value={normalizePaymentDisplay(paymentMode)}
                      onChange={(e) => {
                        const val = e.target.value as PaymentMethod;
                        setPaymentMode(val);
                        setPaymentRefError(null);
                        if (val === 'Espèces') setPaymentRef('');
                      }}
                      className="mx-input w-full h-12 px-4 pe-9 text-sm font-semibold rounded-xl cursor-pointer appearance-none"
                    >
                      {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </label>
              )}
            </div>

            {docType === 'Facture' && paymentRefCfg.show && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <label className="block space-y-2">
                  <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                    {paymentRefCfg.label}{' '}
                    {paymentRefCfg.required && <span className="text-red-600">*</span>}
                  </span>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => {
                      setPaymentRef(e.target.value);
                      setPaymentRefError(null);
                    }}
                    placeholder={paymentRefCfg.placeholder}
                    className={`mx-input w-full h-12 px-4 text-sm font-semibold tabular-nums rounded-xl ${
                      paymentRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                    }`}
                  />
                  {paymentRefError && (
                    <span className="block text-xs font-bold text-red-600">
                      {paymentRefError}
                    </span>
                  )}
                </label>
              </div>
            )}
          </section>

          {/* SECTION 2: PRODUITS */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EEF2F6] dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0F2A4A] flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </span>
                <h3 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
                  2. Produits ({lines.length})
                </h3>
              </div>
            </div>

            <div className="overflow-visible rounded-2xl border border-[#E2EAF4] dark:border-white/15">
              {/* Desktop header */}
              <div className="hidden lg:grid grid-cols-[minmax(0,2.3fr)_minmax(0,1.25fr)_78px_138px_130px_124px_46px] gap-3 px-4 py-3 bg-[#F8FAFD] dark:bg-white/5 border-b border-[#E2EAF4] dark:border-white/10 text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300 rounded-t-2xl">
                <div>Produit</div>
                <div>Variante / Taille</div>
                <div className="text-center">Unité</div>
                <div className="text-center">Quantité</div>
                <div className="text-end">Prix Unit.</div>
                <div className="text-end">Total</div>
                <div />
              </div>

              <div className="divide-y divide-[#EEF2F7] dark:divide-white/10">
                {resolvedLines.map((row) => {
                  const prodQuery = row.line.productSearch.trim().toLowerCase();
                  const filteredProds =
                    !prodQuery || (row.prod && row.line.productSearch === row.prod.name)
                      ? products.slice(0, 40)
                      : products
                          .filter(
                            (p) =>
                              p.name.toLowerCase().includes(prodQuery) ||
                              (p.sku || '').toLowerCase().includes(prodQuery) ||
                              (p.barcode || '').toLowerCase().includes(prodQuery) ||
                              (p.category || '').toLowerCase().includes(prodQuery)
                          )
                          .slice(0, 40);

                  return (
                    <div
                      key={row.line.key}
                      className="p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1.25fr)_78px_138px_130px_124px_46px] gap-3 items-center"
                    >
                      {/* Produit searchable combobox */}
                      <div className="relative" data-prod-combo="true">
                        <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                          Produit
                        </span>
                        <div className="relative">
                          <Search className="pointer-events-none w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={row.line.productSearch}
                            onFocus={() => setOpenProdLineKey(row.line.key)}
                            onChange={(e) => {
                              updateLine(row.line.key, { productSearch: e.target.value });
                              setOpenProdLineKey(row.line.key);
                            }}
                            placeholder="Tapez un produit (ex : Motorxia)..."
                            className={`mx-input w-full h-12 ps-10 ${row.appliedPromo ? 'pe-28' : 'pe-3'} text-sm font-semibold rounded-xl`}
                          />
                          {row.appliedPromo && (
                            <span
                              title={`${row.appliedPromo.offer.title} · Jusqu'au ${row.appliedPromo.endsAtFormatted}`}
                              className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-extrabold leading-tight whitespace-nowrap shadow-xs"
                            >
                              {row.appliedPromo.badgeLabel}
                            </span>
                          )}
                        </div>
                        {openProdLineKey === row.line.key && (
                          <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-64 overflow-y-auto rounded-xl bg-white dark:bg-[#163063] border border-[#D6E2F0] dark:border-white/15 shadow-[0_14px_34px_rgba(15,42,74,0.18)] p-1.5">
                            {filteredProds.length === 0 ? (
                              <div className="px-3 py-3 text-xs text-[#64748B] text-center">
                                Aucun produit trouvé
                              </div>
                            ) : (
                              filteredProds.map((p) => {
                                const vs = getSelectableVariants(p);
                                const isActive = p.id === row.line.productId;
                                const firstBase = vs[0]
                                  ? Math.max(0, parseNumericValue(vs[0].price))
                                  : Math.max(0, parseNumericValue(p.salePrice));
                                const optPromo = firstBase > 0
                                  ? getActivePromoForProduct(
                                      offers,
                                      p.id,
                                      firstBase,
                                      docDate,
                                      clientId,
                                      selectedClient?.name || ''
                                    )
                                  : null;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => handleSelectProduct(row.line.key, p)}
                                    className={`w-full text-start px-3 py-2.5 rounded-lg text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                      isActive
                                        ? 'bg-[#FFF4E8] text-[#0F2A4A] font-bold'
                                        : 'hover:bg-[#F8FAFD] dark:hover:bg-white/10 text-[#0F2A4A] dark:text-white'
                                    }`}
                                  >
                                    <span className="min-w-0">
                                      <span className="flex items-center gap-1.5 flex-wrap">
                                        <span className="truncate font-semibold">{p.name}</span>
                                        {optPromo && (
                                          <span className="px-1.5 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-bold leading-none shrink-0">
                                            {optPromo.badgeLabel}
                                          </span>
                                        )}
                                      </span>
                                      <span className="block text-xs text-[#64748B] dark:text-slate-300 truncate">
                                        {vs.map((v) => v.size).filter(Boolean).join(', ') || p.size}
                                        {optPromo ? (
                                          <>
                                            {' · '}
                                            <span className="line-through">{formatMAD(optPromo.originalPrice)}</span>
                                            {' '}
                                            <span className="font-bold text-emerald-600">{formatMAD(optPromo.promoPrice)}</span>
                                          </>
                                        ) : (
                                          p.salePrice > 0 ? ` · ${formatMAD(p.salePrice)}` : ''
                                        )}
                                      </span>
                                    </span>
                                    {isActive && <Check className="w-4 h-4 text-[#F97316] shrink-0" />}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>

                      {/* Variante / Taille */}
                      <div>
                        <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                          Variante / Taille
                        </span>
                        <div className="relative">
                          <select
                            value={row.variant?.id || ''}
                            onChange={(e) =>
                              handleVariantChange(row.line.key, row.prod, e.target.value)
                            }
                            className="mx-input w-full h-12 px-3 pe-8 text-sm font-medium rounded-xl appearance-none cursor-pointer"
                          >
                            {row.variants.length > 0 ? (
                              row.variants.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.size} — {formatMAD(v.price)}
                                </option>
                              ))
                            ) : (
                              <option value="">
                                {row.prod ? row.prod.size : '—'}
                              </option>
                            )}
                          </select>
                          <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-2.5 top-1/2 -translate-y-1/2" />
                        </div>
                      </div>

                      {/* Unité */}
                      <div>
                        <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                          Unité
                        </span>
                        <div className="h-12 rounded-xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 flex items-center justify-center text-sm font-bold text-[#0F2A4A] dark:text-white uppercase">
                          {row.unitLabel}
                        </div>
                      </div>

                      {/* Quantité with - / + buttons */}
                      <div>
                        <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                          Quantité
                        </span>
                        <div className="h-12 rounded-xl border border-[#D6E2F0] dark:border-white/15 bg-white dark:bg-white/5 flex items-center overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              updateLine(row.line.key, {
                                qty: Math.max(1, row.qtyVal - 1),
                              })
                            }
                            aria-label="Diminuer la quantité"
                            className="w-10 h-full flex items-center justify-center text-[#0F2A4A] dark:text-white hover:bg-[#F2F6FC] dark:hover:bg-white/10 cursor-pointer transition-colors shrink-0"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={row.line.qty}
                            onChange={(e) =>
                              updateLine(row.line.key, {
                                qty: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="flex-1 min-w-0 h-full text-center text-sm font-bold tabular-nums bg-transparent text-[#0F2A4A] dark:text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateLine(row.line.key, { qty: row.qtyVal + 1 })
                            }
                            aria-label="Augmenter la quantité"
                            className="w-10 h-full flex items-center justify-center text-[#0F2A4A] dark:text-white hover:bg-[#F2F6FC] dark:hover:bg-white/10 cursor-pointer transition-colors shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Prix Unit. (editable) */}
                      <div>
                        <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                          Prix Unit. (DH)
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.line.unitPrice}
                          onChange={(e) =>
                            updateLine(row.line.key, {
                              unitPrice: Math.max(0, Number(e.target.value) || 0),
                              priceEdited: true,
                            })
                          }
                          className={`mx-input w-full h-12 px-3 text-end text-sm font-bold tabular-nums rounded-xl ${
                            row.prod && row.unitPriceVal <= 0
                              ? 'border-red-400 text-red-600'
                              : row.appliedPromo
                                ? 'border-emerald-400 text-emerald-700 bg-emerald-50/40'
                                : ''
                          }`}
                        />
                        {row.appliedPromo && (
                          <div className="mt-1 flex items-center justify-end gap-1.5 flex-wrap">
                            <span className="text-[10px] text-[#94A3B8] line-through tabular-nums">
                              {formatMAD(row.appliedPromo.originalPrice)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-[#FF7A00] text-white text-[10px] font-bold leading-none whitespace-nowrap">
                              {row.appliedPromo.badgeLabel}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Total */}
                      <div>
                        <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                          Total
                        </span>
                        <div className="h-12 px-3 rounded-xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 flex items-center justify-end text-sm font-bold tabular-nums text-[#0F2A4A] dark:text-white whitespace-nowrap">
                          {fmtNum(row.lineTotal)}
                        </div>
                      </div>

                      {/* Delete */}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.length > 1 ? prev.filter((l) => l.key !== row.line.key) : prev
                            )
                          }
                          disabled={lines.length <= 1}
                          title="Supprimer la ligne"
                          aria-label="Supprimer la ligne"
                          className="w-11 h-11 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {hasMissingPrice && (
              <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{MISSING_PRICE_MESSAGE}</span>
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 pt-1">
              <div>
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, createEmptyLine(products[0])])}
                  className="h-12 px-5 rounded-xl bg-[#F97316] hover:brightness-105 text-white text-sm font-bold inline-flex items-center gap-2 shadow-[0_6px_18px_rgba(249,115,22,0.28)] cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" /> Ajouter un produit
                </button>
              </div>

              {/* Real-time Totals Summary */}
              <div className="w-full lg:w-[360px] rounded-2xl border border-[#E2EAF4] dark:border-white/15 bg-[#F8FAFD] dark:bg-white/5 p-5 space-y-3 text-sm tabular-nums">
                <div className="flex items-center justify-between text-[#475569] dark:text-slate-300">
                  <span className="font-semibold">Sous-total H.T</span>
                  <span className="font-bold text-[#0F2A4A] dark:text-white">
                    {fmtNum(subtotalHT)} DH
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                    <span className="font-semibold">
                      Remise ({discountUnit === '%' ? `${Math.min(100, rawDiscount)}%` : 'DH'})
                    </span>
                    <span className="font-bold">−{fmtNum(discountAmount)} DH</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-[#475569] dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">TVA</span>
                    <select
                      value={tvaRate}
                      onChange={(e) => setTvaRate(Number(e.target.value))}
                      className="h-8 px-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F2A4A] text-xs font-bold cursor-pointer"
                    >
                      <option value={20}>20%</option>
                      <option value={0}>0%</option>
                    </select>
                  </div>
                  <span className="font-bold text-[#0F2A4A] dark:text-white">
                    {fmtNum(tvaAmount)} DH
                  </span>
                </div>
                <div className="pt-3 border-t border-[#CBD5E1] dark:border-white/15 flex items-center justify-between">
                  <span className="text-base font-bold text-[#000000] dark:text-white">
                    Total T.T.C
                  </span>
                  <span className="text-xl font-extrabold text-[#000000] dark:text-white">
                    {fmtNum(totalTTC)} DH
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 3: OPTIONS */}
          <section className="space-y-5">
            <div className="flex items-center gap-2.5 pb-2 border-b border-[#EEF2F6] dark:border-white/10">
              <span className="w-8 h-8 rounded-lg bg-slate-100 text-[#0F2A4A] flex items-center justify-center shrink-0">
                <Settings2 className="w-4 h-4" />
              </span>
              <h3 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
                3. Options
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-4 space-y-2">
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Remise globale
                </span>
                <div className="flex items-stretch gap-2">
                  <input
                    type="number"
                    min={0}
                    max={discountUnit === '%' ? 100 : undefined}
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                    className="mx-input flex-1 min-w-0 h-12 px-4 text-sm font-bold tabular-nums rounded-xl"
                  />
                  <div className="h-12 p-1 rounded-xl border border-[#D6E2F0] bg-[#F8FAFD] flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => setDiscountUnit('DH')}
                      className={`h-full px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        discountUnit === 'DH'
                          ? 'bg-[#0F2A4A] text-white'
                          : 'text-[#64748B] hover:text-[#0F2A4A]'
                      }`}
                    >
                      DH
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountUnit('%')}
                      className={`h-full px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        discountUnit === '%'
                          ? 'bg-[#0F2A4A] text-white'
                          : 'text-[#64748B] hover:text-[#0F2A4A]'
                      }`}
                    >
                      %
                    </button>
                  </div>
                </div>
              </div>

              <label className="md:col-span-8 block space-y-2">
                <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Note / Observation
                </span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Livraison sous 48h..."
                  className="mx-input w-full px-4 py-3 text-sm rounded-xl resize-y"
                />
              </label>
            </div>
          </section>

          {/* FOOTER ACTIONS */}
          <div className="pt-5 border-t border-[#EEF2F6] dark:border-white/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="h-12 px-6 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] text-sm font-bold cursor-pointer transition-colors"
            >
              Annuler
            </button>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={handlePreviewClick}
                className="h-12 px-6 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFD] text-[#0F2A4A] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Eye className="w-4 h-4" /> Aperçu
              </button>
              <button
                type="submit"
                className="h-12 px-8 rounded-xl bg-[#F97316] hover:brightness-105 text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(249,115,22,0.35)] cursor-pointer transition-all"
              >
                <Check className="w-4 h-4 stroke-[2.5]" /> Créer le document
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Inline Quick Create Client Modal */}
      {quickClientOpen && (
        <ModalPortal
          onClose={() => setQuickClientOpen(false)}
          ariaLabel="Nouveau client rapide"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleQuickCreateClientSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#163063] shadow-2xl border border-[#E5EBF2] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#EEF2F6] flex items-center justify-between">
              <h4 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                Nouveau client
              </h4>
              <ModalCloseButton onClick={() => setQuickClientOpen(false)} label="Fermer" />
            </div>
            <div className="p-6 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Nom / Société <span className="text-red-600">*</span>
                </span>
                <input
                  required
                  value={qcName}
                  onChange={(e) => setQcName(e.target.value)}
                  placeholder="Ex : Garage Atlas Marrakech"
                  className="mx-input w-full h-12 px-4 text-sm rounded-xl"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                    Ville
                  </span>
                  <input
                    value={qcCity}
                    onChange={(e) => setQcCity(e.target.value)}
                    placeholder="Marrakech"
                    className="mx-input w-full h-12 px-4 text-sm rounded-xl"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                    Téléphone
                  </span>
                  <input
                    value={qcPhone}
                    onChange={(e) => setQcPhone(e.target.value)}
                    placeholder="06..."
                    className="mx-input w-full h-12 px-4 text-sm rounded-xl tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  ICE
                </span>
                <input
                  value={qcIce}
                  onChange={(e) => setQcIce(e.target.value)}
                  placeholder="001234567000001"
                  className="mx-input w-full h-12 px-4 text-sm rounded-xl tabular-nums"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                  Adresse
                </span>
                <input
                  value={qcAddress}
                  onChange={(e) => setQcAddress(e.target.value)}
                  placeholder="Quartier, rue..."
                  className="mx-input w-full h-12 px-4 text-sm rounded-xl"
                />
              </label>
            </div>
            <div className="px-6 py-4 border-t border-[#EEF2F6] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setQuickClientOpen(false)}
                className="h-11 px-5 rounded-xl bg-[#F1F5F9] text-[#334155] text-sm font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="h-11 px-6 rounded-xl bg-[#F97316] text-white text-sm font-bold cursor-pointer"
              >
                Ajouter & sélectionner
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
    </>
  );
};
