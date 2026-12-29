import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Barcode,
  Building2,
  CheckCircle2,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  RotateCw,
  ScanBarcode,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import {
  Product,
  ProductGalleryImage,
  ProductSize,
  ProductStatus,
  ProductVariant,
  StockLocation,
  Supplier,
  TechSheetVisibility,
} from '../types';
import { formatMAD, nowTimestamp, todayDate } from './Brand';
import { ProductImageEditorModal } from './ProductImageEditorModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { getDefaultPiecesPerCarton, normSize } from '../utils/variantStock';
import {
  parseCatalogFileLocally,
  ParsedProductDraft,
} from '../utils/localCatalogParser';

const DEFAULT_BRANDS = ['MOTORXIA', 'Castrol', 'Total', 'Shell', 'Elf', 'Motul', 'Mobil', 'Valvoline'];
const CATEGORY_OPTIONS = [
  'Huile Moteur',
  'Huile Transmission',
  'Huile Hydraulique',
  'Graisse',
  'Liquide de Refroidissement',
  'Liquide de Frein',
  'Additif',
  'Autre',
];
const SUB_CATEGORY_OPTIONS = ['Essence', 'Diesel', 'Moto', 'Camion'];
const UNIT_OPTIONS = ['PIECE', '1L', '5L', '20L', '200L', 'KG', 'M', 'L', 'CARTON', 'LOT'];

function normalizeUnitOption(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'PIECE';
  const up = trimmed.toUpperCase();
  if (up === 'PIÈCE' || up === 'PIECES' || up === 'PIÈCES' || up === 'PIECE') return 'PIECE';
  if (up === 'M2' || up === 'M²') return 'M²';
  if (up === 'KGS' || up === 'KG') return 'KG';
  if (up === 'LITRE' || up === 'LITRES' || up === 'L') return 'L';
  if (up === 'CARTON' || up === 'CARTONS') return 'CARTON';
  return UNIT_OPTIONS.includes(up) ? up : trimmed;
}
const SIZE_OPTIONS: ProductSize[] = [
  '1L',
  '1.8L',
  '4L',
  '5L',
  '20L',
  '200L',
  '500GM',
  '1KGS',
  '5KGS',
  '15KGS',
  '180KGS',
];
const GALLERY_SIZE_OPTIONS: string[] = [
  '1L',
  '4L',
  '5L',
  '20L',
  '208L',
  '200L',
  '1.8L',
  '500GM',
  '1KGS',
  '5KGS',
  '15KGS',
  '180KGS',
];

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
};
const OIL_TYPE_OPTIONS = ['SYNTHETIC', 'MINERAL', 'SEMI'] as const;
const GRADE_SUGGESTIONS = [
  '0W-20',
  '5W-30',
  '5W-40',
  '10W-40',
  '15W-40',
  '20W-50',
  'SAE 40',
  'HD 40',
  'HD 50',
  '75W-90',
  '80W-90',
  'ATF DEX-VI',
  'ISO VG 46',
  'ISO VG 68',
  'EP-2',
  'EP-3',
  'MP3',
];
const NORMES_PRESETS = [
  'API SN',
  'API SP',
  'API SM',
  'API SL',
  'API CJ-4',
  'API CK-4',
  'ACEA A3/B4',
  'ACEA C3',
  'ACEA C2',
  'ACEA E7',
  'VW 502/505',
  'MB 229.5',
  'MB 229.51',
  'RN 0700/0710',
  'JASO MA2',
];
const PACKS_PRESETS = ['1L', '4L', '5L', '20L', '200L', '500GM', '1KGS', '5KGS', '15KGS', '180KGS', 'Carton 12×1L', 'Carton 4×4L', 'Carton 4×5L'];
const COMPATIBILITY_PRESETS = ['Essence', 'Diesel', 'Hybride', 'Moto', 'Camion', 'Agricole / TP'];
const LOCATION_OPTIONS: StockLocation[] = ['Dépôt', 'Magasin', 'Site 1', 'Site 2'];

const makeBatchNumber = (): string => {
  const d = todayDate().replace(/-/g, '');
  const rand = Math.floor(100 + Math.random() * 900);
  return `LOT-${d}-${rand}`;
};

const generateEan13 = (): string => {
  const prefix = '611'; // Morocco GS1 prefix
  let digits = prefix;
  for (let i = 0; i < 9; i++) {
    digits += Math.floor(Math.random() * 10).toString();
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits}${check}`;
};

const generateSku = (brand: string, grade: string, size: string): string => {
  const b = (brand || 'MOT').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'MOT';
  const g = (grade || 'OIL').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'OIL';
  const s = (size || '5L').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `${b}-${g}-${s}`;
};

const mapToProductSize = (raw: string): ProductSize => {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
  const found = SIZE_OPTIONS.find((s) => s.toUpperCase() === clean);
  if (found) return found;
  if (clean.includes('208') || clean.includes('200')) return '200L';
  if (clean.includes('20')) return '20L';
  if (clean.includes('5L')) return '5L';
  if (clean.includes('4L')) return '4L';
  if (clean.includes('1.8')) return '1.8L';
  if (clean.includes('1L')) return '1L';
  if (clean.includes('180')) return '180KGS';
  if (clean.includes('15K')) return '15KGS';
  if (clean.includes('5K')) return '5KGS';
  if (clean.includes('500')) return '500GM';
  if (clean.includes('1K')) return '1KGS';
  return '5L';
};

interface ProductFormModalProps {
  initialProduct: Partial<Product>;
  onClose: () => void;
  draftMode?: boolean;
  onSaveDraft?: (product: Partial<Product>) => void;
  onBulkExtracted?: (drafts: ParsedProductDraft[], fileName: string) => void;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  initialProduct,
  onClose,
  draftMode = false,
  onSaveDraft,
  onBulkExtracted,
}) => {
  const { state, setState, currentUser, isOwner, canDo, showToast, triggerBackup, addSecurityLog, registerBackInterceptor } = useApp();
  const canEditPrices = canDo('edit_prices');
  const isEditing = Boolean(initialProduct.id);

  // Refs
  const bodyRef = useRef<HTMLDivElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);
  const dedicatedSheetInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const variantImgInputRef = useRef<HTMLInputElement>(null);

  // Brand list
  const [brands, setBrands] = useState<string[]>(() => {
    const fromProducts = state.products.map((p) => p.brand).filter(Boolean) as string[];
    return Array.from(new Set([...DEFAULT_BRANDS, ...fromProducts]));
  });
  const [showNewBrand, setShowNewBrand] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');

  // Quick Supplier modal
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupCity, setNewSupCity] = useState('Marrakech');

  // Scanner modal inside form
  const [scanOpen, setScanOpen] = useState(false);
  const [manualScanCode, setManualScanCode] = useState('');

  // ---- Form State ----
  const [name, setName] = useState(initialProduct.name || '');
  const [brand, setBrand] = useState(initialProduct.brand || 'MOTORXIA');
  const [category, setCategory] = useState(initialProduct.category || 'Huile Moteur');
  const [subCategory, setSubCategory] = useState(initialProduct.subCategory || 'Essence');
  const [size, setSize] = useState<ProductSize>((initialProduct.size || '5L') as ProductSize);
  const [unit, setUnit] = useState(normalizeUnitOption(initialProduct.unit));
  const [piecesPerCarton, setPiecesPerCarton] = useState<number>(
    initialProduct.piecesPerCarton && initialProduct.piecesPerCarton > 0
      ? initialProduct.piecesPerCarton
      : getDefaultPiecesPerCarton(initialProduct.size || '5L')
  );
  const [sku, setSku] = useState(
    initialProduct.sku || generateSku(initialProduct.brand || 'MOTORXIA', initialProduct.viscosityGrades || '', initialProduct.size || '5L')
  );
  const [skuTouched, setSkuTouched] = useState(Boolean(initialProduct.sku));
  const [barcode, setBarcode] = useState(initialProduct.barcode || '');
  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    const existing = Array.isArray(initialProduct.variants)
      ? initialProduct.variants.map((v, idx) => ({
          ...v,
          id: v.id || `var-init-${idx}-${Date.now()}`,
          size: (v.size || '').trim() || initialProduct.size || '5L',
          price: Math.max(0, Number(v.price) || 0),
          purchasePrice:
            v.purchasePrice !== undefined ? Math.max(0, Number(v.purchasePrice) || 0) : undefined,
          stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
          barcode: v.barcode || '',
          sku: v.sku || '',
          piecesPerCarton:
            v.piecesPerCarton && v.piecesPerCarton > 0
              ? Math.floor(v.piecesPerCarton)
              : getDefaultPiecesPerCarton(v.size || initialProduct.size || '5L'),
        }))
      : [];
    // If editing a product that has variants but its main size was missing from the array, recover it
    if (existing.length > 0 && initialProduct.size) {
      const mainKey = normSize(initialProduct.size);
      const hasMain = existing.some((v) => normSize(v.size) === mainKey);
      if (!hasMain) {
        const sumVarStock = existing.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
        const parentTotal = Math.max(0, (initialProduct.stockShop || 0) + (initialProduct.stockWarehouse || 0));
        existing.unshift({
          id: `var-main-${initialProduct.id || Date.now()}`,
          size: initialProduct.size,
          price: Math.max(0, Number(initialProduct.salePrice) || 0),
          purchasePrice: Math.max(0, Number(initialProduct.purchasePrice) || 0),
          stock: Math.max(0, parentTotal - sumVarStock),
          barcode: initialProduct.barcode || '',
          sku: initialProduct.sku || '',
          piecesPerCarton:
            initialProduct.piecesPerCarton && initialProduct.piecesPerCarton > 0
              ? Math.floor(initialProduct.piecesPerCarton)
              : getDefaultPiecesPerCarton(initialProduct.size),
        });
      }
    }
    return existing;
  });

  // Tech specs
  const [oilType, setOilType] = useState<string>(initialProduct.gradeType || 'SYNTHETIC');
  const [viscosityGrade, setViscosityGrade] = useState(initialProduct.viscosityGrades || '10W-40');
  const [normes, setNormes] = useState<string[]>(() =>
    initialProduct.specs
      ? initialProduct.specs.split(/[,/•]+/).map((s) => s.trim()).filter(Boolean)
      : []
  );
  const [customNorme, setCustomNorme] = useState('');
  const [packs, setPacks] = useState<string[]>(() =>
    initialProduct.availablePacks
      ? initialProduct.availablePacks.split(/[,•]+/).map((s) => s.trim()).filter(Boolean)
      : []
  );
  const [customPack, setCustomPack] = useState('');
  const [compatibility, setCompatibility] = useState<string[]>(initialProduct.compatibility || []);
  const [description, setDescription] = useState(initialProduct.description || '');
  const [techSheetUrl, setTechSheetUrl] = useState(initialProduct.techSheetUrl || '');
  const [techSheetName, setTechSheetName] = useState(initialProduct.techSheetName || '');
  const [techSheetMime, setTechSheetMime] = useState(initialProduct.techSheetMime || '');
  const [techSheetSize, setTechSheetSize] = useState<number>(initialProduct.techSheetSize || 0);
  const [techSheetVisibility, setTechSheetVisibility] = useState<TechSheetVisibility>(
    initialProduct.techSheetVisibility || 'internal'
  );
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const [showSheetPreview, setShowSheetPreview] = useState(false);

  // Stock & Traceability
  const [initialStock, setInitialStock] = useState<number>(
    isEditing
      ? (initialProduct.stockShop || 0) + (initialProduct.stockWarehouse || 0)
      : 0
  );
  const [stockAlertThreshold, setStockAlertThreshold] = useState<number>(
    initialProduct.stockAlertThreshold ?? 5
  );
  const [stockMin, setStockMin] = useState<number>(initialProduct.stockMin ?? 0);
  const [location, setLocation] = useState<StockLocation>(initialProduct.location || 'Dépôt');
  const [supplierName, setSupplierName] = useState(
    initialProduct.supplierName || state.suppliers[0]?.name || ''
  );
  const [batchNumber, setBatchNumber] = useState(initialProduct.batchNumber || makeBatchNumber());
  const [expiryDate, setExpiryDate] = useState(initialProduct.expiryDate || '');
  const [manufactureDate, setManufactureDate] = useState(initialProduct.manufactureDate || '');
  const [shelfLocation, setShelfLocation] = useState(initialProduct.shelfLocation || '');

  // Price & Margin (prefer matching main-size variant price when defined)
  const initMainVariant = (initialProduct.variants || []).find(
    (v) => v.size.trim().toUpperCase() === (initialProduct.size || '5L').trim().toUpperCase()
  );
  const [purchasePrice, setPurchasePrice] = useState<number>(
    initMainVariant?.purchasePrice !== undefined
      ? initMainVariant.purchasePrice
      : initialProduct.purchasePrice ?? 0
  );
  const [tvaRate, setTvaRate] = useState<number>(initialProduct.tvaRate ?? state.settings.tvaRate ?? 20);
  const [salePrice, setSalePrice] = useState<number>(
    initMainVariant !== undefined ? initMainVariant.price : initialProduct.salePrice ?? 0
  );
  const [promoPrice, setPromoPrice] = useState<string>(
    initialProduct.promoPrice ? String(initialProduct.promoPrice) : ''
  );
  const [promoStart, setPromoStart] = useState(initialProduct.promoStart || '');
  const [promoEnd, setPromoEnd] = useState(initialProduct.promoEnd || '');

  // Image gallery state (multi-size + zero-deformation editor)
  const [images, setImages] = useState<ProductGalleryImage[]>(() => {
    if (Array.isArray(initialProduct.images) && initialProduct.images.length > 0) {
      const hasPrimary = initialProduct.images.some((i) => i.isPrimary);
      return initialProduct.images.map((img, idx) => ({
        ...img,
        originalUrl: img.originalUrl || img.url,
        isPrimary: hasPrimary ? Boolean(img.isPrimary) : idx === 0,
      }));
    }
    if (initialProduct.image) {
      return [
        {
          id: 'img-primary-init',
          size: initialProduct.size || '5L',
          url: initialProduct.image,
          originalUrl: initialProduct.image,
          isPrimary: true,
        },
      ];
    }
    return [];
  });
  const primaryGalleryImg = images.find((i) => i.isPrimary) || images[0] || null;
  const [originalImage, setOriginalImage] = useState(
    primaryGalleryImg?.originalUrl || initialProduct.image || ''
  );
  const [image, setImage] = useState(primaryGalleryImg?.url || initialProduct.image || '');
  const [imgPreviewMode, setImgPreviewMode] = useState<'checker' | 'white' | 'card'>('checker');
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const [pendingUploadSize, setPendingUploadSize] = useState<string>(initialProduct.size || '5L');
  const [replacingImageId, setReplacingImageId] = useState<string | null>(null);
  const [draggedImageId, setDraggedImageId] = useState<string | null>(null);
  const [imageEditorTarget, setImageEditorTarget] = useState<{
    id: string;
    originalUrl: string;
    currentUrl: string;
    size: string;
  } | null>(null);

  // Visibility & Status
  const [productStatus, setProductStatus] = useState<'Actif' | 'Brouillon' | 'Archivé' | 'Rupture'>(
    initialProduct.productStatus ||
      (initialProduct.status === 'Affiché'
        ? 'Actif'
        : initialProduct.status === 'Caché'
          ? 'Archivé'
          : 'Brouillon')
  );
  const [visibleInSales, setVisibleInSales] = useState<boolean>(
    initialProduct.visibleInSales !== false
  );
  const [featured, setFeatured] = useState<boolean>(Boolean(initialProduct.featured));

  // Local offline import tracking (zero API keys)
  const [aiLoading, setAiLoading] = useState(false);
  const [importProgressLabel, setImportProgressLabel] = useState('');
  const [importProgressPct, setImportProgressPct] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);
  const [autoFilledFields, setAutoFilledFields] = useState<Set<string>>(new Set());

  // Validation & discard confirm
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [duplicateProduct, setDuplicateProduct] = useState<Product | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [variantToDelete, setVariantToDelete] = useState<ProductVariant | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  // Snapshot for dirty detection ("Quitter sans enregistrer ? Oui / Non")
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        name,
        brand,
        category,
        subCategory,
        size,
        unit,
        piecesPerCarton,
        sku,
        barcode,
        variants,
        oilType,
        viscosityGrade,
        normes,
        packs,
        compatibility,
        description,
        techSheetUrl,
        techSheetVisibility,
        initialStock,
        stockAlertThreshold,
        stockMin,
        location,
        supplierName,
        batchNumber,
        expiryDate,
        manufactureDate,
        shelfLocation,
        purchasePrice,
        tvaRate,
        salePrice,
        promoPrice,
        promoStart,
        promoEnd,
        image,
        images: images.map((img) => ({ id: img.id, size: img.size, url: img.url, isPrimary: img.isPrimary })),
        productStatus,
        visibleInSales,
        featured,
      }),
    [
      name,
      brand,
      category,
      subCategory,
      size,
      unit,
      piecesPerCarton,
      sku,
      barcode,
      variants,
      oilType,
      viscosityGrade,
      normes,
      packs,
      compatibility,
      description,
      techSheetUrl,
      techSheetVisibility,
      initialStock,
      stockAlertThreshold,
      stockMin,
      location,
      supplierName,
      batchNumber,
      expiryDate,
      manufactureDate,
      shelfLocation,
      purchasePrice,
      tvaRate,
      salePrice,
      promoPrice,
      promoStart,
      promoEnd,
      image,
      images,
      productStatus,
      visibleInSales,
      featured,
    ]
  );

  const initialSnapshotRef = useRef<string | null>(null);
  if (initialSnapshotRef.current === null) {
    initialSnapshotRef.current = currentSnapshot;
  }
  const isDirty = initialSnapshotRef.current !== null && currentSnapshot !== initialSnapshotRef.current;

  const requestClose = useCallback(() => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  // Close with ESC (respecting nested sub-modals first)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (showDiscardConfirm) {
        setShowDiscardConfirm(false);
        return;
      }
      if (imageEditorTarget) {
        setImageEditorTarget(null);
        return;
      }
      if (showSheetPreview) {
        setShowSheetPreview(false);
        return;
      }
      if (scanOpen) {
        setScanOpen(false);
        return;
      }
      requestClose();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [showDiscardConfirm, imageEditorTarget, showSheetPreview, scanOpen, requestClose]);

  // Close modal on browser/Android Back button before leaving the page
  useEffect(() => {
    return registerBackInterceptor(() => {
      if (showDiscardConfirm) {
        setShowDiscardConfirm(false);
        return true;
      }
      if (imageEditorTarget) {
        setImageEditorTarget(null);
        return true;
      }
      if (showSheetPreview) {
        setShowSheetPreview(false);
        return true;
      }
      if (scanOpen) {
        setScanOpen(false);
        return true;
      }
      requestClose();
      return true;
    });
  }, [registerBackInterceptor, showDiscardConfirm, imageEditorTarget, showSheetPreview, scanOpen, requestClose]);

  // Prevent background page scrolling while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Auto-generate SKU when brand/grade/size changes if user hasn't manually edited SKU
  useEffect(() => {
    if (!skuTouched) {
      setSku(generateSku(brand, viscosityGrade, size));
    }
  }, [brand, viscosityGrade, size, skuTouched]);

  // Duplicate barcode check live
  const checkDuplicateBarcode = (code: string, notify = false) => {
    const clean = code.trim();
    if (!clean) {
      setDuplicateProduct(null);
      return null;
    }
    const found = state.products.find(
      (p) => p.id !== initialProduct.id && p.barcode && p.barcode.trim() === clean
    );
    setDuplicateProduct(found || null);
    if (notify) {
      if (found) {
        showToast(`Ce produit existe déjà : ${found.name}`, 'error');
      } else {
        showToast('Code-barres unique — aucun doublon', 'success');
      }
    }
    return found || null;
  };

  // Margin calculations
  const marginDh = salePrice - purchasePrice;
  const marginPct = salePrice > 0 ? Math.round((marginDh / salePrice) * 1000) / 10 : 0;
  const isGoodMargin = marginPct > 20;

  // Expiry < 6 months alert
  const expiryAlert = useMemo(() => {
    if (!expiryDate) return false;
    const exp = new Date(expiryDate).getTime();
    if (Number.isNaN(exp)) return false;
    const sixMonths = 183 * 24 * 60 * 60 * 1000;
    return exp - Date.now() < sixMonths;
  }, [expiryDate]);

  // Helper for orange AI auto-filled border
  const aiClass = (field: string) =>
    autoFilledFields.has(field)
      ? 'border-[#FF7A00] ring-2 ring-[#FF7A00]/20 bg-[#FF7A00]/[0.03]'
      : '';

  const clearAiFlag = (field: string) => {
    if (!autoFilledFields.has(field)) return;
    setAutoFilledFields((prev) => {
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  // ---- 100% Offline Local Datasheet / Catalogue Import (NO API KEY) ----
  const handleDatasheetUpload = async (file: File) => {
    setAiError(null);
    setImportProgressLabel('Lecture locale du fichier...');
    setImportProgressPct(5);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) {
      setAiError('Format non supporté. Importez un PDF, PNG ou JPG.');
      return;
    }

    setAiLoading(true);
    try {
      const result = await parseCatalogFileLocally(file, (label, pct) => {
        setImportProgressLabel(label);
        setImportProgressPct(pct);
      });

      setTechSheetUrl(result.techSheetUrl);
      setTechSheetName(result.techSheetName);
      setTechSheetMime(result.techSheetMime);
      setTechSheetSize(file.size);

      if (result.unreadable || result.products.length === 0) {
        setAiError('Fichier non lisible, remplissez manuellement');
        showToast('Fichier non lisible, remplissez manuellement', 'info');
        return;
      }

      // Multiple products detected -> launch Bulk Smart Import review screen
      if (result.products.length > 1 && onBulkExtracted) {
        showToast(`${result.products.length} produits trouvés dans le fichier`, 'success');
        onBulkExtracted(result.products, file.name);
        return;
      }

      // Single product detected -> directly fill this form with extracted fields
      const ex = result.products[0].product;
      const filled = new Set<string>();

      if (ex.name) {
        setName(ex.name);
        filled.add('name');
      }
      if (ex.brand) {
        const b = ex.brand;
        setBrands((prev) => (prev.includes(b) ? prev : [...prev, b]));
        setBrand(b);
        filled.add('brand');
      }
      if (ex.category) {
        setCategory(ex.category);
        filled.add('category');
      }
      if (ex.subCategory) {
        setSubCategory(ex.subCategory);
        filled.add('subCategory');
      }
      if (ex.gradeType) {
        setOilType(ex.gradeType);
        filled.add('oilType');
      }
      if (ex.viscosityGrades) {
        setViscosityGrade(ex.viscosityGrades);
        filled.add('viscosityGrade');
      }
      if (ex.specs) {
        setNormes(ex.specs.split(',').map((s) => s.trim()).filter(Boolean));
        filled.add('normes');
      }
      if (ex.availablePacks) {
        setPacks(ex.availablePacks.split(',').map((s) => s.trim()).filter(Boolean));
        filled.add('packs');
      }
      if (Array.isArray(ex.compatibility) && ex.compatibility.length > 0) {
        setCompatibility(ex.compatibility);
        filled.add('compatibility');
      }
      if (ex.description) {
        setDescription(ex.description);
        filled.add('description');
      }
      if (ex.barcode) {
        setBarcode(ex.barcode);
        checkDuplicateBarcode(ex.barcode, false);
        filled.add('barcode');
      }
      if (ex.size) {
        setSize(mapToProductSize(ex.size));
        filled.add('size');
      }
      if (ex.unit) {
        setUnit(ex.unit);
        filled.add('unit');
      }
      if (ex.salePrice && ex.salePrice > 0) {
        setSalePrice(ex.salePrice);
      }
      if (ex.image) {
        const extractedSize = ex.size ? mapToProductSize(ex.size) : size;
        const extractedImg: ProductGalleryImage = {
          id: `img-${Date.now()}`,
          size: extractedSize,
          url: ex.image,
          originalUrl: ex.image,
          isPrimary: true,
        };
        setImages((prev) => [
          extractedImg,
          ...prev.map((item) => ({ ...item, isPrimary: false })),
        ]);
        setOriginalImage(ex.image);
        setImage(ex.image);
      }

      setAutoFilledFields(filled);
      showToast('1 produit extrait — vérifiez les champs', 'success');
    } catch {
      setAiError('Fichier non lisible, remplissez manuellement');
      showToast('Fichier non lisible, remplissez manuellement', 'info');
    } finally {
      setAiLoading(false);
      setImportProgressLabel('');
      setImportProgressPct(0);
    }
  };

  // ---- Gallery & Safe Image Helpers (zero deformation) ----
  const syncPrimaryFromGallery = (list: ProductGalleryImage[]) => {
    const primary = list.find((i) => i.isPrimary) || list[0] || null;
    setImage(primary?.url || '');
    setOriginalImage(primary?.originalUrl || primary?.url || '');
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Lecture impossible'));
      reader.readAsDataURL(file);
    });

  const handleGalleryUpload = async (
    file: File,
    targetSize: string,
    replaceId: string | null = null,
    forcePrimary = false
  ) => {
    if (!file.type.startsWith('image/')) {
      showToast('Veuillez choisir un fichier image (PNG, JPG, WebP)', 'error');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (replaceId) {
        let updatedSize = targetSize;
        setImages((prev) => {
          const next = prev.map((img) => {
            if (img.id === replaceId) {
              updatedSize = img.size;
              return { ...img, url: dataUrl, originalUrl: dataUrl };
            }
            return img;
          });
          syncPrimaryFromGallery(next);
          return next;
        });
        setImageEditorTarget({
          id: replaceId,
          originalUrl: dataUrl,
          currentUrl: dataUrl,
          size: updatedSize,
        });
      } else {
        const newId = `img-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        setImages((prev) => {
          const shouldBePrimary = forcePrimary || prev.length === 0;
          const base = shouldBePrimary
            ? prev.map((img) => ({ ...img, isPrimary: false }))
            : prev;
          const next = [
            ...base,
            {
              id: newId,
              size: targetSize,
              url: dataUrl,
              originalUrl: dataUrl,
              isPrimary: shouldBePrimary,
            },
          ];
          syncPrimaryFromGallery(next);
          return next;
        });
        setImageEditorTarget({
          id: newId,
          originalUrl: dataUrl,
          currentUrl: dataUrl,
          size: targetSize,
        });
      }
      showToast('Image ajoutée — vérifiez le détourage ou gardez l’originale', 'info');
    } catch {
      showToast('Erreur lors du chargement de l’image', 'error');
    }
  };

  const handleImageFile = (file: File) => {
    const existingPrimary = images.find((i) => i.isPrimary) || images[0] || null;
    handleGalleryUpload(
      file,
      existingPrimary?.size || size,
      existingPrimary?.id || null,
      true
    );
  };

  const handleSetPrimaryImage = (id: string) => {
    setImages((prev) => {
      const next = prev.map((img) => ({ ...img, isPrimary: img.id === id }));
      syncPrimaryFromGallery(next);
      return next;
    });
    showToast('Image principale définie', 'success');
  };

  const handleRemoveGalleryImage = (id: string) => {
    setImages((prev) => {
      const filtered = prev.filter((img) => img.id !== id);
      if (filtered.length > 0 && !filtered.some((img) => img.isPrimary)) {
        filtered[0] = { ...filtered[0], isPrimary: true };
      }
      syncPrimaryFromGallery(filtered);
      return filtered;
    });
  };

  const handleReorderImages = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    setImages((prev) => {
      const next = [...prev];
      const fromIdx = next.findIndex((i) => i.id === fromId);
      const toIdx = next.findIndex((i) => i.id === toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleDedicatedSheetFile = async (file: File) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) {
      showToast('Format non supporté. Déposez un PDF ou une image.', 'error');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setTechSheetUrl(dataUrl);
      setTechSheetName(file.name);
      setTechSheetMime(isPdf ? 'application/pdf' : file.type || 'image/png');
      setTechSheetSize(file.size);
      showToast('Fiche technique ajoutée', 'success');
    } catch {
      showToast('Erreur lors de la lecture du fichier', 'error');
    }
  };

  // ---- Chip toggles ----
  const toggleChip = (list: string[], setList: (v: string[]) => void, value: string, fieldKey: string) => {
    clearAiFlag(fieldKey);
    setList(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  // ---- Variants ----
  const addVariant = () => {
    setVariants((prev) => {
      const nextList = [...prev];
      // When adding the first variant row, preserve the current main size as its own row so both sizes stay visible and editable
      if (nextList.length === 0) {
        nextList.push({
          id: `var-main-${Date.now()}`,
          size,
          price: Math.max(0, Number(salePrice) || 0),
          purchasePrice: Math.max(0, Number(purchasePrice) || 0),
          stock: Math.max(0, Math.floor(Number(initialStock) || 0)),
          barcode: barcode.trim(),
          sku: sku.trim() || generateSku(brand, viscosityGrade, size),
          piecesPerCarton: Math.max(1, Math.floor(Number(piecesPerCarton) || getDefaultPiecesPerCarton(size))),
        });
      }
      const usedKeys = new Set(nextList.map((v) => normSize(v.size)));
      const nextSize = (['1L', '5L', '4L', '20L', '200L', '1.8L'].find((s) => !usedKeys.has(normSize(s))) || '1L');
      nextList.push({
        id: `var-${Date.now()}-${nextList.length}`,
        size: nextSize,
        price: 0,
        purchasePrice: 0,
        stock: 0,
        barcode: '',
        sku: generateSku(brand, viscosityGrade, nextSize),
        piecesPerCarton: getDefaultPiecesPerCarton(nextSize),
      });
      return nextList;
    });
  };

  const updateVariant = (id: string, patch: Partial<ProductVariant>) => {
    setVariants((prev) =>
      prev.map((v) => {
        if (v.id !== id) return v;
        const nextSize = patch.size ?? v.size;
        const autoPpc =
          patch.size !== undefined && patch.piecesPerCarton === undefined
            ? getDefaultPiecesPerCarton(patch.size)
            : v.piecesPerCarton;
        const next = { ...v, ...patch, size: nextSize, piecesPerCarton: patch.piecesPerCarton ?? autoPpc };
        if (normSize(next.size) === normSize(size)) {
          if (patch.price !== undefined && canEditPrices) setSalePrice(Math.max(0, Number(patch.price) || 0));
          if (patch.purchasePrice !== undefined && canEditPrices)
            setPurchasePrice(Math.max(0, Number(patch.purchasePrice) || 0));
          if (patch.piecesPerCarton !== undefined)
            setPiecesPerCarton(Math.max(1, Math.floor(Number(patch.piecesPerCarton) || 1)));
          if (patch.sku !== undefined) setSku(patch.sku);
          if (patch.barcode !== undefined) setBarcode(patch.barcode);
        }
        return next;
      })
    );
  };

  const performRemoveVariant = (id: string) => {
    setVariants((prev) => {
      const next = prev.filter((v) => v.id !== id);
      if (next.length > 0 && !next.some((v) => normSize(v.size) === normSize(size))) {
        const first = next[0];
        setSize(mapToProductSize(first.size));
        if (canEditPrices) {
          setSalePrice(Math.max(0, Number(first.price) || 0));
          setPurchasePrice(Math.max(0, Number(first.purchasePrice) || 0));
        }
      }
      return next;
    });
  };

  const removeVariant = (id: string) => {
    const found = variants.find((v) => v.id === id) || null;
    if (found) setVariantToDelete(found);
  };

  // ---- Quick Add Brand / Supplier ----
  const handleAddBrand = () => {
    const clean = newBrandName.trim();
    if (!clean) return;
    setBrands((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setBrand(clean);
    setNewBrandName('');
    setShowNewBrand(false);
  };

  const handleAddSupplier = () => {
    if (!newSupName.trim()) {
      showToast('Nom du fournisseur requis', 'error');
      return;
    }
    const sup: Supplier = {
      id: `sup-${Date.now()}`,
      name: newSupName.trim(),
      phone: newSupPhone.trim() || '—',
      city: newSupCity.trim() || 'Marrakech',
      products: [],
      amountWeOwe: 0,
      lastOrderDate: todayDate(),
      rating: 4,
    };
    setState((prev) => ({ ...prev, suppliers: [sup, ...prev.suppliers] }));
    setSupplierName(sup.name);
    setNewSupName('');
    setNewSupPhone('');
    setNewSupCity('Marrakech');
    setShowNewSupplier(false);
    showToast('Fournisseur ajouté', 'success');
  };

  // ---- Save ----
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = 'Le nom du produit est obligatoire.';
    if (isOwner && !category.trim()) nextErrors.category = 'La catégorie est obligatoire.';
    if (!unit.trim()) nextErrors.unit = "L'unité est obligatoire.";
    if (salePrice < 0) {
      nextErrors.salePrice = 'Le prix de vente ne peut pas être négatif.';
    }

    const dup = checkDuplicateBarcode(barcode, false);
    if (dup) nextErrors.barcode = `Ce produit existe déjà (${dup.name}).`;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      showToast('Veuillez corriger les champs obligatoires', 'error');
      bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (isEditing && !draftMode) {
      setConfirmSaveOpen(true);
      return;
    }
    executeSave();
  };

  const executeSave = () => {

    const rawStockToSave = Math.max(0, Math.floor(Number(initialStock) || 0));
    const cleanedVariantsInput = variants
      .filter((v) => Boolean(v.size && v.size.trim()))
      .map((v) => ({
        ...v,
        size: v.size.trim(),
        price: Math.max(0, Number(v.price) || 0),
        purchasePrice:
          v.purchasePrice !== undefined ? Math.max(0, Number(v.purchasePrice) || 0) : 0,
        stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        barcode: (v.barcode || '').trim(),
        sku: (v.sku || '').trim() || undefined,
        piecesPerCarton: Math.max(
          1,
          Math.floor(Number(v.piecesPerCarton) || getDefaultPiecesPerCarton(v.size))
        ),
      }));

    // Respect edit_prices permission for existing variants
    const prevVariantsList = Array.isArray(initialProduct.variants) ? initialProduct.variants : [];
    const resolvedInputVariants = cleanedVariantsInput.map((v) => {
      if (canEditPrices || !isEditing) return v;
      const oldV =
        prevVariantsList.find((pv) => pv.id === v.id) ||
        prevVariantsList.find((pv) => normSize(pv.size) === normSize(v.size));
      if (!oldV) return v;
      return {
        ...v,
        price: Math.max(0, Number(oldV.price) || 0),
        purchasePrice:
          oldV.purchasePrice !== undefined ? Math.max(0, Number(oldV.purchasePrice) || 0) : v.purchasePrice,
      };
    });

    const sumVariantStock = resolvedInputVariants.reduce(
      (sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)),
      0
    );
    const totalStockToSave =
      resolvedInputVariants.length > 0 ? sumVariantStock : rawStockToSave;
    const effectiveStatus: ProductStatus =
      productStatus === 'Archivé'
        ? 'Caché'
        : productStatus === 'Brouillon'
          ? 'Brouillon'
          : 'Affiché';
    const effectiveProductStatus =
      totalStockToSave === 0 && productStatus === 'Actif'
        ? 'Rupture'
        : productStatus;

    const prevShop = initialProduct.stockShop || 0;
    const prevWh = initialProduct.stockWarehouse || 0;
    const prevTotal = prevShop + prevWh;

    let shopStock = 0;
    let whStock = 0;
    if (isEditing) {
      if (totalStockToSave === prevTotal) {
        shopStock = prevShop;
        whStock = prevWh;
      } else if (location === 'Magasin') {
        shopStock = Math.max(0, totalStockToSave - prevWh);
        whStock = Math.max(0, totalStockToSave - shopStock);
      } else {
        whStock = Math.max(0, totalStockToSave - prevShop);
        shopStock = Math.max(0, totalStockToSave - whStock);
      }
    } else {
      shopStock = location === 'Magasin' ? totalStockToSave : 0;
      whStock = location === 'Magasin' ? 0 : totalStockToSave;
    }

    const defaultImg =
      size === '200L'
        ? '/assets/catalog/cat7_drum_200l.png'
        : size === '5L'
          ? '/assets/catalog/cat4_10w40.png'
          : size === '4L'
            ? '/assets/catalog/cat4_5w30.png'
            : '/assets/catalog/cat3_sae40_5l.png';

    const creator = currentUser?.name || 'Youssef';
    const ts = nowTimestamp();

    const resolvedPrimaryImg = images.find((i) => i.isPrimary) || images[0] || null;
    const syncedVariants: ProductVariant[] = resolvedInputVariants.map((v) => {
      const matchImg = images.find((img) => normSize(img.size) === normSize(v.size));
      return matchImg ? { ...v, image: matchImg.url } : v;
    });

    // Ensure main product size stays aligned with one of the saved variants when variants exist
    const mainVariant =
      syncedVariants.find((v) => normSize(v.size) === normSize(size)) ||
      syncedVariants[0];
    const resolvedSize: ProductSize = mainVariant
      ? mapToProductSize(mainVariant.size)
      : size;
    const resolvedSalePrice = mainVariant
      ? Math.max(0, Number(mainVariant.price) || 0)
      : Math.max(0, Number(salePrice) || 0);
    const resolvedPurchasePrice = mainVariant
      ? Math.max(0, Number(mainVariant.purchasePrice ?? purchasePrice) || 0)
      : Math.max(0, Number(purchasePrice) || 0);
    const resolvedSku =
      (mainVariant?.sku && mainVariant.sku.trim()) ||
      sku.trim() ||
      generateSku(brand, viscosityGrade, resolvedSize);
    const resolvedBarcode =
      (mainVariant?.barcode && mainVariant.barcode.trim()) || barcode.trim();

    // Sync availablePacks to include all variant sizes without losing custom pack labels
    const mergedPacks = [...packs];
    syncedVariants.forEach((v) => {
      if (!mergedPacks.some((pk) => normSize(pk) === normSize(v.size))) {
        mergedPacks.push(v.size);
      }
    });

    const productPayload: Partial<Product> = {
      name: name.trim(),
      sku: resolvedSku,
      barcode: resolvedBarcode,
      brand: brand.trim(),
      category: category.trim() || 'Huile Moteur',
      subCategory,
      size: resolvedSize,
      unit,
      piecesPerCarton: mainVariant?.piecesPerCarton
        ? Math.max(1, Math.floor(mainVariant.piecesPerCarton))
        : Math.max(1, Math.floor(Number(piecesPerCarton) || getDefaultPiecesPerCarton(resolvedSize))),
      gradeType: oilType,
      viscosityGrades: viscosityGrade,
      availablePacks: mergedPacks.join(', '),
      specs: normes.join(', '),
      compatibility,
      variants: syncedVariants,
      techSheetUrl: techSheetUrl || undefined,
      techSheetName: techSheetName || undefined,
      techSheetMime: techSheetMime || undefined,
      techSheetSize: techSheetUrl && techSheetSize ? techSheetSize : undefined,
      techSheetVisibility: techSheetUrl ? techSheetVisibility : undefined,
      purchasePrice: canEditPrices ? resolvedPurchasePrice : initialProduct.purchasePrice || 0,
      salePrice: canEditPrices ? resolvedSalePrice : initialProduct.salePrice || 0,
      tvaRate: isOwner ? tvaRate : initialProduct.tvaRate ?? 20,
      promoPrice: isOwner && promoPrice ? Number(promoPrice) : undefined,
      promoStart: isOwner && promoStart ? promoStart : undefined,
      promoEnd: isOwner && promoEnd ? promoEnd : undefined,
      stockShop: shopStock,
      stockWarehouse: whStock,
      stockAlertThreshold: Math.max(0, Number(stockAlertThreshold) || 5),
      stockMin: Math.max(0, Number(stockMin) || 0),
      location,
      supplierName: isOwner ? supplierName : initialProduct.supplierName,
      batchNumber: batchNumber.trim(),
      expiryDate: expiryDate || undefined,
      manufactureDate: manufactureDate || undefined,
      shelfLocation: shelfLocation.trim() || undefined,
      visibleInSales,
      featured,
      productStatus: effectiveProductStatus,
      status: effectiveStatus,
      description: description.trim(),
      image: resolvedPrimaryImg?.url || image || defaultImg,
      images: images.length > 0 ? images : undefined,
    };

    if (draftMode && onSaveDraft) {
      onSaveDraft({
        ...productPayload,
        stockShop: location === 'Magasin' ? totalStockToSave : 0,
        stockWarehouse: location === 'Magasin' ? 0 : totalStockToSave,
      });
      return;
    }

    if (isEditing && initialProduct.id) {
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === initialProduct.id
            ? {
                ...p,
                ...productPayload,
                stockShop: shopStock,
                stockWarehouse: whStock,
                history: [
                  {
                    id: `ph-${Date.now()}`,
                    date: ts,
                    by: creator,
                    action: 'Modifié',
                    details: `Prix: ${productPayload.salePrice} DH · Stock: ${shopStock + whStock}`,
                  },
                  ...p.history,
                ],
              }
            : p
        ),
      }));
      addSecurityLog('Modification Produit', productPayload.name || '');
      showToast('Produit mis à jour', 'success');
    } else {
      const newProduct: Product = {
        id: `p-${Date.now()}`,
        sku: productPayload.sku || `MOT-${Date.now().toString().slice(-4)}`,
        barcode: productPayload.barcode || '',
        name: productPayload.name || '',
        brand: productPayload.brand,
        category: productPayload.category || 'Huile Moteur',
        subCategory: productPayload.subCategory,
        size: (productPayload.size || '5L') as ProductSize,
        unit: productPayload.unit,
        gradeType: productPayload.gradeType,
        viscosityGrades: productPayload.viscosityGrades,
        availablePacks: productPayload.availablePacks,
        specs: productPayload.specs,
        compatibility: productPayload.compatibility,
        variants: productPayload.variants,
        techSheetUrl: productPayload.techSheetUrl,
        techSheetName: productPayload.techSheetName,
        techSheetMime: productPayload.techSheetMime,
        techSheetSize: productPayload.techSheetSize,
        techSheetVisibility: productPayload.techSheetVisibility,
        purchasePrice: productPayload.purchasePrice || 0,
        salePrice: productPayload.salePrice || 0,
        tvaRate: productPayload.tvaRate,
        promoPrice: productPayload.promoPrice,
        promoStart: productPayload.promoStart,
        promoEnd: productPayload.promoEnd,
        stockShop: shopStock,
        stockWarehouse: whStock,
        stockDamaged: 0,
        stockAlertThreshold: productPayload.stockAlertThreshold,
        stockMin: productPayload.stockMin,
        location: productPayload.location,
        supplierName: productPayload.supplierName,
        batchNumber: productPayload.batchNumber,
        expiryDate: productPayload.expiryDate,
        manufactureDate: productPayload.manufactureDate,
        shelfLocation: productPayload.shelfLocation,
        visibleInSales: productPayload.visibleInSales,
        featured: productPayload.featured,
        productStatus: productPayload.productStatus,
        isNew: true,
        status: effectiveStatus,
        description: productPayload.description || '',
        image: productPayload.image || defaultImg,
        images: productPayload.images,
        soldThisMonth: 0,
        history: [
          {
            id: `ph-${Date.now()}`,
            date: ts,
            by: creator,
            action: `Créé par ${creator}`,
            details: `${ts} · Stock initial: ${totalStockToSave} · Prix: ${productPayload.salePrice} DH`,
          },
        ],
      };

      const createdMovements =
        Array.isArray(newProduct.variants) && newProduct.variants.length > 0
          ? newProduct.variants
              .filter((v) => v.stock > 0)
              .map((v, idx) => ({
                id: `sm-${Date.now()}-${idx}`,
                type: 'IN' as const,
                productId: newProduct.id,
                productName: `${newProduct.name} (${v.size})`,
                size: v.size,
                qty: v.stock,
                unitPrice: v.purchasePrice || v.price || newProduct.purchasePrice || newProduct.salePrice,
                totalPrice:
                  (v.purchasePrice || v.price || newProduct.purchasePrice || newProduct.salePrice) * v.stock,
                who: creator,
                party: newProduct.supplierName || 'Stock initial',
                location,
                timestamp: ts,
                note: `Création produit — Lot ${batchNumber}`,
                motif: 'Inventaire' as const,
              }))
          : totalStockToSave > 0
            ? [
                {
                  id: `sm-${Date.now()}`,
                  type: 'IN' as const,
                  productId: newProduct.id,
                  productName: `${newProduct.name} (${newProduct.size})`,
                  size: newProduct.size,
                  qty: totalStockToSave,
                  unitPrice: newProduct.purchasePrice || newProduct.salePrice,
                  totalPrice: (newProduct.purchasePrice || newProduct.salePrice) * totalStockToSave,
                  who: creator,
                  party: newProduct.supplierName || 'Stock initial',
                  location,
                  timestamp: ts,
                  note: `Création produit — Lot ${batchNumber}`,
                  motif: 'Inventaire' as const,
                },
              ]
            : [];

      setState((prev) => ({
        ...prev,
        products: [newProduct, ...prev.products],
        stockMovements: [...createdMovements, ...prev.stockMovements],
      }));
      addSecurityLog('Création Produit', newProduct.name);
      showToast('Produit ajouté', 'success');
    }
    onClose();
  };

  const previewBgClass =
    imgPreviewMode === 'white'
      ? 'bg-white'
      : imgPreviewMode === 'card'
        ? 'bg-[#F7F8FA]'
        : 'bg-[linear-gradient(45deg,#E2E8F0_25%,transparent_25%),linear-gradient(-45deg,#E2E8F0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#E2E8F0_75%),linear-gradient(-45deg,transparent_75%,#E2E8F0_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Modifier le produit' : 'Nouveau Produit'}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          requestClose();
        }
      }}
      className={`fixed inset-0 ${draftMode ? 'z-[110]' : 'z-[90]'} bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4`}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#163063] rounded-[20px] sm:rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-4xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Sticky Header with always-visible 40x40px X button */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#0F2A4A] text-white flex items-center justify-between gap-3 shrink-0 sticky top-0 z-10">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
              {isEditing ? 'Modifier le produit' : 'Nouveau Produit'}
            </h2>
            <p className="text-[11px] sm:text-xs text-white/75 mt-0.5 truncate">
              {isOwner
                ? 'Fiche produit complète — Identité, Technique, Stock, Prix & Image'
                : 'Ajout rapide produit'}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-10 h-10 min-w-[40px] min-h-[40px] shrink-0 rounded-full bg-[#F2F4F7] hover:bg-[#E2E8F0] active:bg-[#CBD5E1] text-[#0F2A4A] border border-[#DCE3EC] shadow-sm flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Fermer"
            title="Fermer (ESC)"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6 bg-[#F8FAFC] dark:bg-[#0F2349]">
          {/* ---------- 1. IMPORT FICHE TECHNIQUE (Owner only) ---------- */}
          {isOwner && (
            <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-[10px] bg-[#FF7A00]/10 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#FF7A00]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
                      1. Import Fiche Technique / Catalogue (Local Hors-ligne)
                    </h3>
                    <p className="text-[11px] text-[#64748B]">
                      PDF multi-pages, Image ou Photo — lit TOUS les produits et extrait les images transparentes sans clé API.
                    </p>
                  </div>
                </div>
                <input
                  ref={sheetInputRef}
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleDatasheetUpload(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => sheetInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> {importProgressLabel || 'Analyse locale...'}
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" /> Importer Fiche Technique (PDF / Image / Photo / Catalogue complet)
                    </>
                  )}
                </button>
              </div>

              {aiLoading && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#0F2A4A]">
                    <span>{importProgressLabel || 'Lecture locale en cours...'}</span>
                    <span className="tabular-nums">{importProgressPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full bg-[#FF7A00] transition-all duration-300"
                      style={{ width: `${Math.max(5, importProgressPct)}%` }}
                    />
                  </div>
                </div>
              )}

              {autoFilledFields.size > 0 && (
                <div className="rounded-[12px] bg-orange-50 border border-[#FF7A00]/50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#B45309]">
                  <Sparkles className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span>Extraits de la fiche - vérifiez</span>
                  <span className="ms-auto text-[11px] font-normal">
                    ({autoFilledFields.size} champ(s) pré-remplis)
                  </span>
                </div>
              )}

              {aiError && (
                <div className="rounded-[12px] bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-red-700">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{aiError}</span>
                </div>
              )}
            </section>
          )}

          {/* ---------- EMPLOYEE COMPACT VIEW (ONLY Nom, Image, Prix Vente, Stock) ---------- */}
          {!isOwner ? (
            <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Nom du produit <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setErrors((prev) => ({ ...prev, name: '' }));
                    }}
                    placeholder="Ex: MOTORXIA 10W-40"
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  />
                  {errors.name && <p className="text-xs text-red-600 font-medium">{errors.name}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Prix Vente (DH) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Prix à compléter"
                    value={salePrice || ''}
                    disabled={!canEditPrices && Boolean(initialProduct.id)}
                    onChange={(e) => {
                      if (!canEditPrices && initialProduct.id) return;
                      setSalePrice(Number(e.target.value) || 0);
                      setErrors((prev) => ({ ...prev, salePrice: '' }));
                    }}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px] tabular-nums disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  {!errors.salePrice && (!salePrice || salePrice <= 0) && (
                    <p className="text-[11px] text-[#FF7A00] font-semibold">Prix à compléter</p>
                  )}
                  {errors.salePrice && (
                    <p className="text-xs text-red-600 font-medium">{errors.salePrice}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    {isEditing ? 'Stock Actuel' : 'Stock Initial'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={initialStock}
                    onChange={(e) => setInitialStock(Math.max(0, Number(e.target.value) || 0))}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
              </div>

              {/* Image upload for employee */}
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Image du produit
                </label>
                <div className="flex items-center gap-4">
                  <div className={`w-24 h-24 rounded-[14px] border border-[#D5DCE6] flex items-center justify-center overflow-hidden p-1.5 ${previewBgClass}`}>
                    {image ? (
                      <img src={image} alt={name || 'Produit'} className="w-auto h-auto max-w-full max-h-full object-contain" />
                    ) : (
                      <span className="text-3xl font-bold text-[#0F2A4A]/40">
                        {(name || 'P').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={imgInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="px-4 py-2 rounded-[10px] border border-[#0F2A4A] text-[#0F2A4A] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-4 h-4" /> Importer une image
                    </button>
                    {image && (
                      <button
                        type="button"
                        onClick={() => {
                          const primary = images.find((i) => i.isPrimary) || images[0];
                          setImageEditorTarget({
                            id: primary?.id || 'img-primary-init',
                            originalUrl: primary?.originalUrl || originalImage || image,
                            currentUrl: primary?.url || image,
                            size: primary?.size || size,
                          });
                        }}
                        className="px-3.5 py-2 rounded-[10px] border border-[#FF7A00] text-[#FF7A00] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" /> Ajuster / Détourer
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* ---------- 2. IDENTITÉ PRODUIT ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                    2
                  </span>
                  Identité Produit
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Nom <span className="text-red-500">*</span>
                    </label>
                    <input
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearAiFlag('name');
                        setErrors((prev) => ({ ...prev, name: '' }));
                      }}
                      placeholder="Ex: MOTORXIA Super Semi-Synth 10W-40"
                      className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${aiClass('name')} ${
                        errors.name ? 'border-red-400 ring-2 ring-red-100' : ''
                      }`}
                    />
                    {errors.name && <p className="text-red-600 font-medium">{errors.name}</p>}
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Référence / SKU</label>
                    <input
                      value={sku}
                      onChange={(e) => {
                        setSkuTouched(true);
                        setSku(e.target.value);
                      }}
                      placeholder="MOT-10W40-5L"
                      className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px] tabular-nums"
                    />
                  </div>

                  {/* Marque + Nouvelle Marque */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-[#0F2A4A] dark:text-white">
                        Marque <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowNewBrand((s) => !s)}
                        className="text-[11px] font-bold text-[#FF7A00] hover:underline cursor-pointer"
                      >
                        + Nouvelle Marque
                      </button>
                    </div>
                    <select
                      value={brand}
                      onChange={(e) => {
                        setBrand(e.target.value);
                        clearAiFlag('brand');
                      }}
                      className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${aiClass('brand')}`}
                    >
                      {brands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    {showNewBrand && (
                      <div className="flex gap-1.5 pt-1">
                        <input
                          value={newBrandName}
                          onChange={(e) => setNewBrandName(e.target.value)}
                          placeholder="Nom marque..."
                          className="mx-input flex-1 px-2.5 py-1.5 text-xs rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={handleAddBrand}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0F2A4A] text-white font-bold cursor-pointer"
                        >
                          OK
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Catégorie */}
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Catégorie <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        clearAiFlag('category');
                        setErrors((prev) => ({ ...prev, category: '' }));
                      }}
                      className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${aiClass('category')} ${
                        errors.category ? 'border-red-400 ring-2 ring-red-100' : ''
                      }`}
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      {!CATEGORY_OPTIONS.includes(category) && (
                        <option value={category}>{category}</option>
                      )}
                    </select>
                    {errors.category && <p className="text-red-600 font-medium">{errors.category}</p>}
                  </div>

                  {/* Sous-Catégorie */}
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Sous-Catégorie</label>
                    <select
                      value={subCategory}
                      onChange={(e) => {
                        setSubCategory(e.target.value);
                        clearAiFlag('subCategory');
                      }}
                      className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${aiClass('subCategory')}`}
                    >
                      {SUB_CATEGORY_OPTIONS.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Code-barres EAN */}
                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Code-barres EAN</label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={barcode}
                        onChange={(e) => {
                          setBarcode(e.target.value);
                          clearAiFlag('barcode');
                          checkDuplicateBarcode(e.target.value, false);
                          setErrors((prev) => ({ ...prev, barcode: '' }));
                        }}
                        placeholder="Ex: 6111234567890"
                        className={`mx-input flex-1 min-w-[160px] px-3 py-2 text-sm rounded-[12px] tabular-nums ${aiClass('barcode')} ${
                          duplicateProduct || errors.barcode ? 'border-red-400 ring-2 ring-red-100' : ''
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setScanOpen(true)}
                        className="px-3 py-2 rounded-[10px] border border-[#D5DCE6] bg-white text-[#0F2A4A] font-semibold inline-flex items-center gap-1 hover:bg-[#F2F4F7] cursor-pointer"
                      >
                        <ScanBarcode className="w-3.5 h-3.5" /> Scanner
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const code = generateEan13();
                          setBarcode(code);
                          checkDuplicateBarcode(code, false);
                        }}
                        className="px-3 py-2 rounded-[10px] border border-[#D5DCE6] bg-white text-[#0F2A4A] font-semibold inline-flex items-center gap-1 hover:bg-[#F2F4F7] cursor-pointer"
                      >
                        <Barcode className="w-3.5 h-3.5" /> Générer auto
                      </button>
                      <button
                        type="button"
                        onClick={() => checkDuplicateBarcode(barcode, true)}
                        className="px-3 py-2 rounded-[10px] bg-[#0F2A4A] text-white font-semibold cursor-pointer"
                      >
                        Vérifier doublon
                      </button>
                    </div>
                    {duplicateProduct && (
                      <p className="text-red-600 font-bold flex items-center gap-1 pt-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Ce produit existe déjà : {duplicateProduct.name}
                      </p>
                    )}
                  </div>

                  {/* Taille + Unité + Pièces/Carton */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="font-bold text-[#0F2A4A] dark:text-white">
                        Taille <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={size}
                        onChange={(e) => {
                          const nextSz = e.target.value as ProductSize;
                          setSize(nextSz);
                          setPiecesPerCarton(getDefaultPiecesPerCarton(nextSz));
                          clearAiFlag('size');
                        }}
                        className={`mx-input w-full px-2 py-2 text-sm rounded-[12px] ${aiClass('size')}`}
                      >
                        {SIZE_OPTIONS.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-[#0F2A4A] dark:text-white">
                        Unité <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        list="mx-product-unit-options"
                        value={unit}
                        onChange={(e) => {
                          setUnit(e.target.value);
                          clearAiFlag('unit');
                        }}
                        placeholder="PIECE, 5L, 1L, KG..."
                        className={`mx-input w-full px-2 py-2 text-sm rounded-[12px] ${aiClass('unit')}`}
                      />
                      <datalist id="mx-product-unit-options">
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u} value={u} />
                        ))}
                      </datalist>
                      {errors.unit && (
                        <p className="text-[11px] font-semibold text-red-600">{errors.unit}</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-[#0F2A4A] dark:text-white whitespace-nowrap">
                        Pcs/Carton
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={piecesPerCarton}
                        onChange={(e) => {
                          const val = Math.max(1, Math.floor(Number(e.target.value) || 1));
                          setPiecesPerCarton(val);
                          setVariants((prev) =>
                            prev.map((v) =>
                              v.size.trim().toUpperCase() === size.trim().toUpperCase()
                                ? { ...v, piecesPerCarton: val }
                                : v
                            )
                          );
                        }}
                        className="mx-input w-full px-2 py-2 text-sm rounded-[12px] tabular-nums"
                        title="Nombre de pièces par carton (ex: 1L = 12, 5L = 4, 200L = 1)"
                      />
                    </div>
                  </div>
                </div>

                {/* Variantes */}
                <div className="pt-3 border-t border-[#EEF1F5] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F2A4A] dark:text-white">
                      <Layers className="w-4 h-4 text-[#FF7A00]" />
                      Variantes / Tailles ({variants.length})
                    </div>
                    <button
                      type="button"
                      onClick={addVariant}
                      className="px-3 py-1.5 rounded-[10px] bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ajouter Variante
                    </button>
                  </div>

                  {variants.length === 0 ? (
                    <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-[11px] text-[#64748B]">
                      Ce produit a une seule taille (<strong className="text-[#0F2A4A]">{size}</strong>). Cliquez sur <strong className="text-[#FF7A00]">Ajouter Variante</strong> pour gérer plusieurs tailles (ex: 1L et 5L), chacune avec son propre prix, stock, code-barres EAN et SKU.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {variants.map((v, idx) => {
                        const missingPrice = !v.price || Number(v.price) <= 0;
                        const ppcVal =
                          v.piecesPerCarton && v.piecesPerCarton > 0
                            ? v.piecesPerCarton
                            : getDefaultPiecesPerCarton(v.size);
                        const customSizeNeeded =
                          Boolean(v.size) && !SIZE_OPTIONS.some((s) => normSize(s) === normSize(v.size));
                        return (
                          <div
                            key={v.id}
                            className={`rounded-[12px] p-3 text-xs space-y-2.5 border ${
                              missingPrice
                                ? 'bg-orange-50/70 border-[#FF7A00]/50'
                                : 'bg-[#F2F4F7] border-[#E2E8F0]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-bold text-[#0F2A4A]">
                                <span className="w-5 h-5 rounded-full bg-[#0F2A4A] text-white text-[10px] inline-flex items-center justify-center">
                                  {idx + 1}
                                </span>
                                Variante {v.size}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeVariant(v.id)}
                                className="px-2 py-1 rounded-lg text-red-600 hover:bg-red-100 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                                aria-label={`Supprimer variante ${v.size}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Supprimer</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                              <label className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase text-[#64748B]">
                                  Taille
                                </span>
                                <select
                                  value={v.size}
                                  onChange={(e) => updateVariant(v.id, { size: e.target.value })}
                                  className="mx-input w-full px-2 py-1.5 rounded-lg font-semibold"
                                >
                                  {customSizeNeeded && <option value={v.size}>{v.size}</option>}
                                  {SIZE_OPTIONS.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase text-[#64748B]">
                                  Prix Vente (DH)
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  disabled={!canEditPrices}
                                  value={v.price || ''}
                                  onChange={(e) =>
                                    updateVariant(v.id, { price: Number(e.target.value) || 0 })
                                  }
                                  placeholder={`Prix ${v.size}`}
                                  className={`mx-input w-full px-2.5 py-1.5 rounded-lg tabular-nums disabled:opacity-60 ${
                                    missingPrice ? 'border-[#FF7A00] ring-1 ring-[#FF7A00]/30' : ''
                                  }`}
                                />
                              </label>

                              <label className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase text-[#64748B]">
                                  Prix Achat (DH)
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  disabled={!canEditPrices}
                                  value={v.purchasePrice || ''}
                                  onChange={(e) =>
                                    updateVariant(v.id, {
                                      purchasePrice: Number(e.target.value) || 0,
                                    })
                                  }
                                  placeholder="Achat"
                                  className="mx-input w-full px-2.5 py-1.5 rounded-lg tabular-nums disabled:opacity-60"
                                />
                              </label>

                              <label className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase text-[#64748B]">
                                  Stock
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  value={v.stock}
                                  onChange={(e) =>
                                    updateVariant(v.id, {
                                      stock: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                    })
                                  }
                                  placeholder="0"
                                  className="mx-input w-full px-2 py-1.5 rounded-lg tabular-nums font-bold text-[#0F2A4A]"
                                />
                              </label>

                              <label className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase text-[#64748B]">
                                  Code-barres EAN
                                </span>
                                <input
                                  value={v.barcode}
                                  onChange={(e) => updateVariant(v.id, { barcode: e.target.value })}
                                  placeholder="611..."
                                  className="mx-input w-full px-2.5 py-1.5 rounded-lg tabular-nums"
                                />
                              </label>

                              <label className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase text-[#64748B]">
                                  SKU
                                </span>
                                <input
                                  value={v.sku || ''}
                                  onChange={(e) => updateVariant(v.id, { sku: e.target.value })}
                                  placeholder={generateSku(brand, viscosityGrade, v.size)}
                                  className="mx-input w-full px-2.5 py-1.5 rounded-lg tabular-nums"
                                />
                              </label>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
                              {missingPrice ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-[#C2410C]">
                                  <AlertTriangle className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                                  Prix manquant pour {v.size}
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-semibold">
                                  {v.size} · {formatMAD(v.price)} · Stock {v.stock}
                                </span>
                              )}
                              <div className="flex items-center gap-2 text-[#64748B] font-medium">
                                <span>Pcs/Ctn:</span>
                                <input
                                  type="number"
                                  min={1}
                                  value={ppcVal}
                                  onChange={(e) =>
                                    updateVariant(v.id, {
                                      piecesPerCarton: Math.max(
                                        1,
                                        Math.floor(Number(e.target.value) || 1)
                                      ),
                                    })
                                  }
                                  title={`Pièces par carton pour ${v.size}`}
                                  className="mx-input w-14 px-1.5 py-0.5 rounded-md tabular-nums text-center text-[11px]"
                                />
                                <span className="hidden sm:inline">
                                  (1 ctn = <strong className="text-[#0F2A4A]">{ppcVal}</strong>)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0F2A4A]/5 text-[11px] font-semibold text-[#0F2A4A]">
                        <span>{variants.length} variante(s) enregistrée(s)</span>
                        <span className="tabular-nums">
                          Stock total combiné :{' '}
                          <strong>
                            {variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* ---------- 3. CARACTÉRISTIQUES TECHNIQUES ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                    3
                  </span>
                  Caractéristiques Techniques
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* Type */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Type</label>
                    <div className={`flex flex-wrap gap-2 p-1 rounded-[12px] ${aiClass('oilType')}`}>
                      {OIL_TYPE_OPTIONS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setOilType(t);
                            clearAiFlag('oilType');
                          }}
                          className={`px-3.5 py-2 rounded-[10px] font-bold transition-colors cursor-pointer ${
                            oilType === t
                              ? 'bg-[#0F2A4A] text-white'
                              : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E2E8F0]'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Grade Viscosité */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Grade Viscosité
                    </label>
                    <input
                      list="mx-grade-list"
                      value={viscosityGrade}
                      onChange={(e) => {
                        setViscosityGrade(e.target.value);
                        clearAiFlag('viscosityGrade');
                      }}
                      placeholder="10W-40, 5W-30..."
                      className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${aiClass('viscosityGrade')}`}
                    />
                    <datalist id="mx-grade-list">
                      {GRADE_SUGGESTIONS.map((g) => (
                        <option key={g} value={g} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Normes chips */}
                <div className={`space-y-2 text-xs p-2 rounded-[12px] ${aiClass('normes')}`}>
                  <label className="font-bold text-[#0F2A4A] dark:text-white">Normes</label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(new Set([...NORMES_PRESETS, ...normes])).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => toggleChip(normes, setNormes, n, 'normes')}
                        className={`px-2.5 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                          normes.includes(n)
                            ? 'bg-[#FF7A00] text-white'
                            : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 max-w-xs">
                    <input
                      value={customNorme}
                      onChange={(e) => setCustomNorme(e.target.value)}
                      placeholder="Ajouter une norme..."
                      className="mx-input flex-1 px-2.5 py-1.5 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customNorme.trim()) return;
                        if (!normes.includes(customNorme.trim())) {
                          setNormes([...normes, customNorme.trim()]);
                        }
                        setCustomNorme('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0F2A4A] text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Packs chips */}
                <div className={`space-y-2 text-xs p-2 rounded-[12px] ${aiClass('packs')}`}>
                  <label className="font-bold text-[#0F2A4A] dark:text-white">Packs</label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(new Set([...PACKS_PRESETS, ...packs])).map((pk) => (
                      <button
                        key={pk}
                        type="button"
                        onClick={() => toggleChip(packs, setPacks, pk, 'packs')}
                        className={`px-2.5 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                          packs.includes(pk)
                            ? 'bg-[#0F2A4A] text-white'
                            : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        {pk}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 max-w-xs">
                    <input
                      value={customPack}
                      onChange={(e) => setCustomPack(e.target.value)}
                      placeholder="Ajouter un pack..."
                      className="mx-input flex-1 px-2.5 py-1.5 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customPack.trim()) return;
                        if (!packs.includes(customPack.trim())) {
                          setPacks([...packs, customPack.trim()]);
                        }
                        setCustomPack('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0F2A4A] text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Compatibilité Véhicules */}
                <div className={`space-y-2 text-xs p-2 rounded-[12px] ${aiClass('compatibility')}`}>
                  <label className="font-bold text-[#0F2A4A] dark:text-white">
                    Compatibilité Véhicules
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMPATIBILITY_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleChip(compatibility, setCompatibility, c, 'compatibility')}
                        className={`px-3 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                          compatibility.includes(c)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-1 text-xs">
                  <label className="font-bold text-[#0F2A4A] dark:text-white">Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      clearAiFlag('description');
                    }}
                    placeholder="Description technique et avantages produit..."
                    className={`mx-input w-full px-3 py-2.5 text-sm rounded-[12px] ${aiClass('description')}`}
                  />
                </div>
              </section>

              {/* ---------- 4. STOCK & TRAÇABILITÉ ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                    4
                  </span>
                  Stock &amp; Traçabilité
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      {variants.length > 0
                        ? 'Stock Total (auto)'
                        : isEditing
                          ? 'Stock Actuel'
                          : 'Stock Initial'}{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={variants.length > 0}
                      value={
                        variants.length > 0
                          ? variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0)
                          : initialStock
                      }
                      onChange={(e) => setInitialStock(Math.max(0, Number(e.target.value) || 0))}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums disabled:bg-[#F2F4F7] disabled:text-[#0F2A4A] disabled:font-bold"
                    />
                    {variants.length > 0 && (
                      <p className="text-[10px] text-[#64748B]">
                        Somme auto des variantes ({variants.map((v) => `${v.size}: ${v.stock}`).join(' · ')})
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Seuil Alerte</label>
                    <input
                      type="number"
                      min={0}
                      value={stockAlertThreshold}
                      onChange={(e) =>
                        setStockAlertThreshold(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Stock Minimum</label>
                    <input
                      type="number"
                      min={0}
                      value={stockMin}
                      onChange={(e) => setStockMin(Math.max(0, Number(e.target.value) || 0))}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Lieu <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={location}
                      onChange={(e) => setLocation(e.target.value as StockLocation)}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    >
                      {LOCATION_OPTIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Fournisseur + Nouveau */}
                  <div className="sm:col-span-2 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-[#0F2A4A] dark:text-white">
                        Fournisseur <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowNewSupplier((s) => !s)}
                        className="text-[11px] font-bold text-[#FF7A00] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Nouveau
                      </button>
                    </div>
                    <select
                      value={supplierName}
                      onChange={(e) => setSupplierName(e.target.value)}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    >
                      <option value="">— Sélectionner —</option>
                      {state.suppliers.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name} ({s.city})
                        </option>
                      ))}
                    </select>
                    {showNewSupplier && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1.5 p-2.5 rounded-xl bg-[#F2F4F7]">
                        <input
                          value={newSupName}
                          onChange={(e) => setNewSupName(e.target.value)}
                          placeholder="Nom *"
                          className="mx-input px-2 py-1.5 rounded-lg"
                        />
                        <input
                          value={newSupPhone}
                          onChange={(e) => setNewSupPhone(e.target.value)}
                          placeholder="Téléphone"
                          className="mx-input px-2 py-1.5 rounded-lg"
                        />
                        <div className="flex gap-1">
                          <input
                            value={newSupCity}
                            onChange={(e) => setNewSupCity(e.target.value)}
                            placeholder="Ville"
                            className="mx-input flex-1 min-w-0 px-2 py-1.5 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={handleAddSupplier}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FF7A00] text-white font-bold cursor-pointer"
                          >
                            OK
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">N° Lot / Batch</label>
                    <input
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Emplacement Rayon
                    </label>
                    <input
                      value={shelfLocation}
                      onChange={(e) => setShelfLocation(e.target.value)}
                      placeholder="Ex: Rayon A - Étagère 2"
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Date Expiration / Péremption
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className={`mx-input w-full px-3 py-2 text-sm rounded-[12px] ${
                        expiryAlert ? 'border-amber-400 ring-2 ring-amber-100' : ''
                      }`}
                    />
                    {expiryAlert && (
                      <p className="text-amber-700 font-semibold flex items-center gap-1 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#FF7A00]" />
                        Attention : expiration dans moins de 6 mois !
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Date Fabrication (optionnel)
                    </label>
                    <input
                      type="date"
                      value={manufactureDate}
                      onChange={(e) => setManufactureDate(e.target.value)}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    />
                  </div>
                </div>
              </section>

              {/* ---------- 5. PRIX & MARGE ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                    5
                  </span>
                  Prix &amp; Marge
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Prix Achat (DH) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={!canEditPrices}
                      value={purchasePrice || ''}
                      onChange={(e) => {
                        const nextPurchase = Number(e.target.value) || 0;
                        setPurchasePrice(nextPurchase);
                        setVariants((prev) =>
                          prev.map((v) =>
                            normSize(v.size) === normSize(size)
                              ? { ...v, purchasePrice: nextPurchase }
                              : v
                          )
                        );
                      }}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">TVA</label>
                    <select
                      value={tvaRate}
                      onChange={(e) => setTvaRate(Number(e.target.value))}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    >
                      <option value={20}>20%</option>
                      <option value={10}>10%</option>
                      <option value={0}>0%</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Prix Vente (DH) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={!canEditPrices}
                      placeholder="Prix à compléter"
                      value={salePrice || ''}
                      onChange={(e) => {
                        const nextSale = Number(e.target.value) || 0;
                        setSalePrice(nextSale);
                        setVariants((prev) =>
                          prev.map((v) =>
                            normSize(v.size) === normSize(size)
                              ? { ...v, price: nextSale }
                              : v
                          )
                        );
                        setErrors((prev) => ({ ...prev, salePrice: '' }));
                      }}
                      className={`mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums disabled:opacity-60 ${
                        errors.salePrice
                          ? 'border-red-400 ring-2 ring-red-100'
                          : !salePrice || salePrice <= 0
                            ? 'border-[#FF7A00] ring-1 ring-[#FF7A00]/30'
                            : ''
                      }`}
                    />
                    {!errors.salePrice && (!salePrice || salePrice <= 0) && (
                      <p className="text-[11px] text-[#C2410C] font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-[#FF7A00] shrink-0" />
                        Prix manquant pour {size}
                      </p>
                    )}
                    {errors.salePrice && (
                      <p className="text-red-600 font-medium">{errors.salePrice}</p>
                    )}
                  </div>

                  {/* Live Margin Badge */}
                  <div
                    className={`rounded-[12px] px-3 py-2 border flex flex-col justify-center ${
                      isGoodMargin
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-orange-50 border-orange-200 text-[#B45309]'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase opacity-80">
                      Marge auto live
                    </span>
                    <span className="text-sm font-bold tabular-nums">
                      {formatMAD(marginDh)} ({marginPct}%)
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Prix Promo (DH)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={promoPrice}
                      onChange={(e) => setPromoPrice(e.target.value)}
                      placeholder="Optionnel"
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Début Promo</label>
                    <input
                      type="date"
                      value={promoStart}
                      onChange={(e) => setPromoStart(e.target.value)}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Fin Promo</label>
                    <input
                      type="date"
                      value={promoEnd}
                      onChange={(e) => setPromoEnd(e.target.value)}
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    />
                  </div>
                </div>

                {variants.length > 0 && (() => {
                  const missingPrices = variants.filter((v) => !v.price || Number(v.price) <= 0);
                  return (
                    <div className="rounded-[12px] bg-[#F2F4F7] p-3 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-[#0F2A4A]">Prix Vente par Variante</div>
                        {missingPrices.length > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C2410C]">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                            Prix manquant pour {missingPrices.map((v) => v.size).join(', ')}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {variants.map((v) => {
                          const isMissing = !v.price || Number(v.price) <= 0;
                          return (
                            <span
                              key={v.id}
                              className={`px-2.5 py-1 rounded-lg border font-semibold tabular-nums ${
                                isMissing
                                  ? 'bg-orange-50 border-[#FF7A00]/60 text-[#C2410C]'
                                  : 'bg-white border-[#DCE3EC] text-[#0F2A4A]'
                              }`}
                            >
                              {v.size}:{' '}
                              {isMissing ? (
                                <span>Prix manquant pour {v.size}</span>
                              ) : (
                                <span className="text-[#FF7A00]">{formatMAD(v.price)}</span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* ---------- 6. IMAGES DU PRODUIT (GALERIE PAR TAILLE, SANS DÉFORMATION) ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                        6
                      </span>
                      Images du Produit
                    </h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Proportions originales garanties (aucune déformation) · Ajoutez une image par taille et glissez pour réorganiser.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-[#F2F4F7] p-1 rounded-[10px] text-[11px] font-semibold">
                    {(
                      [
                        { k: 'checker', label: 'Transparent' },
                        { k: 'white', label: 'Blanc' },
                        { k: 'card', label: 'Carte' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.k}
                        type="button"
                        onClick={() => setImgPreviewMode(m.k)}
                        className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                          imgPreviewMode === m.k
                            ? 'bg-[#0F2A4A] text-white'
                            : 'text-[#0F2A4A]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Hidden file inputs */}
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageFile(f);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={variantImgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      handleGalleryUpload(f, pendingUploadSize, replacingImageId, false);
                    }
                    setReplacingImageId(null);
                    e.target.value = '';
                  }}
                />

                {/* Image Principale Preview */}
                <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4 items-center">
                  {imgPreviewMode === 'card' ? (
                    <div className="bg-white rounded-[16px] border border-[#E8ECF1] shadow-sm overflow-hidden">
                      <div className="h-[155px] bg-[#F7F8FA] p-3 flex items-center justify-center">
                        {primaryGalleryImg?.url || image ? (
                          <img
                            src={primaryGalleryImg?.url || image}
                            alt={name || 'Aperçu'}
                            className="w-auto h-auto max-w-full max-h-full object-contain"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-[#0F2A4A]/10 text-[#0F2A4A] text-2xl font-bold flex items-center justify-center">
                            {(name || 'M').charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F2A4A] truncate">
                            {name || 'Nom du produit'}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0F2A4A]/10 text-[#0F2A4A] shrink-0">
                            {primaryGalleryImg?.size || size}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#FF7A00] mt-0.5">
                          {formatMAD(salePrice || 0)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingImg(true);
                      }}
                      onDragLeave={() => setIsDraggingImg(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingImg(false);
                        const f = e.dataTransfer.files?.[0];
                        if (f) handleImageFile(f);
                      }}
                      onClick={() => imgInputRef.current?.click()}
                      className={`h-[195px] rounded-[16px] border-2 border-dashed flex items-center justify-center overflow-hidden cursor-pointer relative p-3 transition-colors ${
                        isDraggingImg ? 'border-[#FF7A00] bg-orange-50' : 'border-[#CBD5E1]'
                      } ${previewBgClass}`}
                    >
                      {primaryGalleryImg?.url || image ? (
                        <>
                          <img
                            src={primaryGalleryImg?.url || image}
                            alt={name || 'Produit'}
                            className="w-auto h-auto max-w-full max-h-full object-contain"
                          />
                          <span className="absolute top-2.5 start-2.5 px-2 py-0.5 rounded-full bg-[#FF7A00] text-white text-[10px] font-bold">
                            Principale · {primaryGalleryImg?.size || size}
                          </span>
                        </>
                      ) : (
                        <div className="text-center p-4 space-y-2">
                          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0F2A4A] text-white text-2xl font-bold flex items-center justify-center">
                            {(name || 'M').charAt(0).toUpperCase()}
                          </div>
                          <div className="text-[11px] font-semibold text-[#0F2A4A]">
                            Glissez l&apos;image principale ici ou cliquez
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Primary controls & Add Image par Taille */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#0F2A4A] mb-1.5">
                        Image Principale
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => imgInputRef.current?.click()}
                          className="px-3.5 py-2 rounded-[10px] bg-[#0F2A4A] hover:bg-[#173A63] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {primaryGalleryImg || image ? 'Changer principale' : 'Importer image principale'}
                        </button>
                        {(primaryGalleryImg || image) && (
                          <button
                            type="button"
                            onClick={() => {
                              const pImg = primaryGalleryImg || {
                                id: 'img-primary-init',
                                size,
                                url: image,
                                originalUrl: originalImage || image,
                                isPrimary: true,
                              };
                              setImageEditorTarget({
                                id: pImg.id,
                                originalUrl: pImg.originalUrl || pImg.url,
                                currentUrl: pImg.url,
                                size: pImg.size,
                              });
                            }}
                            className="px-3.5 py-2 rounded-[10px] bg-[#FF7A00] hover:bg-[#E86E00] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" /> Détourer / Ajuster (Sans déformation)
                          </button>
                        )}
                      </div>
                    </div>

                    {/* + Ajouter Image par Taille */}
                    <div className="p-3 rounded-[12px] bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                      <div className="text-[11px] font-bold text-[#0F2A4A]">
                        + Ajouter Image par Taille / Variante
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={pendingUploadSize}
                          onChange={(e) => setPendingUploadSize(e.target.value)}
                          className="mx-input px-3 py-2 text-xs font-bold rounded-[10px] bg-white"
                        >
                          {GALLERY_SIZE_OPTIONS.map((sz) => (
                            <option key={sz} value={sz}>
                              Taille {sz}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setReplacingImageId(null);
                            variantImgInputRef.current?.click();
                          }}
                          className="px-3.5 py-2 rounded-[10px] border border-[#0F2A4A] bg-white hover:bg-[#0F2A4A] hover:text-white text-[#0F2A4A] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" /> Ajouter Image ({pendingUploadSize})
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Draggable Gallery Grid */}
                {images.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#0F2A4A]">
                        Galerie ({images.length} image{images.length > 1 ? 's' : ''})
                      </span>
                      <span className="text-[#64748B]">
                        Glissez les cartes pour réorganiser l&apos;ordre
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {images.map((item) => {
                        const isItemPrimary = Boolean(item.isPrimary);
                        return (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={() => setDraggedImageId(item.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (draggedImageId) handleReorderImages(draggedImageId, item.id);
                              setDraggedImageId(null);
                            }}
                            onDragEnd={() => setDraggedImageId(null)}
                            className={`rounded-[14px] border p-2.5 flex flex-col gap-2 bg-white transition-all cursor-grab active:cursor-grabbing ${
                              isItemPrimary
                                ? 'border-[#FF7A00] ring-2 ring-[#FF7A00]/20'
                                : 'border-[#E2E8F0] hover:border-[#0F2A4A]/40'
                            } ${draggedImageId === item.id ? 'opacity-50' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <GripVertical className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                                <span className="px-2 py-0.5 rounded-md bg-[#0F2A4A] text-white text-[10px] font-bold">
                                  {item.size}
                                </span>
                                {isItemPrimary && (
                                  <span className="px-2 py-0.5 rounded-md bg-[#FF7A00] text-white text-[10px] font-bold truncate">
                                    Principale
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className={`h-[120px] rounded-[10px] border border-[#E2E8F0] p-2 flex items-center justify-center overflow-hidden ${previewBgClass}`}>
                              <img
                                src={item.url}
                                alt={`${name || 'Produit'} ${item.size}`}
                                className="w-auto h-auto max-w-full max-h-full object-contain"
                              />
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                              {!isItemPrimary && (
                                <button
                                  type="button"
                                  onClick={() => handleSetPrimaryImage(item.id)}
                                  className="flex-1 min-w-[110px] px-2 py-1.5 rounded-lg bg-[#FF7A00]/10 text-[#FF7A00] hover:bg-[#FF7A00] hover:text-white transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                                >
                                  <Star className="w-3 h-3" /> Définir comme Principale
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setImageEditorTarget({
                                    id: item.id,
                                    originalUrl: item.originalUrl || item.url,
                                    currentUrl: item.url,
                                    size: item.size,
                                  })
                                }
                                className="px-2 py-1.5 rounded-lg border border-[#FF7A00]/50 text-[#FF7A00] hover:bg-[#FF7A00]/10 cursor-pointer inline-flex items-center gap-1"
                              >
                                <SlidersHorizontal className="w-3 h-3" /> Ajuster
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingUploadSize(item.size);
                                  setReplacingImageId(item.id);
                                  variantImgInputRef.current?.click();
                                }}
                                className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] text-[#0F2A4A] hover:bg-[#F2F4F7] cursor-pointer"
                              >
                                Changer
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveGalleryImage(item.id)}
                                className="px-2 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                Supprimer
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* ---------- 7. FICHE TECHNIQUE PRODUIT (PDF) ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                        7
                      </span>
                      Fiche Technique Produit (PDF)
                    </h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Section dédiée à la documentation technique officielle — contrôlez sa visibilité interne ou publique.
                    </p>
                  </div>
                  {techSheetUrl && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                        techSheetVisibility === 'public'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : techSheetVisibility === 'hidden'
                            ? 'bg-slate-100 text-slate-600 border border-slate-200'
                            : 'bg-orange-50 text-[#FF7A00] border border-orange-200'
                      }`}
                    >
                      {techSheetVisibility === 'public' ? (
                        <>
                          <Globe className="w-3 h-3" /> Public
                        </>
                      ) : techSheetVisibility === 'hidden' ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Masquée
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" /> Interne
                        </>
                      )}
                    </span>
                  )}
                </div>

                <input
                  ref={dedicatedSheetInputRef}
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleDedicatedSheetFile(f);
                    e.target.value = '';
                  }}
                />

                {!techSheetUrl ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingSheet(true);
                    }}
                    onDragLeave={() => setIsDraggingSheet(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingSheet(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleDedicatedSheetFile(f);
                    }}
                    onClick={() => dedicatedSheetInputRef.current?.click()}
                    className={`rounded-[16px] border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                      isDraggingSheet
                        ? 'border-[#FF7A00] bg-orange-50'
                        : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0F2A4A]/50'
                    }`}
                  >
                    <div className="w-11 h-11 mx-auto rounded-xl bg-[#0F2A4A]/10 text-[#0F2A4A] flex items-center justify-center mb-2.5">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-bold text-[#0F2A4A]">
                      Déposez la Fiche Technique ici
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-1">
                      PDF ou Image (PNG / JPG) — cliquez pour parcourir
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#FF7A00]/10 text-[#FF7A00] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0F2A4A] truncate">
                          {techSheetName || 'fiche-technique.pdf'}
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          {techSheetMime === 'application/pdf' ? 'PDF' : 'Image'} · {formatFileSize(techSheetSize)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setShowSheetPreview(true)}
                        className="px-3 py-1.5 rounded-[10px] bg-[#0F2A4A] text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Voir PDF
                      </button>
                      <a
                        href={techSheetUrl}
                        download={techSheetName || `fiche-${sku || 'produit'}.pdf`}
                        className="px-3 py-1.5 rounded-[10px] border border-[#0F2A4A] text-[#0F2A4A] bg-white hover:bg-[#0F2A4A]/5 inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" /> Télécharger
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setTechSheetUrl('');
                          setTechSheetName('');
                          setTechSheetMime('');
                          setTechSheetSize(0);
                          setTechSheetVisibility('internal');
                        }}
                        className="px-3 py-1.5 rounded-[10px] border border-red-200 text-red-600 bg-white hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Supprimer
                      </button>
                    </div>
                  </div>
                )}

                {/* Visibility Control */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Afficher Fiche Technique ?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    {(
                      [
                        {
                          value: 'internal' as TechSheetVisibility,
                          label: 'Interne Seulement',
                          desc: 'Admin STE BELHAJ SUD uniquement',
                          Icon: Lock,
                        },
                        {
                          value: 'public' as TechSheetVisibility,
                          label: 'Public Aussi',
                          desc: 'Visible aussi sur le site vitrine',
                          Icon: Globe,
                        },
                        {
                          value: 'hidden' as TechSheetVisibility,
                          label: 'Masquée',
                          desc: 'Enregistrée mais non affichée',
                          Icon: EyeOff,
                        },
                      ]
                    ).map((opt) => {
                      const active = techSheetVisibility === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTechSheetVisibility(opt.value)}
                          className={`p-3 rounded-[12px] border text-start transition-all cursor-pointer ${
                            active
                              ? opt.value === 'public'
                                ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/15'
                                : opt.value === 'hidden'
                                  ? 'border-slate-500 bg-slate-100 ring-2 ring-slate-400/20'
                                  : 'border-[#FF7A00] bg-orange-50 ring-2 ring-[#FF7A00]/20'
                              : 'border-[#E2E8F0] bg-white hover:border-[#0F2A4A]/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-bold text-[#0F2A4A]">
                            <opt.Icon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active
                                  ? opt.value === 'public'
                                    ? 'text-emerald-600'
                                    : opt.value === 'hidden'
                                      ? 'text-slate-600'
                                      : 'text-[#FF7A00]'
                                  : 'text-[#64748B]'
                              }`}
                            />
                            {opt.label}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-1">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* ---------- 8. VISIBILITÉ & STATUT ---------- */}
              <section className="bg-white dark:bg-[#163063] rounded-[16px] border border-[#E2E8F0] dark:border-white/10 p-4 sm:p-5 space-y-3.5">
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#0F2A4A] text-white text-[11px] flex items-center justify-center">
                    8
                  </span>
                  Visibilité &amp; Statut
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">Statut</label>
                    <select
                      value={initialStock === 0 && productStatus === 'Actif' ? 'Rupture' : productStatus}
                      onChange={(e) =>
                        setProductStatus(e.target.value as 'Actif' | 'Brouillon' | 'Archivé' | 'Rupture')
                      }
                      className="mx-input w-full px-3 py-2 text-sm rounded-[12px]"
                    >
                      <option value="Actif">Actif</option>
                      <option value="Brouillon">Brouillon</option>
                      <option value="Archivé">Archivé</option>
                      <option value="Rupture">Rupture auto</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Visible dans Ventes
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2F4F7] rounded-[12px]">
                      {[true, false].map((val) => (
                        <button
                          key={String(val)}
                          type="button"
                          onClick={() => setVisibleInSales(val)}
                          className={`py-2 rounded-[9px] font-bold cursor-pointer inline-flex items-center justify-center gap-1 ${
                            visibleInSales === val
                              ? 'bg-[#0F2A4A] text-white'
                              : 'text-[#0F2A4A]'
                          }`}
                        >
                          {val ? <CheckCircle2 className="w-3.5 h-3.5" /> : null}
                          {val ? 'Oui' : 'Non'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-[#0F2A4A] dark:text-white">
                      Produit Vedette
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2F4F7] rounded-[12px]">
                      {[true, false].map((val) => (
                        <button
                          key={String(val)}
                          type="button"
                          onClick={() => setFeatured(val)}
                          className={`py-2 rounded-[9px] font-bold cursor-pointer inline-flex items-center justify-center gap-1 ${
                            featured === val ? 'bg-[#FF7A00] text-white' : 'text-[#0F2A4A]'
                          }`}
                        >
                          {val ? <Star className="w-3.5 h-3.5" /> : null}
                          {val ? 'Oui' : 'Non'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Sticky Footer — 8. SAUVEGARDE */}
        <div className="px-6 py-4 bg-white dark:bg-[#163063] border-t border-[#E2E8F0] dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-[#64748B] hidden sm:flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5" />
            Enregistré par <strong className="text-[#0F2A4A] dark:text-white">{currentUser?.name || 'Youssef'}</strong>
          </div>
          <div className="flex items-center gap-2.5 ms-auto">
            <button
              type="button"
              onClick={requestClose}
              className="px-5 py-2.5 rounded-[12px] border border-[#CBD5E1] text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold shadow-[0_6px_18px_rgba(255,122,0,0.3)] cursor-pointer"
            >
              Sauvegarder
            </button>
          </div>
        </div>
      </form>

      {/* Barcode Scanner Modal */}
      {scanOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setScanOpen(false);
          }}
          className="fixed inset-0 z-[120] bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[20px] shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScanBarcode className="w-5 h-5 text-[#0F2A4A]" />
                <h4 className="text-sm font-bold text-[#0F2A4A]">Scanner Code-barres EAN</h4>
              </div>
              <button
                type="button"
                onClick={() => setScanOpen(false)}
                aria-label="Fermer"
                title="Fermer (ESC)"
                className="w-10 h-10 min-w-[40px] min-h-[40px] shrink-0 rounded-full bg-[#F2F4F7] hover:bg-[#E2E8F0] text-[#0F2A4A] border border-[#DCE3EC] shadow-sm flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              Saisissez le code lu par la douchette ou choisissez un code existant pour tester la détection de doublon :
            </p>
            <div className="flex gap-2">
              <input
                autoFocus
                value={manualScanCode}
                onChange={(e) => setManualScanCode(e.target.value)}
                placeholder="Ex: 6111234567890"
                className="mx-input flex-1 px-3 py-2 text-sm rounded-[10px] tabular-nums"
              />
              <button
                type="button"
                onClick={() => {
                  if (manualScanCode.trim()) {
                    setBarcode(manualScanCode.trim());
                    checkDuplicateBarcode(manualScanCode.trim(), true);
                  }
                  setManualScanCode('');
                  setScanOpen(false);
                }}
                className="px-3.5 py-2 rounded-[10px] bg-[#FF7A00] text-white text-xs font-bold cursor-pointer"
              >
                Valider
              </button>
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1.5">
              {state.products
                .filter((p) => p.barcode)
                .slice(0, 6)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setBarcode(p.barcode);
                      checkDuplicateBarcode(p.barcode, true);
                      setScanOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#F2F4F7] hover:bg-[#E2E8F0] text-xs flex justify-between cursor-pointer"
                  >
                    <span className="truncate font-semibold text-[#0F2A4A]">{p.name}</span>
                    <span className="tabular-nums text-[#64748B]">{p.barcode}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Non-Deforming Image Editor Modal (Side-by-Side + Manual Adjust) */}
      {imageEditorTarget && (
        <ProductImageEditorModal
          originalUrl={imageEditorTarget.originalUrl}
          currentUrl={imageEditorTarget.currentUrl}
          sizeLabel={imageEditorTarget.size}
          productName={name || 'Produit'}
          productPrice={salePrice || 0}
          onApply={(nextUrl, origUrl) => {
            setImages((prev) => {
              const exists = prev.some((i) => i.id === imageEditorTarget.id);
              const next = exists
                ? prev.map((img) =>
                    img.id === imageEditorTarget.id
                      ? { ...img, url: nextUrl, originalUrl: origUrl }
                      : img
                  )
                : [
                    ...prev.map((img) => ({ ...img, isPrimary: false })),
                    {
                      id: imageEditorTarget.id,
                      size: imageEditorTarget.size,
                      url: nextUrl,
                      originalUrl: origUrl,
                      isPrimary: true,
                    },
                  ];
              syncPrimaryFromGallery(next);
              return next;
            });
            setImageEditorTarget(null);
            showToast('Image enregistrée sans déformation', 'success');
          }}
          onClose={() => setImageEditorTarget(null)}
        />
      )}

      {/* In-Page PDF / Datasheet Viewer Modal */}
      {showSheetPreview && techSheetUrl && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSheetPreview(false);
          }}
          className="fixed inset-0 z-[120] bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[20px] shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0F2A4A] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  Fiche Technique — {name || 'Produit'}
                </h3>
                <p className="text-[11px] text-white/70 truncate">
                  {techSheetName || 'Document joint'} · {formatFileSize(techSheetSize)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={techSheetUrl}
                  download={techSheetName || `fiche-${sku || 'produit'}.pdf`}
                  className="px-3 py-1.5 rounded-lg bg-[#FF7A00] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Télécharger
                </a>
                <button
                  type="button"
                  onClick={() => setShowSheetPreview(false)}
                  aria-label="Fermer"
                  title="Fermer (ESC)"
                  className="w-10 h-10 min-w-[40px] min-h-[40px] shrink-0 rounded-full bg-[#F2F4F7] hover:bg-[#E2E8F0] text-[#0F2A4A] border border-[#DCE3EC] shadow-sm flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5 stroke-[2.5]" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#F2F4F7] overflow-hidden flex items-center justify-center">
              {techSheetMime === 'application/pdf' ? (
                <iframe
                  title={techSheetName || 'Fiche technique PDF'}
                  src={techSheetUrl}
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={techSheetUrl}
                  alt={techSheetName || 'Fiche technique'}
                  className="max-w-full max-h-full object-contain p-4"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Discard Changes Confirmation Dialog */}
      {showDiscardConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDiscardConfirm(false);
          }}
          className="fixed inset-0 z-[125] bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#FF7A00]/12 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#FF7A00]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                    Quitter sans enregistrer ?
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">
                    Vos modifications non enregistrées seront perdues.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                aria-label="Fermer"
                title="Fermer (ESC)"
                className="w-10 h-10 min-w-[40px] min-h-[40px] shrink-0 rounded-full bg-[#F2F4F7] hover:bg-[#E2E8F0] active:bg-[#CBD5E1] text-[#0F2A4A] border border-[#DCE3EC] shadow-sm flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDiscardConfirm(false);
                  onClose();
                }}
                className="px-5 py-2 rounded-[10px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Confirmation before deleting a variant */}
      <ConfirmActionModal
        open={Boolean(variantToDelete)}
        variant="danger"
        zIndexClass="z-[140]"
        title="Supprimer la variante ?"
        message={`Es-tu sûr de vouloir supprimer la variante ${variantToDelete?.size || ''} du produit ${name.trim() || initialProduct.name || ''} ?`}
        details={
          variantToDelete
            ? `Taille : ${variantToDelete.size} · Prix : ${formatMAD(variantToDelete.price)} · Stock : ${variantToDelete.stock}`
            : undefined
        }
        cancelLabel="Annuler"
        confirmLabel="Oui, Supprimer"
        onCancel={() => setVariantToDelete(null)}
        onConfirm={() => {
          if (variantToDelete) {
            performRemoveVariant(variantToDelete.id);
          }
          setVariantToDelete(null);
        }}
      />

      {/* Mandatory Confirmation before saving modifications to an existing product */}
      <ConfirmActionModal
        open={confirmSaveOpen}
        variant="primary"
        zIndexClass="z-[140]"
        title="Modifier le produit ?"
        message={`Es-tu sûr de vouloir modifier le produit ${name.trim() || initialProduct.name || ''} ?`}
        details="Si tu cliques Annuler, aucune modification ne sera enregistrée."
        cancelLabel="Annuler"
        confirmLabel="Oui, Modifier"
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => {
          setConfirmSaveOpen(false);
          executeSave();
        }}
      />
    </div>,
    document.body
  );
};
