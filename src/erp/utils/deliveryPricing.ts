import { CompanySettings, DeliveryPricingMode, DeliveryZone } from '../types';

/**
 * Default Agadir-centered delivery zones for STE BELHAJ SUD.
 * Agadir Centre is the hub (0 km reference).
 */
export const DEFAULT_AGADIR_ZONES: DeliveryZone[] = [
  {
    id: 'ag-1',
    city: 'Agadir Centre',
    price: 20,
    includedKm: 10,
    extraPricePerKm: 2,
    defaultDistanceKm: 0,
    freeOptionLabel: 'Retrait magasin 0 DH',
    eta: '24h',
    carrier: 'Livreur propre',
    available: true,
  },
  {
    id: 'ag-2',
    city: 'Inezgane / Aït Melloul / Dcheira',
    price: 30,
    includedKm: 15,
    extraPricePerKm: 2,
    defaultDistanceKm: 10,
    eta: '24h',
    carrier: 'Livreur propre',
    available: true,
  },
  {
    id: 'ag-3',
    city: 'Taghazout / Aourir',
    price: 60,
    includedKm: 0,
    extraPricePerKm: 0,
    defaultDistanceKm: 20,
    eta: '2–4h',
  },
  {
    id: 'ag-4',
    city: 'Taroudant / Oulad Teima',
    price: 80,
    includedKm: 0,
    extraPricePerKm: 0,
    defaultDistanceKm: 80,
    eta: '24h',
  },
  {
    id: 'ag-5',
    city: 'Tiznit',
    price: 120,
    includedKm: 0,
    extraPricePerKm: 0,
    defaultDistanceKm: 90,
    eta: '24h',
  },
  {
    id: 'ag-6',
    city: 'Marrakech',
    price: 150,
    includedKm: 0,
    extraPricePerKm: 0,
    defaultDistanceKm: 250,
    eta: '24h',
  },
  {
    id: 'ag-7',
    city: 'Casablanca',
    price: 250,
    includedKm: 0,
    extraPricePerKm: 0,
    defaultDistanceKm: 460,
    eta: '24–48h',
  },
  {
    id: 'ag-8',
    city: 'Fès / Tanger',
    price: 300,
    includedKm: 0,
    extraPricePerKm: 0,
    defaultDistanceKm: 660,
    eta: '48h',
  },
];

const KNOWN_DISTANCES_FROM_AGADIR: Array<{ keywords: string[]; km: number }> = [
  { keywords: ['agadir centre', 'agadir', 'talborjt', 'dakhla', 'hay mohammadi', 'founty', 'charaf'], km: 5 },
  { keywords: ['dcheira', 'dcheïra'], km: 10 },
  { keywords: ['inezgane'], km: 12 },
  { keywords: ['ait melloul', 'aït melloul'], km: 14 },
  { keywords: ['aourir', 'banana'], km: 12 },
  { keywords: ['taghazout'], km: 20 },
  { keywords: ['oulad teima', 'ouled teima', 'houara'], km: 45 },
  { keywords: ['taroudant', 'taroudannt'], km: 80 },
  { keywords: ['tiznit'], km: 90 },
  { keywords: ['chichaoua'], km: 175 },
  { keywords: ['essaouira'], km: 175 },
  { keywords: ['marrakech', 'gueliz', 'guéliz', 'sidi ghanem'], km: 250 },
  { keywords: ['safi'], km: 300 },
  { keywords: ['el jadida'], km: 400 },
  { keywords: ['casablanca', 'casa'], km: 460 },
  { keywords: ['rabat', 'sale', 'salé'], km: 550 },
  { keywords: ['meknes', 'meknès'], km: 620 },
  { keywords: ['fes', 'fès'], km: 660 },
  { keywords: ['tanger', 'tangier'], km: 770 },
];

const normalizeText = (s: string): string =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const getEffectiveDeliveryMode = (settings?: Partial<CompanySettings>): DeliveryPricingMode => {
  const m = settings?.deliveryMode;
  if (m === 'fixed' || m === 'km' || m === 'hybrid') return m;
  return 'hybrid';
};

export const getKmPricingParams = (settings?: Partial<CompanySettings>) => ({
  basePrice: settings?.deliveryKmBasePrice !== undefined && Number.isFinite(settings.deliveryKmBasePrice)
    ? Math.max(0, settings.deliveryKmBasePrice)
    : 20,
  pricePerKm: settings?.deliveryPricePerKm !== undefined && Number.isFinite(settings.deliveryPricePerKm)
    ? Math.max(0, settings.deliveryPricePerKm)
    : 2,
  maxDistanceKm: settings?.deliveryMaxDistanceKm !== undefined && Number.isFinite(settings.deliveryMaxDistanceKm)
    ? Math.max(0, settings.deliveryMaxDistanceKm)
    : 200,
});

/**
 * Returns the active delivery zones.
 * If the stored list is still the old Marrakech-centered seed (without Agadir Centre),
 * seamlessly maps to the Agadir-centered zones without wiping localStorage.
 */
export const getEffectiveDeliveryZones = (zones?: DeliveryZone[]): DeliveryZone[] => {
  if (!Array.isArray(zones) || zones.length === 0) return DEFAULT_AGADIR_ZONES;

  const isLegacyMarrakechSeed =
    zones.some((z) => z.id === 'z-1' && normalizeText(z.city) === 'marrakech centre') &&
    zones.some((z) => z.id === 'z-2' && normalizeText(z.city) === 'hors marrakech') &&
    !zones.some((z) => normalizeText(z.city).includes('agadir centre'));

  if (isLegacyMarrakechSeed) {
    return DEFAULT_AGADIR_ZONES;
  }

  return zones.map((z) => {
    const def = DEFAULT_AGADIR_ZONES.find(
      (d) => normalizeText(d.city) === normalizeText(z.city)
    );
    return {
      ...z,
      includedKm: z.includedKm ?? def?.includedKm ?? 0,
      extraPricePerKm: z.extraPricePerKm ?? def?.extraPricePerKm ?? 0,
      defaultDistanceKm: z.defaultDistanceKm ?? def?.defaultDistanceKm ?? estimateDistanceFromAgadir(undefined, z.city),
    };
  });
};

export const findZoneForCity = (zones: DeliveryZone[], city: string): DeliveryZone | undefined => {
  const clean = normalizeText(city);
  if (!clean) return zones[0];

  const exact = zones.find((z) => normalizeText(z.city) === clean);
  if (exact) return exact;

  const contains = zones.find((z) => {
    const zNorm = normalizeText(z.city);
    return zNorm.includes(clean) || clean.includes(zNorm);
  });
  if (contains) return contains;

  const tokenMatch = zones.find((z) => {
    const zTokens = z.city.split('/').map((part) => normalizeText(part)).filter(Boolean);
    return zTokens.some((tok) => tok === clean || clean.includes(tok) || tok.includes(clean));
  });
  return tokenMatch;
};

export const estimateDistanceFromAgadir = (zones: DeliveryZone[] | undefined, city: string): number => {
  const clean = normalizeText(city);
  if (!clean) return 0;

  if (Array.isArray(zones) && zones.length > 0) {
    const z = findZoneForCity(zones, city);
    if (z && typeof z.defaultDistanceKm === 'number' && z.defaultDistanceKm >= 0) {
      return z.defaultDistanceKm;
    }
  }

  for (const entry of KNOWN_DISTANCES_FROM_AGADIR) {
    if (entry.keywords.some((kw) => clean.includes(normalizeText(kw)) || normalizeText(kw).includes(clean))) {
      return entry.km;
    }
  }

  return 0;
};

export const getHybridExampleText = (zone: DeliveryZone): string => {
  const inc = Math.max(0, Number(zone.includedKm) || 0);
  const extraRate = Math.max(0, Number(zone.extraPricePerKm) || 0);
  const base = Math.max(0, Number(zone.price) || 0);

  if (inc > 0 && extraRate > 0) {
    const sampleKm = inc + 5;
    const total = Math.round((base + 5 * extraRate) * 100) / 100;
    return `${sampleKm} Km = ${total} DH`;
  }
  if (extraRate > 0) {
    const sampleKm = 5;
    const total = Math.round((base + sampleKm * extraRate) * 100) / 100;
    return `${sampleKm} Km = ${total} DH`;
  }
  return `Forfait ${base} DH`;
};

export interface ComputedDeliveryResult {
  mode: DeliveryPricingMode;
  fee: number;
  isFree: boolean;
  detail: string;
  extraKm: number;
  exceedsMax: boolean;
  zone?: DeliveryZone;
}

export const formatCleanNumber = (n: number): string => {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
};

export const computeDeliveryFee = (params: {
  settings: Partial<CompanySettings>;
  subtotal: number;
  zoneCity?: string;
  distanceKm?: number;
}): ComputedDeliveryResult => {
  const mode = getEffectiveDeliveryMode(params.settings);
  const zones = getEffectiveDeliveryZones(params.settings.deliveryZones);
  const zone = params.zoneCity ? findZoneForCity(zones, params.zoneCity) : zones[0];
  const freeThreshold = Math.max(0, Number(params.settings.freeDeliveryThreshold) || 0);
  const subtotal = Math.max(0, Number(params.subtotal) || 0);

  if (subtotal === 0) {
    return {
      mode,
      fee: 0,
      isFree: false,
      detail: '',
      extraKm: 0,
      exceedsMax: false,
      zone,
    };
  }

  if (freeThreshold > 0 && subtotal >= freeThreshold) {
    return {
      mode,
      fee: 0,
      isFree: true,
      detail: `Offerte (commande ≥ ${formatCleanNumber(freeThreshold)} DH)`,
      extraKm: 0,
      exceedsMax: false,
      zone,
    };
  }

  if (mode === 'fixed') {
    const fee = Math.max(0, Number(zone?.price) || 0);
    return {
      mode,
      fee,
      isFree: false,
      detail: zone ? `${zone.city} : ${formatCleanNumber(fee)} DH` : `${formatCleanNumber(fee)} DH`,
      extraKm: 0,
      exceedsMax: false,
      zone,
    };
  }

  if (mode === 'km') {
    const { basePrice, pricePerKm, maxDistanceKm } = getKmPricingParams(params.settings);
    const dist = Math.max(0, Number(params.distanceKm) || 0);
    const fee = Math.round((basePrice + dist * pricePerKm) * 100) / 100;
    const exceedsMax = maxDistanceKm > 0 && dist > maxDistanceKm;
    return {
      mode,
      fee,
      isFree: false,
      detail: `${formatCleanNumber(basePrice)} + (${formatCleanNumber(dist)} × ${formatCleanNumber(pricePerKm)}) = ${formatCleanNumber(fee)} DH`,
      extraKm: dist,
      exceedsMax,
      zone,
    };
  }

  // Hybrid mode: base zone tariff + extra km beyond included km
  const baseZone = Math.max(0, Number(zone?.price) || 0);
  const incKm = Math.max(0, Number(zone?.includedKm) || 0);
  const extraRate = Math.max(0, Number(zone?.extraPricePerKm) || 0);
  const dist = Math.max(0, Number(params.distanceKm) || 0);
  const extraKm = extraRate > 0 && dist > incKm ? Math.round((dist - incKm) * 10) / 10 : 0;
  const fee = Math.round((baseZone + extraKm * extraRate) * 100) / 100;

  let detail: string;
  if (extraKm > 0) {
    detail = `${formatCleanNumber(baseZone)} DH + ${formatCleanNumber(extraKm)} Km × ${formatCleanNumber(extraRate)} DH = ${formatCleanNumber(fee)} DH`;
  } else if (incKm > 0 && extraRate > 0) {
    detail = `${formatCleanNumber(baseZone)} DH (jusqu'à ${formatCleanNumber(incKm)} Km inclus)`;
  } else {
    detail = `${formatCleanNumber(baseZone)} DH (forfait ${zone?.city || 'zone'})`;
  }

  return {
    mode,
    fee,
    isFree: false,
    detail,
    extraKm,
    exceedsMax: false,
    zone,
  };
};
