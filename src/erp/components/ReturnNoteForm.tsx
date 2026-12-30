import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Package,
  CheckCircle2,
  Plus,
  Minus,
  Trash2,
  Search,
  Printer,
  RotateCcw,
  Calendar,
  Check,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  BusinessDocument,
  Client,
  Product,
  ReturnDecision,
  ReturnItemCondition,
  ReturnItemLine,
  ReturnRecord,
  Supplier,
} from '../types';
import { formatMAD, todayDate } from './Brand';
import { parseNumericValue } from '../utils/documentTotals';
import { normSize } from '../utils/variantStock';
import {
  extractDocSequence,
  extractDocYear,
  formatDocNumberDisplay,
  formatSeqNumber,
  getDocYearFromDate,
  normalizeDocNumberInput,
} from '../utils/docCounters';

const RETURN_REASONS = [
  'Produit défectueux',
  'Erreur de livraison',
  'Produit non conforme',
  'Date expirée',
  'Autre',
] as const;

const ITEM_CONDITIONS: ReturnItemCondition[] = [
  'Bon état',
  'Défectueux',
  'Ouvert',
  'Cassé',
];

const RETURN_DECISIONS: {
  value: ReturnDecision;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'Remboursement',
    label: 'Remboursement',
    activeClass: 'border-[#F97316] bg-[#FFF4E8] text-[#0F2A4A] ring-2 ring-[#F97316]/25',
  },
  {
    value: 'Échange',
    label: 'Échange',
    activeClass: 'border-blue-600 bg-blue-50 text-[#0F2A4A] ring-2 ring-blue-500/20',
  },
  {
    value: 'Avoir',
    label: 'Avoir',
    activeClass: 'border-indigo-600 bg-indigo-50 text-[#0F2A4A] ring-2 ring-indigo-500/20',
  },
  {
    value: 'Retour au stock',
    label: 'Retour au stock',
    activeClass: 'border-emerald-600 bg-emerald-50 text-[#0F2A4A] ring-2 ring-emerald-500/20',
  },
  {
    value: 'Retour au fournisseur',
    label: 'Retour au fournisseur',
    activeClass: 'border-amber-600 bg-amber-50 text-[#0F2A4A] ring-2 ring-amber-500/20',
  },
];

interface SelectableVariant {
  id: string;
  size: string;
  price: number;
}

function getSelectableVariants(prod: Product, forSupplier: boolean): SelectableVariant[] {
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    return prod.variants.map((v) => {
      const vp = parseNumericValue(v.price);
      const fallback =
        normSize(v.size) === normSize(prod.size)
          ? parseNumericValue(forSupplier ? prod.purchasePrice || prod.salePrice : prod.salePrice)
          : 0;
      return {
        id: v.id,
        size: v.size,
        price: Math.max(0, forSupplier ? parseNumericValue(prod.purchasePrice) || vp || fallback : vp > 0 ? vp : fallback),
      };
    });
  }
  return [
    {
      id: `${prod.id}-${prod.size}`,
      size: prod.size,
      price: Math.max(
        0,
        parseNumericValue(forSupplier ? prod.purchasePrice || prod.salePrice : prod.salePrice)
      ),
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

function computeNextReturnNumber(returns: ReturnRecord[], dateStr: string): string {
  const year = getDocYearFromDate(dateStr);
  const maxSeq = returns.reduce((max, r) => {
    if (extractDocYear(r.number, r.date) !== year) return max;
    return Math.max(max, extractDocSequence(r.number));
  }, 0);
  return formatSeqNumber('Bon Retour', maxSeq + 1, year);
}

interface DraftReturnLine {
  key: string;
  productId: string;
  productSearch: string;
  variantId: string;
  qty: number;
  unitPrice: number;
  condition: ReturnItemCondition;
}

interface ReturnNoteFormProps {
  returns: ReturnRecord[];
  clients: Client[];
  suppliers: Supplier[];
  products: Product[];
  documents: BusinessDocument[];
  processedByName: string;
  onCancel: () => void;
  onSave: (record: ReturnRecord, lines: ReturnItemLine[]) => void;
  onPrintAndClose: (record: ReturnRecord) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const ReturnNoteForm: React.FC<ReturnNoteFormProps> = ({
  returns,
  clients,
  suppliers,
  products,
  documents,
  processedByName,
  onCancel,
  onSave,
  onPrintAndClose,
  onNotify,
}) => {
  const [returnDate, setReturnDate] = useState<string>(todayDate());
  const [returnNumber, setReturnNumber] = useState<string>(() =>
    computeNextReturnNumber(returns, todayDate())
  );
  const [returnType, setReturnType] = useState<'Client' | 'Fournisseur'>('Client');

  const initialParty = clients[0];
  const [partyId, setPartyId] = useState<string>(initialParty?.id || '');
  const [partySearch, setPartySearch] = useState<string>(initialParty?.name || '');
  const [partyIce, setPartyIce] = useState<string>(initialParty?.ice || '');
  const [partyPhone, setPartyPhone] = useState<string>(initialParty?.phone || '');
  const [partyCity, setPartyCity] = useState<string>(initialParty?.city || '');
  const [partyAddress, setPartyAddress] = useState<string>(initialParty?.address || '');
  const [partyDropdownOpen, setPartyDropdownOpen] = useState(false);
  const partyComboRef = useRef<HTMLDivElement | null>(null);

  const [sourceDocNumber, setSourceDocNumber] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const createEmptyLine = (prod?: Product, forSupplier = returnType === 'Fournisseur'): DraftReturnLine => {
    const vs = prod ? getSelectableVariants(prod, forSupplier) : [];
    const firstVar = vs[0];
    return {
      key: `rline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      productId: prod?.id || '',
      productSearch: prod?.name || '',
      variantId: firstVar?.id || '',
      qty: 1,
      unitPrice: firstVar ? firstVar.price : Math.max(0, parseNumericValue(prod?.salePrice)),
      condition: 'Bon état',
    };
  };

  const [lines, setLines] = useState<DraftReturnLine[]>(() => [
    createEmptyLine(products[0], false),
  ]);
  const [openProdLineKey, setOpenProdLineKey] = useState<string | null>(null);

  const [decision, setDecision] = useState<ReturnDecision>('Retour au stock');
  const [notes, setNotes] = useState<string>('');

  // Close dropdowns on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (partyComboRef.current && !partyComboRef.current.contains(e.target as Node)) {
        setPartyDropdownOpen(false);
      }
      const target = e.target as HTMLElement | null;
      if (target && !target.closest('[data-ret-prod-combo="true"]')) {
        setOpenProdLineKey(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const partyOptions = useMemo(() => {
    if (returnType === 'Client') {
      return clients.map((c) => ({
        id: c.id,
        name: c.name,
        ice: c.ice || '',
        phone: c.phone || '',
        city: c.city || '',
        address: c.address || '',
      }));
    }
    return suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      ice: (s as Supplier & { ice?: string }).ice || '',
      phone: s.phone || '',
      city: s.city || '',
      address: (s as Supplier & { address?: string }).address || s.city || '',
    }));
  }, [returnType, clients, suppliers]);

  const selectedParty = partyOptions.find((p) => p.id === partyId);

  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    if (!q || (selectedParty && partySearch === selectedParty.name)) {
      return partyOptions.slice(0, 40);
    }
    return partyOptions
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.ice.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [partyOptions, partySearch, selectedParty]);

  const matchingSourceDocs = useMemo(() => {
    const partyNameLower = (selectedParty?.name || partySearch).trim().toLowerCase();
    return documents
      .filter((d) => {
        if (d.type !== 'Facture' && d.type !== 'Bon Livraison' && d.type !== 'Bon Commande') {
          return false;
        }
        if (returnType === 'Fournisseur') {
          return d.partyType === 'Fournisseur' && (!partyNameLower || d.partyName.trim().toLowerCase() === partyNameLower);
        }
        return d.partyType === 'Client' && (!partyNameLower || d.partyName.trim().toLowerCase() === partyNameLower);
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [documents, returnType, selectedParty, partySearch]);

  const handleReturnTypeChange = (nextType: 'Client' | 'Fournisseur') => {
    setReturnType(nextType);
    setSourceDocNumber('');
    const list = nextType === 'Client' ? clients : suppliers;
    const first = list[0];
    setPartyId(first?.id || '');
    setPartySearch(first?.name || '');
    setPartyIce(
      first ? ((first as { ice?: string }).ice || '') : ''
    );
    setPartyPhone(first?.phone || '');
    setPartyCity(first?.city || '');
    setPartyAddress(
      first ? ((first as { address?: string }).address || first.city || '') : ''
    );
    setDecision(nextType === 'Fournisseur' ? 'Retour au fournisseur' : 'Retour au stock');
  };

  const handleSelectParty = (p: {
    id: string;
    name: string;
    ice: string;
    phone: string;
    city: string;
    address: string;
  }) => {
    setPartyId(p.id);
    setPartySearch(p.name);
    setPartyIce(p.ice);
    setPartyPhone(p.phone);
    setPartyCity(p.city);
    setPartyAddress(p.address);
    setSourceDocNumber('');
    setPartyDropdownOpen(false);
  };

  const handleDateChange = (nextDate: string) => {
    const prevYear = getDocYearFromDate(returnDate);
    setReturnDate(nextDate);
    const nextYear = getDocYearFromDate(nextDate);
    if (nextYear !== prevYear) {
      setReturnNumber(computeNextReturnNumber(returns, nextDate));
    }
  };

  const updateLine = (key: string, patch: Partial<DraftReturnLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleSelectProduct = (lineKey: string, prod: Product) => {
    const vs = getSelectableVariants(prod, returnType === 'Fournisseur');
    const firstVar = vs[0];
    updateLine(lineKey, {
      productId: prod.id,
      productSearch: prod.name,
      variantId: firstVar?.id || '',
      unitPrice: firstVar ? firstVar.price : Math.max(0, parseNumericValue(prod.salePrice)),
    });
    setOpenProdLineKey(null);
  };

  const handleVariantChange = (lineKey: string, prod: Product | undefined, variantId: string) => {
    if (!prod) {
      updateLine(lineKey, { variantId });
      return;
    }
    const vs = getSelectableVariants(prod, returnType === 'Fournisseur');
    const chosen = vs.find((v) => v.id === variantId);
    updateLine(lineKey, {
      variantId,
      unitPrice: chosen ? chosen.price : Math.max(0, parseNumericValue(prod.salePrice)),
    });
  };

  const resolvedLines = lines.map((line) => {
    const prod = products.find((p) => p.id === line.productId);
    const variants = prod ? getSelectableVariants(prod, returnType === 'Fournisseur') : [];
    const variant = variants.find((v) => v.id === line.variantId) || variants[0];
    const sizeLabel = variant?.size || prod?.size || '';
    const unitLabel = prod ? resolveUnitLabel(prod, sizeLabel) : '—';
    const qtyVal = Math.max(1, parseNumericValue(line.qty) || 1);
    const unitPriceVal = Math.max(0, parseNumericValue(line.unitPrice));
    const lineTotal = Math.round(qtyVal * unitPriceVal * 100) / 100;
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
    };
  });

  const totalAmount =
    Math.round(resolvedLines.reduce((sum, r) => sum + r.lineTotal, 0) * 100) / 100;

  const fmtNum = (val: number) =>
    val.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const buildReturnPayload = (): { record: ReturnRecord; items: ReturnItemLine[] } | null => {
    const partyName = (selectedParty?.name || partySearch).trim();
    if (!partyName) {
      onNotify(
        returnType === 'Client'
          ? 'Veuillez sélectionner un client'
          : 'Veuillez sélectionner un fournisseur',
        'error'
      );
      return null;
    }
    if (!reason.trim()) {
      setReasonError('Veuillez choisir un motif de retour');
      onNotify('Veuillez choisir un motif de retour', 'error');
      return null;
    }
    setReasonError(null);

    const items: ReturnItemLine[] = resolvedLines
      .filter((r) => r.prod)
      .map((r) => ({
        productId: r.prod!.id,
        productName: r.prod!.name,
        variantSize: r.sizeLabel || r.prod!.size,
        unit: r.unitLabel,
        qty: r.qtyVal,
        unitPrice: r.unitPriceVal,
        lineTotal: r.lineTotal,
        condition: r.line.condition,
      }));

    if (items.length === 0) {
      onNotify('Veuillez ajouter au moins un produit retourné', 'error');
      return null;
    }

    const useDate = returnDate || todayDate();
    const yr = getDocYearFromDate(useDate);
    const formattedNumber = normalizeDocNumberInput(
      'Bon Retour',
      returnNumber.trim() || computeNextReturnNumber(returns, useDate),
      yr
    );

    const hasDamaged = items.some((it) => it.condition !== 'Bon état');
    const firstItem = items[0];
    const totalQty = items.reduce((s, it) => s + it.qty, 0);
    const legacyRefundMethod: ReturnRecord['refundMethod'] =
      decision === 'Remboursement'
        ? 'Cash'
        : decision === 'Échange'
          ? 'Échange'
          : 'Déduit dette';

    const record: ReturnRecord = {
      id: `ret-${Date.now()}`,
      number: formattedNumber,
      date: useDate,
      returnType,
      clientId: selectedParty?.id || undefined,
      clientName: partyName,
      partyIce: partyIce.trim() || undefined,
      partyPhone: partyPhone.trim() || undefined,
      partyAddress: partyAddress.trim() || undefined,
      partyCity: partyCity.trim() || undefined,
      sourceDocNumber: sourceDocNumber.trim() || undefined,
      productId: firstItem.productId,
      productName:
        items.length === 1
          ? `${firstItem.productName}${firstItem.variantSize ? ` (${firstItem.variantSize})` : ''}`
          : `${firstItem.productName} (+${items.length - 1} autre${items.length - 1 > 1 ? 's' : ''})`,
      qty: totalQty,
      unitPrice: items.length === 1 ? firstItem.unitPrice : Math.round((totalAmount / Math.max(1, totalQty)) * 100) / 100,
      totalAmount,
      condition: hasDamaged ? 'Endommagé' : 'Bon état',
      reason: reason.trim(),
      refundMethod: legacyRefundMethod,
      decision,
      notes: notes.trim() || undefined,
      items,
      processedBy: processedByName || 'Owner',
    };

    return { record, items };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildReturnPayload();
    if (!built) return;
    onSave(built.record, built.items);
  };

  const handlePrintClick = () => {
    const built = buildReturnPayload();
    if (!built) return;
    onPrintAndClose(built.record);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full rounded-2xl bg-white dark:bg-[#163063] border border-[#E5EBF2] dark:border-white/15 shadow-[0_12px_40px_rgba(15,42,74,0.08)] overflow-visible"
    >
      {/* Header */}
      <div className="px-5 sm:px-8 pt-6 pb-5 border-b border-[#EEF2F6] dark:border-white/10 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-bold text-[#0F2A4A] dark:text-white tracking-tight flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-[#F97316]" />
              Nouveau Bon de Retour
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-orange-200 bg-orange-50 text-orange-700 text-xs font-bold tabular-nums">
              {returnNumber || 'BR'}
            </span>
          </div>
          <p className="text-sm text-[#64748B] dark:text-slate-300">
            Enregistrez un retour client ou fournisseur et imprimez le bon A4 officiel.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Fermer"
          className="w-10 h-10 rounded-xl border border-[#E2E8F0] dark:border-white/15 text-[#64748B] hover:text-[#0F2A4A] hover:bg-[#F8FAFC] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-5 sm:p-8 space-y-8">
        {/* SECTION 1 — INFOS DU RETOUR */}
        <section className="space-y-5">
          <div className="flex items-center gap-2.5 pb-2 border-b border-[#EEF2F6] dark:border-white/10">
            <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <h3 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
              1. Infos du retour
            </h3>
          </div>

          {/* Row 1: N° Retour | Date du retour | Type de retour */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <label className="block space-y-2">
              <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                N° Retour
              </span>
              <input
                type="text"
                value={returnNumber}
                onChange={(e) => setReturnNumber(e.target.value)}
                onBlur={() => {
                  if (returnNumber.trim()) {
                    setReturnNumber(
                      normalizeDocNumberInput('Bon Retour', returnNumber, getDocYearFromDate(returnDate))
                    );
                  }
                }}
                placeholder="BR 0000021 / 2026"
                className="mx-input w-full h-12 px-4 text-sm font-bold tabular-nums rounded-xl"
              />
            </label>

            <label className="block space-y-2">
              <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                Date du retour
              </span>
              <div className="relative">
                <Calendar className="pointer-events-none w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="mx-input w-full h-12 ps-10 pe-4 text-sm font-semibold tabular-nums rounded-xl"
                />
              </div>
            </label>

            <label className="block space-y-2">
              <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                Type de retour
              </span>
              <div className="relative">
                <select
                  value={returnType}
                  onChange={(e) =>
                    handleReturnTypeChange(e.target.value as 'Client' | 'Fournisseur')
                  }
                  className="mx-input w-full h-12 px-4 pe-9 text-sm font-semibold rounded-xl appearance-none cursor-pointer"
                >
                  <option value="Client">Retour Client</option>
                  <option value="Fournisseur">Retour Fournisseur</option>
                </select>
                <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </label>
          </div>

          {/* Row 2: Client/Fournisseur | Document d'origine | Motif du retour */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div ref={partyComboRef} className="space-y-2 relative">
              <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                {returnType === 'Client' ? 'Client' : 'Fournisseur'}
              </span>
              <div className="relative">
                <Search className="pointer-events-none w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={partySearch}
                  onFocus={() => setPartyDropdownOpen(true)}
                  onChange={(e) => {
                    setPartySearch(e.target.value);
                    setPartyDropdownOpen(true);
                  }}
                  placeholder={
                    returnType === 'Client'
                      ? 'Recherche : Garage Atlas Marrakech...'
                      : 'Recherche fournisseur...'
                  }
                  className="mx-input w-full h-12 ps-10 pe-9 text-sm font-semibold rounded-xl"
                />
                <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3 top-1/2 -translate-y-1/2" />
                {partyDropdownOpen && (
                  <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-[#163063] border border-[#D6E2F0] shadow-[0_14px_34px_rgba(15,42,74,0.16)] p-1.5">
                    {filteredParties.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-[#64748B] text-center">
                        Aucun résultat trouvé
                      </div>
                    ) : (
                      filteredParties.map((p) => {
                        const active = p.id === partyId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSelectParty(p)}
                            className={`w-full text-start px-3 py-2.5 rounded-lg text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#FFF4E8] text-[#0F2A4A] font-bold'
                                : 'hover:bg-[#F8FAFD] text-[#0F2A4A] dark:text-white'
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{p.name}</span>
                              <span className="block text-xs text-[#64748B] truncate tabular-nums">
                                {[p.city, p.phone, p.ice ? `ICE: ${p.ice}` : '']
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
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
              {(partyIce || partyPhone) && (
                <div className="text-xs text-[#64748B] tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
                  {partyIce && (
                    <span>
                      ICE : <strong className="text-[#0F2A4A] dark:text-white">{partyIce}</strong>
                    </span>
                  )}
                  {partyPhone && (
                    <span>
                      Tél : <strong className="text-[#0F2A4A] dark:text-white">{partyPhone}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            <label className="block space-y-2">
              <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                Document d&apos;origine
              </span>
              <div className="relative">
                <select
                  value={sourceDocNumber}
                  onChange={(e) => setSourceDocNumber(e.target.value)}
                  className="mx-input w-full h-12 px-4 pe-9 text-sm font-semibold rounded-xl appearance-none cursor-pointer tabular-nums"
                >
                  <option value="">— Aucun document lié —</option>
                  {matchingSourceDocs.map((d) => {
                    const label = formatDocNumberDisplay(d.type, d.number, d.date);
                    return (
                      <option key={d.id} value={label}>
                        {label} · {formatMAD(d.total)} ({d.date})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </label>

            <label className="block space-y-2">
              <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
                Motif du retour <span className="text-red-600">*</span>
              </span>
              <div className="relative">
                <select
                  required
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setReasonError(null);
                  }}
                  className={`mx-input w-full h-12 px-4 pe-9 text-sm font-semibold rounded-xl appearance-none cursor-pointer ${
                    reasonError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                >
                  <option value="">Choisir un motif...</option>
                  {RETURN_REASONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none w-4 h-4 text-[#64748B] absolute end-3.5 top-1/2 -translate-y-1/2" />
              </div>
              {reasonError && (
                <span className="block text-xs font-bold text-red-600">{reasonError}</span>
              )}
            </label>
          </div>
        </section>

        {/* SECTION 2 — PRODUITS RETOURNÉS */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-[#EEF2F6] dark:border-white/10">
            <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0F2A4A] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </span>
            <h3 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
              2. Produits retournés ({lines.length})
            </h3>
          </div>

          <div className="overflow-visible rounded-2xl border border-[#E2EAF4] dark:border-white/15">
            {/* Desktop table header */}
            <div className="hidden lg:grid grid-cols-[minmax(0,2.1fr)_minmax(0,1.15fr)_72px_126px_112px_110px_138px_44px] gap-2.5 px-4 py-3 bg-[#F8FAFD] dark:bg-white/5 border-b border-[#E2EAF4] text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300 rounded-t-2xl">
              <div>Produit</div>
              <div>Variante / Taille</div>
              <div className="text-center">Unité</div>
              <div className="text-center">Qté retournée</div>
              <div className="text-end">Prix Unit.</div>
              <div className="text-end">Montant</div>
              <div>État du produit</div>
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
                    className="p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1.15fr)_72px_126px_112px_110px_138px_44px] gap-2.5 items-center"
                  >
                    {/* Produit searchable */}
                    <div className="relative" data-ret-prod-combo="true">
                      <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                        Produit
                      </span>
                      <div className="relative">
                        <Search className="pointer-events-none w-4 h-4 text-[#64748B] absolute start-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={row.line.productSearch}
                          onFocus={() => setOpenProdLineKey(row.line.key)}
                          onChange={(e) => {
                            updateLine(row.line.key, { productSearch: e.target.value });
                            setOpenProdLineKey(row.line.key);
                          }}
                          placeholder="Rechercher un produit..."
                          className="mx-input w-full h-12 ps-9 pe-3 text-sm font-semibold rounded-xl"
                        />
                      </div>
                      {openProdLineKey === row.line.key && (
                        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-[#163063] border border-[#D6E2F0] shadow-[0_14px_34px_rgba(15,42,74,0.18)] p-1.5">
                          {filteredProds.length === 0 ? (
                            <div className="px-3 py-3 text-xs text-[#64748B] text-center">
                              Aucun produit trouvé
                            </div>
                          ) : (
                            filteredProds.map((p) => {
                              const active = p.id === row.line.productId;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => handleSelectProduct(row.line.key, p)}
                                  className={`w-full text-start px-3 py-2.5 rounded-lg text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-[#FFF4E8] text-[#0F2A4A] font-bold'
                                      : 'hover:bg-[#F8FAFD] text-[#0F2A4A] dark:text-white'
                                  }`}
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate font-semibold">{p.name}</span>
                                    <span className="block text-xs text-[#64748B] truncate">
                                      {p.size} {p.salePrice > 0 ? `· ${formatMAD(p.salePrice)}` : ''}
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
                            <option value="">{row.prod ? row.prod.size : '—'}</option>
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
                      <div className="h-12 rounded-xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] flex items-center justify-center text-sm font-bold text-[#0F2A4A] dark:text-white uppercase">
                        {row.unitLabel}
                      </div>
                    </div>

                    {/* Qté stepper */}
                    <div>
                      <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                        Qté retournée
                      </span>
                      <div className="h-12 rounded-xl border border-[#D6E2F0] bg-white dark:bg-white/5 flex items-center overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            updateLine(row.line.key, { qty: Math.max(1, row.qtyVal - 1) })
                          }
                          aria-label="Diminuer la quantité"
                          className="w-9 h-full flex items-center justify-center text-[#0F2A4A] dark:text-white hover:bg-[#F2F6FC] cursor-pointer shrink-0"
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
                          onClick={() => updateLine(row.line.key, { qty: row.qtyVal + 1 })}
                          aria-label="Augmenter la quantité"
                          className="w-9 h-full flex items-center justify-center text-[#0F2A4A] dark:text-white hover:bg-[#F2F6FC] cursor-pointer shrink-0"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Prix Unit. */}
                    <div>
                      <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                        Prix Unit.
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.line.unitPrice}
                        onChange={(e) =>
                          updateLine(row.line.key, {
                            unitPrice: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="mx-input w-full h-12 px-3 text-end text-sm font-bold tabular-nums rounded-xl"
                      />
                    </div>

                    {/* Montant */}
                    <div>
                      <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                        Montant
                      </span>
                      <div className="h-12 px-3 rounded-xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2E8F0] flex items-center justify-end text-sm font-bold tabular-nums text-[#0F2A4A] dark:text-white whitespace-nowrap">
                        {fmtNum(row.lineTotal)}
                      </div>
                    </div>

                    {/* État du produit */}
                    <div>
                      <span className="lg:hidden block text-xs font-bold text-[#475569] mb-1">
                        État du produit
                      </span>
                      <div className="relative">
                        <select
                          value={row.line.condition}
                          onChange={(e) =>
                            updateLine(row.line.key, {
                              condition: e.target.value as ReturnItemCondition,
                            })
                          }
                          className="mx-input w-full h-12 px-3 pe-7 text-xs font-bold rounded-xl appearance-none cursor-pointer"
                        >
                          {ITEM_CONDITIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-[#64748B] absolute end-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    {/* Delete row */}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={lines.length <= 1}
                        onClick={() =>
                          setLines((prev) =>
                            prev.length > 1 ? prev.filter((l) => l.key !== row.line.key) : prev
                          )
                        }
                        aria-label="Supprimer la ligne"
                        className="w-10 h-11 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <button
              type="button"
              onClick={() => setLines((prev) => [...prev, createEmptyLine(products[0])])}
              className="h-12 px-5 rounded-xl bg-[#F97316] hover:brightness-105 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(249,115,22,0.28)] cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Ajouter un produit
            </button>

            <div className="rounded-2xl border border-[#0B3D91]/25 bg-[#F8FAFD] dark:bg-white/5 px-6 py-3.5 flex items-center justify-between sm:justify-end gap-6 tabular-nums">
              <span className="text-sm font-bold text-[#000000] dark:text-white uppercase tracking-wide">
                Total du retour
              </span>
              <span className="text-xl font-extrabold text-[#000000] dark:text-white">
                {fmtNum(totalAmount)} DH
              </span>
            </div>
          </div>
        </section>

        {/* SECTION 3 — DÉCISION + OBSERVATION */}
        <section className="space-y-5">
          <div className="flex items-center gap-2.5 pb-2 border-b border-[#EEF2F6] dark:border-white/10">
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <h3 className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
              3. Décision + Observation
            </h3>
          </div>

          <div className="space-y-2.5">
            <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
              Que faire avec ce retour ?
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {RETURN_DECISIONS.map((opt) => {
                const active = decision === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDecision(opt.value)}
                    className={`h-12 px-3 rounded-xl border text-xs sm:text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      active
                        ? opt.activeClass
                        : 'border-[#D6E2F0] bg-white text-[#475569] hover:bg-[#F8FAFD] hover:text-[#0F2A4A]'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white'
                          : 'border-[#94A3B8] bg-white'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-2">
            <span className="block text-[13px] font-bold text-[#0F2A4A] dark:text-white">
              Observation / Note
            </span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Produit retourné, emballage ouvert..."
              className="mx-input w-full px-4 py-3 text-sm rounded-xl resize-y"
            />
          </label>
        </section>

        {/* Bottom Buttons */}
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
              onClick={handlePrintClick}
              className="h-12 px-6 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFD] text-[#0F2A4A] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" /> Imprimer le bon de retour
            </button>
            <button
              type="submit"
              className="h-12 px-8 rounded-xl bg-[#F97316] hover:brightness-105 text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(249,115,22,0.35)] cursor-pointer transition-all"
            >
              <Check className="w-4 h-4 stroke-[2.5]" /> Enregistrer le retour
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};
