import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  MapPin,
  Minus,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { Product, StockLocation, StockMovement, Supplier } from '../types';
import { ProductImage, formatMAD, nowTimestamp, todayDate } from '../components/Brand';

const FORMAT_OPTIONS = ['1L', '4L', '5L', '20L', '208L', 'Kg', 'Carton', 'Unité'] as const;
const LOCATION_OPTIONS: StockLocation[] = ['Dépôt', 'Magasin', 'Site 1', 'Site 2', 'Camion', 'Autre'];
const DESTINATION_OPTIONS = [
  'Vente Client',
  'Transfert Site',
  'Casse / Perte',
  'Retour Fournisseur',
  'Utilisation Interne',
  'Autre',
] as const;
const MOTIF_OPTIONS = [
  'Achat',
  'Retour Client',
  'Inventaire',
  'Vente',
  'Casse',
  'Transfert',
  'Correction Stock',
  'Autre',
] as const;

const PAGE_SIZE = 8;

const mapProductSizeToFormat = (size: string): string => {
  if (FORMAT_OPTIONS.includes(size as (typeof FORMAT_OPTIONS)[number])) return size;
  const upper = size.toUpperCase();
  if (upper === '200L' || upper === '208L') return '208L';
  if (upper.includes('KG') || upper.includes('GM')) return 'Kg';
  if (upper.includes('CARTON')) return 'Carton';
  if (upper === '1.8L') return '1L';
  return 'Unité';
};

const extractSizeFromMovement = (m: StockMovement): string => {
  if (m.size) return m.size;
  const match = m.productName.match(/\(([^)]+)\)\s*$/);
  return match ? match[1] : '—';
};

const stripSizeFromName = (name: string): string => name.replace(/\s*\([^)]+\)\s*$/, '').trim();

const getProductTotalStock = (p: Product): number => p.stockShop + p.stockWarehouse;

export const StockPage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    isOwner,
    showToast,
    triggerBackup,
    exportReportExcel,
    addSecurityLog,
  } = useApp();

  const lowThreshold = Math.max(1, state.settings.stockLowThreshold || 10);
  const formRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // ---- Form State ----
  const [moveType, setMoveType] = useState<'IN' | 'OUT'>('IN');
  const [productId, setProductId] = useState<string>('');
  const [productSearch, setProductSearch] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [sizeFormat, setSizeFormat] = useState<string>('4L');
  const [qty, setQty] = useState<number>(1);
  const [location, setLocation] = useState<StockLocation>('Dépôt');
  const [supplierName, setSupplierName] = useState<string>('');
  const [purchasePrice, setPurchasePrice] = useState<number>(0);
  const [invoiceRef, setInvoiceRef] = useState<string>('');
  const [destination, setDestination] = useState<string>('Vente Client');
  const [clientName, setClientName] = useState<string>('');
  const [motif, setMotif] = useState<string>('Achat');
  const [date, setDate] = useState<string>(todayDate());
  const [note, setNote] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // ---- Quick Add Supplier Modal ----
  const [addSupplierOpen, setAddSupplierOpen] = useState<boolean>(false);
  const [newSupName, setNewSupName] = useState<string>('');
  const [newSupPhone, setNewSupPhone] = useState<string>('');
  const [newSupCity, setNewSupCity] = useState<string>('Marrakech');

  // ---- Confirm Modals ----
  const [confirmLargeOutOpen, setConfirmLargeOutOpen] = useState<boolean>(false);
  const [cancelTarget, setCancelTarget] = useState<StockMovement | null>(null);
  const [viewMovement, setViewMovement] = useState<StockMovement | null>(null);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState<boolean>(false);

  // ---- Inventaire Filters ----
  const [invSearch, setInvSearch] = useState<string>('');
  const [invFilter, setInvFilter] = useState<'ALL' | 'LOW' | 'OUT' | 'LOCATION'>('ALL');
  const [invLocation, setInvLocation] = useState<'Dépôt' | 'Magasin'>('Dépôt');

  // ---- Historique Filters & Pagination ----
  const [histDate, setHistDate] = useState<string>('');
  const [histType, setHistType] = useState<'ALL' | 'IN' | 'OUT' | 'DAMAGED' | 'RETURN'>('ALL');
  const [histProduct, setHistProduct] = useState<string>('ALL');
  const [histPage, setHistPage] = useState<number>(1);

  // Close product dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reset pagination when history filters change
  useEffect(() => {
    setHistPage(1);
  }, [histDate, histType, histProduct]);

  const selectedProduct = useMemo(
    () => state.products.find((p) => p.id === productId) || null,
    [state.products, productId]
  );

  // ---- Top Stats ----
  const stats = useMemo(() => {
    const totalProducts = state.products.length;
    const totalUnits = state.products.reduce((acc, p) => acc + getProductTotalStock(p), 0);
    const totalValue = state.products.reduce(
      (acc, p) => acc + getProductTotalStock(p) * p.purchasePrice,
      0
    );
    const lowStockCount = state.products.filter((p) => {
      const total = getProductTotalStock(p);
      return total === 0 || total < lowThreshold;
    }).length;
    return { totalProducts, totalUnits, totalValue, lowStockCount };
  }, [state.products, lowThreshold]);

  // ---- Product Search Dropdown Options ----
  const filteredDropdownProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return state.products;
    return state.products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q)
    );
  }, [state.products, productSearch]);

  // ---- Inventaire Filtered List ----
  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return state.products.filter((p) => {
      const total = getProductTotalStock(p);
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (invFilter === 'LOW') return total > 0 && total < lowThreshold;
      if (invFilter === 'OUT') return total === 0;
      if (invFilter === 'LOCATION') {
        return invLocation === 'Magasin' ? p.stockShop > 0 : p.stockWarehouse > 0;
      }
      return true;
    });
  }, [state.products, invSearch, invFilter, invLocation, lowThreshold]);

  // ---- Historique Filtered List ----
  const filteredMovements = useMemo(() => {
    return state.stockMovements.filter((m) => {
      if (histType !== 'ALL' && m.type !== histType) return false;
      if (histDate && !m.timestamp.startsWith(histDate)) return false;
      if (histProduct !== 'ALL' && m.productId !== histProduct) return false;
      return true;
    });
  }, [state.stockMovements, histType, histDate, histProduct]);

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / PAGE_SIZE));
  const currentPage = Math.min(histPage, totalPages);
  const paginatedMovements = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredMovements.slice(start, start + PAGE_SIZE);
  }, [filteredMovements, currentPage]);

  // ---- Live Stock Preview ----
  const currentStock = selectedProduct ? getProductTotalStock(selectedProduct) : 0;
  const stockAfter = selectedProduct
    ? moveType === 'IN'
      ? currentStock + (Number.isFinite(qty) && qty > 0 ? qty : 0)
      : currentStock - (Number.isFinite(qty) && qty > 0 ? qty : 0)
    : 0;
  const isInsufficientStock = moveType === 'OUT' && selectedProduct !== null && qty > currentStock;
  const effectiveUnitPrice =
    moveType === 'IN' ? (Number.isFinite(purchasePrice) ? purchasePrice : 0) : selectedProduct?.salePrice || 0;
  const computedTotal = Math.max(0, qty) * effectiveUnitPrice;

  // ---- Handlers ----
  const selectProduct = (p: Product, forceType?: 'IN' | 'OUT', scrollToForm = false) => {
    setProductId(p.id);
    setProductSearch('');
    setDropdownOpen(false);
    setSizeFormat(mapProductSizeToFormat(p.size));
    setPurchasePrice(p.purchasePrice);
    if (forceType) {
      setMoveType(forceType);
      setMotif(forceType === 'IN' ? 'Achat' : 'Vente');
      if (forceType === 'OUT' && !clientName && state.clients[0]) {
        setClientName(state.clients[0].name);
      }
      if (forceType === 'IN' && !supplierName && state.suppliers[0]) {
        setSupplierName(state.suppliers[0].name);
      }
    }
    setErrors((prev) => ({ ...prev, product: '', qty: '' }));
    if (scrollToForm && window.innerWidth < 1024) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const switchMoveType = (nextType: 'IN' | 'OUT') => {
    setMoveType(nextType);
    setMotif(nextType === 'IN' ? 'Achat' : 'Vente');
    setErrors({});
    if (nextType === 'OUT' && destination === 'Vente Client' && !clientName && state.clients[0]) {
      setClientName(state.clients[0].name);
    }
  };

  const resetForm = () => {
    setProductId('');
    setProductSearch('');
    setSizeFormat('4L');
    setQty(1);
    setLocation('Dépôt');
    setSupplierName('');
    setPurchasePrice(0);
    setInvoiceRef('');
    setDestination('Vente Client');
    setClientName('');
    setMotif(moveType === 'IN' ? 'Achat' : 'Vente');
    setDate(todayDate());
    setNote('');
    setErrors({});
  };

  const validateForm = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!productId || !selectedProduct) {
      nextErrors.product = 'Veuillez sélectionner un produit.';
    }
    if (!sizeFormat) {
      nextErrors.size = 'Veuillez sélectionner une taille / format.';
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      nextErrors.qty = 'La quantité doit être supérieure à 0.';
    } else if (moveType === 'OUT' && selectedProduct && qty > currentStock) {
      nextErrors.qty = `Stock insuffisant ! Disponible: ${currentStock}`;
    }
    if (!location) {
      nextErrors.location = 'Veuillez sélectionner un lieu.';
    }
    if (moveType === 'IN' && !supplierName.trim()) {
      nextErrors.supplier = 'Veuillez sélectionner un fournisseur.';
    }
    if (!motif) {
      nextErrors.motif = 'Veuillez sélectionner un motif.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const commitMovement = () => {
    if (!selectedProduct) return;
    const cleanQty = Math.floor(qty);
    const timePart = nowTimestamp().slice(11, 19);
    const timestamp = `${date || todayDate()} ${timePart}`;

    let shopDelta = 0;
    let warehouseDelta = 0;

    if (moveType === 'IN') {
      if (location === 'Magasin') {
        shopDelta = cleanQty;
      } else {
        warehouseDelta = cleanQty;
      }
    } else {
      if (location === 'Magasin') {
        const takeShop = Math.min(selectedProduct.stockShop, cleanQty);
        const overflow = cleanQty - takeShop;
        shopDelta = -takeShop;
        warehouseDelta = -Math.min(selectedProduct.stockWarehouse, overflow);
      } else {
        const takeWh = Math.min(selectedProduct.stockWarehouse, cleanQty);
        const overflow = cleanQty - takeWh;
        warehouseDelta = -takeWh;
        shopDelta = -Math.min(selectedProduct.stockShop, overflow);
      }
    }

    const partyLabel =
      moveType === 'IN'
        ? supplierName.trim()
        : destination === 'Vente Client' && clientName
          ? `${destination} — ${clientName}`
          : destination;

    const unitPrice = moveType === 'IN' ? (isOwner ? effectiveUnitPrice : selectedProduct.purchasePrice) : selectedProduct.salePrice;

    const movement: StockMovement = {
      id: `sm-${Date.now()}`,
      type: moveType,
      productId: selectedProduct.id,
      productName: `${selectedProduct.name} (${sizeFormat})`,
      size: sizeFormat,
      qty: cleanQty,
      unitPrice,
      totalPrice: unitPrice * cleanQty,
      who: currentUser?.name || 'Utilisateur',
      party: partyLabel,
      location,
      timestamp,
      note: note.trim() || (invoiceRef.trim() ? `Bon #${invoiceRef.trim()}` : ''),
      motif,
      invoiceRef: moveType === 'IN' ? invoiceRef.trim() || undefined : undefined,
      destinationType: moveType === 'OUT' ? destination : undefined,
      appliedShopDelta: shopDelta,
      appliedWarehouseDelta: warehouseDelta,
    };

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== selectedProduct.id) return p;
        return {
          ...p,
          purchasePrice:
            moveType === 'IN' && isOwner && effectiveUnitPrice > 0
              ? effectiveUnitPrice
              : p.purchasePrice,
          stockShop: Math.max(0, p.stockShop + shopDelta),
          stockWarehouse: Math.max(0, p.stockWarehouse + warehouseDelta),
        };
      }),
      stockMovements: [movement, ...prev.stockMovements],
    }));

    addSecurityLog(
      moveType === 'IN' ? 'Entrée Stock' : 'Sortie Stock',
      `${cleanQty}× ${selectedProduct.name} (${sizeFormat}) — ${location} — ${partyLabel}`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast('Mouvement enregistré', 'success');
    setConfirmLargeOutOpen(false);
    resetForm();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    if (moveType === 'OUT' && qty > 50) {
      setConfirmLargeOutOpen(true);
      return;
    }
    commitMovement();
  };

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim()) {
      showToast('Veuillez saisir le nom du fournisseur', 'error');
      return;
    }
    const newSupplier: Supplier = {
      id: `sup-${Date.now()}`,
      name: newSupName.trim(),
      phone: newSupPhone.trim() || '—',
      city: newSupCity.trim() || 'Marrakech',
      products: [],
      amountWeOwe: 0,
      lastOrderDate: todayDate(),
      rating: 4,
    };
    setState((prev) => ({
      ...prev,
      suppliers: [newSupplier, ...prev.suppliers],
    }));
    setSupplierName(newSupplier.name);
    setErrors((prev) => ({ ...prev, supplier: '' }));
    setNewSupName('');
    setNewSupPhone('');
    setNewSupCity('Marrakech');
    setAddSupplierOpen(false);
    showToast('Fournisseur ajouté', 'success');
  };

  const handleConfirmCancelMovement = () => {
    if (!cancelTarget || cancelTarget.cancelled) {
      setCancelTarget(null);
      return;
    }

    const m = cancelTarget;
    let revertShop = 0;
    let revertWh = 0;

    if (typeof m.appliedShopDelta === 'number' || typeof m.appliedWarehouseDelta === 'number') {
      revertShop = -(m.appliedShopDelta || 0);
      revertWh = -(m.appliedWarehouseDelta || 0);
    } else {
      const sign = m.type === 'IN' || m.type === 'RETURN' ? -1 : 1;
      if (m.location === 'Magasin') {
        revertShop = sign * m.qty;
      } else {
        revertWh = sign * m.qty;
      }
    }

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== m.productId) return p;
        return {
          ...p,
          stockShop: Math.max(0, p.stockShop + revertShop),
          stockWarehouse: Math.max(0, p.stockWarehouse + revertWh),
        };
      }),
      stockMovements: prev.stockMovements.map((item) =>
        item.id === m.id ? { ...item, cancelled: true } : item
      ),
    }));

    addSecurityLog('Annulation Mouvement Stock', `${m.type} ${m.qty}× ${m.productName} (${m.location})`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast('Mouvement annulé et stock mis à jour', 'success');
    setCancelTarget(null);
  };

  const handleExportExcel = () => {
    const rows = filteredMovements.map((m) => ({
      Date: m.timestamp,
      Produit: stripSizeFromName(m.productName),
      Taille: extractSizeFromMovement(m),
      Type: m.cancelled ? `${m.type} (Annulé)` : m.type,
      Quantite: m.type === 'IN' || m.type === 'RETURN' ? m.qty : -m.qty,
      Lieu: m.location,
      Fournisseur_Destination: m.party,
      Par: m.who,
      Motif: m.motif || '—',
      Prix_Unitaire_MAD: m.unitPrice,
      Total_MAD: m.totalPrice,
      Note: m.note || '—',
    }));
    exportReportExcel(rows, 'Mouvements_Stock');
  };

  const getTypeBadgeClass = (type: StockMovement['type'], cancelled?: boolean) => {
    if (cancelled) return 'bg-slate-100 text-slate-500 border-slate-200 line-through';
    switch (type) {
      case 'IN':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'OUT':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'RETURN':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'DAMAGED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  const getStockColorClass = (total: number) => {
    if (total === 0) return 'text-red-600';
    if (total < lowThreshold) return 'text-[#FF7A00]';
    return 'text-emerald-600';
  };

  return (
    <div className="space-y-6">
      {/* ---------------- TOP HEADER ---------------- */}
      <div className="space-y-4 no-print">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            Stock &amp; Mouvements
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-300 mt-0.5">
            Gestion des entrées et sorties de stock.
          </p>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isOwner ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3 sm:gap-4`}>
          <div className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_6px_22px_-10px_rgba(15,42,74,0.12)] p-4 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-300">
                Produits Total
              </div>
              <div className="text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums mt-1">
                {stats.totalProducts}
              </div>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-[#0F2A4A]/[0.07] dark:bg-white/10 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-[#0F2A4A] dark:text-white" />
            </div>
          </div>

          <div className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_6px_22px_-10px_rgba(15,42,74,0.12)] p-4 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-300">
                Stock Total (unités)
              </div>
              <div className="text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums mt-1">
                {stats.totalUnits.toLocaleString('fr-FR')}
              </div>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-[#FF7A00]/10 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#FF7A00]" />
            </div>
          </div>

          {isOwner && (
            <div className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_6px_22px_-10px_rgba(15,42,74,0.12)] p-4 flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-300">
                  Valeur Stock (MAD)
                </div>
                <div className="text-xl sm:text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums mt-1 break-words">
                  {formatMAD(stats.totalValue)}
                </div>
              </div>
              <div className="w-11 h-11 rounded-[12px] bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#163063] rounded-[16px] border border-red-100 dark:border-red-400/20 shadow-[0_6px_22px_-10px_rgba(220,38,38,0.14)] p-4 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="text-xs font-medium text-red-600 dark:text-red-300">
                Alertes Stock Faible
              </div>
              <div className="text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums mt-1">
                {stats.lowStockCount}
              </div>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-red-50 dark:bg-red-500/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- MAIN 2-COLUMN LAYOUT (40% / 60%) ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(340px,2fr)_minmax(0,3fr)] gap-4 sm:gap-6 items-start no-print min-w-0">
        {/* ========== LEFT: FORM ENTRÉE / SORTIE (40%) ========== */}
        <div
          ref={formRef}
          className="bg-white dark:bg-[#163063] rounded-[20px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_10px_30px_-12px_rgba(15,42,74,0.12)] p-4 sm:p-6 min-w-0"
        >
          {/* Toggle Entrée / Sortie */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[12px] mb-5">
            <button
              type="button"
              onClick={() => switchMoveType('IN')}
              className={`py-3 px-3 rounded-[10px] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                moveType === 'IN'
                  ? 'bg-[#FF7A00] text-white shadow-[0_6px_16px_rgba(255,122,0,0.32)]'
                  : 'text-[#0F2A4A] dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" /> Entrée IN
            </button>
            <button
              type="button"
              onClick={() => switchMoveType('OUT')}
              className={`py-3 px-3 rounded-[10px] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                moveType === 'OUT'
                  ? 'bg-[#0F2A4A] text-white shadow-[0_6px_16px_rgba(15,42,74,0.3)]'
                  : 'text-[#0F2A4A] dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" /> Sortie OUT
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 1. Produit * (Search Dropdown) */}
            <div ref={dropdownRef} className="space-y-1.5 relative">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Produit <span className="text-red-500">*</span>
              </label>
              <div
                onClick={() => setDropdownOpen(true)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] border bg-white dark:bg-[#0F2349] cursor-text transition-colors ${
                  errors.product
                    ? 'border-red-400 ring-2 ring-red-100'
                    : dropdownOpen
                      ? 'border-[#0F2A4A] ring-2 ring-[#0F2A4A]/10'
                      : 'border-[#D5DCE6] dark:border-white/20'
                }`}
              >
                {selectedProduct && !dropdownOpen ? (
                  <ProductImage
                    src={selectedProduct.image}
                    alt={selectedProduct.name}
                    className="w-8 h-8 rounded-lg object-contain bg-[#F2F4F7] p-0.5 shrink-0"
                  />
                ) : (
                  <Search className="w-4 h-4 text-[#64748B] shrink-0" />
                )}
                <input
                  type="text"
                  value={dropdownOpen ? productSearch : selectedProduct ? `${selectedProduct.name} (${selectedProduct.sku})` : ''}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setDropdownOpen(true);
                  }}
                  placeholder="Rechercher produit..."
                  className="flex-1 min-w-0 bg-transparent text-sm text-[#0F2A4A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none"
                />
                {selectedProduct ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setProductId('');
                      setProductSearch('');
                      setPurchasePrice(0);
                    }}
                    className="p-0.5 rounded-full text-[#64748B] hover:text-red-500 hover:bg-red-50 cursor-pointer"
                    aria-label="Effacer le produit"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
                )}
              </div>

              {dropdownOpen && (
                <div className="absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-white dark:bg-[#0F2349] rounded-[14px] border border-[#D5DCE6] dark:border-white/20 shadow-[0_14px_34px_-10px_rgba(15,42,74,0.22)] divide-y divide-[#F2F4F7] dark:divide-white/10">
                  {filteredDropdownProducts.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                      Aucun produit trouvé
                    </div>
                  ) : (
                    filteredDropdownProducts.map((p) => {
                      const total = getProductTotalStock(p);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectProduct(p)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-start hover:bg-[#F2F4F7] dark:hover:bg-white/10 transition-colors cursor-pointer ${
                            p.id === productId ? 'bg-[#FF7A00]/[0.07]' : ''
                          }`}
                        >
                          <ProductImage
                            src={p.image}
                            alt={p.name}
                            className="w-9 h-9 rounded-lg object-contain bg-[#F2F4F7] p-0.5 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-[#0F2A4A] dark:text-white truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] truncate">
                              {p.sku} · {p.size}
                            </div>
                          </div>
                          <span className={`text-xs font-bold tabular-nums shrink-0 ${getStockColorClass(total)}`}>
                            {total} u.
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {selectedProduct && (
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className={`font-semibold ${getStockColorClass(currentStock)}`}>
                    Dispo: {currentStock} unités
                  </span>
                  <span className="text-[#64748B]">
                    Dépôt: {selectedProduct.stockWarehouse} · Magasin: {selectedProduct.stockShop}
                  </span>
                </div>
              )}
              {errors.product && <p className="text-xs font-medium text-red-600">{errors.product}</p>}
            </div>

            {/* 2. Taille / Format * & 4. Lieu / Emplacement * */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Taille / Format <span className="text-red-500">*</span>
                </label>
                <select
                  value={sizeFormat}
                  onChange={(e) => setSizeFormat(e.target.value)}
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                >
                  {FORMAT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                {errors.size && <p className="text-xs font-medium text-red-600">{errors.size}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Lieu / Emplacement <span className="text-red-500">*</span>
                </label>
                <select
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value as StockLocation);
                    setErrors((prev) => ({ ...prev, location: '' }));
                  }}
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                >
                  {LOCATION_OPTIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
                {errors.location && <p className="text-xs font-medium text-red-600">{errors.location}</p>}
              </div>
            </div>

            {/* 3. Quantité * */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                Quantité <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQty((prev) => Math.max(1, (prev || 1) - 1));
                    setErrors((prev) => ({ ...prev, qty: '' }));
                  }}
                  className="w-12 h-12 rounded-[12px] bg-[#F2F4F7] dark:bg-[#0F2349] border border-[#D5DCE6] dark:border-white/20 text-[#0F2A4A] dark:text-white flex items-center justify-center hover:bg-[#E5E9F0] transition-colors cursor-pointer shrink-0"
                  aria-label="Diminuer la quantité"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <input
                  type="number"
                  min={1}
                  value={qty === 0 ? '' : qty}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Math.floor(Number(e.target.value));
                    setQty(Number.isFinite(val) ? Math.max(0, val) : 0);
                    setErrors((prev) => ({ ...prev, qty: '' }));
                  }}
                  className={`flex-1 h-12 rounded-[12px] border text-center text-2xl font-bold tabular-nums bg-white dark:bg-[#0F2349] text-[#0F2A4A] dark:text-white focus:outline-none ${
                    isInsufficientStock || errors.qty
                      ? 'border-red-400 ring-2 ring-red-100'
                      : 'border-[#D5DCE6] dark:border-white/20 focus:border-[#0F2A4A]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setQty((prev) => (prev || 0) + 1);
                    setErrors((prev) => ({ ...prev, qty: '' }));
                  }}
                  className="w-12 h-12 rounded-[12px] bg-[#F2F4F7] dark:bg-[#0F2349] border border-[#D5DCE6] dark:border-white/20 text-[#0F2A4A] dark:text-white flex items-center justify-center hover:bg-[#E5E9F0] transition-colors cursor-pointer shrink-0"
                  aria-label="Augmenter la quantité"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {/* Live calculation box */}
              {selectedProduct && !isInsufficientStock && (
                <div
                  className={`rounded-[12px] px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between border ${
                    moveType === 'IN'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-400/30 dark:text-emerald-200'
                      : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-500/15 dark:border-red-400/30 dark:text-red-200'
                  }`}
                >
                  <span>Stock Actuel: {currentStock}</span>
                  <span>→</span>
                  <span className="font-bold tabular-nums">Stock Après: {stockAfter}</span>
                </div>
              )}

              {/* Insufficient stock block alert */}
              {isInsufficientStock && (
                <div className="rounded-[12px] px-3.5 py-2.5 bg-red-50 border border-red-300 text-red-700 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Stock insuffisant ! Disponible: {currentStock}</span>
                </div>
              )}
              {errors.qty && !isInsufficientStock && (
                <p className="text-xs font-medium text-red-600">{errors.qty}</p>
              )}
            </div>

            {/* 5. IF ENTRÉE */}
            {moveType === 'IN' ? (
              <div className="space-y-3.5 pt-1">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                      Fournisseur <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setAddSupplierOpen(true)}
                      className="text-[11px] font-bold text-[#FF7A00] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Nouveau Fournisseur
                    </button>
                  </div>
                  <select
                    value={supplierName}
                    onChange={(e) => {
                      setSupplierName(e.target.value);
                      setErrors((prev) => ({ ...prev, supplier: '' }));
                    }}
                    className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${
                      errors.supplier ? 'border-red-400 ring-2 ring-red-100' : ''
                    }`}
                  >
                    <option value="">— Sélectionner un fournisseur —</option>
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                  </select>
                  {errors.supplier && <p className="text-xs font-medium text-red-600">{errors.supplier}</p>}
                </div>

                <div className={`grid grid-cols-1 ${isOwner ? 'sm:grid-cols-2' : ''} gap-3.5`}>
                  {isOwner && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                        Prix Achat Unitaire (MAD)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={purchasePrice === 0 ? '' : purchasePrice}
                        onChange={(e) => setPurchasePrice(Math.max(0, Number(e.target.value) || 0))}
                        placeholder="0.00"
                        className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px] tabular-nums"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                      N° Bon / Facture
                    </label>
                    <input
                      type="text"
                      value={invoiceRef}
                      onChange={(e) => setInvoiceRef(e.target.value)}
                      placeholder="Ex: BL-2026-014"
                      className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* 6. IF SORTIE */
              <div className="space-y-3.5 pt-1">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Destination <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {DESTINATION_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                {destination === 'Vente Client' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                      Client
                    </label>
                    <select
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                    >
                      <option value="">— Sélectionner un client —</option>
                      {state.clients.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name} ({c.city})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* 7. Motif * & 8. Date * */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Motif <span className="text-red-500">*</span>
                </label>
                <select
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                >
                  {MOTIF_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                {errors.motif && <p className="text-xs font-medium text-red-600">{errors.motif}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                />
              </div>
            </div>

            {/* 9. Note */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">Note</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Bon #, raison, remarque..."
                className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px] resize-none"
              />
            </div>

            {/* 10. Résumé Box */}
            <div className="bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[14px] p-4 space-y-2 border border-[#E2E8F0] dark:border-white/10">
              <div className="text-[11px] font-bold uppercase text-[#64748B] tracking-wide">
                Résumé du mouvement
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs">
                <span className="text-[#64748B]">Produit</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white text-end truncate">
                  {selectedProduct ? `${selectedProduct.name} (${sizeFormat})` : '—'}
                </span>

                <span className="text-[#64748B]">Quantité</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white text-end tabular-nums">
                  {qty > 0 ? `${moveType === 'IN' ? '+' : '-'}${qty} unités` : '—'}
                </span>

                <span className="text-[#64748B]">Lieu</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white text-end">
                  {location}
                </span>

                {isOwner && (
                  <>
                    <span className="text-[#64748B]">Prix Total</span>
                    <span className="font-bold text-[#FF7A00] text-end tabular-nums">
                      {selectedProduct ? `${qty} × ${formatMAD(effectiveUnitPrice)} = ${formatMAD(computedTotal)}` : '—'}
                    </span>
                  </>
                )}

                <span className="text-[#64748B] pt-1 border-t border-[#DCE3EC] dark:border-white/10">
                  Nouveau Stock
                </span>
                <span
                  className={`font-bold text-end tabular-nums pt-1 border-t border-[#DCE3EC] dark:border-white/10 ${
                    !selectedProduct
                      ? 'text-[#0F2A4A] dark:text-white'
                      : isInsufficientStock
                        ? 'text-red-600'
                        : moveType === 'IN'
                          ? 'text-emerald-600'
                          : 'text-[#0F2A4A] dark:text-white'
                  }`}
                >
                  {selectedProduct ? `${Math.max(0, stockAfter)} unités` : '—'}
                </span>
              </div>
            </div>

            {/* 11. Submit Button */}
            <button
              type="submit"
              disabled={isInsufficientStock}
              className={`w-full py-3.5 rounded-[12px] text-sm font-bold text-white transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                moveType === 'IN'
                  ? 'bg-[#FF7A00] hover:bg-[#E86E00] shadow-[0_8px_20px_rgba(255,122,0,0.28)]'
                  : 'bg-[#0F2A4A] hover:bg-[#163B66] shadow-[0_8px_20px_rgba(15,42,74,0.26)]'
              }`}
            >
              {moveType === 'IN' ? 'Valider Entrée Stock' : 'Valider Sortie Stock'}
            </button>
          </form>
        </div>

        {/* ========== RIGHT: INVENTAIRE + HISTORIQUE (60%) ========== */}
        <div className="space-y-6 min-w-0">
          {/* ---- INVENTAIRE ---- */}
          <div className="bg-white dark:bg-[#163063] rounded-[20px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_10px_30px_-12px_rgba(15,42,74,0.12)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">Inventaire</h2>
                <p className="text-xs text-[#64748B]">
                  Cliquez sur un produit pour remplir le formulaire.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F2A4A] bg-[#F2F4F7] dark:bg-white/10 dark:text-white px-3 py-1 rounded-full">
                {filteredInventory.length} produit(s)
              </span>
            </div>

            {/* Search + Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Rechercher par nom, code, taille..."
                  className="mx-input w-full pl-9 pr-3 py-2 text-sm rounded-[12px]"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { key: 'ALL', label: 'Tous' },
                    { key: 'LOW', label: 'Stock Faible' },
                    { key: 'OUT', label: 'Rupture' },
                    { key: 'LOCATION', label: 'Par Lieu' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setInvFilter(f.key)}
                    className={`px-3 py-2 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer ${
                      invFilter === f.key
                        ? 'bg-[#0F2A4A] text-white'
                        : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E5E9F0] dark:bg-white/10 dark:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {invFilter === 'LOCATION' && (
                  <select
                    value={invLocation}
                    onChange={(e) => setInvLocation(e.target.value as 'Dépôt' | 'Magasin')}
                    className="mx-input px-2.5 py-1.5 text-xs font-semibold rounded-[10px]"
                  >
                    <option value="Dépôt">Dépôt</option>
                    <option value="Magasin">Magasin</option>
                  </select>
                )}
              </div>
            </div>

            {/* Product List */}
            <div className="max-h-[440px] overflow-y-auto divide-y divide-[#EEF1F5] dark:divide-white/10 pr-1">
              {filteredInventory.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#64748B]">
                  Aucun produit trouvé
                </div>
              ) : (
                filteredInventory.map((p) => {
                  const total = getProductTotalStock(p);
                  const isSelected = p.id === productId;
                  return (
                    <div
                      key={p.id}
                      onClick={() => selectProduct(p, undefined, true)}
                      className={`py-3 px-2 sm:px-2.5 sm:-mx-2.5 rounded-[12px] flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#FF7A00]/[0.07]'
                          : 'hover:bg-[#F2F4F7]/80 dark:hover:bg-white/5'
                      }`}
                    >
                      <ProductImage
                        src={p.image}
                        alt={p.name}
                        className="w-10 h-10 rounded-[10px] object-contain bg-[#F2F4F7] p-1 shrink-0 border border-[#E8ECF1]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-[#0F2A4A] dark:text-white truncate">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap mt-0.5">
                          <span className="text-[11px] font-medium text-[#64748B]">{p.size}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F2A4A]/[0.06] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 text-[10px] font-semibold">
                            <MapPin className="w-2.5 h-2.5 shrink-0" />
                            {invFilter === 'LOCATION'
                              ? `${invLocation}: ${invLocation === 'Magasin' ? p.stockShop : p.stockWarehouse}`
                              : `Dépôt ${p.stockWarehouse} · Magasin ${p.stockShop}`}
                          </span>
                        </div>
                      </div>

                      <div className="text-end shrink-0 hidden sm:block">
                        <div className={`text-base font-bold tabular-nums ${getStockColorClass(total)}`}>
                          {total}
                        </div>
                        <div className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                          {formatMAD(p.salePrice)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end pt-1 sm:pt-0">
                        <div className={`sm:hidden text-sm font-bold tabular-nums me-auto ${getStockColorClass(total)}`}>
                          {total} · <span className="text-xs font-medium text-[#64748B]">{formatMAD(p.salePrice)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectProduct(p, 'IN', true);
                          }}
                          className="px-2.5 py-1.5 rounded-[9px] bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          + Entrée
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectProduct(p, 'OUT', true);
                          }}
                          className="px-2.5 py-1.5 rounded-[9px] bg-[#0F2A4A]/[0.08] hover:bg-[#0F2A4A] text-[#0F2A4A] dark:text-white hover:text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          - Sortie
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ---- HISTORIQUE MOUVEMENTS (Owner only) ---- */}
          {isOwner && (
            <div className="bg-white dark:bg-[#163063] rounded-[20px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_10px_30px_-12px_rgba(15,42,74,0.12)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
                    Historique Mouvements
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {filteredMovements.length} mouvement(s) enregistré(s)
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-white/10 text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Exporter Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#0F2A4A] text-white text-xs font-bold hover:bg-[#163B66] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              </div>

              {/* Filters: Date, Type, Produit */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={histDate}
                    onChange={(e) => setHistDate(e.target.value)}
                    className="mx-input w-full pl-8 pr-2 py-2 text-xs rounded-[10px]"
                  />
                </div>
                <select
                  value={histType}
                  onChange={(e) => setHistType(e.target.value as typeof histType)}
                  className="mx-input px-3 py-2 text-xs rounded-[10px]"
                >
                  <option value="ALL">Type: Tous</option>
                  <option value="IN">IN — Entrée</option>
                  <option value="OUT">OUT — Sortie</option>
                  <option value="RETURN">Retour</option>
                  <option value="DAMAGED">Casse / Abîmé</option>
                </select>
                <div className="flex items-center gap-1.5">
                  <select
                    value={histProduct}
                    onChange={(e) => setHistProduct(e.target.value)}
                    className="mx-input flex-1 min-w-0 px-3 py-2 text-xs rounded-[10px]"
                  >
                    <option value="ALL">Produit: Tous</option>
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {(histDate || histType !== 'ALL' || histProduct !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistDate('');
                        setHistType('ALL');
                        setHistProduct('ALL');
                      }}
                      className="p-2 rounded-[10px] bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E5E9F0] cursor-pointer shrink-0"
                      title="Réinitialiser les filtres"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-2.5">
                {paginatedMovements.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#64748B]">
                    Aucun mouvement trouvé
                  </div>
                ) : (
                  paginatedMovements.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2 text-xs ${
                        m.cancelled ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`font-bold text-[#0F2A4A] dark:text-white break-words ${m.cancelled ? 'line-through' : ''}`}>
                            {stripSizeFromName(m.productName)}
                          </div>
                          <div className="text-[11px] text-[#64748B] tabular-nums">
                            {m.timestamp.slice(0, 10)} {m.timestamp.slice(11, 16)} · {extractSizeFromMovement(m)}
                          </div>
                        </div>
                        <div className="text-end shrink-0 flex flex-col items-end gap-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${getTypeBadgeClass(
                              m.type,
                              m.cancelled
                            )}`}
                          >
                            {m.cancelled ? 'Annulé' : m.type}
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              m.cancelled
                                ? 'text-slate-400 line-through'
                                : m.type === 'IN' || m.type === 'RETURN'
                                  ? 'text-emerald-600'
                                  : 'text-red-600'
                            }`}
                          >
                            {m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10 text-[11px] text-[#475569] dark:text-slate-300">
                        <div className="min-w-0 break-words">
                          {m.location} · {m.party} · {m.who}
                          {m.motif ? ` · ${m.motif}` : ''}
                        </div>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setViewMovement(m)}
                            className="p-1.5 rounded-lg text-[#0F2A4A] dark:text-white hover:bg-[#0F2A4A]/10 cursor-pointer"
                            title="Voir détails"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {!m.cancelled && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(m)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Annuler mouvement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[920px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-white/10 text-[#64748B] bg-[#F2F4F7]/70 dark:bg-white/5">
                      <th className="py-2.5 px-2.5 text-start font-bold rounded-s-lg">Date</th>
                      <th className="py-2.5 px-2 text-start font-bold">Produit</th>
                      <th className="py-2.5 px-2 text-start font-bold">Taille</th>
                      <th className="py-2.5 px-2 text-center font-bold">Type</th>
                      <th className="py-2.5 px-2 text-end font-bold">Quantité</th>
                      <th className="py-2.5 px-2 text-start font-bold">Lieu</th>
                      <th className="py-2.5 px-2 text-start font-bold">Fournisseur / Dest.</th>
                      <th className="py-2.5 px-2 text-start font-bold">Par</th>
                      <th className="py-2.5 px-2 text-start font-bold">Motif</th>
                      <th className="py-2.5 px-2 text-start font-bold">Note</th>
                      <th className="py-2.5 px-2.5 text-end font-bold rounded-e-lg">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5] dark:divide-white/10">
                    {paginatedMovements.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-[#64748B]">
                          Aucun mouvement trouvé
                        </td>
                      </tr>
                    ) : (
                      paginatedMovements.map((m) => (
                        <tr
                          key={m.id}
                          className={`hover:bg-[#F2F4F7]/50 dark:hover:bg-white/5 transition-colors ${
                            m.cancelled ? 'opacity-60' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2.5 whitespace-nowrap tabular-nums text-[#475569] dark:text-slate-300">
                            <div>{m.timestamp.slice(0, 10)}</div>
                            <div className="text-[10px] text-[#94A3B8]">{m.timestamp.slice(11, 16)}</div>
                          </td>
                          <td className={`py-2.5 px-2 font-semibold text-[#0F2A4A] dark:text-white max-w-[160px] truncate ${m.cancelled ? 'line-through' : ''}`}>
                            {stripSizeFromName(m.productName)}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#64748B]">
                            {extractSizeFromMovement(m)}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${getTypeBadgeClass(
                                m.type,
                                m.cancelled
                              )}`}
                            >
                              {m.cancelled ? 'Annulé' : m.type}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-2 text-end font-bold tabular-nums whitespace-nowrap ${
                              m.cancelled
                                ? 'text-slate-400 line-through'
                                : m.type === 'IN' || m.type === 'RETURN'
                                  ? 'text-emerald-600'
                                  : 'text-red-600'
                            }`}
                          >
                            {m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#475569] dark:text-slate-300">
                            {m.location}
                          </td>
                          <td className="py-2.5 px-2 max-w-[150px] truncate text-[#475569] dark:text-slate-300">
                            {m.party}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#475569] dark:text-slate-300">
                            {m.who}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#64748B]">
                            {m.motif || '—'}
                          </td>
                          <td className="py-2.5 px-2 max-w-[140px] truncate text-[#64748B]" title={m.note}>
                            {m.note || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setViewMovement(m)}
                                className="p-1.5 rounded-lg text-[#0F2A4A] dark:text-white hover:bg-[#0F2A4A]/10 cursor-pointer"
                                title="Voir détails"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {!m.cancelled && (
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(m)}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Annuler mouvement"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-[#EEF1F5] dark:border-white/10">
                  <span className="text-xs text-[#64748B]">
                    Page <strong className="text-[#0F2A4A] dark:text-white">{currentPage}</strong> sur {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D5DCE6] dark:border-white/20 text-xs font-semibold text-[#0F2A4A] dark:text-white disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Précédent
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setHistPage((p) => Math.min(totalPages, p + 1))}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D5DCE6] dark:border-white/20 text-xs font-semibold text-[#0F2A4A] dark:text-white disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                    >
                      Suivant <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ---------------- MODAL: NOUVEAU FOURNISSEUR ---------------- */}
      {addSupplierOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSupplier}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4 border border-[#E8ECF1]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-[10px] bg-[#FF7A00]/10 flex items-center justify-center">
                  <Building2 className="w-4 h-4 text-[#FF7A00]" />
                </div>
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                  Nouveau Fournisseur
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddSupplierOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4 text-[#64748B]" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white mb-1">
                  Nom du fournisseur *
                </label>
                <input
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  placeholder="Ex: Atlas Lubrifiants SARL"
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white mb-1">
                    Téléphone
                  </label>
                  <input
                    value={newSupPhone}
                    onChange={(e) => setNewSupPhone(e.target.value)}
                    placeholder="05 24 ..."
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white mb-1">
                    Ville
                  </label>
                  <input
                    value={newSupCity}
                    onChange={(e) => setNewSupCity(e.target.value)}
                    placeholder="Marrakech"
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddSupplierOpen(false)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#D5DCE6] text-xs font-bold text-[#0F2A4A] dark:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-[12px] bg-[#FF7A00] text-white text-xs font-bold hover:bg-[#E86E00] cursor-pointer"
              >
                Ajouter
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- MODAL: CONFIRM SORTIE > 50 UNITÉS ---------------- */}
      {confirmLargeOutOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4 border border-[#E8ECF1]">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-amber-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                  Confirmer une grande sortie
                </h3>
                <p className="text-xs text-[#64748B]">Quantité supérieure à 50 unités</p>
              </div>
            </div>
            <div className="bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[12px] p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Produit</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white">{selectedProduct.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Quantité sortie</span>
                <span className="font-bold text-red-600 tabular-nums">{qty} unités</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Stock après</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                  {stockAfter} unités
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLargeOutOpen(false)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#D5DCE6] text-xs font-bold text-[#0F2A4A] dark:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={commitMovement}
                className="flex-1 py-2.5 rounded-[12px] bg-[#0F2A4A] text-white text-xs font-bold hover:bg-[#163B66] cursor-pointer"
              >
                Confirmer la sortie
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: CONFIRM ANNULER MOUVEMENT ---------------- */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4 border border-[#E8ECF1]">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                  Annuler ce mouvement ?
                </h3>
                <p className="text-xs text-[#64748B]">
                  Le stock sera automatiquement rétabli.
                </p>
              </div>
            </div>
            <div className="bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[12px] p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Produit</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white">{cancelTarget.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Type &amp; Qté</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                  {cancelTarget.type} ({cancelTarget.qty} u.)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Lieu</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{cancelTarget.location}</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#D5DCE6] text-xs font-bold text-[#0F2A4A] dark:text-white cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelMovement}
                className="flex-1 py-2.5 rounded-[12px] bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
              >
                Annuler mouvement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: VOIR DÉTAILS MOUVEMENT ---------------- */}
      {viewMovement && (
        <div className="fixed inset-0 z-50 bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4 border border-[#E8ECF1]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#0F2A4A] dark:text-white" />
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                  Détail du mouvement
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewMovement(null)}
                className="p-1.5 rounded-full hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4 text-[#64748B]" />
              </button>
            </div>
            <div className="bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[14px] p-4 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-[#64748B]">Type</span>
                <span className={`px-2.5 py-0.5 rounded-full border font-bold text-[10px] ${getTypeBadgeClass(viewMovement.type, viewMovement.cancelled)}`}>
                  {viewMovement.cancelled ? 'Annulé' : viewMovement.type}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Date</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">{viewMovement.timestamp}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Produit</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white text-end">{stripSizeFromName(viewMovement.productName)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Taille</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{extractSizeFromMovement(viewMovement)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Quantité</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{viewMovement.qty} unités</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Lieu</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.location}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Fournisseur / Dest.</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white text-end">{viewMovement.party}</span>
              </div>
              {viewMovement.invoiceRef && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">N° Bon / Facture</span>
                  <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.invoiceRef}</span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Motif</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.motif || '—'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] inline-flex items-center gap-1">
                  <UserIcon className="w-3 h-3" /> Par
                </span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.who}</span>
              </div>
              {isOwner && (
                <>
                  <div className="flex justify-between gap-3 pt-2 border-t border-[#DCE3EC] dark:border-white/10">
                    <span className="text-[#64748B]">Prix Unitaire</span>
                    <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">{formatMAD(viewMovement.unitPrice)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#64748B]">Total</span>
                    <span className="font-bold text-[#FF7A00] tabular-nums">{formatMAD(viewMovement.totalPrice)}</span>
                  </div>
                </>
              )}
              <div className="pt-2 border-t border-[#DCE3EC] dark:border-white/10">
                <span className="text-[#64748B] block mb-1">Note</span>
                <p className="text-[#0F2A4A] dark:text-white">{viewMovement.note || '—'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewMovement(null)}
              className="w-full py-2.5 rounded-[12px] bg-[#0F2A4A] text-white text-xs font-bold cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: PDF / PRINT PREVIEW ---------------- */}
      {pdfPreviewOpen && isOwner && (
        <div className="fixed inset-0 z-50 bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
          <div className="bg-white rounded-[20px] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:overflow-visible">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-base font-bold text-[#0F2A4A]">
                  Aperçu Export PDF — Historique Mouvements
                </h3>
                <p className="text-xs text-[#64748B]">
                  {state.settings.name || 'STE BELHAJ SUD'} · {filteredMovements.length} ligne(s)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#FF7A00] text-white text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimer / Enregistrer PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPdfPreviewOpen(false)}
                  className="p-2 rounded-full hover:bg-[#F2F4F7] cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#64748B]" />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto print-only-sheet">
              <div className="mb-4 pb-3 border-b border-[#0F2A4A]/15 flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold text-[#0F2A4A]">
                    {state.settings.name || 'STE BELHAJ SUD'}
                  </div>
                  <div className="text-xs text-[#64748B]">Rapport Historique Stock &amp; Mouvements</div>
                </div>
                <div className="text-xs text-[#64748B] tabular-nums">{todayDate()}</div>
              </div>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b-2 border-[#0F2A4A] text-[#0F2A4A]">
                    <th className="py-2 text-start">Date</th>
                    <th className="py-2 text-start">Produit</th>
                    <th className="py-2 text-start">Taille</th>
                    <th className="py-2 text-center">Type</th>
                    <th className="py-2 text-end">Qté</th>
                    <th className="py-2 text-start">Lieu</th>
                    <th className="py-2 text-start">Tiers</th>
                    <th className="py-2 text-start">Par</th>
                    <th className="py-2 text-start">Motif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredMovements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-1.5 pe-2 whitespace-nowrap tabular-nums">{m.timestamp.slice(0, 16)}</td>
                      <td className="py-1.5 pe-2 font-semibold">{stripSizeFromName(m.productName)}</td>
                      <td className="py-1.5 pe-2">{extractSizeFromMovement(m)}</td>
                      <td className="py-1.5 pe-2 text-center font-bold">{m.cancelled ? 'Annulé' : m.type}</td>
                      <td className="py-1.5 pe-2 text-end tabular-nums font-bold">
                        {m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}
                      </td>
                      <td className="py-1.5 pe-2">{m.location}</td>
                      <td className="py-1.5 pe-2">{m.party}</td>
                      <td className="py-1.5 pe-2">{m.who}</td>
                      <td className="py-1.5">{m.motif || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
