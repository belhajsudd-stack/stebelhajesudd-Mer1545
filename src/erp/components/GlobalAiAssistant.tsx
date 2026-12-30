import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
  X,
  Trash2,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
} from 'lucide-react';
import { useApp } from '../store';
import { AppState } from '../types';
import { todayDate } from './Brand';

const ERP_STORAGE_KEY = 'motorxia_erp_site2_v2_catalog';

type ReplyLang = 'darija' | 'ar' | 'fr';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  lang: ReplyLang;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart?: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

const getSpeechRecognitionCtor = (): SpeechRecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

const cleanPlainText = (raw: string): string =>
  (raw || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/`/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const normalizeSearch = (raw: string): string =>
  (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const DARIJA_LATIN_MARKERS = [
  'salam',
  'slm',
  'aleykoum',
  'alikoum',
  'labas',
  'kidayr',
  'chhal',
  'chno',
  'bghit',
  'dyal',
  'dial',
  'wach',
  'flous',
  'bzzaf',
  'mzyan',
  'kifach',
  'fin',
  'chkon',
  'kridi',
  'stouk',
  'safi',
  'merhba',
  'marhba',
  '3afak',
  'khoya',
  'lyoum',
  'lyom',
  'daba',
];

const DARIJA_ARABIC_MARKERS = [
  'شنو',
  'بغيت',
  'بغيتي',
  'شحال',
  'ديال',
  'واش',
  'عندي',
  'مزيان',
  'دابا',
  'كاين',
  'بزاف',
  'فين',
  'شكون',
  'كفاش',
  'كيفاش',
  'عافاك',
  'خويا',
  'سمح',
  'قول',
  'عاود',
  'الناقص',
  'ناقصة',
  'الناقصة',
  'كليان',
  'فلوس',
  'ستوك',
  'ماشي',
  'فالصندوق',
  'لا كيس',
  'بشحال',
];

const MSA_MARKERS = [
  'ما هو',
  'كم يبلغ',
  'ارجو',
  'يرجي',
  'تقرير',
  'قائمه',
  'اجمالي',
  'اعرض',
  'اريد',
  'مرحبا بكم',
  'السلام عليكم ورحمه',
  'مجموع',
  'تفاصيل',
];

const detectReplyLang = (text: string, fallback: ReplyLang): ReplyLang => {
  const clean = (text || '').trim();
  if (!clean) return fallback;
  const arMatches = (clean.match(/[\u0600-\u06FF]/g) || []).length;
  const latMatches = (clean.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
  const norm = normalizeSearch(clean);

  if (arMatches > 0 && arMatches >= latMatches) {
    if (DARIJA_ARABIC_MARKERS.some((w) => norm.includes(normalizeSearch(w)))) {
      return 'darija';
    }
    if (MSA_MARKERS.some((w) => norm.includes(normalizeSearch(w)))) {
      return 'ar';
    }
    return 'darija';
  }

  if (latMatches > 0) {
    const words = norm.split(' ');
    if (DARIJA_LATIN_MARKERS.some((m) => words.includes(m) || norm.includes(m))) {
      return 'darija';
    }
    return 'fr';
  }

  return fallback;
};

const QUICK_BUTTONS = [
  'مبيعات اليوم',
  'ديون العملاء',
  'المنتجات الناقصة',
  'صندوق اليوم',
];

const isRtlMessage = (text: string, lang: ReplyLang): boolean => {
  const arCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  if (arCount === 0) return false;
  if (lang === 'ar' || lang === 'darija') return true;
  const latCount = (text.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
  return arCount >= latCount;
};

/**
 * Isolate Latin brand names / numbers (e.g. "STE BELHAJ SUD", "100%") inside RTL Arabic
 * paragraphs so punctuation (like the trailing ".") stays strictly on the left end.
 */
const renderBiDiText = (text: string, isRtl: boolean): React.ReactNode => {
  if (!isRtl) return text;
  const parts = text.split(/([A-Za-z][A-Za-z0-9\s._/-]*[A-Za-z0-9]|\d+%?)/g);
  return parts.map((part, idx) =>
    /[A-Za-z0-9]/.test(part) ? (
      <bdi key={idx} dir="ltr">
        {part}
      </bdi>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
};

function sameDay(d: string | undefined, target: string): boolean {
  return Boolean(d && d.slice(0, 10) === target);
}

function sameMonth(d: string | undefined, monthPrefix: string): boolean {
  return Boolean(d && d.slice(0, 7) === monthPrefix);
}

function fmtMoney(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('fr-FR')} DH`;
}

/**
 * Always read the freshest ERP data directly from localStorage (100% offline).
 * Falls back safely to in-memory state if localStorage is empty or unavailable.
 */
function readLocalErpData(fallbackState: AppState): AppState {
  try {
    const raw = localStorage.getItem(ERP_STORAGE_KEY);
    if (!raw) return fallbackState;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...fallbackState,
      ...parsed,
      products: Array.isArray(parsed.products) ? parsed.products : fallbackState.products || [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : fallbackState.sales || [],
      clients: Array.isArray(parsed.clients) ? parsed.clients : fallbackState.clients || [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : fallbackState.documents || [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : fallbackState.expenses || [],
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : fallbackState.suppliers || [],
      workers: Array.isArray(parsed.workers) ? parsed.workers : fallbackState.workers || [],
      deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : fallbackState.deliveries || [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : fallbackState.orders || [],
      caisseHistory: Array.isArray(parsed.caisseHistory) ? parsed.caisseHistory : fallbackState.caisseHistory || [],
      settings: parsed.settings ? { ...fallbackState.settings, ...parsed.settings } : fallbackState.settings,
    };
  } catch {
    return fallbackState;
  }
}

/**
 * 100% Local Offline Smart Responder — ZERO server, ZERO API, ZERO 404.
 */
function generateLocalReply(
  question: string,
  data: AppState,
  lang: ReplyLang
): { text: string; lang: ReplyLang } {
  const norm = normalizeSearch(question);
  const today = todayDate();
  const currentMonth = today.slice(0, 7);

  const products = Array.isArray(data.products) ? data.products : [];
  const sales = Array.isArray(data.sales) ? data.sales : [];
  const clients = Array.isArray(data.clients) ? data.clients : [];
  const documents = Array.isArray(data.documents) ? data.documents : [];
  const expenses = Array.isArray(data.expenses) ? data.expenses : [];
  const suppliers = Array.isArray(data.suppliers) ? data.suppliers : [];
  const workers = Array.isArray(data.workers) ? data.workers : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  const orders = Array.isArray(data.orders) ? data.orders : [];
  const caisseHistory = Array.isArray(data.caisseHistory) ? data.caisseHistory : [];
  const lowThreshold = Math.max(1, Number(data.settings?.stockLowThreshold) || 10);

  // Deduplicate Factures that already exist in sales
  const saleKeys = new Set<string>();
  const normDocKey = (s: string) => (s || '').replace(/[^0-9a-z]/gi, '').toLowerCase();

  let todaySalesTotal = 0;
  let todaySalesCount = 0;
  let todayCashIn = 0;
  let todayProfit = 0;
  let monthSalesTotal = 0;
  let monthSalesCount = 0;
  const prodAgg = new Map<string, { name: string; qty: number; revenue: number }>();

  const addAgg = (name: string, qty: number, revenue: number) => {
    const k = name.trim().toLowerCase();
    if (!k) return;
    const prev = prodAgg.get(k) || { name: name.trim(), qty: 0, revenue: 0 };
    prev.qty += qty;
    prev.revenue += revenue;
    prodAgg.set(k, prev);
  };

  sales.forEach((s) => {
    saleKeys.add(normDocKey(s.invoiceNumber));
    const total = Number(s.total) || 0;
    if (sameDay(s.date, today)) {
      todaySalesTotal += total;
      todaySalesCount += 1;
      todayProfit += Number(s.profit) || 0;
      if (s.payment === 'Cash' || s.payment === 'Espèces') todayCashIn += total;
    }
    if (sameMonth(s.date, currentMonth)) {
      monthSalesTotal += total;
      monthSalesCount += 1;
    }
    (s.items || []).forEach((it) => {
      addAgg(
        `${it.name}${it.size ? ` ${it.size}` : ''}`,
        Number(it.qty) || 0,
        (Number(it.qty) || 0) * (Number(it.unitSalePrice) || 0)
      );
    });
  });

  documents
    .filter((d) => d.type === 'Facture' || d.type === 'Bon Livraison')
    .forEach((d) => {
      if (d.type === 'Facture' && saleKeys.has(normDocKey(d.number))) return;
      const total = Number(d.total) || 0;
      if (sameDay(d.date, today)) {
        todaySalesTotal += total;
        todaySalesCount += 1;
        if (d.payment === 'Cash' || d.payment === 'Espèces') todayCashIn += total;
      }
      if (sameMonth(d.date, currentMonth)) {
        monthSalesTotal += total;
        monthSalesCount += 1;
      }
      (d.items || []).forEach((it) => {
        addAgg(it.name, Number(it.qty) || 0, (Number(it.qty) || 0) * (Number(it.unitPrice) || 0));
      });
    });

  const todayExpensesTotal = expenses
    .filter((e) => sameDay(e.date, today))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const todayExpensesCash = expenses
    .filter((e) => sameDay(e.date, today) && (e.payment === 'Cash' || String(e.payment) === 'Espèces'))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const monthExpensesTotal = expenses
    .filter((e) => sameMonth(e.date, currentMonth))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const lastClosing = [...caisseHistory]
    .filter((c) => !c.isDraft)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const openingBalance = lastClosing && lastClosing.date < today ? Number(lastClosing.actualCash) || 0 : 0;

  let todayDebtCollected = 0;
  clients.forEach((cl) => {
    (cl.history || []).forEach((h) => {
      if (h.kind === 'paiement' && sameDay(h.date, today)) {
        todayDebtCollected += Number(h.amount) || 0;
      }
    });
  });
  const expectedCash = Math.max(0, openingBalance + todayCashIn + todayDebtCollected - todayExpensesCash);

  const clientsWithDebt = clients
    .filter((c) => (Number(c.debt) || 0) > 0)
    .sort((a, b) => (Number(b.debt) || 0) - (Number(a.debt) || 0));
  const totalDebt = clientsWithDebt.reduce((sum, c) => sum + (Number(c.debt) || 0), 0);

  const lowStock = products
    .map((p) => {
      const total = (Number(p.stockShop) || 0) + (Number(p.stockWarehouse) || 0);
      return {
        name: p.name,
        size: p.size,
        total,
      };
    })
    .filter((p) => p.total <= lowThreshold)
    .sort((a, b) => a.total - b.total);

  // 1) GREETINGS (exact required response!)
  const isGreeting =
    /^(salam|slm|salam aleykoum|salam alikoum|salem|bonjour|bonsoir|salut|hello|hi|hey|السلام|سلام|السلام عليكم|صباح الخير|مساء الخير|اهلا|مرحبا)/i.test(
      norm
    ) && norm.split(' ').length <= 6;
  if (isGreeting) {
    return {
      text: 'و عليكم السلام، مرحبا بيك فـ STE BELHAJ SUD، شنو بغيتي نعاونك فيه ؟',
      lang: 'darija',
    };
  }

  // 2) THANKS
  if (/^(merci|شكرا|بارك الله|يعطيك الصحة|choukran|shokran|thanks)/.test(norm)) {
    return {
      text:
        lang === 'fr'
          ? 'Avec plaisir ! Je suis là si vous avez besoin d’autre chose.'
          : 'بلا جميل، مرحبا بيك في أي وقت. شنو آخر نعاونك فيه ؟',
      lang,
    };
  }

  // 3) LOW STOCK / المنتجات الناقصة (clean, 1 product per line, NO **, NO repeated "(المحل:0 / المستودع:0)")
  if (
    norm.includes('ناقص') ||
    norm.includes('نقص') ||
    norm.includes('نفاد') ||
    norm.includes('سالاو') ||
    norm.includes('stock faible') ||
    norm.includes('rupture') ||
    norm.includes('manquant') ||
    norm.includes('low stock')
  ) {
    if (lowStock.length === 0) {
      return {
        text:
          lang === 'fr'
            ? `Tous vos produits ont un stock suffisant (seuil : ${lowThreshold}).`
            : `الحمد لله، ما كاين حتى منتج ناقص دابا (كلهم فوق ${lowThreshold} وحدة).`,
        lang,
      };
    }
    const lines = lowStock
      .slice(0, 15)
      .map((p, idx) => `${idx + 1}. ${p.name} - ${lang === 'fr' ? 'Reste' : 'باقي'}: ${p.total}`);
    const extra =
      lowStock.length > 15
        ? `\n${lang === 'fr' ? `Et ${lowStock.length - 15} autres produits.` : `و ${lowStock.length - 15} منتجات أخرى.`}`
        : '';
    return {
      text:
        lang === 'fr'
          ? `Produits en stock faible ou rupture (${lowStock.length}) :\n${lines.join('\n')}${extra}`
          : `المنتجات الناقصة في المخزون (${lowStock.length}) :\n${lines.join('\n')}${extra}`,
      lang,
    };
  }

  // 4) TODAY'S SALES / مبيعات اليوم
  if (
    norm.includes('مبيعات اليوم') ||
    norm.includes('بعنا اليوم') ||
    norm.includes('مبيعات') ||
    norm.includes('ventes') ||
    norm.includes('vente') ||
    norm.includes('chiffre') ||
    norm.includes('ca du jour') ||
    norm.includes('sales')
  ) {
    if (norm.includes('الشهر') || norm.includes('mois') || norm.includes('month')) {
      return {
        text:
          lang === 'fr'
            ? `Ventes de ce mois (${currentMonth}) : ${fmtMoney(monthSalesTotal)} (${monthSalesCount} factures/BL).`
            : `مبيعات هاد الشهر (${currentMonth}) : ${fmtMoney(monthSalesTotal)} (${monthSalesCount} فاتورة).`,
        lang,
      };
    }
    if (todaySalesCount === 0) {
      return {
        text:
          lang === 'fr'
            ? `Aucune vente enregistrée aujourd'hui (${today}). Total de ce mois : ${fmtMoney(monthSalesTotal)} (${monthSalesCount} ventes).`
            : `ما كاينة حتى مبيعة مسجلة اليوم (${today}). مجموع مبيعات هاد الشهر : ${fmtMoney(monthSalesTotal)} (${monthSalesCount} فاتورة).`,
        lang,
      };
    }
    return {
      text:
        lang === 'fr'
          ? `Ventes d'aujourd'hui (${today}) : ${fmtMoney(todaySalesTotal)} (${todaySalesCount} factures). En espèces : ${fmtMoney(todayCashIn)}.`
          : `مبيعات اليوم (${today}) : ${fmtMoney(todaySalesTotal)} (${todaySalesCount} فاتورة). نقدا : ${fmtMoney(todayCashIn)}.`,
      lang,
    };
  }

  // 5) CLIENT DEBTS / ديون العملاء
  if (
    norm.includes('ديون') ||
    norm.includes('دين') ||
    norm.includes('كريدي') ||
    norm.includes('كليان كيسال') ||
    norm.includes('dette') ||
    norm.includes('credit') ||
    norm.includes('creance') ||
    norm.includes('impaye') ||
    norm.includes('debt')
  ) {
    if (clientsWithDebt.length === 0) {
      return {
        text:
          lang === 'fr'
            ? 'Aucun client n’a de dette en cours. Total des dettes : 0 DH.'
            : 'ما كاين حتى كليان عليه دين دابا. مجموع الديون : 0 DH.',
        lang,
      };
    }
    const top = clientsWithDebt
      .slice(0, 10)
      .map((c, idx) => `${idx + 1}. ${c.name} - ${fmtMoney(Number(c.debt) || 0)}`);
    return {
      text:
        lang === 'fr'
          ? `Total des dettes clients : ${fmtMoney(totalDebt)} (${clientsWithDebt.length} clients).\n${top.join('\n')}`
          : `مجموع ديون العملاء : ${fmtMoney(totalDebt)} (${clientsWithDebt.length} كليان).\n${top.join('\n')}`,
      lang,
    };
  }

  // 6) CAISSE TODAY / صندوق اليوم
  if (
    norm.includes('صندوق') ||
    norm.includes('لا كيس') ||
    norm.includes('كيس') ||
    norm.includes('caisse') ||
    norm.includes('cash') ||
    norm.includes('espece')
  ) {
    return {
      text:
        lang === 'fr'
          ? `Caisse d'aujourd'hui (${today}) :\nSolde estimé en caisse : ${fmtMoney(expectedCash)}\nOuverture : ${fmtMoney(openingBalance)}\nVentes espèces : ${fmtMoney(todayCashIn)}\nDettes encaissées : ${fmtMoney(todayDebtCollected)}\nDépenses espèces : ${fmtMoney(todayExpensesCash)}`
          : `صندوق اليوم (${today}) :\nالمبلغ المتوقع في الصندوق : ${fmtMoney(expectedCash)}\nرصيد البداية : ${fmtMoney(openingBalance)}\nمبيعات نقدا : ${fmtMoney(todayCashIn)}\nتحصيل الديون : ${fmtMoney(todayDebtCollected)}\nالمصاريف نقدا : ${fmtMoney(todayExpensesCash)}`,
      lang,
    };
  }

  // 7) EXPENSES / مصاريف
  if (norm.includes('مصروف') || norm.includes('مصاريف') || norm.includes('depense') || norm.includes('charge')) {
    return {
      text:
        lang === 'fr'
          ? `Dépenses d'aujourd'hui : ${fmtMoney(todayExpensesTotal)}. Dépenses de ce mois : ${fmtMoney(monthExpensesTotal)}.`
          : `مصاريف اليوم : ${fmtMoney(todayExpensesTotal)}. مصاريف هاد الشهر : ${fmtMoney(monthExpensesTotal)}.`,
      lang,
    };
  }

  // 8) PROFIT / ربح
  if (norm.includes('ربح') || norm.includes('فائدة') || norm.includes('مكسب') || norm.includes('profit') || norm.includes('benefice') || norm.includes('marge')) {
    return {
      text:
        lang === 'fr'
          ? `Profit estimé aujourd'hui : ${fmtMoney(todayProfit)}.`
          : `الربح التقريبي اليوم : ${fmtMoney(todayProfit)}.`,
      lang,
    };
  }

  // 9) DELIVERIES / توصيل
  if (norm.includes('توصيل') || norm.includes('سائق') || norm.includes('livraison') || norm.includes('tournee') || norm.includes('chauffeur')) {
    const todayDel = deliveries.filter((d) => (d.deliveryDate ? d.deliveryDate === today : d.date === 'today'));
    const delivered = todayDel.filter((d) => d.status === 'Livré').length;
    const inRoute = todayDel.filter((d) => d.status === 'En Route').length;
    return {
      text:
        lang === 'fr'
          ? `Livraisons du jour : ${todayDel.length} (${inRoute} en route, ${delivered} livrées).`
          : `توصيلات اليوم : ${todayDel.length} (${inRoute} في الطريق، ${delivered} تم تسليمها).`,
      lang,
    };
  }

  // 10) ORDERS / طلبات
  if (norm.includes('طلب') || norm.includes('كوموند') || norm.includes('commande') || norm.includes('order')) {
    const openOrders = orders.filter((o) => o.status !== 'Livré' && o.status !== 'Annulé').length;
    return {
      text:
        lang === 'fr'
          ? `Vous avez ${orders.length} commandes au total, dont ${openOrders} en cours.`
          : `عندك ${orders.length} طلبات في المجموع، منها ${openOrders} قيد المعالجة.`,
      lang,
    };
  }

  // 11) SUPPLIERS / موردين
  if (norm.includes('مورد') || norm.includes('فورن') || norm.includes('fournisseur') || norm.includes('supplier')) {
    const totalOwed = suppliers.reduce((s, x) => s + (Number(x.amountWeOwe) || 0), 0);
    return {
      text:
        lang === 'fr'
          ? `Vous avez ${suppliers.length} fournisseurs. Total à payer : ${fmtMoney(totalOwed)}.`
          : `عندك ${suppliers.length} موردين. المجموع اللي علينا ليهم : ${fmtMoney(totalOwed)}.`,
      lang,
    };
  }

  // 12) WORKERS / موظفين
  if (norm.includes('عامل') || norm.includes('عمال') || norm.includes('موظف') || norm.includes('خدام') || norm.includes('employe') || norm.includes('ouvrier') || norm.includes('salaire')) {
    const present = workers.filter((w) => w.presentToday).length;
    return {
      text:
        lang === 'fr'
          ? `Équipe : ${workers.length} employés (${present} présents aujourd'hui).`
          : `الفريق : ${workers.length} موظف (${present} حاضرين اليوم).`,
      lang,
    };
  }

  // 13) TOP SELLING / الأكثر مبيعا
  if (norm.includes('الاكثر') || norm.includes('افضل منتج') || norm.includes('top') || norm.includes('plus vendu') || norm.includes('meilleur')) {
    const top = Array.from(prodAgg.values()).sort((a, b) => b.qty - a.qty).slice(0, 5);
    if (top.length === 0) {
      return {
        text:
          lang === 'fr'
            ? 'Pas encore assez de ventes pour afficher le classement.'
            : 'ما زال ما كاينينش مبيعات كافية باش نبين الترتيب.',
        lang,
      };
    }
    const list = top.map((p, i) => `${i + 1}. ${p.name} - ${p.qty} (${fmtMoney(p.revenue)})`);
    return {
      text:
        lang === 'fr'
          ? `Produits les plus vendus :\n${list.join('\n')}`
          : `أكثر المنتجات مبيعا :\n${list.join('\n')}`,
      lang,
    };
  }

  // 14) DIRECT PRODUCT SEARCH (e.g. "10W-40", "5W-30", "200L", "SAE 40")
  if (norm.length >= 2) {
    const matchedProds = products.filter((p) => {
      const hay = normalizeSearch(`${p.name} ${p.sku || ''} ${p.viscosityGrades || ''} ${p.size || ''}`);
      return hay.includes(norm) || norm.split(' ').filter((w) => w.length >= 3).some((w) => normalizeSearch(p.name).includes(w));
    });
    if (matchedProds.length > 0 && matchedProds.length <= 6) {
      const lines = matchedProds.map((p) => {
        const total = (Number(p.stockShop) || 0) + (Number(p.stockWarehouse) || 0);
        return `${p.name} (${p.size}) - ${lang === 'fr' ? 'Stock' : 'الستوك'}: ${total} - ${fmtMoney(Number(p.salePrice) || 0)}`;
      });
      return {
        text:
          lang === 'fr'
            ? `Produits trouvés (${matchedProds.length}) :\n${lines.join('\n')}`
            : `المنتجات اللي لقيت (${matchedProds.length}) :\n${lines.join('\n')}`,
        lang,
      };
    }

    // Direct client search
    const matchedClients = clients.filter((c) => {
      const cName = normalizeSearch(c.name);
      return cName && (cName.includes(norm) || norm.includes(cName));
    });
    if (matchedClients.length > 0) {
      const lines = matchedClients.slice(0, 5).map(
        (c) =>
          `${c.name} (${c.city || '—'}) - ${lang === 'fr' ? 'Dette' : 'الدين'}: ${fmtMoney(Number(c.debt) || 0)} - ${c.phone || '—'}`
      );
      return {
        text:
          lang === 'fr'
            ? `Clients trouvés :\n${lines.join('\n')}`
            : `العملاء اللي لقيت :\n${lines.join('\n')}`,
        lang,
      };
    }
  }

  // 15) GENERAL COUNTS / OVERVIEW / HELP
  if (
    norm.includes('مساعده') ||
    norm.includes('aide') ||
    norm.includes('help') ||
    norm.includes('تقرير') ||
    norm.includes('ملخص') ||
    norm.includes('resume') ||
    norm.includes('عدد') ||
    norm.includes('الكل')
  ) {
    return {
      text:
        lang === 'fr'
          ? `Résumé STE BELHAJ SUD (mode local) :\nProduits : ${products.length} (${lowStock.length} en stock faible)\nClients : ${clients.length} (dettes : ${fmtMoney(totalDebt)})\nVentes du jour : ${fmtMoney(todaySalesTotal)}\nCaisse estimée : ${fmtMoney(expectedCash)}`
          : `ملخص STE BELHAJ SUD (محلي) :\nالمنتجات : ${products.length} (${lowStock.length} ناقصة)\nالعملاء : ${clients.length} (الديون : ${fmtMoney(totalDebt)})\nمبيعات اليوم : ${fmtMoney(todaySalesTotal)}\nالصندوق : ${fmtMoney(expectedCash)}`,
      lang,
    };
  }

  // 16) SAFE LOCAL FALLBACK (never error, always helpful + invite to repeat!)
  return {
    text:
      lang === 'fr'
        ? `Je n'ai pas bien compris. Peux-tu répéter ? Tu peux me demander : ventes du jour, dettes clients, stock faible, caisse du jour. (Actuellement : ${products.length} produits, ${clients.length} clients, ventes du jour ${fmtMoney(todaySalesTotal)}).`
        : `ما فهمتش مزيان، عاود شنو بغيتي ؟ تقدر تسولني على : مبيعات اليوم، ديون العملاء، المنتجات الناقصة، أو صندوق اليوم. (دابا عندك ${products.length} منتج و ${clients.length} كليان).`,
    lang,
  };
}

export const GlobalAiAssistant: React.FC = () => {
  const { state, activePage, language } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [micBlocked, setMicBlocked] = useState<boolean>(false);
  const [micRequesting, setMicRequesting] = useState<boolean>(false);
  const [micSupported, setMicSupported] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'مرحبا بيك! أنا المساعد الذكي ديال STE BELHAJ SUD. خدام 100% محلي بلا أنترنت وبلا أخطاء. سولني بالصوت أو بالكتابة على المبيعات، الديون، المنتجات الناقصة أو الصندوق ديال اليوم.',
      lang: 'darija',
    },
  ]);

  const defaultLang: ReplyLang =
    language === 'fr' ||
    language === 'en' ||
    language === 'es' ||
    language === 'de' ||
    language === 'it' ||
    language === 'pt' ||
    language === 'nl' ||
    language === 'tr'
      ? 'fr'
      : 'darija';

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const transcriptRef = useRef<string>('');
  const autoSubmittedRef = useRef<boolean>(false);
  const voiceErrorRef = useRef<boolean>(false);
  const micBlockedRef = useRef<boolean>(false);
  const voiceMutedRef = useRef<boolean>(false);
  const lastLangRef = useRef<ReplyLang>(defaultLang);
  const isListeningRequestedRef = useRef<boolean>(false);
  const sendMessageRef = useRef<
    (rawText: string, opts?: { viaVoice?: boolean; forceLang?: ReplyLang }) => void
  >(() => {});
  const startListeningRef = useRef<(langOverride?: ReplyLang) => void>(() => {});

  useEffect(() => {
    setMicSupported(Boolean(getSpeechRecognitionCtor()));
    // Pre-warm voices on Safari / Mobile Chrome
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => {
          try {
            window.speechSynthesis.getVoices();
          } catch {
            // ignore
          }
        };
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => {
    micBlockedRef.current = micBlocked;
  }, [micBlocked]);

  useEffect(() => {
    lastLangRef.current = defaultLang;
  }, [defaultLang]);

  // Monitor browser microphone permission so the prompt button disappears automatically once granted
  useEffect(() => {
    if (!open || typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let active = true;
    let permStatus: PermissionStatus | null = null;
    const syncState = () => {
      if (!active || !permStatus) return;
      if (permStatus.state === 'granted') {
        micBlockedRef.current = false;
        setMicBlocked(false);
      } else if (permStatus.state === 'denied') {
        micBlockedRef.current = true;
        setMicBlocked(true);
      }
    };
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((status) => {
        if (!active) return;
        permStatus = status;
        if (status.state === 'granted') {
          micBlockedRef.current = false;
          setMicBlocked(false);
        }
        status.onchange = syncState;
      })
      .catch(() => {
        // Permissions API not supported for microphone on some mobile browsers — ignore safely
      });
    return () => {
      active = false;
      if (permStatus) permStatus.onchange = null;
    };
  }, [open]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cancel errors
    }
    setSpeakingMsgId(null);
  }, []);

  const stopListening = useCallback(() => {
    isListeningRequestedRef.current = false;
    clearSilenceTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
    }
    setListening(false);
  }, [clearSilenceTimer]);

  const speakText = useCallback(
    (rawText: string, langHint: ReplyLang, msgId?: string, onDone?: () => void) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onDone?.();
        return;
      }
      const clean = cleanPlainText(rawText);
      if (!clean) {
        onDone?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        const voices = window.speechSynthesis.getVoices();
        const detected = detectReplyLang(clean, langHint);
        if (detected === 'fr') {
          const bestFr =
            voices.find((v) => /fr[-_]fr/i.test(v.lang)) ||
            voices.find((v) => /^fr/i.test(v.lang));
          utter.lang = bestFr?.lang || 'fr-FR';
          if (bestFr) utter.voice = bestFr;
        } else {
          const bestAr =
            voices.find((v) => /ar[-_]ma/i.test(v.lang)) ||
            voices.find((v) => /ar[-_]sa|ar[-_]eg|ar[-_]dz|ar[-_]tn/i.test(v.lang)) ||
            voices.find((v) => /^ar/i.test(v.lang));
          utter.lang = bestAr?.lang || 'ar-MA';
          if (bestAr) utter.voice = bestAr;
        }
        utter.rate = 0.96;
        utter.pitch = 1;
        utter.onstart = () => {
          if (msgId) setSpeakingMsgId(msgId);
        };
        utter.onend = () => {
          setSpeakingMsgId(null);
          onDone?.();
        };
        utter.onerror = () => {
          setSpeakingMsgId(null);
          onDone?.();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeakingMsgId(null);
        onDone?.();
      }
    },
    []
  );

  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
    }
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [open, stopListening, stopSpeaking]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages]);

  const askRepeatAndRelisten = useCallback(
    (langHint: ReplyLang) => {
      const repeatText =
        langHint === 'fr'
          ? "Pardon, je n'ai pas bien compris, peux-tu répéter ?"
          : 'سمح ليا، ما سمعتكش مزيان، عاود شنو قلتي ؟';
      const msgId = `rep-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          role: 'assistant',
          text: repeatText,
          lang: langHint,
        },
      ]);
      if (!voiceMutedRef.current) {
        speakText(repeatText, langHint, msgId, () => {
          if (micSupported) {
            window.setTimeout(() => startListeningRef.current(langHint), 350);
          }
        });
      } else if (micSupported) {
        window.setTimeout(() => startListeningRef.current(langHint), 450);
      }
    },
    [micSupported, speakText]
  );

  const sendMessage = useCallback(
    (rawText: string, opts?: { viaVoice?: boolean; forceLang?: ReplyLang }) => {
      const question = rawText.trim();
      if (!question) return;

      const qLang = opts?.forceLang || detectReplyLang(question, lastLangRef.current);
      lastLangRef.current = qLang;

      // Very short / unclear voice capture -> ask to repeat and reopen mic
      if (opts?.viaVoice && question.replace(/[^\p{L}\p{N}]/gu, '').length < 2) {
        setInput('');
        askRepeatAndRelisten(qLang);
        return;
      }

      stopListening();
      stopSpeaking();

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: question,
        lang: qLang,
      };

      // Always read fresh localStorage offline! ZERO network calls, ZERO 404!
      const localData = readLocalErpData(state);
      const reply = generateLocalReply(question, localData, qLang);
      const cleanReply = cleanPlainText(reply.text);
      const replyId = `a-${Date.now() + 1}`;

      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: replyId,
          role: 'assistant',
          text: cleanReply,
          lang: reply.lang,
        },
      ]);
      setInput('');

      // Read answer aloud automatically if not muted
      if (!voiceMutedRef.current) {
        speakText(cleanReply, reply.lang, replyId);
      }
    },
    [askRepeatAndRelisten, speakText, state, stopListening, stopSpeaking]
  );

  sendMessageRef.current = sendMessage;

  const startListening = useCallback(
    (langOverride?: ReplyLang) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setMicSupported(false);
        return;
      }

      stopSpeaking();
      stopListening();

      const recLang = langOverride || lastLangRef.current || defaultLang;
      lastLangRef.current = recLang;

      const rec = new Ctor();
      rec.lang = recLang === 'fr' ? 'fr-FR' : 'ar-MA';
      rec.continuous = true;
      rec.interimResults = true;

      transcriptRef.current = '';
      autoSubmittedRef.current = false;
      voiceErrorRef.current = false;
      isListeningRequestedRef.current = true;
      setInput('');
      setListening(true);

      const scheduleAutoSend = () => {
        clearSilenceTimer();
        silenceTimerRef.current = window.setTimeout(() => {
          const captured = transcriptRef.current.trim();
          if (autoSubmittedRef.current) return;
          autoSubmittedRef.current = true;
          stopListening();
          if (captured.length >= 2) {
            sendMessageRef.current(captured, {
              viaVoice: true,
              forceLang: detectReplyLang(captured, recLang),
            });
          } else {
            askRepeatAndRelisten(recLang);
          }
        }, 2000);
      };

      rec.onstart = () => {
        micBlockedRef.current = false;
        setMicBlocked(false);
      };

      rec.onresult = (ev) => {
        micBlockedRef.current = false;
        setMicBlocked(false);
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i += 1) {
          const chunk = (ev.results[i][0]?.transcript || '').trim();
          if (chunk && parts[parts.length - 1] !== chunk) {
            parts.push(chunk);
          }
        }
        const cleaned = parts.join(' ').replace(/\s+/g, ' ').trim();
        transcriptRef.current = cleaned;
        setInput(cleaned);
        if (cleaned) {
          scheduleAutoSend();
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          voiceErrorRef.current = true;
          micBlockedRef.current = true;
          isListeningRequestedRef.current = false;
          setMicBlocked(true);
          stopListening();
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'audio-capture') {
          voiceErrorRef.current = true;
        }
      };

      rec.onend = () => {
        clearSilenceTimer();
        recognitionRef.current = null;
        setListening(false);
        if (autoSubmittedRef.current || micBlockedRef.current) return;
        const captured = transcriptRef.current.trim();
        if (isListeningRequestedRef.current) {
          isListeningRequestedRef.current = false;
          if (captured.length >= 2) {
            autoSubmittedRef.current = true;
            sendMessageRef.current(captured, {
              viaVoice: true,
              forceLang: detectReplyLang(captured, recLang),
            });
          } else if (voiceErrorRef.current || captured.length === 0) {
            askRepeatAndRelisten(recLang);
          }
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        setListening(false);
        isListeningRequestedRef.current = false;
        recognitionRef.current = null;
      }
    },
    [askRepeatAndRelisten, clearSilenceTimer, defaultLang, stopListening, stopSpeaking]
  );

  startListeningRef.current = startListening;

  const requestMicPermission = useCallback(async () => {
    if (micRequesting) return;
    setMicRequesting(true);
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
      micBlockedRef.current = false;
      setMicBlocked(false);
      startListeningRef.current(defaultLang);
    } catch {
      // User declined again — keep chat fully usable by typing without blocking
      micBlockedRef.current = true;
      setMicBlocked(true);
    } finally {
      setMicRequesting(false);
    }
  }, [defaultLang, micRequesting]);

  const toggleMic = () => {
    if (listening) {
      const captured = transcriptRef.current.trim();
      autoSubmittedRef.current = true;
      stopListening();
      if (captured.length >= 2) {
        sendMessage(captured, {
          viaVoice: true,
          forceLang: detectReplyLang(captured, lastLangRef.current),
        });
      }
      return;
    }
    if (micBlocked) {
      void requestMicPermission();
      return;
    }
    startListening(defaultLang);
  };

  if (activePage === 'settings') return null;

  return (
    <div data-ai-chat="true" className="no-print">
      {/* Floating AI Button — bottom LEFT */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="المساعد الذكي"
        title="STE BELHAJ SUD - المساعد الذكي"
        className="fixed bottom-20 left-4 lg:bottom-6 lg:left-6 z-[70] w-[60px] h-[60px] rounded-full bg-[#FF7A00] hover:bg-[#E86E00] text-white shadow-[0_10px_28px_rgba(255,122,0,0.45)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer ring-4 ring-white/80"
      >
        {open ? <X className="w-6 h-6 stroke-[2.5]" /> : <Bot className="w-7 h-7" />}
      </button>

      {/* Chat Window: Full-screen on Mobile, right floating panel on PC */}
      {open && (
        <div
          dir="auto"
          className="fixed inset-0 sm:inset-auto sm:bottom-24 sm:right-6 z-[110] w-full sm:w-[430px] h-[100dvh] sm:h-[600px] sm:max-h-[calc(100dvh-120px)] rounded-none sm:rounded-2xl border-0 sm:border sm:border-[#1B8FE0] shadow-[0_24px_64px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden text-white"
          style={{
            background:
              'linear-gradient(180deg, #000000 0%, #0A2547 35%, #0F4A82 70%, #1B8FE0 100%)',
          }}
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#050B14]/95 border-b border-[#1B8FE0]/50 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#FF7A00] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(255,122,0,0.35)]">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] sm:text-sm font-bold leading-tight truncate">
                  STE BELHAJ SUD - المساعد الذكي
                </div>
                <div className="text-[11px] text-[#7DD3FC] font-medium inline-flex items-center gap-1.5 truncate">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span>En ligne - Mode local</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !voiceMuted;
                  setVoiceMuted(nextMuted);
                  if (nextMuted) stopSpeaking();
                }}
                title={voiceMuted ? 'تفعيل الصوت' : 'كتم الصوت'}
                aria-label={voiceMuted ? 'Activer la voix' : 'Couper la voix'}
                className={`h-9 px-2.5 rounded-xl flex items-center gap-1 text-xs font-bold cursor-pointer transition-colors ${
                  voiceMuted
                    ? 'bg-[#1466A8] border border-[#2FA8F0] text-white'
                    : 'bg-[#FF7A00] text-white hover:bg-[#E86E00]'
                }`}
              >
                {voiceMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  stopListening();
                  setMessages([
                    {
                      id: 'welcome',
                      role: 'assistant',
                      text: 'تم مسح المحادثة. سولني بالصوت أو بالكتابة على بياناتك.',
                      lang: 'darija',
                    },
                  ]);
                }}
                title="مسح المحادثة"
                aria-label="مسح المحادثة"
                className="w-9 h-9 rounded-xl bg-[#0F3A66] hover:bg-[#1466A8] border border-[#1B8FE0]/50 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="إغلاق"
                aria-label="إغلاق"
                className="w-9 h-9 rounded-xl bg-[#0F3A66] hover:bg-[#FF7A00] border border-[#1B8FE0]/50 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 4 Quick Buttons: 2 rows on mobile, 1 row on PC */}
          <div className="px-3 py-2.5 bg-[#0A2547]/90 border-b border-[#1B8FE0]/40 grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            {QUICK_BUTTONS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => sendMessage(label)}
                className="min-h-[42px] sm:min-h-[34px] px-2 rounded-xl bg-[#1466A8] hover:bg-[#FF7A00] border border-[#2FA8F0] text-[12px] sm:text-[11px] font-bold text-white transition-colors cursor-pointer truncate"
              >
                {label}
              </button>
            ))}
          </div>

          {/* Messages List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
            {messages.map((m) => {
              const isSpeakingThis = speakingMsgId === m.id;
              const isRtl = isRtlMessage(m.text, m.lang);
              return (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-[14px] sm:text-[13px] leading-relaxed whitespace-pre-wrap shadow-md ${
                      isRtl ? 'text-right' : 'text-left'
                    } ${
                      m.role === 'user'
                        ? 'bg-[#FF7A00] text-white rounded-ee-sm font-medium'
                        : 'bg-[#0F3A66]/95 text-white border border-[#1B8FE0] rounded-es-sm'
                    }`}
                  >
                    <div dir={isRtl ? 'rtl' : 'ltr'} className={isRtl ? 'text-right' : 'text-left'}>
                      {renderBiDiText(m.text, isRtl)}
                    </div>
                    {m.role === 'assistant' && (
                      <div className="mt-2 pt-1.5 border-t border-[#1B8FE0]/40 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSpeakingThis) {
                              stopSpeaking();
                            } else {
                              speakText(m.text, m.lang, m.id);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] sm:text-[11px] font-bold cursor-pointer transition-colors ${
                            isSpeakingThis
                              ? 'bg-[#FF7A00] text-white'
                              : 'bg-[#1466A8] border border-[#2FA8F0] text-white hover:bg-[#FF7A00]'
                          }`}
                        >
                          {isSpeakingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>إعادة الاستماع</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={listEndRef} />
          </div>

          {/* Live Listening / Compact Mic Permission Button */}
          {listening && (
            <div
              dir="rtl"
              className="px-3.5 py-2 text-[12px] font-bold flex items-center gap-2 border-t shrink-0 bg-red-600/90 border-red-400 text-white text-right"
            >
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-white animate-pulse shrink-0" />
              <span className="truncate">كنهضر... هضر دابا... (إرسال تلقائي بعد 2 ثواني)</span>
            </div>
          )}
          {!listening && micBlocked && micSupported && (
            <div className="px-3 py-2 border-t border-[#1B8FE0]/40 bg-[#0A2547]/90 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void requestMicPermission();
                }}
                disabled={micRequesting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF7A00] hover:bg-[#E86E00] disabled:opacity-60 text-white text-[12px] font-bold cursor-pointer transition-colors"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>{micRequesting ? 'Demande...' : 'Autoriser le micro'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  micBlockedRef.current = false;
                  setMicBlocked(false);
                }}
                className="p-1 text-white/75 hover:text-white cursor-pointer shrink-0"
                aria-label="Fermer"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Input Bar — stuck cleanly to bottom on mobile with large touch targets */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 safe-pb bg-[#050B14]/95 border-t border-[#1B8FE0]/50 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'كنسمعك دابا...' : 'اكتب سؤالك هنا...'}
              className="flex-1 min-w-0 h-12 sm:h-11 px-4 rounded-xl border border-[#2FA8F0] bg-[#1466A8] text-[15px] sm:text-sm text-white placeholder:text-white/70 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]"
            />
            {micSupported && (
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? 'إيقاف الميكروفون' : 'التحدث بالميكروفون'}
                title={listening ? 'إيقاف وإرسال' : 'هضر بالميكروفون'}
                className={`w-12 h-12 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                  listening
                    ? 'bg-red-600 text-white animate-pulse ring-4 ring-red-400/50'
                    : 'bg-[#FF7A00] hover:bg-[#E86E00] text-white'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
            )}
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="إرسال"
              title="إرسال"
              className="w-12 h-12 sm:w-11 sm:h-11 rounded-full bg-[#FF7A00] hover:bg-[#E86E00] text-white flex items-center justify-center cursor-pointer disabled:opacity-45 shrink-0 transition-colors"
            >
              <Send className="w-5 h-5 sm:w-4 sm:h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
