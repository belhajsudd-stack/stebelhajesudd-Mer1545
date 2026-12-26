export const loadImageElement = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossible de charger l’image'));
    img.src = src;
  });

const colorDistance = (r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) =>
  Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);

export interface SafeBgRemovalResult {
  dataUrl: string;
  removedRatio: number;
  reliable: boolean;
}

/**
 * Conservative, aspect-ratio-preserving background removal.
 * Only floods from the outer edges using the actual detected border background colors
 * so white caps, bright reflections, and product labels are NEVER eaten or deformed.
 */
export const removeImageBackgroundSafe = async (
  src: string,
  tolerance = 28
): Promise<SafeBgRemovalResult> => {
  try {
    const img = await loadImageElement(src);
    const maxDim = 1000;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUrl: src, removedRatio: 0, reliable: false };
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Sample corner & edge background pixels strictly from the outer border
    const borderPoints: [number, number][] = [
      [1, 1],
      [w - 2, 1],
      [1, h - 2],
      [w - 2, h - 2],
      [Math.floor(w * 0.25), 1],
      [Math.floor(w * 0.75), 1],
      [Math.floor(w * 0.25), h - 2],
      [Math.floor(w * 0.75), h - 2],
      [1, Math.floor(h * 0.5)],
      [w - 2, Math.floor(h * 0.5)],
    ].map(([x, y]) => [Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y))]);

    const rawSamples = borderPoints
      .map(([x, y]) => {
        const idx = (y * w + x) * 4;
        return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]] as const;
      })
      .filter((s) => s[3] > 200);

    // If image already has transparent background, return as-is without touching
    if (rawSamples.length === 0) {
      return { dataUrl: src, removedRatio: 0, reliable: true };
    }

    // Cluster border samples: only use the consistent dominant border color
    // so we never accidentally remove a colorful/varied product touching the edge
    const clusters: { r: number; g: number; b: number; count: number }[] = [];
    for (const [r, g, b] of rawSamples) {
      const existing = clusters.find((c) => colorDistance(r, g, b, c.r, c.g, c.b) < 26);
      if (existing) {
        existing.r = Math.round((existing.r * existing.count + r) / (existing.count + 1));
        existing.g = Math.round((existing.g * existing.count + g) / (existing.count + 1));
        existing.b = Math.round((existing.b * existing.count + b) / (existing.count + 1));
        existing.count += 1;
      } else {
        clusters.push({ r, g, b, count: 1 });
      }
    }
    clusters.sort((a, b) => b.count - a.count);
    const dominant = clusters[0];
    if (!dominant || dominant.count < Math.ceil(rawSamples.length * 0.45)) {
      // Background is not uniform enough -> don't risk damaging the bottle
      return { dataUrl: src, removedRatio: 0, reliable: false };
    }

    const isBg = (r: number, g: number, b: number, tol: number) =>
      colorDistance(r, g, b, dominant.r, dominant.g, dominant.b) <= tol;

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h * 2);
    let head = 0;
    let tail = 0;
    let removed = 0;

    const pushIfBg = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const pos = y * w + x;
      if (visited[pos]) return;
      const idx = pos * 4;
      if (data[idx + 3] === 0 || isBg(data[idx], data[idx + 1], data[idx + 2], tolerance)) {
        visited[pos] = 1;
        queue[tail++] = x;
        queue[tail++] = y;
      }
    };

    for (let x = 0; x < w; x++) {
      pushIfBg(x, 0);
      pushIfBg(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      pushIfBg(0, y);
      pushIfBg(w - 1, y);
    }

    while (head < tail) {
      const x = queue[head++];
      const y = queue[head++];
      const idx = (y * w + x) * 4;
      data[idx + 3] = 0;
      removed++;

      pushIfBg(x + 1, y);
      pushIfBg(x - 1, y);
      pushIfBg(x, y + 1);
      pushIfBg(x, y - 1);
    }

    // Gentle anti-aliased edge smoothing (1px border) without eating the bottle
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const pos = y * w + x;
        if (visited[pos]) continue;
        const touchesRemoved =
          visited[pos - 1] || visited[pos + 1] || visited[pos - w] || visited[pos + w];
        if (!touchesRemoved) continue;
        const idx = pos * 4;
        const dist = colorDistance(data[idx], data[idx + 1], data[idx + 2], dominant.r, dominant.g, dominant.b);
        if (dist <= tolerance + 16) {
          const factor = Math.max(0.2, Math.min(1, (dist - tolerance * 0.6) / 26));
          data[idx + 3] = Math.round(data[idx + 3] * factor);
        }
      }
    }

    const totalPixels = w * h;
    const removedRatio = removed / totalPixels;

    // Reliability guard: if cut removed almost nothing or ate almost the entire bottle, fail safely
    if (removedRatio < 0.03 || removedRatio > 0.84) {
      return { dataUrl: src, removedRatio, reliable: false };
    }

    ctx.putImageData(imgData, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), removedRatio, reliable: true };
  } catch {
    return { dataUrl: src, removedRatio: 0, reliable: false };
  }
};

/**
 * Legacy wrapper used by localCatalogParser — always preserves aspect ratio and falls back safely.
 */
export const removeImageBackground = async (src: string, tolerance = 28): Promise<string> => {
  const result = await removeImageBackgroundSafe(src, tolerance);
  return result.reliable ? result.dataUrl : src;
};

export const autoTrimTransparent = async (src: string): Promise<string> => {
  const img = await loadImageElement(src);
  const w = img.width;
  const h = img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) return src;
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  // Keep balanced padding and never trim if bounding box collapsed too aggressively
  if (cropW < w * 0.15 || cropH < h * 0.15) return src;

  const pad = Math.round(Math.max(cropW, cropH) * 0.05);
  const out = document.createElement('canvas');
  out.width = cropW + pad * 2;
  out.height = cropH + pad * 2;
  const octx = out.getContext('2d');
  if (!octx) return src;
  octx.drawImage(canvas, minX, minY, cropW, cropH, pad, pad, cropW, cropH);
  return out.toDataURL('image/png');
};

export const rotateImage90 = async (src: string): Promise<string> => {
  const img = await loadImageElement(src);
  const canvas = document.createElement('canvas');
  canvas.width = img.height;
  canvas.height = img.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((90 * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return canvas.toDataURL('image/png');
};

/**
 * Exports a manually adjusted image (pan, zoom, rotate) into a clean square PNG
 * WITHOUT EVER stretching or deforming the original aspect ratio.
 */
export const renderAdjustedImage = async (
  src: string,
  opts: { offsetX: number; offsetY: number; zoom: number; rotationDeg: number; outputSize?: number }
): Promise<string> => {
  const img = await loadImageElement(src);
  const size = opts.outputSize || 640;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2 + opts.offsetX, size / 2 + opts.offsetY);
  ctx.rotate((opts.rotationDeg * Math.PI) / 180);

  // Uniform fit scale preserving 100% original aspect ratio
  const fitScale = Math.min((size * 0.88) / img.width, (size * 0.88) / img.height);
  const drawW = img.width * fitScale * opts.zoom;
  const drawH = img.height * fitScale * opts.zoom;

  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
  return canvas.toDataURL('image/png');
};

/**
 * Crops a product bottle region from a horizontal band of a catalogue page canvas.
 * Preserves natural aspect ratio and falls back cleanly if background removal is unreliable.
 */
export const extractProductCropFromCanvas = async (
  sourceCanvas: HTMLCanvasElement,
  yStartRatio: number,
  yEndRatio: number,
  preferredSide?: 'left' | 'right'
): Promise<string> => {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const sy = Math.max(0, Math.floor(sh * Math.max(0, yStartRatio)));
  const ey = Math.min(sh, Math.ceil(sh * Math.min(1, yEndRatio)));
  const bandH = ey - sy;
  if (bandH < 40 || sw < 80) return '';

  const sctx = sourceCanvas.getContext('2d');
  if (!sctx) return '';

  const measureDensity = (x0: number, width: number) => {
    const img = sctx.getImageData(x0, sy, width, bandH).data;
    let nonWhite = 0;
    for (let i = 0; i < img.length; i += 16) {
      const r = img[i];
      const g = img[i + 1];
      const b = img[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (r + g + b < 420 || sat > 45) nonWhite++;
    }
    return nonWhite;
  };

  let side: 'left' | 'right' = preferredSide || 'left';
  if (!preferredSide) {
    const leftScore = measureDensity(Math.floor(sw * 0.08), Math.floor(sw * 0.34));
    const rightScore = measureDensity(Math.floor(sw * 0.58), Math.floor(sw * 0.34));
    if (leftScore < 30 && rightScore < 30) return '';
    side = rightScore > leftScore * 1.15 ? 'right' : 'left';
  }

  const cropX = side === 'left' ? Math.floor(sw * 0.05) : Math.floor(sw * 0.56);
  const cropW = Math.floor(sw * 0.39);

  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.min(cropW, sw - cropX));
  tmp.height = bandH;
  const tctx = tmp.getContext('2d');
  if (!tctx) return '';
  tctx.drawImage(sourceCanvas, cropX, sy, tmp.width, bandH, 0, 0, tmp.width, bandH);

  const checkData = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
  let visibleDark = 0;
  for (let i = 0; i < checkData.length; i += 16) {
    if (checkData[i] + checkData[i + 1] + checkData[i + 2] < 500) visibleDark++;
  }
  if (visibleDark < 25) return '';

  const rawDataUrl = tmp.toDataURL('image/png');
  const cut = await removeImageBackgroundSafe(rawDataUrl, 28);
  return cut.reliable ? await autoTrimTransparent(cut.dataUrl) : rawDataUrl;
};
