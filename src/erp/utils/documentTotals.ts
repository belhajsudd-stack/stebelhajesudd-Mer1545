import { BusinessDocument, Product } from '../types';
import { normSize } from './variantStock';

export interface ResolvedDocumentItem {
  productId: string;
  name: string;
  sku?: string;
  unit?: string;
  tvaRate?: number;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  priceRecovered?: boolean;
  missingPrice: boolean;
}

export interface ComputedDocumentFinancials {
  items: ResolvedDocumentItem[];
  subtotal: number;
  deliveryFee: number;
  tvaRate: number;
  tvaAmount: number;
  total: number;
  totalQty: number;
  hasMissingPrices: boolean;
}

export const MISSING_PRICE_MESSAGE =
  'Prix manquant - Va dans Produits et mets le prix de cette variante';

export function parseNumericValue(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function extractSizeHintFromName(name: string): string | null {
  if (!name) return null;
  const matches = Array.from(name.matchAll(/\(([^)]+)\)/g));
  if (matches.length > 0) {
    const last = matches[matches.length - 1]?.[1];
    if (last) return normSize(last);
  }
  const unitMatch = name.match(/(\d+(?:[.,]\d+)?\s*(?:litres?|litre|l|kgs?|kg|gm|g))/i);
  if (unitMatch?.[1]) return normSize(unitMatch[1]);
  return null;
}

function findMatchingProduct(
  item: { productId: string; name: string },
  products: Product[]
): Product | undefined {
  if (!products || products.length === 0) return undefined;
  if (item.productId) {
    const byId = products.find((p) => p.id === item.productId);
    if (byId) return byId;
  }
  const cleanItemName = (item.name || '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
  if (!cleanItemName) return undefined;

  const exact = products.find((p) => (p.name || '').trim().toLowerCase() === cleanItemName);
  if (exact) return exact;

  return products.find((p) => {
    const pName = (p.name || '').trim().toLowerCase();
    return pName && (cleanItemName.includes(pName) || pName.includes(cleanItemName));
  });
}

export function resolveDocumentItemUnitPrice(
  item: { productId: string; name: string; unitPrice: number | string },
  products: Product[]
): { unitPrice: number; recovered: boolean } {
  // Always check product's exact variant price first if saved item price is 0 / empty
  const existing = parseNumericValue(item.unitPrice);
  if (existing > 0) {
    return { unitPrice: existing, recovered: false };
  }

  const prod = findMatchingProduct(item, products);
  if (!prod) return { unitPrice: 0, recovered: false };

  const sizeHint = extractSizeHintFromName(item.name);

  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    if (sizeHint) {
      const exactVariant = prod.variants.find(
        (v) => normSize(v.size) === sizeHint && parseNumericValue(v.price) > 0
      );
      if (exactVariant) {
        return { unitPrice: parseNumericValue(exactVariant.price), recovered: true };
      }
      // If exact variant exists and has explicit price 0, still try fallback on same product parent salePrice only if > 0
      const exactZeroVariant = prod.variants.find((v) => normSize(v.size) === sizeHint);
      if (exactZeroVariant) {
        if (normSize(prod.size) === sizeHint && parseNumericValue(prod.salePrice) > 0) {
          return { unitPrice: parseNumericValue(prod.salePrice), recovered: true };
        }
        return { unitPrice: 0, recovered: false };
      }
    }
    const firstPriced = prod.variants.find((v) => parseNumericValue(v.price) > 0);
    if (firstPriced) {
      return { unitPrice: parseNumericValue(firstPriced.price), recovered: true };
    }
  }

  if (parseNumericValue(prod.salePrice) > 0) {
    return { unitPrice: parseNumericValue(prod.salePrice), recovered: true };
  }
  return { unitPrice: 0, recovered: false };
}

export function computeDocumentFinancials(
  doc: BusinessDocument,
  products: Product[]
): ComputedDocumentFinancials {
  const docTvaRate = Math.max(0, parseNumericValue(doc.tvaRate));
  const items: ResolvedDocumentItem[] = (doc.items || []).map((it) => {
    const qty = Math.max(0, parseNumericValue(it.qty));
    const { unitPrice, recovered } = resolveDocumentItemUnitPrice(it, products);
    const prod = findMatchingProduct(it, products);
    const lineTotal = Math.round(qty * unitPrice * 100) / 100;
    const rawUnit = (prod?.unit || '').trim().toUpperCase();
    const normalizedUnit =
      rawUnit === 'PIÈCE' || rawUnit === 'PIECES' || rawUnit === 'PIÈCES'
        ? 'PIECE'
        : rawUnit === 'LITRE' || rawUnit === 'LITRES'
          ? 'L'
          : rawUnit === 'KG' || rawUnit === 'KGS'
            ? 'KG'
            : rawUnit || 'PIECE';
    const itemTvaRate =
      typeof prod?.tvaRate === 'number' && Number.isFinite(prod.tvaRate) && prod.tvaRate >= 0
        ? prod.tvaRate
        : docTvaRate;
    return {
      productId: it.productId,
      name: it.name,
      sku: prod?.sku?.trim() || '',
      unit: normalizedUnit,
      tvaRate: itemTvaRate,
      qty,
      unitPrice,
      lineTotal,
      priceRecovered: recovered,
      missingPrice: qty > 0 && unitPrice <= 0,
    };
  });

  const itemsSum = Math.round(items.reduce((acc, it) => acc + it.lineTotal, 0) * 1000) / 1000;
  const rawSubtotal = Math.max(0, parseNumericValue(doc.subtotal));
  const subtotal = itemsSum > 0 ? itemsSum : rawSubtotal;
  const deliveryFee = Math.max(0, parseNumericValue(doc.deliveryFee));
  const tvaRate = Math.max(0, parseNumericValue(doc.tvaRate));
  const tvaAmount =
    tvaRate > 0
      ? Math.round(subtotal * (tvaRate / 100) * 100) / 100
      : Math.max(0, parseNumericValue(doc.tvaAmount));
  const total = Math.round((subtotal + deliveryFee + tvaAmount) * 100) / 100;
  const totalQty = items.reduce((acc, it) => acc + it.qty, 0);
  const hasMissingPrices = items.some((it) => it.missingPrice);

  return {
    items,
    subtotal,
    deliveryFee,
    tvaRate,
    tvaAmount,
    total,
    totalQty,
    hasMissingPrices,
  };
}
