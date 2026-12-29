import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  Cylinder,
  Edit3,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Client, Product, StockLocation, Supplier } from '../types';
import { ProductImage, formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  findVariantBySize,
  getDefaultPiecesPerCarton,
  getVariantAvailableStock,
  isDrumSize,
  normSize,
  resolvePiecesPerCarton,
} from '../utils/variantStock';

export type EntryMode = 'piece' | 'carton' | 'barrel';

export interface StagedEntryLine {
  id: string;
  productId: string;
  productName: string;
  productImage: string;
  size: string;
  mode: EntryMode;
  /** Number of pieces (mode='piece'), cartons (mode='carton'), or barrels (mode='barrel') */
  count: number;
  piecesPerCarton: number;
  barrelLitres: number;
  /** Total stock units added (pieces for piece/carton, barrels for barrel) */
  totalUnits: number;
  purchasePrice: number;
}

export interface StockEntryCommitPayload {
  lines: StagedEntryLine[];
  supplierName: string;
  destination?: string;
  clientName?: string;
  location: StockLocation;
  invoiceRef: string;
  motif: string;
  date: string;
  note: string;
  allowInsufficientOverride?: boolean;
}

const PRIMARY_SIZES = ['1L', '4L', '5L', '20L', '200L'] as const;
const EXTRA_SIZES = ['1.8L', '208L', '500GM', '1KGS', '5KGS', '15KGS', '180KGS'] as const;
const LOCATION_OPTIONS: StockLocation[] = ['Dépôt', 'Magasin', 'Site 1', 'Site 2', 'Camion', 'Autre'];
const MOTIF_IN_OPTIONS = [
  'Achat',
  'Retour Client',
  'Inventaire',
  'Transfert',
  'Correction Stock',
  'Autre',
] as const;
const MOTIF_OUT_OPTIONS = [
  'Vente',
  'Casse',
  'Perte',
  'Retour Fournisseur',
  'Transfert',
  'Autre',
] as const;
const DESTINATION_OPTIONS = [
  'Vente Client',
  'Transfert Site',
  'Casse / Perte',
  'Retour Fournisseur',
  'Utilisation Interne',
  'Autre',
] as const;

const getBarrelCapacity = (size: string): number => {
  const s = normSize(size);
  if (s === '208L') return 208;
  if (s === '180KGS') return 180;
  return 200;
};

const getSmartEntryMode = (product: Product | null, size: string): EntryMode => {
  if (isDrumSize(size)) return 'barrel';
  const ppc = resolvePiecesPerCarton(product, size);
  if (ppc > 1) return 'carton';
  return 'piece';
};

export const formatStagedLineQty = (line: {
  size: string;
  mode: EntryMode;
  count: number;
  piecesPerCarton: number;
  barrelLitres: number;
  totalUnits: number;
}): string => {
  if (line.mode === 'barrel') {
    const cap = line.barrelLitres > 0 ? line.barrelLitres : getBarrelCapacity(line.size);
    const totalVol = line.totalUnits * cap;
    const volUnit = normSize(line.size).includes('KG') ? 'kg' : 'L';
    return `${line.totalUnits} baril${line.totalUnits > 1 ? 's' : ''} (${totalVol}${volUnit})`;
  }
  if (line.mode === 'carton') {
    const ppc = Math.max(1, line.piecesPerCarton);
    return `${line.count} carton${line.count > 1 ? 's' : ''} (${line.totalUnits} pièce${line.totalUnits > 1 ? 's' : ''} · ${ppc}/ctn)`;
  }
  return `${line.totalUnits} pièce${line.totalUnits > 1 ? 's' : ''}`;
};

export const formatStagedLineShort = (line: {
  size: string;
  mode: EntryMode;
  count: number;
  totalUnits: number;
}): string => {
  if (line.mode === 'barrel') {
    return `${line.totalUnits} baril${line.totalUnits > 1 ? 's' : ''}`;
  }
  if (line.mode === 'carton') {
    return `${line.count} carton${line.count > 1 ? 's' : ''} (${line.totalUnits} pièces)`;
  }
  return `${line.totalUnits} pièce${line.totalUnits > 1 ? 's' : ''}`;
};

const getProductTotalStock = (p: Product): number => {
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    return p.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
  }
  return Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
};

const getOrderedSizesForProduct = (p: Product | null): string[] => {
  const raw: string[] = [];
  if (p) {
    if (Array.isArray(p.variants)) {
      p.variants.forEach((v) => {
        if (v.size?.trim()) raw.push(v.size.trim());
      });
    }
    if (p.size?.trim()) raw.push(p.size.trim());
  }
  PRIMARY_SIZES.forEach((s) => raw.push(s));
  EXTRA_SIZES.forEach((s) => raw.push(s));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of raw) {
    const key = normSize(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
};

interface StockEntryWizardProps {
  direction?: 'IN' | 'OUT';
  products: Product[];
  suppliers: Supplier[];
  clients?: Client[];
  isOwner: boolean;
  defaultDate: string;
  externalSelection?: { productId: string; size?: string; nonce: number } | null;
  onOpenNewSupplier?: () => void;
  onCommitAll: (payload: StockEntryCommitPayload) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  /** Latest created supplier name so wizard selects it automatically */
  latestSupplierName?: string;
}

export const StockEntryWizard: React.FC<StockEntryWizardProps> = ({
  direction = 'IN',
  products,
  suppliers,
  clients = [],
  isOwner,
  defaultDate,
  externalSelection,
  onOpenNewSupplier,
  onCommitAll,
  showToast,
  latestSupplierName,
}) => {
  const isOut = direction === 'OUT';
  const motifOptions = isOut ? MOTIF_OUT_OPTIONS : MOTIF_IN_OPTIONS;

  const step1Ref = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  // ---- Shared Bon Info ----
  const [supplierName, setSupplierName] = useState<string>(suppliers[0]?.name || '');
  const [destination, setDestination] = useState<string>('Vente Client');
  const [clientName, setClientName] = useState<string>(clients[0]?.name || '');
  const [location, setLocation] = useState<StockLocation>('Dépôt');
  const [invoiceRef, setInvoiceRef] = useState<string>('');
  const [motif, setMotif] = useState<string>(isOut ? 'Vente' : 'Achat');
  const [date, setDate] = useState<string>(defaultDate);
  const [note, setNote] = useState<string>('');
  const [bonErrors, setBonErrors] = useState<Record<string, string>>({});

  // ---- Builder State (Étapes 1, 2, 3) ----
  const [productId, setProductId] = useState<string>('');
  const [productSearch, setProductSearch] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [selectedSize, setSelectedSize] = useState<string>('1L');
  const [mode, setMode] = useState<EntryMode>(isOut ? 'piece' : 'carton');
  const [pieceQty, setPieceQty] = useState<number>(isOut ? 1 : 12);
  const [cartonCount, setCartonCount] = useState<number>(1);
  const [piecesPerCarton, setPiecesPerCarton] = useState<number>(12);
  const [barrelCount, setBarrelCount] = useState<number>(1);
  const [barrelLitres, setBarrelLitres] = useState<number>(200);
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [builderError, setBuilderError] = useState<string>('');
  const [showMoreSizes, setShowMoreSizes] = useState<boolean>(false);

  // ---- Staged List & Verification Modal (Étapes 4, 5, 6) ----
  const [stagedLines, setStagedLines] = useState<StagedEntryLine[]>([]);
  const [verifyOpen, setVerifyOpen] = useState<boolean>(false);
  const [specialOverrideConfirmed, setSpecialOverrideConfirmed] = useState<boolean>(false);

  // Auto-select newly added supplier
  useEffect(() => {
    if (latestSupplierName) {
      setSupplierName(latestSupplierName);
      setBonErrors((prev) => ({ ...prev, supplier: '' }));
    }
  }, [latestSupplierName]);

  // Close product dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Pre-fill builder when user clicks a product or variant chip in Inventaire
  useEffect(() => {
    if (!externalSelection) return;
    const p = products.find((item) => item.id === externalSelection.productId);
    if (!p) return;
    const sz = externalSelection.size || p.size || '5L';
    applyProductAndSize(p, sz);
    if (!supplierName && suppliers[0]) {
      setSupplierName(suppliers[0].name);
    }
    window.setTimeout(() => {
      step1Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSelection?.nonce]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) || null,
    [products, productId]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q) ||
        (Array.isArray(p.variants) &&
          p.variants.some((v) => v.size.toLowerCase().includes(q) || v.barcode?.toLowerCase().includes(q)))
    );
  }, [products, productSearch]);

  const allSizes = useMemo(
    () => getOrderedSizesForProduct(selectedProduct),
    [selectedProduct]
  );

  const visibleSizes = useMemo(() => {
    if (showMoreSizes) return allSizes;
    const existingSet = new Set<string>(PRIMARY_SIZES.map(normSize));
    if (selectedProduct) {
      if (selectedProduct.size) existingSet.add(normSize(selectedProduct.size));
      (selectedProduct.variants || []).forEach((v) => existingSet.add(normSize(v.size)));
    }
    if (selectedSize) existingSet.add(normSize(selectedSize));
    return allSizes.filter((s) => existingSet.has(normSize(s)));
  }, [allSizes, showMoreSizes, selectedProduct, selectedSize]);

  const applySizeDefaults = (p: Product | null, sz: string) => {
    setSelectedSize(sz);
    const smartMode = getSmartEntryMode(p, sz);
    setMode(isOut && !isDrumSize(sz) ? 'piece' : smartMode);
    const ppc = resolvePiecesPerCarton(p, sz);
    setPiecesPerCarton(ppc);
    setBarrelLitres(getBarrelCapacity(sz));
    const v = p ? findVariantBySize(p, sz) : undefined;
    if (isOut) {
      setPurchasePrice(v?.price !== undefined && v.price > 0 ? v.price : p?.salePrice || 0);
      setPieceQty(1);
    } else {
      setPurchasePrice(
        v?.purchasePrice !== undefined ? v.purchasePrice : p?.purchasePrice || 0
      );
    }
    setBuilderError('');
  };

  const applyProductAndSize = (p: Product, sz?: string) => {
    setProductId(p.id);
    setProductSearch('');
    setDropdownOpen(false);
    setEditingLineId(null);
    applySizeDefaults(p, sz || p.size || '5L');
  };

  const resetBuilderToStep1 = (scroll = true) => {
    setProductId('');
    setProductSearch('');
    setDropdownOpen(false);
    setSelectedSize('1L');
    setMode(isOut ? 'piece' : 'carton');
    setPieceQty(1);
    setCartonCount(1);
    setPiecesPerCarton(12);
    setBarrelCount(1);
    setBarrelLitres(200);
    setPurchasePrice(0);
    setEditingLineId(null);
    setBuilderError('');
    if (scroll) {
      window.setTimeout(() => {
        step1Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  // Current builder live calculation
  const computedBuilderUnits = useMemo(() => {
    if (mode === 'piece') return Math.max(0, Math.floor(Number(pieceQty) || 0));
    if (mode === 'carton') {
      return (
        Math.max(0, Math.floor(Number(cartonCount) || 0)) *
        Math.max(1, Math.floor(Number(piecesPerCarton) || 1))
      );
    }
    return Math.max(0, Math.floor(Number(barrelCount) || 0));
  }, [mode, pieceQty, cartonCount, piecesPerCarton, barrelCount]);

  // Already staged qty for this same (product, size), excluding the line currently being edited
  const alreadyStagedForCurrent = useMemo(() => {
    if (!selectedProduct) return 0;
    return stagedLines
      .filter(
        (l) =>
          l.id !== editingLineId &&
          l.productId === selectedProduct.id &&
          normSize(l.size) === normSize(selectedSize)
      )
      .reduce((sum, l) => sum + l.totalUnits, 0);
  }, [stagedLines, selectedProduct, selectedSize, editingLineId]);

  const currentBaseStock = selectedProduct
    ? getVariantAvailableStock(selectedProduct, selectedSize)
    : 0;
  const stockBeforeBuilder = isOut
    ? currentBaseStock - alreadyStagedForCurrent
    : currentBaseStock + alreadyStagedForCurrent;
  const stockAfterBuilder = isOut
    ? stockBeforeBuilder - computedBuilderUnits
    : stockBeforeBuilder + computedBuilderUnits;
  const totalRequestedForCurrent = alreadyStagedForCurrent + computedBuilderUnits;
  const isBuilderInsufficient =
    isOut && selectedProduct !== null && totalRequestedForCurrent > currentBaseStock;

  // Add or update line in temporary staged list (Étape 4)
  const handleAddOrUpdateLine = () => {
    if (!selectedProduct) {
      setBuilderError('Étape 1 : choisissez un produit.');
      return;
    }
    if (!selectedSize.trim()) {
      setBuilderError('Étape 2 : choisissez une taille.');
      return;
    }
    if (mode === 'piece' && (!pieceQty || pieceQty <= 0)) {
      setBuilderError('Entrez un nombre de pièces supérieur à 0.');
      return;
    }
    if (mode === 'carton' && (!cartonCount || cartonCount <= 0 || !piecesPerCarton || piecesPerCarton <= 0)) {
      setBuilderError('Entrez le nombre de cartons et pièces par carton (> 0).');
      return;
    }
    if (mode === 'barrel' && (!barrelCount || barrelCount <= 0)) {
      setBuilderError('Entrez un nombre de barils supérieur à 0.');
      return;
    }

    const totalUnits = computedBuilderUnits;
    const lineObj: StagedEntryLine = {
      id: editingLineId || `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      productImage: selectedProduct.image,
      size: selectedSize,
      mode,
      count: mode === 'piece' ? Math.floor(pieceQty) : mode === 'carton' ? Math.floor(cartonCount) : Math.floor(barrelCount),
      piecesPerCarton:
        mode === 'carton'
          ? Math.max(1, Math.floor(piecesPerCarton))
          : mode === 'barrel'
            ? 1
            : getDefaultPiecesPerCarton(selectedSize),
      barrelLitres: mode === 'barrel' ? Math.max(1, Math.floor(barrelLitres) || getBarrelCapacity(selectedSize)) : 0,
      totalUnits,
      purchasePrice: Math.max(0, Number(purchasePrice) || 0),
    };

    if (editingLineId) {
      setStagedLines((prev) => prev.map((l) => (l.id === editingLineId ? lineObj : l)));
      showToast(`Ligne modifiée : ${lineObj.productName} — ${lineObj.size}`, 'info');
    } else {
      setStagedLines((prev) => [...prev, lineObj]);
      showToast(
        isOut
          ? `Ajouté au bon de sortie : ${lineObj.productName} — ${lineObj.size} (−${totalUnits})`
          : `Ajouté au bon : ${lineObj.productName} — ${lineObj.size} (+${totalUnits})`,
        isOut && totalRequestedForCurrent > currentBaseStock ? 'error' : 'success'
      );
    }

    setEditingLineId(null);
    setBuilderError('');
    setBonErrors((prev) => ({ ...prev, lines: '' }));
  };

  const handleEditStagedLine = (line: StagedEntryLine) => {
    setProductId(line.productId);
    setProductSearch('');
    setDropdownOpen(false);
    setSelectedSize(line.size);
    setMode(line.mode);
    if (line.mode === 'piece') setPieceQty(line.count);
    if (line.mode === 'carton') {
      setCartonCount(line.count);
      setPiecesPerCarton(line.piecesPerCarton);
    }
    if (line.mode === 'barrel') {
      setBarrelCount(line.count);
      setBarrelLitres(line.barrelLitres || getBarrelCapacity(line.size));
    }
    setPurchasePrice(line.purchasePrice);
    setEditingLineId(line.id);
    setBuilderError('');
    window.setTimeout(() => {
      step1Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleRemoveStagedLine = (id: string) => {
    setStagedLines((prev) => prev.filter((l) => l.id !== id));
    if (editingLineId === id) {
      setEditingLineId(null);
    }
  };

  // Cumulative summary rows for Étape 5 & Verification Modal
  const summaryRows = useMemo(() => {
    const runningDelta: Record<string, number> = {};
    return stagedLines.map((line) => {
      const prod = products.find((p) => p.id === line.productId);
      const baseStock = prod ? getVariantAvailableStock(prod, line.size) : 0;
      const key = `${line.productId}::${normSize(line.size)}`;
      const prevDelta = runningDelta[key] || 0;
      const stockBefore = isOut ? baseStock - prevDelta : baseStock + prevDelta;
      const stockAfter = isOut ? stockBefore - line.totalUnits : stockBefore + line.totalUnits;
      const cumulativeRequested = prevDelta + line.totalUnits;
      runningDelta[key] = cumulativeRequested;
      const lineTotal = line.totalUnits * line.purchasePrice;
      const isInsufficient = isOut && cumulativeRequested > baseStock;
      return { line, baseStock, cumulativeRequested, stockBefore, stockAfter, lineTotal, isInsufficient };
    });
  }, [stagedLines, products, isOut]);

  const insufficientAlerts = useMemo(() => {
    if (!isOut) return [] as Array<{ key: string; message: string }>;
    const totals = new Map<string, { size: string; name: string; available: number; requested: number }>();
    stagedLines.forEach((line) => {
      const prod = products.find((p) => p.id === line.productId);
      const avail = prod ? getVariantAvailableStock(prod, line.size) : 0;
      const key = `${line.productId}::${normSize(line.size)}`;
      const prev = totals.get(key);
      if (prev) {
        prev.requested += line.totalUnits;
      } else {
        totals.set(key, {
          size: line.size,
          name: line.productName,
          available: avail,
          requested: line.totalUnits,
        });
      }
    });
    const alerts: Array<{ key: string; message: string }> = [];
    totals.forEach((entry, key) => {
      if (entry.requested > entry.available) {
        alerts.push({
          key,
          message: `Stock insuffisant pour ${entry.size} (${entry.name}) : disponible ${entry.available}, demandé ${entry.requested}`,
        });
      }
    });
    return alerts;
  }, [isOut, stagedLines, products]);

  const hasInsufficientStock = insufficientAlerts.length > 0;

  const totalUnitsAll = useMemo(
    () => stagedLines.reduce((sum, l) => sum + l.totalUnits, 0),
    [stagedLines]
  );
  const totalCostAll = useMemo(
    () => summaryRows.reduce((sum, r) => sum + r.lineTotal, 0),
    [summaryRows]
  );

  // Open Étape 6 Verification modal
  const handleOpenVerify = () => {
    const nextErr: Record<string, string> = {};
    if (stagedLines.length === 0) {
      nextErr.lines = isOut
        ? 'Ajoutez au moins une ligne au bon de sortie avant d\'enregistrer.'
        : 'Ajoutez au moins une ligne au bon avant d\'enregistrer.';
    }
    if (!isOut && !supplierName.trim()) {
      nextErr.supplier = 'Veuillez sélectionner un fournisseur.';
    }
    if (isOut && !destination.trim()) {
      nextErr.destination = 'Veuillez sélectionner une destination.';
    }
    setBonErrors(nextErr);
    if (Object.keys(nextErr).length > 0) {
      showToast(nextErr.lines || nextErr.supplier || nextErr.destination || 'Vérifiez le bon', 'error');
      return;
    }
    setSpecialOverrideConfirmed(false);
    setVerifyOpen(true);
  };

  const handleFinalConfirm = () => {
    if (isOut && hasInsufficientStock && !specialOverrideConfirmed) {
      showToast('Activez la confirmation spéciale ou corrigez les quantités.', 'error');
      return;
    }
    onCommitAll({
      lines: stagedLines,
      supplierName: supplierName.trim(),
      destination: isOut ? destination : undefined,
      clientName: isOut && destination === 'Vente Client' ? clientName : undefined,
      location,
      invoiceRef: invoiceRef.trim(),
      motif,
      date,
      note: note.trim(),
      allowInsufficientOverride: isOut && hasInsufficientStock && specialOverrideConfirmed,
    });
    setVerifyOpen(false);
    setSpecialOverrideConfirmed(false);
    setStagedLines([]);
    setInvoiceRef('');
    setNote('');
    setBonErrors({});
    resetBuilderToStep1(false);
  };

  const isBarrel = mode === 'barrel';
  const isCarton = mode === 'carton';
  const volUnit = normSize(selectedSize).includes('KG') ? 'kg' : 'L';

  return (
    <div className="space-y-4">
      {/* ========== BLOC BON (commun à toutes les lignes) ========== */}
      <div
        className={`rounded-[16px] border p-4 space-y-3 ${
          isOut
            ? 'border-[#0F2A4A]/20 dark:border-white/15 bg-[#F2F5FA] dark:bg-[#0F2349]/80'
            : 'border-[#E2E8F0] dark:border-white/10 bg-[#F8FAFC] dark:bg-[#0F2349]/70'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wide text-[#0F2A4A] dark:text-white">
            {isOut
              ? 'Informations du Bon de Sortie (communes)'
              : 'Informations du Bon (communes)'}
          </div>
          {!isOut && onOpenNewSupplier && (
            <button
              type="button"
              onClick={onOpenNewSupplier}
              className="text-[11px] font-bold text-[#FF7A00] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Nouveau Fournisseur
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {!isOut ? (
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
                Fournisseur <span className="text-red-500">*</span>
              </label>
              <select
                value={supplierName}
                onChange={(e) => {
                  setSupplierName(e.target.value);
                  setBonErrors((prev) => ({ ...prev, supplier: '' }));
                }}
                className={`mx-input w-full px-3 py-2 text-xs font-semibold rounded-[10px] ${
                  bonErrors.supplier ? 'border-red-400 ring-2 ring-red-100' : ''
                }`}
              >
                <option value="">— Choisir un fournisseur —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name} ({s.city})
                  </option>
                ))}
              </select>
              {bonErrors.supplier && (
                <p className="text-[11px] font-semibold text-red-600">{bonErrors.supplier}</p>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
                Destination <span className="text-red-500">*</span>
              </label>
              <select
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  setBonErrors((prev) => ({ ...prev, destination: '' }));
                }}
                className="mx-input w-full px-3 py-2 text-xs font-semibold rounded-[10px]"
              >
                {DESTINATION_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
              {isOut ? 'N° Bon de Sortie' : 'N° Bon / Facture'}
            </label>
            <input
              type="text"
              value={invoiceRef}
              onChange={(e) => setInvoiceRef(e.target.value)}
              placeholder={isOut ? 'Ex: BS 0000014 / 2026' : 'Ex: BL 0000014 / 2026'}
              className="mx-input w-full px-3 py-2 text-xs font-semibold rounded-[10px]"
            />
          </div>

          {isOut && destination === 'Vente Client' && (
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
                Client
              </label>
              <select
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs font-semibold rounded-[10px]"
              >
                <option value="">— Sélectionner un client —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
              Lieu / Emplacement <span className="text-red-500">*</span>
            </label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value as StockLocation)}
              className="mx-input w-full px-3 py-2 text-xs font-semibold rounded-[10px]"
            >
              {LOCATION_OPTIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
                {isOut ? 'Motif Sortie' : 'Motif'}
              </label>
              <select
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                className="mx-input w-full px-2 py-2 text-xs font-semibold rounded-[10px]"
              >
                {motifOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[#0F2A4A] dark:text-white">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mx-input w-full px-2 py-2 text-xs font-semibold rounded-[10px]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ========== ÉTAPE 1 — CHOISIR PRODUIT ========== */}
      <div
        ref={step1Ref}
        className={`rounded-[16px] border p-4 space-y-2.5 bg-white dark:bg-[#163063] ${
          editingLineId
            ? 'border-[#FF7A00] ring-2 ring-[#FF7A00]/20'
            : 'border-[#E2E8F0] dark:border-white/10'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-xs font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
              Choisir Produit
            </h3>
          </div>
          {editingLineId && (
            <button
              type="button"
              onClick={() => resetBuilderToStep1(false)}
              className="text-[11px] font-bold text-[#FF7A00] hover:underline cursor-pointer"
            >
              Annuler modif.
            </button>
          )}
        </div>

        <div ref={dropdownRef} className="relative">
          <div
            onClick={() => setDropdownOpen(true)}
            className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] border bg-[#F8FAFC] dark:bg-[#0F2349] cursor-text transition-colors ${
              dropdownOpen
                ? 'border-[#0F2A4A] ring-2 ring-[#0F2A4A]/10'
                : 'border-[#D5DCE6] dark:border-white/20'
            }`}
          >
            {selectedProduct && !dropdownOpen ? (
              <ProductImage
                src={selectedProduct.image}
                alt={selectedProduct.name}
                className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shrink-0 border border-[#E2E8F0]"
              />
            ) : (
              <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            )}
            <input
              type="text"
              value={
                dropdownOpen
                  ? productSearch
                  : selectedProduct
                    ? `${selectedProduct.name} (${selectedProduct.sku})`
                    : ''
              }
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setProductSearch(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Rechercher produit (ex: MOTORXIA 10W-40)..."
              className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#0F2A4A] dark:text-white placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none"
            />
            {selectedProduct ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setProductId('');
                  setProductSearch('');
                  setBuilderError('');
                }}
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[#E2E8F0]/70 text-[#0F2A4A] hover:bg-red-100 hover:text-red-600 cursor-pointer shrink-0"
                aria-label="Effacer le produit"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
            )}
          </div>

          {dropdownOpen && (
            <div className="absolute z-30 left-0 right-0 mt-1.5 max-h-64 overflow-y-auto bg-white dark:bg-[#0F2349] rounded-[14px] border border-[#D5DCE6] dark:border-white/20 shadow-[0_14px_34px_-10px_rgba(15,42,74,0.22)] divide-y divide-[#F2F4F7] dark:divide-white/10">
              {filteredProducts.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                  Aucun produit trouvé
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const total = getProductTotalStock(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyProductAndSize(p)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-start hover:bg-[#F2F4F7] dark:hover:bg-white/10 cursor-pointer ${
                        p.id === productId ? 'bg-[#FF7A00]/[0.08]' : ''
                      }`}
                    >
                      <ProductImage
                        src={p.image}
                        alt={p.name}
                        className="w-9 h-9 rounded-lg object-contain bg-[#F2F4F7] p-0.5 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[#0F2A4A] dark:text-white truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          {p.sku} · {p.size}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold tabular-nums shrink-0 ${
                          total === 0 ? 'text-red-600' : total < 10 ? 'text-[#FF7A00]' : 'text-emerald-600'
                        }`}
                      >
                        {total} u.
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* ========== ÉTAPE 2 — CHOISIR TAILLE ========== */}
      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 space-y-3 bg-white dark:bg-[#163063]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-xs font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
              Choisir Taille / Variante
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowMoreSizes((v) => !v)}
            className="text-[11px] font-bold text-[#1A3A7A] dark:text-sky-300 hover:underline cursor-pointer"
          >
            {showMoreSizes ? 'Moins de tailles' : '+ Autres tailles'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {visibleSizes.map((sz) => {
            const isActive = normSize(selectedSize) === normSize(sz);
            const vStock = selectedProduct ? getVariantAvailableStock(selectedProduct, sz) : null;
            return (
              <button
                key={sz}
                type="button"
                onClick={() => applySizeDefaults(selectedProduct, sz)}
                className={`px-3.5 py-2 rounded-[12px] border text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  isActive
                    ? isOut
                      ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white shadow-[0_6px_14px_rgba(15,42,74,0.28)]'
                      : 'bg-[#FF7A00] border-[#FF7A00] text-white shadow-[0_6px_14px_rgba(255,122,0,0.28)]'
                    : 'bg-[#F8FAFC] dark:bg-[#0F2349] border-[#D5DCE6] dark:border-white/20 text-[#0F2A4A] dark:text-white hover:border-[#FF7A00]'
                }`}
              >
                <span>{sz}</span>
                {vStock !== null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      isActive
                        ? 'bg-white/25 text-white'
                        : vStock === 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-[#0F2A4A]/10 text-[#0F2A4A] dark:bg-white/15 dark:text-slate-200'
                    }`}
                  >
                    {vStock}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isOut && selectedProduct && (
          <div
            className={`rounded-[10px] px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 border ${
              currentBaseStock === 0
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-[#F2F6FC] border-[#CBD5E1] text-[#0F2A4A] dark:bg-[#0F2349] dark:border-white/15 dark:text-white'
            }`}
          >
            <span>
              Stock disponible ({selectedSize}) :{' '}
              <strong className="tabular-nums">
                {currentBaseStock} {isDrumSize(selectedSize) ? `baril${currentBaseStock > 1 ? 's' : ''}` : `pièce${currentBaseStock > 1 ? 's' : ''}`}
              </strong>
            </span>
            {alreadyStagedForCurrent > 0 && (
              <span className="text-[11px] font-semibold text-[#FF7A00] tabular-nums">
                Déjà dans le bon : {alreadyStagedForCurrent}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ========== ÉTAPE 3 — CHOISIR MODE D'ENTRÉE (3 CHOIX) ========== */}
      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 space-y-3.5 bg-white dark:bg-[#163063]">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-xs font-bold flex items-center justify-center shrink-0">
            3
          </span>
          <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
            {isOut ? `Mode de sortie (${selectedSize})` : `Mode d'entrée (${selectedSize})`}
          </h3>
        </div>

        {/* 3 Clear Mode Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              {
                key: 'piece' as EntryMode,
                label: 'Par Pièce / Bidon',
                sub: 'Ex: 24 pièces',
                Icon: Package,
              },
              {
                key: 'carton' as EntryMode,
                label: 'Par Carton',
                sub: 'Ex: 2 × 12 = 24',
                Icon: Box,
              },
              {
                key: 'barrel' as EntryMode,
                label: 'Par Baril / Fût (برميل)',
                sub: 'Ex: 2 barils 200L',
                Icon: Cylinder,
              },
            ] as const
          ).map(({ key, label, sub, Icon }) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setBuilderError('');
                  if (key === 'barrel' && barrelLitres <= 0) {
                    setBarrelLitres(getBarrelCapacity(selectedSize));
                  }
                  if (key === 'carton' && piecesPerCarton <= 0) {
                    setPiecesPerCarton(resolvePiecesPerCarton(selectedProduct, selectedSize));
                  }
                }}
                className={`flex sm:flex-col items-center sm:items-start gap-2.5 sm:gap-1 p-3 rounded-[12px] border text-start transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white shadow-[0_6px_16px_rgba(15,42,74,0.22)]'
                    : 'bg-[#F8FAFC] dark:bg-[#0F2349] border-[#D5DCE6] dark:border-white/20 text-[#0F2A4A] dark:text-white hover:border-[#FF7A00]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF7A00]' : 'text-[#0F2A4A] dark:text-slate-200'}`} />
                  <span className="text-xs font-bold leading-snug">{label}</span>
                </div>
                <span className={`text-[10px] ms-auto sm:ms-0 ${active ? 'text-slate-200' : 'text-[#64748B]'}`}>
                  {sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* Inputs for selected mode */}
        {mode === 'piece' && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
              Nombre de pièces / bidons ({selectedSize})
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPieceQty((v) => Math.max(1, (v || 1) - 1))}
                className="w-11 h-11 rounded-[10px] bg-[#F2F4F7] dark:bg-[#0F2349] border border-[#D5DCE6] text-[#0F2A4A] dark:text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Diminuer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={1}
                value={pieceQty === 0 ? '' : pieceQty}
                onChange={(e) => setPieceQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className="flex-1 h-11 rounded-[10px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-[#0F2349] text-center text-xl font-bold text-[#0F2A4A] dark:text-white tabular-nums"
              />
              <button
                type="button"
                onClick={() => setPieceQty((v) => (v || 0) + 1)}
                className="w-11 h-11 rounded-[10px] bg-[#F2F4F7] dark:bg-[#0F2349] border border-[#D5DCE6] text-[#0F2A4A] dark:text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Augmenter"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {isCarton && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Nombre de Cartons
              </label>
              <input
                type="number"
                min={1}
                value={cartonCount === 0 ? '' : cartonCount}
                onChange={(e) => setCartonCount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className="mx-input w-full h-11 px-3 text-lg font-bold rounded-[10px] text-center tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Pièces par Carton
              </label>
              <input
                type="number"
                min={1}
                value={piecesPerCarton === 0 ? '' : piecesPerCarton}
                onChange={(e) => setPiecesPerCarton(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                className="mx-input w-full h-11 px-3 text-lg font-bold rounded-[10px] text-center tabular-nums"
              />
            </div>
          </div>
        )}

        {isBarrel && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Nombre de Barils (برميل)
              </label>
              <input
                type="number"
                min={1}
                value={barrelCount === 0 ? '' : barrelCount}
                onChange={(e) => setBarrelCount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className="mx-input w-full h-11 px-3 text-lg font-bold rounded-[10px] text-center tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Contenance ({volUnit}/baril)
              </label>
              <input
                type="number"
                min={1}
                value={barrelLitres === 0 ? '' : barrelLitres}
                onChange={(e) => setBarrelLitres(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                className="mx-input w-full h-11 px-3 text-lg font-bold rounded-[10px] text-center tabular-nums"
              />
            </div>
          </div>
        )}

        {isOwner && (
          <div className="space-y-1 pt-1">
            <label className="block text-[11px] font-bold text-[#64748B]">
              {isOut
                ? `Prix Vente Unitaire (${isBarrel ? 'MAD/baril' : 'MAD/pièce'}) — optionnel`
                : `Prix Achat Unitaire (${isBarrel ? 'MAD/baril' : 'MAD/pièce'}) — optionnel`}
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={purchasePrice === 0 ? '' : purchasePrice}
              onChange={(e) => setPurchasePrice(Math.max(0, Number(e.target.value) || 0))}
              placeholder="0.00"
              className="mx-input w-full px-3 py-2 text-sm font-semibold rounded-[10px] tabular-nums"
            />
          </div>
        )}

        {/* Live Calculation Banner */}
        <div
          className={`rounded-[12px] border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            isBuilderInsufficient
              ? 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-400/40'
              : isOut
                ? 'bg-[#FFF4EC] dark:bg-orange-500/15 border-orange-200 dark:border-orange-400/30'
                : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30'
          }`}
        >
          <span
            className={`font-bold tabular-nums ${
              isBuilderInsufficient
                ? 'text-red-700 dark:text-red-200'
                : isOut
                  ? 'text-[#C2410C] dark:text-orange-200'
                  : 'text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {isOut ? '− ' : '+ '}
            {isBarrel
              ? `${barrelCount} baril${barrelCount > 1 ? 's' : ''} de ${barrelLitres}${volUnit} = ${barrelCount * barrelLitres}${volUnit}`
              : isCarton
                ? `${cartonCount} carton${cartonCount > 1 ? 's' : ''} × ${piecesPerCarton} = ${computedBuilderUnits} pièces`
                : `${computedBuilderUnits} pièce${computedBuilderUnits > 1 ? 's' : ''} de ${selectedSize}`}
          </span>
          {selectedProduct && (
            <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">
              Stock {selectedSize}: {stockBeforeBuilder} →{' '}
              <strong
                className={
                  isBuilderInsufficient
                    ? 'text-red-600'
                    : isOut
                      ? 'text-[#0F2A4A] dark:text-white'
                      : 'text-emerald-700 dark:text-emerald-300'
                }
              >
                {stockAfterBuilder}
              </strong>
            </span>
          )}
        </div>

        {isBuilderInsufficient && selectedProduct && (
          <div className="rounded-[12px] bg-red-50 border border-red-300 px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Stock insuffisant pour {selectedSize} : disponible {currentBaseStock}, demandé {totalRequestedForCurrent}.
            </span>
          </div>
        )}

        {builderError && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-red-600">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{builderError}</span>
          </div>
        )}
      </div>

      {/* ========== ÉTAPE 4 — AJOUTER LIGNE + ZID PRODUIT JEDID ========== */}
      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 space-y-2.5 bg-white dark:bg-[#163063]">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-xs font-bold flex items-center justify-center shrink-0">
            4
          </span>
          <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
            Ajouter au Bon (liste temporaire)
          </h3>
        </div>

        <button
          type="button"
          onClick={handleAddOrUpdateLine}
          className={`w-full py-3.5 px-4 rounded-[12px] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            isOut
              ? 'bg-[#0F2A4A] hover:bg-[#163B66] shadow-[0_8px_20px_rgba(15,42,74,0.28)]'
              : 'bg-[#FF7A00] hover:bg-[#E86E00] shadow-[0_8px_20px_rgba(255,122,0,0.28)]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {editingLineId ? 'Mettre à jour la ligne' : 'Enregistrer ligne (ajouter au bon)'}
        </button>

        <button
          type="button"
          onClick={() => resetBuilderToStep1(true)}
          className="w-full py-3.5 px-4 rounded-[12px] border-2 border-dashed border-[#0F2A4A] dark:border-sky-300 text-[#0F2A4A] dark:text-white hover:bg-[#0F2A4A]/[0.05] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5 shrink-0 text-[#FF7A00]" />
          Zid Produit Jedid / Ajouter un produit
        </button>
      </div>

      {/* ========== ÉTAPE 5 — TABLEAU RÉCAPITULATIF AVANT ENREGISTREMENT ========== */}
      <div
        ref={summaryRef}
        className="rounded-[16px] border border-[#0F2A4A]/20 dark:border-white/15 p-4 space-y-3 bg-[#F8FAFD] dark:bg-[#0F2349]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#FF7A00] text-white text-xs font-bold flex items-center justify-center shrink-0">
              5
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white leading-tight">
                Tableau Récapitulatif ({stagedLines.length})
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Rien n&apos;est encore enregistré dans le stock.
              </p>
            </div>
          </div>
          {invoiceRef.trim() && (
            <span className="px-2.5 py-1 rounded-full bg-[#0F2A4A]/10 text-[#0F2A4A] dark:bg-white/15 dark:text-white text-[11px] font-bold">
              Bon #{invoiceRef.trim()}
            </span>
          )}
        </div>

        {bonErrors.lines && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-red-600">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{bonErrors.lines}</span>
          </div>
        )}

        {insufficientAlerts.length > 0 && (
          <div className="rounded-[12px] bg-red-50 border border-red-300 p-3 space-y-1 text-xs font-bold text-red-700">
            {insufficientAlerts.map((a) => (
              <div key={a.key} className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{a.message}</span>
              </div>
            ))}
          </div>
        )}

        {summaryRows.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[#CBD5E1] py-7 px-4 text-center text-xs text-[#64748B]">
            Aucune ligne ajoutée pour l&apos;instant. Remplissez les étapes 1 à 4 puis cliquez sur &quot;Enregistrer ligne&quot;.
          </div>
        ) : (
          <div className="space-y-2">
            {summaryRows.map(({ line, stockBefore, stockAfter, lineTotal, isInsufficient }) => (
              <div
                key={line.id}
                className={`rounded-[12px] bg-white dark:bg-[#163063] border p-3 flex items-start gap-2.5 ${
                  isInsufficient
                    ? 'border-red-300 ring-1 ring-red-100'
                    : 'border-[#E2E8F0] dark:border-white/10'
                }`}
              >
                <ProductImage
                  src={line.productImage}
                  alt={line.productName}
                  className="w-9 h-9 rounded-lg object-contain bg-[#F2F4F7] p-0.5 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-[#0F2A4A] dark:text-white break-words">
                    {line.productName} — <span className="text-[#FF7A00]">{line.size}</span>
                  </div>
                  <div
                    className={`text-xs font-semibold tabular-nums ${
                      isInsufficient
                        ? 'text-red-600'
                        : isOut
                          ? 'text-red-600 dark:text-red-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {isOut ? '−' : '+'}
                    {formatStagedLineShort(line)}
                  </div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    Stock avant: <strong>{stockBefore}</strong> → Après:{' '}
                    <strong className={isInsufficient ? 'text-red-600' : 'text-[#0F2A4A] dark:text-white'}>
                      {stockAfter}
                    </strong>
                    {isOwner && line.purchasePrice > 0 && (
                      <span className="ms-2 text-[#FF7A00] font-semibold">· {formatMAD(lineTotal)}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditStagedLine(line)}
                    title="Modifier cette ligne"
                    aria-label={`Modifier ${line.productName} ${line.size}`}
                    className="w-8 h-8 rounded-full bg-[#F2F4F7] hover:bg-[#E2E8F0] text-[#0F2A4A] flex items-center justify-center cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveStagedLine(line.id)}
                    title="Supprimer cette ligne"
                    aria-label={`Supprimer ${line.productName} ${line.size}`}
                    className="w-8 h-8 rounded-full bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            ))}

            {/* Totals bar */}
            <div className="rounded-[12px] bg-[#0F2A4A] text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold">
                {stagedLines.length} ligne{stagedLines.length > 1 ? 's' : ''} · {location}
                {isOut ? ` · ${motif}` : ''}
              </span>
              <div className="flex items-center gap-3 tabular-nums font-bold">
                <span>
                  {isOut ? '−' : '+'}
                  {totalUnitsAll} unités
                </span>
                {isOwner && totalCostAll > 0 && (
                  <span className="text-[#FF7A00]">{formatMAD(totalCostAll)}</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Note */}
        <div className="space-y-1 pt-1">
          <label className="block text-[11px] font-bold text-[#64748B]">
            Note (optionnel)
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Remarque sur la livraison..."
            className="mx-input w-full px-3 py-2 text-xs rounded-[10px] resize-none"
          />
        </div>

        {/* ========== ÉTAPE 6 — BOUTON VÉRIFIER ET ENREGISTRER ========== */}
        <button
          type="button"
          onClick={handleOpenVerify}
          className={`w-full py-4 px-4 rounded-[12px] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            isOut
              ? 'bg-[#0F2A4A] hover:bg-[#163B66] shadow-[0_8px_22px_rgba(15,42,74,0.28)]'
              : 'bg-[#0F2A4A] hover:bg-[#163B66] shadow-[0_8px_22px_rgba(15,42,74,0.28)]'
          }`}
        >
          <CheckCircle2 className={`w-5 h-5 shrink-0 ${isOut ? 'text-red-400' : 'text-[#FF7A00]'}`} />
          {isOut ? 'Vérifier et Enregistrer la Sortie' : 'Vérifier et Enregistrer dans le Stock'}
          {stagedLines.length > 0 ? ` (${stagedLines.length})` : ''}
        </button>
      </div>

      {/* ========== MODAL: VÉRIFICATION FINALE (ÉTAPE 6) ========== */}
      {verifyOpen && (
        <ModalPortal
          onClose={() => setVerifyOpen(false)}
          ariaLabel={isOut ? 'Vérifier et Enregistrer la Sortie' : 'Vérifier et Enregistrer dans le Stock'}
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E2E8F0] dark:border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-[#0F2A4A] dark:text-white leading-snug">
                  {isOut ? 'Vérifier la Sortie avant d\'enregistrer' : 'Vérifier avant d\'enregistrer'}
                </h3>
                <p className="text-xs text-[#64748B] truncate">
                  {isOut
                    ? `${destination}${destination === 'Vente Client' && clientName ? ` (${clientName})` : ''} · ${motif} · ${location}`
                    : `${supplierName} · ${location}`}
                  {invoiceRef.trim() ? ` · Bon #${invoiceRef.trim()}` : ''} · {date}
                </p>
              </div>
              <ModalCloseButton onClick={() => setVerifyOpen(false)} label="Fermer" />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
              {insufficientAlerts.length > 0 && (
                <div className="rounded-[14px] bg-red-50 border border-red-300 p-4 space-y-2.5 text-xs text-red-800">
                  <div className="font-bold flex items-center gap-2 text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Stock insuffisant détecté sur ce bon de sortie
                  </div>
                  <ul className="space-y-1 ps-5 list-disc font-semibold">
                    {insufficientAlerts.map((a) => (
                      <li key={a.key}>{a.message}</li>
                    ))}
                  </ul>
                  <label className="flex items-start gap-2.5 pt-2 border-t border-red-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={specialOverrideConfirmed}
                      onChange={(e) => setSpecialOverrideConfirmed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-red-600 cursor-pointer shrink-0"
                    />
                    <span className="font-bold text-red-900">
                      Confirmation spéciale : autoriser cette sortie malgré le stock insuffisant.
                    </span>
                  </label>
                </div>
              )}

              {/* Mobile cards */}
              <div className="sm:hidden space-y-2">
                {summaryRows.map(({ line, stockBefore, stockAfter, isInsufficient }) => (
                  <div
                    key={line.id}
                    className={`rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] border p-3 flex items-start justify-between gap-2 text-xs ${
                      isInsufficient ? 'border-red-300' : 'border-[#E2E8F0] dark:border-white/10'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-[#0F2A4A] dark:text-white">
                        {line.productName} — <span className="text-[#FF7A00]">{line.size}</span>
                      </div>
                      <div
                        className={`font-semibold ${
                          isOut ? 'text-red-600 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {isOut ? '−' : '+'}
                        {formatStagedLineQty(line)}
                      </div>
                      <div className="text-[11px] text-[#64748B] tabular-nums">
                        Stock avant: {stockBefore} → Après:{' '}
                        <strong className={isInsufficient ? 'text-red-600' : ''}>{stockAfter}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveStagedLine(line.id)}
                      className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Supprimer la ligne"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F2F4F7] dark:bg-[#0F2349] text-[#64748B] border-b border-[#E2E8F0]">
                      <th className="py-2.5 px-3 text-start font-bold rounded-s-lg">Produit</th>
                      <th className="py-2.5 px-2 text-start font-bold">Taille</th>
                      <th className="py-2.5 px-2 text-start font-bold">Quantité / Mode</th>
                      <th className="py-2.5 px-2 text-center font-bold">Stock avant → après</th>
                      {isOwner && <th className="py-2.5 px-2 text-end font-bold">Total</th>}
                      <th className="py-2.5 px-2 text-end font-bold rounded-e-lg">X</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5] dark:divide-white/10">
                    {summaryRows.map(({ line, stockBefore, stockAfter, lineTotal, isInsufficient }) => (
                      <tr key={line.id} className={isInsufficient ? 'bg-red-50/60' : ''}>
                        <td className="py-2.5 px-3 font-bold text-[#0F2A4A] dark:text-white">
                          {line.productName}
                        </td>
                        <td className="py-2.5 px-2 font-bold text-[#FF7A00] whitespace-nowrap">
                          {line.size}
                        </td>
                        <td
                          className={`py-2.5 px-2 font-semibold ${
                            isOut ? 'text-red-600 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isOut ? '−' : '+'}
                          {formatStagedLineQty(line)}
                        </td>
                        <td className="py-2.5 px-2 text-center tabular-nums text-[#0F2A4A] dark:text-white whitespace-nowrap">
                          {stockBefore} →{' '}
                          <strong
                            className={
                              isInsufficient
                                ? 'text-red-600'
                                : isOut
                                  ? 'text-[#0F2A4A] dark:text-white'
                                  : 'text-emerald-700 dark:text-emerald-300'
                            }
                          >
                            {stockAfter}
                          </strong>
                        </td>
                        {isOwner && (
                          <td className="py-2.5 px-2 text-end tabular-nums font-semibold whitespace-nowrap text-[#0F2A4A] dark:text-white">
                            {line.purchasePrice > 0 ? formatMAD(lineTotal) : '—'}
                          </td>
                        )}
                        <td className="py-2.5 px-2 text-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveStagedLine(line.id)}
                            className="w-7 h-7 rounded-full bg-red-50 hover:bg-red-100 text-red-600 inline-flex items-center justify-center cursor-pointer"
                            aria-label="Supprimer la ligne"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-[12px] bg-[#F2F4F7] dark:bg-[#0F2349] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0F2A4A] dark:text-white">
                  {isOut
                    ? `Total à sortir : −${totalUnitsAll} unités (${stagedLines.length} ligne${stagedLines.length > 1 ? 's' : ''})`
                    : `Total à ajouter : +${totalUnitsAll} unités (${stagedLines.length} ligne${stagedLines.length > 1 ? 's' : ''})`}
                </span>
                {isOwner && totalCostAll > 0 && (
                  <span className="font-bold text-[#FF7A00] tabular-nums">
                    {formatMAD(totalCostAll)}
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-t border-[#E2E8F0] dark:border-white/10 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setVerifyOpen(false)}
                className="px-4 py-2.5 rounded-[12px] border border-[#D5DCE6] text-xs font-bold text-[#0F2A4A] dark:text-white hover:bg-[#F2F4F7] cursor-pointer"
              >
                Modifier / Retour
              </button>
              <button
                type="button"
                disabled={
                  stagedLines.length === 0 || (isOut && hasInsufficientStock && !specialOverrideConfirmed)
                }
                onClick={handleFinalConfirm}
                className={`px-5 py-2.5 rounded-[12px] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                  isOut
                    ? 'bg-[#0F2A4A] hover:bg-[#163B66] shadow-[0_6px_16px_rgba(15,42,74,0.3)]'
                    : 'bg-[#FF7A00] hover:bg-[#E86E00] shadow-[0_6px_16px_rgba(255,122,0,0.3)]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {isOut ? 'Enregistrer la Sortie' : 'Enregistrer dans le Stock'}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
