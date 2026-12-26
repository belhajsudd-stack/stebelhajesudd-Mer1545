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

const GRADE_REGEX =
  /\b(0W-?16|0W-?20|0W-?30|0W-?40|5W-?20|5W-?30|5W-?40|5W-?50|10W-?30|10W-?40|10W-?50|10W-?60|15W-?40|15W-?50|20W-?40|20W-?50|20W-?60|25W-?60|SAE\s*(?:10|20|30|40|50|60|90|140)|HD\s*(?:30|40|50)|75W-?80|75W-?90|75W-?140|80W-?90|85W-?90|85W-?140|ISO\s*VG\s*(?:32|46|68|100|150)|ATF\s*DEX(?:RON)?[\s-]*(?:II|III|IV|VI)|DEX-?VI|EP[\s-]?[23]|MP[\s-]?[23]|DOT\s*[345](?:\.1)?)\b/i;

const NORME_REGEX =
  /\b(API\s*(?:SP|SN\s*PLUS|SN\/CF|SN|SM\/CF|SM|SL\/CF|SL|CJ-4|CK-4|CI-4|CH-4\/SJ|CH-4|CF-4|GL-4|GL-5)|ACEA\s*(?:A3\/B4|A3\/B3|A5\/B5|C2\/C3|C2|C3|C4|C5|E7|E9|E4)|VW\s*\d{3}(?:[./]\d{2,3})?|MB\s*\d{3}\.\d{1,2}|BMW\s*LL[\s-]?\d{2}|RN\s*\d{4}|RENAULT\s*RN\d{4}|DEXOS\s*[12]|JASO\s*MA2?|CH-4\/SJ)\b/gi;

const SIZE_TOKEN_REGEX = /\b(208L|200L|180KGS?|20L|15KGS?|5KGS?|5L|4L|1\.8L|1KGS?|500GM|1L)\b/gi;

const EAN_REGEX = /\b(\d{8}|\d{12}|\d{13}|\d{14})\b/;

const PRICE_REGEX = /(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:DH|MAD|DHS)\b/i;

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

const detectCategory = (text: string): string => {
  const up = text.toUpperCase();
  if (up.includes('GRAISSE') || up.includes('GREASE') || /\b(EP-?[23]|MP-?[23])\b/.test(up)) {
    return 'Graisse';
  }
  if (up.includes('HYDRAUL')) return 'Huile Hydraulique';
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

const detectSubCategory = (text: string): string => {
  const up = text.toUpperCase();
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

const detectOilType = (text: string): 'SYNTHETIC' | 'SEMI' | 'MINERAL' => {
  const up = text.toUpperCase();
  if (up.includes('SEMI')) return 'SEMI';
  if (up.includes('MINERAL') || up.includes('MINÉRAL')) return 'MINERAL';
  return 'SYNTHETIC';
};

const detectCompatibility = (text: string): string[] => {
  const up = text.toUpperCase();
  const out: string[] = [];
  if (up.includes('ESSENCE') || up.includes('PETROL') || up.includes('GASOLINE')) out.push('Essence');
  if (up.includes('DIESEL') || up.includes('GASIOL') || up.includes('GASOIL')) out.push('Diesel');
  if (up.includes('HYBRID')) out.push('Hybride');
  if (up.includes('MOTO') || up.includes('4T')) out.push('Moto');
  if (up.includes('CAMION') || up.includes('LOURD') || up.includes('HEAVY')) out.push('Camion');
  return out;
};

const makeSku = (brand: string, grade: string, size: string, idx: number): string => {
  const b = brand.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'MOT';
  const g = (grade || `P${idx + 1}`).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const s = size.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `${b}-${g}-${s}`;
};

interface TextLine {
  text: string;
  yRatio: number; // 0..1 vertical position on page
}

const normalizeGrade = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/(\d+W)(\d+)/, '$1-$2')
    .trim();

const parseBlockIntoProduct = (
  blockLines: TextLine[],
  pageNum: number,
  indexOnPage: number,
  globalIndex: number,
  imageUrl: string,
  techSheetUrl: string,
  techSheetName: string,
  techSheetMime: string
): ParsedProductDraft | null => {
  const fullText = blockLines.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim();
  if (fullText.length < 4) return null;

  const gradeMatch = fullText.match(GRADE_REGEX);
  const viscosityGrade = gradeMatch ? normalizeGrade(gradeMatch[0]) : '';
  const brand = detectBrand(fullText);
  const category = detectCategory(fullText);
  const subCategory = detectSubCategory(fullText);
  const oilType = detectOilType(fullText);

  const normeMatches = Array.from(fullText.matchAll(NORME_REGEX)).map((m) =>
    m[0].toUpperCase().replace(/\s+/g, ' ').trim()
  );
  const normes = Array.from(new Set(normeMatches));

  const packMatches = Array.from(fullText.matchAll(SIZE_TOKEN_REGEX)).map((m) =>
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

  const eanMatch = fullText.match(EAN_REGEX);
  const barcode = eanMatch ? eanMatch[1] : '';

  const priceMatch = fullText.match(PRICE_REGEX);
  const parsedPrice = priceMatch ? Number(priceMatch[1].replace(',', '.')) : 0;

  const compatibility = detectCompatibility(fullText);

  // Pick a clean title from the heading line containing the grade or brand
  const headingLine =
    blockLines.find((l) => GRADE_REGEX.test(l.text) && l.text.length <= 70)?.text ||
    blockLines[0]?.text ||
    '';
  let cleanName = headingLine
    .replace(/^[•\-–\d.)\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanName.length < 5 || !/[A-Za-z]{2,}/.test(cleanName)) {
    const parts = [brand, viscosityGrade || category].filter(Boolean);
    cleanName = parts.join(' ');
  } else if (!cleanName.toUpperCase().includes(brand.toUpperCase()) && viscosityGrade) {
    cleanName = `${brand} ${cleanName}`;
  }

  // Keep concise description excluding noisy single-character OCR artifacts
  const descLines = blockLines
    .slice(1)
    .map((l) => l.text.trim())
    .filter((t) => t.length > 18 && !/^AVAILABLE\s+PACKS/i.test(t) && !/^VISCOSITY\s+GRADES/i.test(t));
  const description = descLines.slice(0, 3).join(' ').slice(0, 360);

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
      sku: makeSku(brand, viscosityGrade, primarySize, globalIndex),
      barcode,
      size: primarySize,
      unit: category === 'Graisse' ? 'Kg' : 'L',
      gradeType: oilType,
      viscosityGrades: viscosityGrade,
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
      productStatus: 'Brouillon',
      visibleInSales: true,
    },
  };
};

const segmentLinesIntoProducts = (lines: TextLine[]): { lines: TextLine[]; yStart: number; yEnd: number }[] => {
  if (lines.length === 0) return [];

  // Identify candidate heading lines that signal a new product
  const anchors: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].text.trim();
    if (t.length < 4) continue;
    // Skip legend/sidebar sections that list multiple viscosity grades like "• SAE 5W-30"
    if (/^[•\-*]\s*SAE\s+\d/i.test(t) || /VISCOSITY\s+GRADES/i.test(t) || /AVAILABLE\s+PACKS/i.test(t)) {
      continue;
    }
    const hasGrade = GRADE_REGEX.test(t);
    const hasBrand = KNOWN_BRANDS.some((b) => t.toUpperCase().includes(b));
    const isShortTitle = t.length <= 72;
    const isNumberedItem = /^\d{1,2}\s*[.)-]\s*[A-Z]/.test(t);
    const prevWasCloseAnchor = anchors.length > 0 && lines[i].yRatio - lines[anchors[anchors.length - 1]].yRatio < 0.085;

    if (!prevWasCloseAnchor && ((hasGrade && (hasBrand || isShortTitle)) || (hasBrand && isShortTitle && /OIL|HUILE|GRAISSE|LUB|FLUID|ATF|GREASE/i.test(t)) || isNumberedItem)) {
      // Avoid merging cover page title "HUILE MOTEUR MOTORXIA" as a product if a grade follows closely
      if (/^HUILE\s+MOTEUR\s+MOTORXIA$/i.test(t) || /^PRODUCT\s+CATALOGUE$/i.test(t)) continue;
      anchors.push(i);
    }
  }

  if (anchors.length === 0) {
    return [
      {
        lines,
        yStart: Math.max(0, (lines[0]?.yRatio ?? 0.05) - 0.04),
        yEnd: Math.min(1, (lines[lines.length - 1]?.yRatio ?? 0.95) + 0.08),
      },
    ];
  }

  const blocks: { lines: TextLine[]; yStart: number; yEnd: number }[] = [];
  for (let a = 0; a < anchors.length; a++) {
    const startIdx = anchors[a];
    const endIdx = a + 1 < anchors.length ? anchors[a + 1] : lines.length;
    const slice = lines.slice(startIdx, endIdx);
    const yStart = Math.max(0, lines[startIdx].yRatio - 0.03);
    const yEnd =
      a + 1 < anchors.length
        ? Math.min(1, lines[anchors[a + 1]].yRatio - 0.01)
        : Math.min(0.95, Math.max(yStart + 0.24, (lines[lines.length - 1]?.yRatio ?? 0.92) + 0.05));
    blocks.push({ lines: slice, yStart, yEnd: Math.max(yStart + 0.16, yEnd) });
  }
  return blocks;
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
    const key = `${(d.product.brand || '').toLowerCase()}|${(d.product.viscosityGrades || '').toLowerCase()}|${(d.product.name || '').toLowerCase().slice(0, 26)}`;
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

        // Render page to canvas for both image extraction and OCR fallback
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(scaledVp.width);
        canvas.height = Math.round(scaledVp.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: scaledVp, canvas }).promise;
        }

        // 1. Try native PDF text layer first (instant & exact)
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

        // 2. If scanned / image-based PDF, run offline Tesseract OCR on the rendered page
        if (totalNativeChars < 45 && ctx) {
          onProgress?.(`OCR local page ${p}/${doc.numPages}...`, pctBase + 4);
          try {
            const worker = await ensureOcrWorker();
            lines = await runOcrOnCanvas(worker, canvas);
          } catch {
            // Leave lines empty if OCR fails
          }
        }

        const blocks = segmentLinesIntoProducts(lines);

        // If a page has zero detected product lines (e.g. cover page), skip unless it's the only page
        if (blocks.length === 0) continue;

        for (let bi = 0; bi < blocks.length; bi++) {
          const blk = blocks[bi];
          let croppedImg = '';
          try {
            const preferredSide = blocks.length > 1 ? (bi % 2 === 0 ? 'left' : 'right') : undefined;
            croppedImg = await extractProductCropFromCanvas(canvas, blk.yStart, blk.yEnd, preferredSide);
          } catch {
            croppedImg = '';
          }

          const draft = parseBlockIntoProduct(
            blk.lines,
            p,
            bi,
            collected.length,
            croppedImg,
            techSheetUrl,
            file.name,
            'application/pdf'
          );
          if (draft) collected.push(draft);
        }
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

      onProgress?.('Suppression du fond de l’image...', 78);
      let transparentBottle = '';
      try {
        const bgRemoved = await removeImageBackground(techSheetUrl, 42);
        transparentBottle = await autoTrimTransparent(bgRemoved);
      } catch {
        transparentBottle = techSheetUrl;
      }

      const blocks = segmentLinesIntoProducts(lines);
      if (blocks.length > 1) {
        for (let bi = 0; bi < blocks.length; bi++) {
          const blk = blocks[bi];
          let croppedImg = '';
          try {
            croppedImg = await extractProductCropFromCanvas(
              canvas,
              blk.yStart,
              blk.yEnd,
              bi % 2 === 0 ? 'left' : 'right'
            );
          } catch {
            croppedImg = transparentBottle;
          }
          const draft = parseBlockIntoProduct(
            blk.lines,
            1,
            bi,
            collected.length,
            croppedImg || transparentBottle,
            techSheetUrl,
            file.name,
            mime
          );
          if (draft) collected.push(draft);
        }
      } else if (blocks.length === 1) {
        const draft = parseBlockIntoProduct(
          blocks[0].lines,
          1,
          0,
          0,
          transparentBottle,
          techSheetUrl,
          file.name,
          mime
        );
        if (draft) collected.push(draft);
      } else {
        // Still allow filename-based single product extraction if image is a clean bottle photo
        const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (GRADE_REGEX.test(baseName) || KNOWN_BRANDS.some((b) => baseName.toUpperCase().includes(b))) {
          const draft = parseBlockIntoProduct(
            [{ text: baseName, yRatio: 0.1 }],
            1,
            0,
            0,
            transparentBottle,
            techSheetUrl,
            file.name,
            mime
          );
          if (draft) collected.push(draft);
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
