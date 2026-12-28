import { Product, ProductVariant } from '../types';

export const normSize = (s?: string): string => {
  const clean = (s || '').trim().toUpperCase().replace(/\s+/g, '');
  return clean
    .replace(/LITRES?$/, 'L')
    .replace(/KILOGRAMMES?$/, 'KGS')
    .replace(/^(\d+(?:\.\d+)?)KG$/, '$1KGS')
    .replace(/GRAMMES?$/, 'GM');
};

export const isDrumSize = (size?: string): boolean => {
  const s = normSize(size);
  return s === '200L' || s === '208L' || s === '180KGS';
};

export const getDefaultPiecesPerCarton = (size?: string): number => {
  const s = normSize(size);
  if (isDrumSize(s)) return 1;
  if (s === '20L' || s === '15KGS') return 1;
  if (s === '4L' || s === '5L' || s === '5KGS') return 4;
  if (s === '1L' || s === '1.8L' || s === '500GM' || s === '1KGS') return 12;
  return 1;
};

export const resolvePiecesPerCarton = (
  product: Product | null | undefined,
  size: string
): number => {
  if (product) {
    const target = normSize(size);
    const variant = (product.variants || []).find((v) => normSize(v.size) === target);
    if (variant?.piecesPerCarton && variant.piecesPerCarton > 0) {
      return Math.max(1, Math.floor(variant.piecesPerCarton));
    }
    if (normSize(product.size) === target && product.piecesPerCarton && product.piecesPerCarton > 0) {
      return Math.max(1, Math.floor(product.piecesPerCarton));
    }
  }
  return getDefaultPiecesPerCarton(size);
};

export const findVariantBySize = (
  product: Product | null | undefined,
  size: string
): ProductVariant | undefined => {
  if (!product || !Array.isArray(product.variants)) return undefined;
  const target = normSize(size);
  return product.variants.find((v) => normSize(v.size) === target);
};

export const getVariantAvailableStock = (product: Product, size: string): number => {
  const variant = findVariantBySize(product, size);
  if (variant) return Math.max(0, Number(variant.stock) || 0);
  if (normSize(size) === normSize(product.size)) {
    return Math.max(0, (product.stockShop || 0) + (product.stockWarehouse || 0));
  }
  return 0;
};

export const formatUnitsAndCartons = (
  size: string,
  totalPieces: number,
  piecesPerCarton: number,
  explicitCartons?: number
): string => {
  const qty = Math.max(0, Math.floor(Number(totalPieces) || 0));
  const ppc = Math.max(1, Math.floor(Number(piecesPerCarton) || 1));

  if (isDrumSize(size)) {
    return `${qty} fût${qty > 1 ? 's' : ''}`;
  }

  const pieceLabel = `${qty} pièce${qty > 1 ? 's' : ''}`;
  if (ppc <= 1) return pieceLabel;

  const cartons =
    typeof explicitCartons === 'number' && explicitCartons > 0
      ? Math.floor(explicitCartons)
      : Math.floor(qty / ppc);
  const remainder = qty - cartons * ppc;

  if (cartons > 0 && remainder === 0) {
    return `${pieceLabel} (${cartons} carton${cartons > 1 ? 's' : ''})`;
  }
  if (cartons > 0 && remainder > 0) {
    return `${pieceLabel} (${cartons} carton${cartons > 1 ? 's' : ''} + ${remainder})`;
  }
  return pieceLabel;
};

export const formatCartonsFirst = (
  size: string,
  totalPieces: number,
  piecesPerCarton: number,
  explicitCartons?: number
): string => {
  const qty = Math.max(0, Math.floor(Number(totalPieces) || 0));
  const ppc = Math.max(1, Math.floor(Number(piecesPerCarton) || 1));

  if (isDrumSize(size)) {
    return `${qty} fût${qty > 1 ? 's' : ''}`;
  }
  if (ppc <= 1) {
    return `${qty} pièce${qty > 1 ? 's' : ''}`;
  }
  const cartons =
    typeof explicitCartons === 'number' && explicitCartons > 0
      ? Math.floor(explicitCartons)
      : Math.floor(qty / ppc);
  const remainder = qty - cartons * ppc;
  if (cartons > 0 && remainder === 0) {
    return `${cartons} carton${cartons > 1 ? 's' : ''} (${qty} pièce${qty > 1 ? 's' : ''})`;
  }
  return formatUnitsAndCartons(size, qty, ppc, explicitCartons);
};

export interface VariantBreakdown {
  qty: number;
  ppc: number;
  isDrum: boolean;
  cartons: number;
  remainder: number;
  barrelLitres: number;
  totalVolume: number;
  volumeUnit: 'L' | 'kg';
  pieceLabel: string;
  /** e.g. "1 carton (12) + 7 pièces seules" | "2 cartons (4×2)" | "2 barils (400L)" | "—" */
  packagingDetail: string;
  /** Compact tag: "1 ctn + 7" | "2 ctn" | "2 barils" | "0 pièce" */
  compactTag: string;
}

export const getBarrelCapacity = (size: string): number => {
  const s = normSize(size);
  if (s === '208L') return 208;
  if (s === '180KGS') return 180;
  return 200;
};

export const getVariantBreakdown = (
  size: string,
  totalPieces: number,
  piecesPerCarton: number
): VariantBreakdown => {
  const qty = Math.max(0, Math.floor(Number(totalPieces) || 0));
  const ppc = Math.max(1, Math.floor(Number(piecesPerCarton) || 1));
  const isDrum = isDrumSize(size);
  const barrelLitres = isDrum ? getBarrelCapacity(size) : 0;
  const volumeUnit: 'L' | 'kg' = normSize(size).includes('KG') ? 'kg' : 'L';

  if (isDrum) {
    const label = `${qty} baril${qty > 1 ? 's' : ''}`;
    const totalVolume = qty * barrelLitres;
    return {
      qty,
      ppc: 1,
      isDrum: true,
      cartons: 0,
      remainder: 0,
      barrelLitres,
      totalVolume,
      volumeUnit,
      pieceLabel: label,
      packagingDetail: qty > 0 ? `${label} (${totalVolume}${volumeUnit})` : '0 baril',
      compactTag: qty > 0 ? `${label} (${totalVolume}${volumeUnit})` : '0 baril',
    };
  }

  const pieceLabel = `${qty} pièce${qty > 1 ? 's' : ''}`;
  if (qty === 0) {
    return {
      qty: 0,
      ppc,
      isDrum: false,
      cartons: 0,
      remainder: 0,
      barrelLitres: 0,
      totalVolume: 0,
      volumeUnit,
      pieceLabel: '0 pièce',
      packagingDetail: ppc > 1 ? `0 carton (${ppc}/ctn)` : '0 pièce',
      compactTag: '0 pièce',
    };
  }

  if (ppc <= 1) {
    return {
      qty,
      ppc: 1,
      isDrum: false,
      cartons: 0,
      remainder: qty,
      barrelLitres: 0,
      totalVolume: 0,
      volumeUnit,
      pieceLabel,
      packagingDetail: `${qty} pièce${qty > 1 ? 's' : ''} seule${qty > 1 ? 's' : ''}`,
      compactTag: pieceLabel,
    };
  }

  const cartons = Math.floor(qty / ppc);
  const remainder = qty - cartons * ppc;

  if (cartons > 0 && remainder === 0) {
    return {
      qty,
      ppc,
      isDrum: false,
      cartons,
      remainder: 0,
      barrelLitres: 0,
      totalVolume: 0,
      volumeUnit,
      pieceLabel,
      packagingDetail:
        cartons === 1
          ? `1 carton (${ppc})`
          : `${cartons} cartons (${ppc}×${cartons})`,
      compactTag: `${cartons} ctn`,
    };
  }

  if (cartons > 0 && remainder > 0) {
    return {
      qty,
      ppc,
      isDrum: false,
      cartons,
      remainder,
      barrelLitres: 0,
      totalVolume: 0,
      volumeUnit,
      pieceLabel,
      packagingDetail: `${cartons} carton${cartons > 1 ? 's' : ''} (${ppc}${cartons > 1 ? `×${cartons}` : ''}) + ${remainder} pièce${remainder > 1 ? 's' : ''} seule${remainder > 1 ? 's' : ''}`,
      compactTag: `${cartons} ctn + ${remainder}`,
    };
  }

  return {
    qty,
    ppc,
    isDrum: false,
    cartons: 0,
    remainder: qty,
    barrelLitres: 0,
    totalVolume: 0,
    volumeUnit,
    pieceLabel,
    packagingDetail: `${qty} pièce${qty > 1 ? 's' : ''} seule${qty > 1 ? 's' : ''} (${ppc}/ctn)`,
    compactTag: `${qty} seul${qty > 1 ? 's' : ''}`,
  };
};

export interface ProductVariantStockRow {
  size: string;
  stock: number;
  piecesPerCarton: number;
  salePrice: number;
  purchasePrice: number;
  value: number;
  breakdown: VariantBreakdown;
}

export const getProductVariantStockRows = (p: Product): ProductVariantStockRow[] => {
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    return p.variants.map((v) => {
      const stock = Math.max(0, Number(v.stock) || 0);
      const ppc =
        v.piecesPerCarton && v.piecesPerCarton > 0
          ? Math.floor(v.piecesPerCarton)
          : getDefaultPiecesPerCarton(v.size);
      const purchasePrice = Math.max(
        0,
        v.purchasePrice !== undefined && v.purchasePrice > 0
          ? Number(v.purchasePrice)
          : normSize(v.size) === normSize(p.size)
            ? Number(p.purchasePrice) || 0
            : 0
      );
      const salePrice = Math.max(
        0,
        v.price !== undefined && v.price > 0
          ? Number(v.price)
          : normSize(v.size) === normSize(p.size)
            ? Number(p.salePrice) || 0
            : 0
      );
      return {
        size: v.size,
        stock,
        piecesPerCarton: ppc,
        salePrice,
        purchasePrice,
        value: stock * purchasePrice,
        breakdown: getVariantBreakdown(v.size, stock, ppc),
      };
    });
  }
  const stock = Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
  const ppc =
    p.piecesPerCarton && p.piecesPerCarton > 0
      ? Math.floor(p.piecesPerCarton)
      : getDefaultPiecesPerCarton(p.size);
  const purchasePrice = Math.max(0, Number(p.purchasePrice) || 0);
  const salePrice = Math.max(0, Number(p.salePrice) || 0);
  return [
    {
      size: p.size,
      stock,
      piecesPerCarton: ppc,
      salePrice,
      purchasePrice,
      value: stock * purchasePrice,
      breakdown: getVariantBreakdown(p.size, stock, ppc),
    },
  ];
};

export interface StockTotalsBreakdown {
  totalProducts: number;
  totalVariants: number;
  totalUnits: number;
  totalValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalCartons: number;
  totalLoosePieces: number;
  totalBarrels: number;
  bySizeSummary: Array<{ size: string; qty: number }>;
  sizeFormula: string;
  compactSizeSummary: string;
  groups: Array<{
    product: Product;
    totalStock: number;
    totalValue: number;
    isLow: boolean;
    isOut: boolean;
    variants: ProductVariantStockRow[];
  }>;
}

const SIZE_SORT_ORDER = (size: string): number => {
  const s = normSize(size);
  const map: Record<string, number> = {
    '500GM': 1,
    '1L': 2,
    '1KGS': 3,
    '1.8L': 4,
    '4L': 5,
    '5L': 6,
    '5KGS': 7,
    '15KGS': 8,
    '20L': 9,
    '180KGS': 10,
    '200L': 11,
    '208L': 12,
  };
  return map[s] ?? 99;
};

export const buildStockTotalsBreakdown = (
  products: Product[],
  lowThreshold = 10
): StockTotalsBreakdown => {
  const threshold = Math.max(1, lowThreshold);
  const bySizeMap = new Map<string, { label: string; qty: number }>();

  let totalVariants = 0;
  let totalUnits = 0;
  let totalValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalCartons = 0;
  let totalLoosePieces = 0;
  let totalBarrels = 0;

  const groups = products.map((product) => {
    const variants = getProductVariantStockRows(product).sort(
      (a, b) => SIZE_SORT_ORDER(a.size) - SIZE_SORT_ORDER(b.size)
    );
    const totalStock = variants.reduce((s, v) => s + v.stock, 0);
    const groupValue = variants.reduce((s, v) => s + v.value, 0);
    const isOut = totalStock === 0;
    const isLow = isOut || totalStock < threshold;

    totalVariants += variants.length;
    totalUnits += totalStock;
    totalValue += groupValue;
    if (isOut) outOfStockCount += 1;
    if (isLow) lowStockCount += 1;

    variants.forEach((v) => {
      if (v.breakdown.isDrum) {
        totalBarrels += v.stock;
      } else {
        totalCartons += v.breakdown.cartons;
        totalLoosePieces += v.breakdown.remainder;
      }
      if (v.stock > 0) {
        const key = normSize(v.size);
        const existing = bySizeMap.get(key);
        if (existing) {
          existing.qty += v.stock;
        } else {
          bySizeMap.set(key, { label: v.size, qty: v.stock });
        }
      }
    });

    return {
      product,
      totalStock,
      totalValue: groupValue,
      isLow,
      isOut,
      variants,
    };
  });

  const bySizeSummary = Array.from(bySizeMap.values())
    .sort((a, b) => SIZE_SORT_ORDER(a.label) - SIZE_SORT_ORDER(b.label))
    .map((entry) => ({ size: entry.label, qty: entry.qty }));

  const sizeFormula = bySizeSummary.length
    ? bySizeSummary.map((s) => `${s.qty} × ${s.size}`).join(' + ')
    : '0 unité';

  const compactSizeSummary = bySizeSummary.length
    ? bySizeSummary.map((s) => `${s.qty}×${s.size}`).join(' · ')
    : 'Aucune unité en stock';

  return {
    totalProducts: products.length,
    totalVariants,
    totalUnits,
    totalValue,
    lowStockCount,
    outOfStockCount,
    totalCartons,
    totalLoosePieces,
    totalBarrels,
    bySizeSummary,
    sizeFormula,
    compactSizeSummary,
    groups,
  };
};
