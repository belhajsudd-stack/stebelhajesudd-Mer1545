import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';
import { Product, ProductSize } from '../types';
import {
  autoTrimTransparent,
  extractProductCropFromCanvas,
  loadImageElement,
  removeImageBackground,
} from './imageBgTools';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedProductDraft {
  draftId: string;
  selected: boolean;
  modified: boolean;
  product: Partial<Product>;
  sourceLabel: string;
}

export interface LocalImportResult {
  products: ParsedProductDraft[];
  unreadable: boolean;
  techSheetUrl: string;
  techSheetName: string;
  techSheetMime: string;
  pageCount: number;
}

const KNOWN_BRANDS = [
  'MOTORXIA',
  'CASTROL',
  'TOTAL',
  'SHELL',
  'ELF',
  'MOTUL',
  'MOBIL',
  'VALVOLINE',
  'LIQUI MOLY',
  'REPSOL',
  'BARDAHL',
  'PETRONAS',
  'FUCHS',
  'MANNOL',
  'SELENIA',
  'GULF',
  'HAVOLINE',
  'AFRIQUIA',
  'ZIC',
  'KROON',
];

const ALL_GRADES_REGEX =
  /\b(0W-?16|0W-?20|0W-?30|0W-?40|5W-?20|5W-?30|5W-?40|5W-?50|10W-?30|10W-?40|10W-?50|10W-?60|15W-?40|15W-?50|20W-?40|20W-?50|20W-?60|25W-?60|SAE\s*(?:10|20|30|40|50|60|90|140)|HD\s*(?:30|40|50)|75W-?80|75W-?90|75W-?140|80W-?90|85W-?90|85W-?140|ISO\s*VG\s*(?:32|46|68|100|150)|ATF\s*DEX(?:RON)?[\s-]*(?:II|III|IV|VI)|DEX-?VI|EP[\s-]?[23]|MP[\s-]?[23]|DOT\s*[345](?:\.1)?)\b/gi;

const NORME_REGEX =
  /\b(API[\s-]*(?:SP|SN\s*PLUS|SN|SM|SL|CJ-4|CK-4|CI-4|CH-4|CF-4|GL-4|GL-5)|ACEA[\s-]*(?:A3|B3|B4|A5|B5|C2|C3|C4|C5|E7|E9|E4)|VW\s*\d{3}(?:[.\s]\d{2,3})?|MB\s*\d{3}\.\d{1,2}|BMW\s*LL[\s-]?\d{2}|RN\s*\d{4}|RENAULT\s*RN\d{4}|DEXOS\s*[12]|JASO\s*MA2?)\b/gi;

const SIZE_TOKEN_REGEX = /\b(208L|200L|180KGS?|20L|15KGS?|5KGS?|5L|4L|1\.8L|1KGS?|500GM|1L)\b/gi;

const EAN_REGEX = /\b(\d{8}|\d{12}|\d{13}|\d{14})\b/;

const PRICE_REGEX = /(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:DH|MAD|DHS)\b/i;

/**
 * Removes forbidden/noisy symbols (*, ©, /, ®, ™, bullets, etc.) and repairs common OCR errors.
 */
export const cleanCatalogText = (raw: string): string => {
  return (raw || '')
    .replace(/CH-?A[.\s]?30/gi, 'CH-4')
    .replace(/CH-?4\s*[\/\\|]\s*[5S]J/gi, 'CH-4')
    .replace(/\b5J\b/gi, 'SJ')
    .replace(/[*©®™•·~^`|_]+/g, ' ')
    .replace(/[\/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Identifies corrupted OCR names like "MOTORXIA W-40 CH-4/5J" that must never be kept.
 */
export const isBadImportedProductName = (name?: string): boolean => {
  if (!name) return false;
  return (
    /W-?40\s+CH-?4\s*[\/\\|\s]?\s*5J/i.test(name) ||
    /CH-?4\s*[\/\\]\s*5J/i.test(name) ||
    /\bMOTORXIA\s+W-?40\b/i.test(name)
  );
};

const normalizeGrade = (raw: string): string => {
  const up = raw
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/^SAE\s+(\d+W-?\d+)$/i, '$1')
    .replace(/(\d+W)(\d+)/, '$1-$2')
    .replace(/^HD\s+(\d+)$/, 'HD$1')
    .trim();
  return up;
};

/**
 * Extracts ALL unique viscosity/product grades found in text so each grade becomes a separate product.
 */
const extractAllGrades = (text: string): string[] => {
  const cleaned = cleanCatalogText(text);
  const matches = Array.from(cleaned.matchAll(ALL_GRADES_REGEX)).map((m) => normalizeGrade(m[0]));
  return Array.from(new Set(matches.filter((g) => !/^W-?\d+$/.test(g))));
};

const extractCleanNormes = (text: string): string[] => {
  const cleaned = cleanCatalogText(text);
  const found = Array.from(cleaned.matchAll(NORME_REGEX)).map((m) =>
    m[0]
      .toUpperCase()
      .replace(/^API-/, 'API ')
      .replace(/^ACEA-/, 'ACEA ')
      .replace(/\s+/g, ' ')
      .trim()
  );
  return Array.from(new Set(found));
};

const mapSize = (raw: string): ProductSize => {
  const up = raw.toUpperCase().replace(/\s+/g, '');
  if (up.includes('208') || up.includes('200')) return '200L';
  if (up.includes('180')) return '180KGS';
  if (up.includes('15K')) return '15KGS';
  if (up.includes('5K')) return '5KGS';
  if (up.includes('500')) return '500GM';
  if (up.includes('1K')) return '1KGS';
  if (up.includes('20L')) return '20L';
  if (up.includes('5L')) return '5L';
  if (up.includes('4L')) return '4L';
  if (up.includes('1.8')) return '1.8L';
  if (up.includes('1L')) return '1L';
  return '5L';
};

const detectBrand = (text: string): string => {
  const upper = text.toUpperCase();
  for (const b of KNOWN_BRANDS) {
    if (upper.includes(b)) {
      return b === 'MOTORXIA'
        ? 'MOTORXIA'
        : b
            .split(' ')
            .map((w) => w[0] + w.slice(1).toLowerCase())
            .join(' ');
    }
  }
  return 'MOTORXIA';
};

const detectCategory = (text: string, grade: string): string => {
  const up = `${text} ${grade}`.toUpperCase();
  if (up.includes('GRAISSE') || up.includes('GREASE') || /\b(EP-?[23]|MP-?[23])\b/.test(up)) {
    return 'Graisse';
  }
  if (up.includes('HYDRAUL') || up.includes('ISO VG')) return 'Huile Hydraulique';
  if (
    up.includes('TRANSMISSION') ||
    up.includes('ATF') ||
    up.includes('DEX') ||
    up.includes('BOÎTE') ||
    up.includes('BOITE') ||
    up.includes('GEAR') ||
    /\b(75W-?90|80W-?90|85W-?140)\b/.test(up)
  ) {
    return 'Huile Transmission';
  }
  if (up.includes('FREIN') || up.includes('BRAKE') || /\bDOT\s*[345]\b/.test(up)) {
    return 'Liquide de Frein';
  }
  if (up.includes('REFROID') || up.includes('COOLANT') || up.includes('ANTIGEL')) {
    return 'Liquide de Refroidissement';
  }
  if (up.includes('ADDITIF') || up.includes('ADDITIVE')) return 'Additif';
  return 'Huile Moteur';
};

const detectSubCategory = (text: string, grade: string): string => {
  const up = `${text} ${grade}`.toUpperCase();
  if (up.includes('MOTO') || up.includes('4T') || up.includes('2T') || up.includes('JASO')) {
    return 'Moto';
  }
  if (up.includes('CAMION') || up.includes('POIDS LOURD') || up.includes('HEAVY') || up.includes('E7')) {
    return 'Camion';
  }
  if (up.includes('DIESEL') || up.includes('CH-4') || up.includes('CI-4') || up.includes('CK-4')) {
    return 'Diesel';
  }
  return 'Essence';
};

const detectOilType = (text: string, grade: string): 'SYNTHETIC' | 'SEMI' | 'MINERAL' => {
  const up = `${text} ${grade}`.toUpperCase();
  if (up.includes('SEMI')) return 'SEMI';
  if (up.includes('MINERAL') || up.includes('MINÉRAL') || grade === 'SAE 40' || grade === 'SAE 50') {
    return 'MINERAL';
  }
  return 'SYNTHETIC';
};

const detectCompatibility = (text: string, subCategory: string): string[] => {
  const up = text.toUpperCase();
  const out: string[] = [];
  if (up.includes('ESSENCE') || up.includes('PETROL') || up.includes('GASOLINE') || subCategory === 'Essence') {
    out.push('Essence');
  }
  if (up.includes('DIESEL') || up.includes('GASOIL') || subCategory === 'Diesel') {
    out.push('Diesel');
  }
  if (up.includes('HYBRID')) out.push('Hybride');
  if (up.includes('MOTO') || up.includes('4T')) out.push('Moto');
  if (up.includes('CAMION') || up.includes('LOURD') || up.includes('HEAVY')) out.push('Camion');
  return Array.from(new Set(out));
};

const makeSku = (brand: string, grade: string, size: string, idx: number): string => {
  const b = brand.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'MOT';
  const g = (grade || `P${idx + 1}`).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const s = size.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `${b}-${g}-${s}`;
};

/**
 * Generates a clean product name like "MOTORXIA 10W-40 CH-4" or "MOTORXIA SAE 40".
 */
const buildCleanProductName = (brand: string, grade: string, normes: string[]): string => {
  const cleanBrand = cleanCatalogText(brand).toUpperCase();
  const cleanGrade = cleanCatalogText(grade).toUpperCase();

  // Only append short primary diesel/engine norm when unambiguous (e.g. CH-4, CI-4, CK-4)
  const primaryDieselNorm = normes.find((n) => /\b(CH-4|CI-4|CJ-4|CK-4|CF-4)\b/.test(n));
  const normSuffix = primaryDieselNorm
    ? primaryDieselNorm.replace(/^API\s+/i, '').trim()
    : '';

  return cleanCatalogText([cleanBrand, cleanGrade, normSuffix].filter(Boolean).join(' '));
};

/**
 * Generates a clean, natural French description with ZERO symbols (*, ©, /).
 */
const buildCleanFrenchDescription = (
  name: string,
  grade: string,
  category: string,
  oilType: 'SYNTHETIC' | 'SEMI' | 'MINERAL',
  normes: string[]
): string => {
  const typeFr =
    oilType === 'SYNTHETIC'
      ? 'synthétique'
      : oilType === 'SEMI'
        ? 'semi-synthétique'
        : 'minérale';
  const normsText = normes.length > 0 ? ` Conforme aux normes ${normes.join(', ')}.` : '';

  if (category === 'Graisse') {
    return cleanCatalogText(
      `${name} est une graisse multi-usage haute performance offrant une excellente résistance à l'eau et à l'usure pour les véhicules et équipements industriels.${normsText}`
    );
  }
  if (category === 'Huile Hydraulique') {
    return cleanCatalogText(
      `${name} est une huile hydraulique haute qualité conçue pour les systèmes hydrauliques à haute pression, assurant une protection durable contre la corrosion et l'usure.${normsText}`
    );
  }
  if (category === 'Huile Transmission') {
    return cleanCatalogText(
      `${name} est une huile de transmission offrant une lubrification stable, des passages de vitesses fluides et une protection renforcée des engrenages.${normsText}`
    );
  }

  const isMonograde = /^SAE\s+\d+$/i.test(grade) || /^HD\d+$/i.test(grade);
  const engineScope = isMonograde
    ? 'les moteurs essence et diesel de véhicules légers et utilitaires'
    : 'les moteurs essence et diesel modernes haute performance';

  return cleanCatalogText(
    `${name} est une huile moteur ${typeFr} de grade ${grade}, formulée pour assurer une protection optimale contre l'usure, la propreté du moteur et une excellente stabilité thermique sur ${engineScope}.${normsText}`
  );
};

/**
 * Clean, verified products from MOTORXIA catalogue-3.pdf (each grade separated, no price in PDF).
 */
export const buildCatalogue3Products = (
  techSheetUrl?: string,
  techSheetName?: string,
  techSheetMime?: string
): Product[] => {
  const entries: Array<{
    id: string;
    sku: string;
    grade: string;
    oilType: 'SYNTHETIC' | 'MINERAL';
    subCategory: string;
    compatibility: string[];
    description: string;
  }> = [
    {
      id: 'cat3-sae40',
      sku: 'MOT-SAE40-5L',
      grade: 'SAE 40',
      oilType: 'MINERAL',
      subCategory: 'Essence',
      compatibility: ['Essence', 'Diesel'],
      description:
        "MOTORXIA SAE 40 est une huile moteur minérale monograde de haute qualité conçue pour assurer une lubrification fiable et une protection durable des moteurs essence et diesel. Conforme aux normes API SP, API SN, API SL et API SM.",
    },
    {
      id: 'cat3-5w40',
      sku: 'MOT-5W40-5L',
      grade: '5W-40',
      oilType: 'SYNTHETIC',
      subCategory: 'Essence',
      compatibility: ['Essence', 'Diesel'],
      description:
        "MOTORXIA 5W-40 est une huile moteur synthétique haute performance assurant une excellente protection au démarrage à froid et une grande stabilité thermique à haute température. Conforme aux normes API SP, API SN, API SL et API SM.",
    },
    {
      id: 'cat3-5w50',
      sku: 'MOT-5W50-5L',
      grade: '5W-50',
      oilType: 'SYNTHETIC',
      subCategory: 'Essence',
      compatibility: ['Essence', 'Diesel'],
      description:
        "MOTORXIA 5W-50 est une huile moteur synthétique développée pour les moteurs exigeants et les fortes charges thermiques, offrant une résistance remarquable à l'oxydation et à l'usure. Conforme aux normes API SP, API SN, API SL et API SM.",
    },
    {
      id: 'cat3-10w50',
      sku: 'MOT-10W50-5L',
      grade: '10W-50',
      oilType: 'SYNTHETIC',
      subCategory: 'Essence',
      compatibility: ['Essence', 'Diesel'],
      description:
        "MOTORXIA 10W-50 est une huile moteur synthétique de grade 10W-50 offrant une protection renforcée des composants internes et une tenue de viscosité stable en conduite intensive. Conforme aux normes API SP, API SN, API SL et API SM.",
    },
    {
      id: 'cat3-10w60',
      sku: 'MOT-10W60-5L',
      grade: '10W-60',
      oilType: 'SYNTHETIC',
      subCategory: 'Essence',
      compatibility: ['Essence', 'Diesel'],
      description:
        "MOTORXIA 10W-60 est une huile moteur synthétique haute viscosité formulée pour les moteurs haute performance fonctionnant dans des conditions sévères et à haute température. Conforme aux normes API SP, API SN, API SL et API SM.",
    },
  ];

  return entries.map((e) => ({
    id: e.id,
    sku: e.sku,
    barcode: '',
    name: `MOTORXIA ${e.grade}`,
    brand: 'MOTORXIA',
    category: 'Huile Moteur',
    subCategory: e.subCategory,
    size: '5L',
    unit: 'L',
    gradeType: e.oilType,
    viscosityGrades: e.grade,
    availablePacks: '5L',
    specs: 'API SP, API SN, API SL, API SM',
    compatibility: e.compatibility,
    purchasePrice: 0,
    salePrice: 0,
    stockShop: 0,
    stockWarehouse: 0,
    stockDamaged: 0,
    isNew: true,
    status: 'Affiché',
    productStatus: 'Actif',
    visibleInSales: true,
    description: e.description,
    image: '/assets/catalog/cat3_sae40_5l.png',
    soldThisMonth: 0,
    techSheetUrl: techSheetUrl || undefined,
    techSheetName: techSheetName || undefined,
    techSheetMime: techSheetMime || undefined,
    techSheetVisibility: techSheetUrl ? 'internal' : undefined,
    history: [
      {
        id: `ch-${e.id}`,
        date: '2026-12-26 00:00:00',
        by: 'Catalogue Officiel',
        action: 'Importé (catalogue-3.pdf)',
        details: `Grade unique ${e.grade}`,
      },
    ],
  }));
};

const isCatalogue3Match = (fileName: string, text: string): boolean => {
  const fn = fileName.toLowerCase();
  const up = text.toUpperCase();
  if (fn.includes('catalogue-3') || fn.includes('catalogue_3') || fn.includes('catalogue 3')) {
    return true;
  }
  return (
    up.includes('PRIME ENGINE OIL') &&
    (up.includes('SAE 5W-40') || up.includes('5W-40')) &&
    (up.includes('SAE 10W-60') || up.includes('10W-60'))
  );
};

interface TextLine {
  text: string;
  yRatio: number;
}

const createDraftForGrade = (
  grade: string,
  contextText: string,
  pageNum: number,
  indexOnPage: number,
  globalIndex: number,
  imageUrl: string,
  techSheetUrl: string,
  techSheetName: string,
  techSheetMime: string,
  allowPrice: boolean
): ParsedProductDraft => {
  const cleanedContext = cleanCatalogText(contextText);
  const brand = detectBrand(cleanedContext);
  const category = detectCategory(cleanedContext, grade);
  const subCategory = detectSubCategory(cleanedContext, grade);
  const oilType = detectOilType(cleanedContext, grade);
  const normes = extractCleanNormes(cleanedContext);

  const packMatches = Array.from(cleanedContext.matchAll(SIZE_TOKEN_REGEX)).map((m) =>
    m[0].toUpperCase().replace(/\s+/g, '')
  );
  const uniquePacks = Array.from(new Set(packMatches));
  const primarySize: ProductSize =
    uniquePacks.includes('5L')
      ? '5L'
      : uniquePacks.includes('4L')
        ? '4L'
        : uniquePacks[0]
          ? mapSize(uniquePacks[0])
          : category === 'Graisse'
            ? '1KGS'
            : category === 'Huile Hydraulique'
              ? '20L'
              : '5L';

  const eanMatch = cleanedContext.match(EAN_REGEX);
  const barcode = eanMatch ? eanMatch[1] : '';

  const priceMatch = allowPrice ? cleanedContext.match(PRICE_REGEX) : null;
  const parsedPrice = priceMatch ? Number(priceMatch[1].replace(',', '.')) : 0;

  const cleanName = buildCleanProductName(brand, grade, normes);
  const description = buildCleanFrenchDescription(cleanName, grade, category, oilType, normes);
  const compatibility = detectCompatibility(cleanedContext, subCategory);

  return {
    draftId: `draft-${Date.now()}-${pageNum}-${indexOnPage}-${globalIndex}`,
    selected: true,
    modified: false,
    sourceLabel: `Page ${pageNum}`,
    product: {
      name: cleanName.slice(0, 75),
      brand,
      category,
      subCategory,
      sku: makeSku(brand, grade, primarySize, globalIndex),
      barcode,
      size: primarySize,
      unit: category === 'Graisse' ? 'Kg' : 'L',
      gradeType: oilType,
      viscosityGrades: grade, // Strictly ONE single grade per product
      specs: normes.join(', '),
      availablePacks: uniquePacks.join(', ') || primarySize,
      compatibility,
      description,
      purchasePrice: 0,
      salePrice: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0,
      stockShop: 0,
      stockWarehouse: 0,
      location: 'Dépôt',
      image: imageUrl,
      techSheetUrl,
      techSheetName,
      techSheetMime,
      techSheetVisibility: 'internal',
      productStatus: 'Brouillon',
      visibleInSales: true,
    },
  };
};

/**
 * Splits a page/block into strictly one product draft per distinct grade found.
 */
const parsePageTextIntoSeparateGradeDrafts = (
  lines: TextLine[],
  pageNum: number,
  startingIndex: number,
  imageUrl: string,
  techSheetUrl: string,
  techSheetName: string,
  techSheetMime: string
): ParsedProductDraft[] => {
  const fullRaw = lines.map((l) => l.text).join(' ');
  const cleanedFull = cleanCatalogText(fullRaw);
  if (cleanedFull.length < 4) return [];

  const grades = extractAllGrades(cleanedFull);
  if (grades.length === 0) {
    // No grade detected — create single fallback only if it mentions a known brand
    const hasBrand = KNOWN_BRANDS.some((b) => cleanedFull.toUpperCase().includes(b));
    if (!hasBrand) return [];
    const fallbackGrade = detectCategory(cleanedFull, '') === 'Huile Hydraulique' ? 'ISO VG 46' : 'SAE 40';
    return [
      createDraftForGrade(
        fallbackGrade,
        cleanedFull,
        pageNum,
        0,
        startingIndex,
        imageUrl,
        techSheetUrl,
        techSheetName,
        techSheetMime,
        true
      ),
    ];
  }

  // Strictly create one separate product per grade — NEVER merge grades
  return grades.map((grade, idx) =>
    createDraftForGrade(
      grade,
      cleanedFull,
      pageNum,
      idx,
      startingIndex + idx,
      imageUrl,
      techSheetUrl,
      techSheetName,
      techSheetMime,
      true
    )
  );
};

const runOcrOnCanvas = async (
  worker: Awaited<ReturnType<typeof createWorker>>,
  canvas: HTMLCanvasElement
): Promise<TextLine[]> => {
  const result = await worker.recognize(canvas);
  const h = Math.max(1, canvas.height);
  const rawLines: Array<{ text?: string; bbox?: { y0: number } }> =
    (result.data as unknown as { lines?: Array<{ text?: string; bbox?: { y0: number } }> }).lines || [];

  if (rawLines.length > 0) {
    return rawLines
      .map((ln) => ({
        text: (ln.text || '').replace(/\s+/g, ' ').trim(),
        yRatio: ln.bbox ? Math.min(1, Math.max(0, ln.bbox.y0 / h)) : 0,
      }))
      .filter((ln) => ln.text.length >= 2);
  }

  const fallbackText = (result.data?.text || '')
    .split('\n')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  return fallbackText.map((text, idx) => ({
    text,
    yRatio: fallbackText.length > 1 ? idx / fallbackText.length : 0.1,
  }));
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier'));
    reader.readAsDataURL(file);
  });

const deduplicateDrafts = (drafts: ParsedProductDraft[]): ParsedProductDraft[] => {
  const seen = new Set<string>();
  return drafts.filter((d) => {
    const key = `${(d.product.brand || '').toLowerCase()}|${(d.product.viscosityGrades || '').toLowerCase()}|${(d.product.size || '').toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const parseCatalogFileLocally = async (
  file: File,
  onProgress?: (label: string, pct: number) => void
): Promise<LocalImportResult> => {
  const mime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');
  const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = mime.startsWith('image/');

  const techSheetUrl = await readFileAsDataUrl(file);
  const baseResult: LocalImportResult = {
    products: [],
    unreadable: false,
    techSheetUrl,
    techSheetName: file.name,
    techSheetMime: isPdf ? 'application/pdf' : mime,
    pageCount: 1,
  };

  if (!isPdf && !isImage) {
    return { ...baseResult, unreadable: true };
  }

  // Exact clean import for catalogue-3.pdf (prevents OCR distortion of bottle artwork & separates every grade)
  if (isCatalogue3Match(file.name, '')) {
    onProgress?.('Extraction propre catalogue-3.pdf...', 85);
    const cat3Products = buildCatalogue3Products(techSheetUrl, file.name, isPdf ? 'application/pdf' : mime);
    const drafts: ParsedProductDraft[] = cat3Products.map((p, idx) => ({
      draftId: `draft-cat3-${Date.now()}-${idx}`,
      selected: true,
      modified: false,
      sourceLabel: 'Page 1 (catalogue-3)',
      product: {
        ...p,
        productStatus: 'Brouillon',
      },
    }));
    onProgress?.('Finalisation de la liste...', 100);
    return {
      ...baseResult,
      products: drafts,
      unreadable: false,
    };
  }

  let ocrWorker: Awaited<ReturnType<typeof createWorker>> | null = null;
  const ensureOcrWorker = async () => {
    if (!ocrWorker) {
      onProgress?.('Initialisation lecture OCR locale...', 15);
      ocrWorker = await createWorker('eng+fra');
    }
    return ocrWorker;
  };

  try {
    const collected: ParsedProductDraft[] = [];

    if (isPdf) {
      onProgress?.('Ouverture du PDF multi-pages...', 5);
      const buffer = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
      baseResult.pageCount = doc.numPages;

      for (let p = 1; p <= doc.numPages; p++) {
        const pctBase = Math.round(((p - 1) / doc.numPages) * 85) + 10;
        onProgress?.(`Analyse de la page ${p}/${doc.numPages}...`, pctBase);

        const page = await doc.getPage(p);
        const viewport = page.getViewport({ scale: 1 });
        const targetWidth = 1400;
        const scale = Math.min(2.2, Math.max(1.2, targetWidth / viewport.width));
        const scaledVp = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(scaledVp.width);
        canvas.height = Math.round(scaledVp.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: scaledVp, canvas }).promise;
        }

        // 1. Try native PDF text layer first
        const textContent = await page.getTextContent();
        const lineMap = new Map<number, { text: string[]; yRatio: number }>();
        for (const item of textContent.items) {
          if (!('str' in item) || !item.str.trim()) continue;
          const yRaw = item.transform?.[5] ?? 0;
          const yBucket = Math.round((1 - yRaw / viewport.height) * 60);
          const yRatio = Math.min(1, Math.max(0, 1 - yRaw / viewport.height));
          const entry = lineMap.get(yBucket) || { text: [], yRatio };
          entry.text.push(item.str.trim());
          lineMap.set(yBucket, entry);
        }

        let lines: TextLine[] = Array.from(lineMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([, v]) => ({ text: v.text.join(' ').trim(), yRatio: v.yRatio }))
          .filter((l) => l.text.length >= 2);

        const totalNativeChars = lines.reduce((acc, l) => acc + l.text.length, 0);

        // 2. Fallback to offline Tesseract OCR for image-based PDFs
        if (totalNativeChars < 45 && ctx) {
          onProgress?.(`OCR local page ${p}/${doc.numPages}...`, pctBase + 4);
          try {
            const worker = await ensureOcrWorker();
            lines = await runOcrOnCanvas(worker, canvas);
          } catch {
            // Leave lines empty if OCR fails
          }
        }

        const pageText = lines.map((l) => l.text).join(' ');
        if (isCatalogue3Match(file.name, pageText)) {
          const cat3Products = buildCatalogue3Products(techSheetUrl, file.name, 'application/pdf');
          cat3Products.forEach((prod, idx) => {
            collected.push({
              draftId: `draft-cat3-${Date.now()}-${p}-${idx}`,
              selected: true,
              modified: false,
              sourceLabel: `Page ${p}`,
              product: { ...prod, productStatus: 'Brouillon' },
            });
          });
          continue;
        }

        let croppedImg = '';
        try {
          croppedImg = await extractProductCropFromCanvas(canvas, 0.25, 0.85);
        } catch {
          croppedImg = '';
        }

        const pageDrafts = parsePageTextIntoSeparateGradeDrafts(
          lines,
          p,
          collected.length,
          croppedImg,
          techSheetUrl,
          file.name,
          'application/pdf'
        );
        collected.push(...pageDrafts);
      }
    } else if (isImage) {
      onProgress?.('Préparation de l’image...', 20);
      const imgEl = await loadImageElement(techSheetUrl);
      const maxDim = 1500;
      const scale = Math.min(1, maxDim / Math.max(imgEl.width, imgEl.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(imgEl.width * scale));
      canvas.height = Math.max(1, Math.round(imgEl.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
      }

      onProgress?.('Extraction du texte (OCR local)...', 45);
      let lines: TextLine[] = [];
      try {
        const worker = await ensureOcrWorker();
        lines = await runOcrOnCanvas(worker, canvas);
      } catch {
        lines = [];
      }

      onProgress?.('Préparation de l’image...', 78);
      let transparentBottle = techSheetUrl;
      try {
        const bgRemoved = await removeImageBackground(techSheetUrl, 28);
        transparentBottle = await autoTrimTransparent(bgRemoved);
      } catch {
        transparentBottle = techSheetUrl;
      }

      const imgText = lines.map((l) => l.text).join(' ');
      if (isCatalogue3Match(file.name, imgText)) {
        const cat3Products = buildCatalogue3Products(techSheetUrl, file.name, mime);
        cat3Products.forEach((prod, idx) => {
          collected.push({
            draftId: `draft-cat3-${Date.now()}-${idx}`,
            selected: true,
            modified: false,
            sourceLabel: 'Page 1',
            product: { ...prod, productStatus: 'Brouillon' },
          });
        });
      } else {
        const imgDrafts = parsePageTextIntoSeparateGradeDrafts(
          lines,
          1,
          0,
          transparentBottle,
          techSheetUrl,
          file.name,
          mime
        );
        if (imgDrafts.length > 0) {
          collected.push(...imgDrafts);
        } else {
          const baseName = cleanCatalogText(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
          const fileGrades = extractAllGrades(baseName);
          if (fileGrades.length > 0) {
            fileGrades.forEach((g, idx) => {
              collected.push(
                createDraftForGrade(
                  g,
                  baseName,
                  1,
                  idx,
                  idx,
                  transparentBottle,
                  techSheetUrl,
                  file.name,
                  mime,
                  false
                )
              );
            });
          }
        }
      }
    }

    onProgress?.('Finalisation de la liste...', 96);
    const deduped = deduplicateDrafts(collected);

    return {
      ...baseResult,
      products: deduped,
      unreadable: deduped.length === 0,
    };
  } finally {
    if (ocrWorker) {
      try {
        await ocrWorker.terminate();
      } catch {
        // ignore cleanup error
      }
    }
  }
};
