import { Language, Product } from './types';
import { DARIJA_DICT } from './locales/darija';
import { TZM_DICT } from './locales/tzm';
import { WORLD_PART_1, type WorldTuple } from './locales/world1';
import { WORLD_PART_2 } from './locales/world2';
import { WORLD_PART_3 } from './locales/world3';
import {
  CATEGORY_ALL,
  PRODUCT_DESC_ALL,
  ROLE_LABEL_ALL,
  ROLE_SHORT_ALL,
  TERM_ALL,
  TERM_LANG_INDEX,
} from './locales/terms';

export const LANG_STORAGE_KEY = 'ste_belhaj_sud_lang';

export interface LangOption {
  code: Language;
  short: string;
  label: string;
  searchName: string;
  flag: string;
  dir: 'ltr' | 'rtl';
  locale: string;
}

export const LANGUAGE_OPTIONS: LangOption[] = [
  { code: 'darija', short: 'DZ', label: 'Darija المغربية', searchName: 'darija moroccan marocain arabية الدارجة المغربية', flag: '🇲🇦', dir: 'rtl', locale: 'ar-MA' },
  { code: 'tzm', short: 'TZM', label: 'Tamazight ⵜⴰⵎⴰⵣⵉⵖⵜ', searchName: 'tamazight amazigh berber tifinagh chelha ⵜⴰⵎⴰⵣⵉⵖⵜ أمازيغية', flag: '🇲🇦', dir: 'ltr', locale: 'fr-MA' },
  { code: 'fr', short: 'FR', label: 'Français', searchName: 'francais french فرنسي', flag: '🇫🇷', dir: 'ltr', locale: 'fr-MA' },
  { code: 'ar', short: 'AR', label: 'العربية', searchName: 'arabic arabe العربية', flag: '🇲🇦', dir: 'rtl', locale: 'ar-MA' },
  { code: 'en', short: 'EN', label: 'English', searchName: 'english anglais إنجليزي', flag: '🇬🇧', dir: 'ltr', locale: 'en-US' },
  { code: 'es', short: 'ES', label: 'Español', searchName: 'spanish espagnol إسباني', flag: '🇪🇸', dir: 'ltr', locale: 'es-ES' },
  { code: 'de', short: 'DE', label: 'Deutsch', searchName: 'german allemand ألماني', flag: '🇩🇪', dir: 'ltr', locale: 'de-DE' },
  { code: 'it', short: 'IT', label: 'Italiano', searchName: 'italian italien إيطالي', flag: '🇮🇹', dir: 'ltr', locale: 'it-IT' },
  { code: 'pt', short: 'PT', label: 'Português', searchName: 'portuguese portugais برتغالي', flag: '🇵🇹', dir: 'ltr', locale: 'pt-PT' },
  { code: 'nl', short: 'NL', label: 'Nederlands', searchName: 'dutch neerlandais هولندي', flag: '🇳🇱', dir: 'ltr', locale: 'nl-NL' },
  { code: 'tr', short: 'TR', label: 'Türkçe', searchName: 'turkish turc تركي', flag: '🇹🇷', dir: 'ltr', locale: 'tr-TR' },
  { code: 'ru', short: 'RU', label: 'Русский', searchName: 'russian russe روسي', flag: '🇷🇺', dir: 'ltr', locale: 'ru-RU' },
  { code: 'zh', short: 'ZH', label: '中文', searchName: 'chinese chinois صيني mandarin', flag: '🇨🇳', dir: 'ltr', locale: 'zh-CN' },
  { code: 'hi', short: 'HI', label: 'हिन्दी', searchName: 'hindi هندي', flag: '🇮🇳', dir: 'ltr', locale: 'hi-IN' },
];

const VALID_CODES = new Set<Language>(LANGUAGE_OPTIONS.map((o) => o.code));

const WORLD_LANG_INDEX: Partial<Record<Language, number>> = {
  es: 0,
  de: 1,
  it: 2,
  pt: 3,
  nl: 4,
  tr: 5,
  ru: 6,
  zh: 7,
  hi: 8,
};

const WORLD_ALL: Record<string, WorldTuple> = {
  ...WORLD_PART_1,
  ...WORLD_PART_2,
  ...WORLD_PART_3,
};

let activeLangCache: Language | null = null;

export function isRtlLanguage(lang: Language): boolean {
  return lang === 'ar' || lang === 'darija';
}

export function getLangOption(lang: Language): LangOption {
  return LANGUAGE_OPTIONS.find((o) => o.code === lang) || LANGUAGE_OPTIONS[0];
}

export function getLocaleCode(lang: Language): string {
  return getLangOption(lang).locale;
}

export function getCurrencySymbol(lang: Language): string {
  if (lang === 'ar' || lang === 'darija') return 'درهم';
  return 'DH';
}

export function formatCurrency(value: number, lang?: Language): string {
  const effectiveLang = lang ?? getSavedLanguage();
  const locale = getLocaleCode(effectiveLang);
  const rounded = Math.round(value * 100) / 100;
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
  }).format(rounded);
  return `${formatted} ${getCurrencySymbol(effectiveLang)}`;
}

export function normalizeLanguage(raw: unknown): Language {
  if (typeof raw === 'string' && VALID_CODES.has(raw as Language)) {
    return raw as Language;
  }
  return 'darija';
}

export function detectBrowserLanguage(): Language {
  try {
    if (typeof navigator === 'undefined') return 'darija';
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ].filter(Boolean);

    for (const raw of candidates) {
      const code = raw.toLowerCase();
      if (code.startsWith('ary') || code === 'ar-ma') return 'darija';
      if (code.startsWith('tzm') || code.startsWith('zgh') || code.startsWith('shi') || code.startsWith('kab')) return 'tzm';
      if (code.startsWith('ar')) return 'ar';
      if (code.startsWith('fr')) return 'fr';
      if (code.startsWith('en')) return 'en';
      if (code.startsWith('es')) return 'es';
      if (code.startsWith('de')) return 'de';
      if (code.startsWith('it')) return 'it';
      if (code.startsWith('pt')) return 'pt';
      if (code.startsWith('nl')) return 'nl';
      if (code.startsWith('tr')) return 'tr';
      if (code.startsWith('ru')) return 'ru';
      if (code.startsWith('zh')) return 'zh';
      if (code.startsWith('hi')) return 'hi';
    }
  } catch {
    // Ignore detection errors
  }
  return 'darija';
}

export function getSavedLanguage(): Language {
  if (activeLangCache) return activeLangCache;
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && VALID_CODES.has(saved as Language)) {
      activeLangCache = saved as Language;
      return activeLangCache;
    }
  } catch {
    // Ignore storage read errors
  }
  const detected = detectBrowserLanguage();
  activeLangCache = detected;
  return detected;
}

export function saveLanguage(lang: Language): void {
  activeLangCache = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write errors
  }
}

type LangMap = Record<Language, string>;

function pick(lang: Language, map: Partial<LangMap>, fallback: string): string {
  return map[lang] ?? map.en ?? map.fr ?? fallback;
}

function translateDynamic(lang: Language, fr: string): string | null {
  let m: RegExpMatchArray | null;

  // 1. Toutes (N)
  if ((m = fr.match(/^Toutes \((\d+)\)$/))) {
    const n = m[1];
    return pick(lang, {
      darija: `كلشي (${n})`, tzm: `ⵎⴰⵕⵕⴰ (${n})`, ar: `الكل (${n})`, en: `All (${n})`,
      es: `Todas (${n})`, de: `Alle (${n})`, it: `Tutte (${n})`, pt: `Todas (${n})`,
      nl: `Alle (${n})`, tr: `Tümü (${n})`, ru: `Все (${n})`, zh: `全部 (${n})`, hi: `सभी (${n})`,
    }, fr);
  }

  // 2. N étoiles
  if ((m = fr.match(/^(\d+(?:\.\d+)?) étoiles$/))) {
    const n = m[1];
    return pick(lang, {
      darija: `${n} نجوم`, tzm: `${n} ⵉⵜⵔⴰⵏ`, ar: `${n} نجوم`, en: `${n} stars`,
      es: `${n} estrellas`, de: `${n} Sterne`, it: `${n} stelle`, pt: `${n} estrelas`,
      nl: `${n} sterren`, tr: `${n} yıldız`, ru: `${n} звёзд`, zh: `${n} 星`, hi: `${n} सितारे`,
    }, fr);
  }

  // 3. Commande ID -> status
  if ((m = fr.match(/^Commande (.+) → (.+)$/))) {
    const [, id, rawStatus] = m;
    const st = translateTerm(rawStatus, lang);
    return pick(lang, {
      darija: `الكوموند ${id} ← ${st}`, tzm: `ⴰⵙⵓⵜⵔ ${id} → ${st}`, ar: `الطلب ${id} ← ${st}`, en: `Order ${id} → ${st}`,
      es: `Pedido ${id} → ${st}`, de: `Bestellung ${id} → ${st}`, it: `Ordine ${id} → ${st}`, pt: `Pedido ${id} → ${st}`,
      nl: `Bestelling ${id} → ${st}`, tr: `Sipariş ${id} → ${st}`, ru: `Заказ ${id} → ${st}`, zh: `订单 ${id} → ${st}`, hi: `ऑर्डर ${id} → ${st}`,
    }, fr);
  }

  // 4. Demande envoyée le DATE
  if ((m = fr.match(/^Demande envoyée le (.+)$/))) {
    const d = m[1];
    return pick(lang, {
      darija: `الطلب تصيفط نهار ${d}`, tzm: `ⴰⵙⵓⵜⵔ ⵉⵜⵜⵓⵣⵏ ${d}`, ar: `تم إرسال الطلب يوم ${d}`, en: `Request sent on ${d}`,
      es: `Solicitud enviada el ${d}`, de: `Anfrage gesendet am ${d}`, it: `Richiesta inviata il ${d}`, pt: `Pedido enviado em ${d}`,
      nl: `Verzoek verzonden op ${d}`, tr: `Talep gönderildi: ${d}`, ru: `Запрос отправлен ${d}`, zh: `申请已发送于 ${d}`, hi: `अनुरोध भेजा गया ${d}`,
    }, fr);
  }

  // 5. Avance de AMT déduite automatiquement
  if ((m = fr.match(/^Avance de (.+) déduite automatiquement$/))) {
    const amt = m[1];
    return pick(lang, {
      darija: `تسبيق ديال ${amt} تنقص أوتوماتيك`, tzm: `ⴰⵙⴱⵇ ⵏ ${amt} ⵉⵜⵜⵓⴽⴽⵙ`, ar: `تم خصم سلفة ${amt} تلقائيًا`, en: `Advance of ${amt} deducted automatically`,
      es: `Anticipo de ${amt} deducido automáticamente`, de: `Vorschuss von ${amt} automatisch abgezogen`, it: `Anticipo di ${amt} detratto automaticamente`, pt: `Adiantamento de ${amt} deduzido automaticamente`,
      nl: `Voorschot van ${amt} automatisch verrekend`, tr: `${amt} avans otomatik düşüldü`, ru: `Аванс ${amt} удержан автоматически`, zh: `已自动扣除预支 ${amt}`, hi: `${amt} का अग्रिम स्वचालित रूप से घटाया गया`,
    }, fr);
  }

  // 6. Contrat TYPE PDF prêt pour NAME
  if ((m = fr.match(/^Contrat (.+) PDF prêt pour (.+)$/))) {
    const [, type, name] = m;
    const tLabel = translateTerm(type, lang);
    return pick(lang, {
      darija: `كونطرا ${tLabel} PDF واجدة لـ ${name}`, tzm: `PDF ⵏ ⵓⵎⵙⴰⵙⴰ ${tLabel} ⵉ ${name}`, ar: `عقد ${tLabel} PDF جاهز لـ ${name}`, en: `${tLabel} PDF contract ready for ${name}`,
      es: `Contrato ${tLabel} PDF listo para ${name}`, de: `Vertrag ${tLabel} PDF bereit für ${name}`, it: `Contratto ${tLabel} PDF pronto per ${name}`, pt: `Contrato ${tLabel} PDF pronto para ${name}`,
      nl: `Contract ${tLabel} PDF klaar voor ${name}`, tr: `${name} için ${tLabel} PDF sözleşmesi hazır`, ru: `Договор ${tLabel} PDF готов для ${name}`, zh: `${name} 的 ${tLabel} PDF 合同已就绪`, hi: `${name} के लिए ${tLabel} PDF अनुबंध तैयार`,
    }, fr);
  }

  // 7. PDF contrat NAME prêt
  if ((m = fr.match(/^PDF contrat (.+) prêt$/))) {
    const name = m[1];
    return pick(lang, {
      darija: `PDF ديال كونطرا ${name} واجد`, tzm: `PDF ⵏ ⵓⵎⵙⴰⵙⴰ ${name} ⵉⵎⵓⵜⵜⵉ`, ar: `ملف PDF لعقد ${name} جاهز`, en: `Contract PDF ready for ${name}`,
      es: `PDF contrato ${name} listo`, de: `Vertrags-PDF für ${name} bereit`, it: `PDF contratto ${name} pronto`, pt: `PDF contrato ${name} pronto`,
      nl: `Contract-PDF voor ${name} klaar`, tr: `${name} sözleşme PDF hazır`, ru: `PDF договора ${name} готов`, zh: `${name} 合同 PDF 已就绪`, hi: `${name} अनुबंध PDF तैयार`,
    }, fr);
  }

  // 8. Bon de commande envoyé à SUP (MOQ× PROD)
  if ((m = fr.match(/^Bon de commande envoyé à (.+) \((\d+)× (.+)\)$/))) {
    const [, sup, moq, prod] = m;
    return pick(lang, {
      darija: `بون كوموند تصيفط لـ ${sup} (${moq}× ${prod})`, tzm: `ⴰⵙⵓⵜⵔ ⵉⵜⵜⵓⵣⵏ ⵉ ${sup} (${moq}× ${prod})`, ar: `تم إرسال طلب الشراء إلى ${sup} (${moq}× ${prod})`, en: `Purchase order sent to ${sup} (${moq}× ${prod})`,
      es: `Orden de compra enviada a ${sup} (${moq}× ${prod})`, de: `Bestellung gesendet an ${sup} (${moq}× ${prod})`, it: `Ordine inviato a ${sup} (${moq}× ${prod})`, pt: `Pedido enviado para ${sup} (${moq}× ${prod})`,
      nl: `Bestelbon verzonden naar ${sup} (${moq}× ${prod})`, tr: `${sup} tedarikçisine sipariş gönderildi (${moq}× ${prod})`, ru: `Заказ отправлен ${sup} (${moq}× ${prod})`, zh: `采购单已发送至 ${sup} (${moq}× ${prod})`, hi: `${sup} को क्रय आदेश भेजा गया (${moq}× ${prod})`,
    }, fr);
  }

  // 9. Statut livraison mis à jour : STATUS
  if ((m = fr.match(/^Statut livraison mis à jour : (.+)$/))) {
    const st = translateTerm(m[1], lang);
    return pick(lang, {
      darija: `حالة التوصيل تبدلات: ${st}`, tzm: `ⴰⴷⴷⴰⴷ ⵏ ⵓⵙⵉⵡⴹ ⵉⵜⵜⵓⵙⵏⴼⵍ : ${st}`, ar: `تم تحديث حالة التوصيل: ${st}`, en: `Delivery status updated: ${st}`,
      es: `Estado de entrega actualizado: ${st}`, de: `Lieferstatus aktualisiert: ${st}`, it: `Stato consegna aggiornato: ${st}`, pt: `Estado de entrega atualizado: ${st}`,
      nl: `Bezorgstatus bijgewerkt: ${st}`, tr: `Teslimat durumu güncellendi: ${st}`, ru: `Статус доставки обновлён: ${st}`, zh: `配送状态已更新：${st}`, hi: `डिलीवरी स्थिति अपडेट हुई: ${st}`,
    }, fr);
  }

  // 10. Tarifs auto ajoutés à la facture · Livraison gratuite dès AMT
  if ((m = fr.match(/^Tarifs auto ajoutés à la facture · Livraison gratuite dès (.+)$/))) {
    const amt = m[1];
    return pick(lang, {
      darija: `الأثمنة كتزاد أوتوماتيك ف الفاكتورة · التوصيل فابور من ${amt}`, tzm: `ⵉⵜⵉⴳⵏ ⵜⵜⵓⵔⵏⴰⵏ · ⴰⵙⵉⵡⴹ ⴱⴰⵟⵍ ⵙⴳ ${amt}`, ar: `تُضاف الأسعار تلقائيًا للفاتورة · توصيل مجاني ابتداءً من ${amt}`, en: `Rates added automatically to invoices · Free delivery from ${amt}`,
      es: `Tarifas añadidas automáticamente · Envío gratis desde ${amt}`, de: `Tarife automatisch hinzugefügt · Gratisversand ab ${amt}`, it: `Tariffe aggiunte automaticamente · Consegna gratuita da ${amt}`, pt: `Taxas adicionadas automaticamente · Entrega grátis a partir de ${amt}`,
      nl: `Tarieven automatisch toegevoegd · Gratis bezorging vanaf ${amt}`, tr: `Ücretler faturaya otomatik eklenir · ${amt} üzeri ücretsiz teslimat`, ru: `Тарифы добавляются автоматически · Бесплатная доставка от ${amt}`, zh: `费用自动计入发票 · 满 ${amt} 免运费`, hi: `दरें चालान में स्वतः जुड़ती हैं · ${amt} से मुफ्त डिलीवरी`,
    }, fr);
  }

  // 11. Reste N METRIC pour atteindre l'objectif.
  if ((m = fr.match(/^Reste (\d+(?:\.\d+)?) (.+) pour atteindre l'objectif\.$/))) {
    const [, n, metric] = m;
    const met = translateTerm(metric, lang);
    return pick(lang, {
      darija: `بقى ${n} ${met} باش توصل للهدف.`, tzm: `ⵢⴰⵇⵇⵉⵎ ${n} ${met} ⵉ ⵓⵡⵜⵜⴰⵙ.`, ar: `تبقى ${n} ${met} لتحقيق الهدف.`, en: `${n} ${met} left to reach the target.`,
      es: `Faltan ${n} ${met} para alcanzar el objetivo.`, de: `Noch ${n} ${met} bis zum Ziel.`, it: `Mancano ${n} ${met} all’obiettivo.`, pt: `Faltam ${n} ${met} para atingir o objetivo.`,
      nl: `Nog ${n} ${met} tot het doel.`, tr: `Hedefe ulaşmaya ${n} ${met} kaldı.`, ru: `Осталось ${n} ${met} до цели.`, zh: `距离目标还差 ${n} ${met}。`, hi: `लक्ष्य तक पहुँचने के लिए ${n} ${met} शेष।`,
    }, fr);
  }

  // 12. Meilleures ventes (PERIOD)
  if ((m = fr.match(/^Meilleures ventes \((.+)\)$/))) {
    const p = translateTerm(m[1], lang);
    return pick(lang, {
      darija: `أحسن مبيعات (${p})`, tzm: `ⵜⵉⵏⵣⵣⵉⵡⵉⵏ ⵜⵉⵎⵇⵇⵔⴰⵏⵉⵏ (${p})`, ar: `الأكثر مبيعًا (${p})`, en: `Best Sellers (${p})`,
      es: `Más vendidos (${p})`, de: `Bestseller (${p})`, it: `Più venduti (${p})`, pt: `Mais vendidos (${p})`,
      nl: `Bestsellers (${p})`, tr: `Çok satanlar (${p})`, ru: `Лидеры продаж (${p})`, zh: `畅销排行 (${p})`, hi: `बेस्ट सेलर (${p})`,
    }, fr);
  }

  // 13. Prix mis à jour & synchronisé avec Site 1 (AMT)
  if ((m = fr.match(/^Prix mis à jour & synchronisé avec Site 1 \((.+)\)$/))) {
    const amt = m[1];
    return pick(lang, {
      darija: `الثمن تبدل وتسانكرونيزا مع الموقع 1 (${amt})`, tzm: `ⴰⵜⵉⴳ ⵉⵜⵜⵓⵙⵏⴼⵍ ⴷ ⵓⵙⵉⵜ 1 (${amt})`, ar: `تم تحديث السعر ومزامنته مع الموقع 1 (${amt})`, en: `Price updated & synced with Site 1 (${amt})`,
      es: `Precio actualizado y sincronizado con Sitio 1 (${amt})`, de: `Preis aktualisiert & mit Seite 1 synchronisiert (${amt})`, it: `Prezzo aggiornato e sincronizzato con Sito 1 (${amt})`, pt: `Preço atualizado e sincronizado com Site 1 (${amt})`,
      nl: `Prijs bijgewerkt en gesynchroniseerd met Site 1 (${amt})`, tr: `Fiyat güncellendi ve Site 1 ile eşitlendi (${amt})`, ru: `Цена обновлена и синхронизирована с Сайтом 1 (${amt})`, zh: `价格已更新并同步至网站 1 (${amt})`, hi: `मूल्य अपडेट किया गया और साइट 1 से सिंक हुआ (${amt})`,
    }, fr);
  }

  // 14. Modifiez une fois → mise à jour auto sur Site 1 · Dernière sync : TS
  if ((m = fr.match(/^Modifiez une fois → mise à jour auto sur Site 1 · Dernière sync : (.+)$/))) {
    const ts = m[1];
    return pick(lang, {
      darija: `بدل مرة وحدة ← كيتبدل أوتوماتيك ف الموقع 1 · آخر مزامنة: ${ts}`, tzm: `ⵙⵏⴼⵍ ⵢⴰⵜ ⵜⵉⴽⴽⵍⵜ → ⴰⵙⵉⵜ 1 · ⴰⵙⵎⴰⵏ : ${ts}`, ar: `عدّل مرة واحدة ← تحديث تلقائي على الموقع 1 · آخر مزامنة: ${ts}`, en: `Edit once → auto update on Site 1 · Last sync: ${ts}`,
      es: `Edita una vez → actualización auto en Sitio 1 · Última sync: ${ts}`, de: `Einmal ändern → Auto-Update auf Seite 1 · Letzte Sync: ${ts}`, it: `Modifica una volta → agg. auto su Sito 1 · Ultima sync: ${ts}`, pt: `Edite uma vez → atualização auto no Site 1 · Última sync: ${ts}`,
      nl: `Eenmaal wijzigen → auto-update op Site 1 · Laatste sync: ${ts}`, tr: `Bir kez düzenle → Site 1 otomatik güncellenir · Son eşitleme: ${ts}`, ru: `Измените один раз → автообновление на Сайте 1 · Синхр.: ${ts}`, zh: `修改一次 → 网站 1 自动更新 · 上次同步：${ts}`, hi: `एक बार बदलें → साइट 1 पर स्वतः अपडेट · अंतिम सिंक: ${ts}`,
    }, fr);
  }

  // 15. NAME supprimé (backup sauvegardé)
  if ((m = fr.match(/^(.+) supprimé \(backup sauvegardé\)$/))) {
    const name = m[1];
    return pick(lang, {
      darija: `${name} تمسح (النسخة الاحتياطية محفوظة)`, tzm: `${name} ⵉⵜⵜⵓⴽⴽⵙ (ⴰⵃⵟⵟⵓ ⵉⵃⴹⴰ)`, ar: `تم حذف ${name} (تم حفظ نسخة احتياطية)`, en: `${name} deleted (backup saved)`,
      es: `${name} eliminado (copia guardada)`, de: `${name} gelöscht (Backup gespeichert)`, it: `${name} eliminato (backup salvato)`, pt: `${name} eliminado (backup salvo)`,
      nl: `${name} verwijderd (back-up opgeslagen)`, tr: `${name} silindi (yedek kaydedildi)`, ru: `${name} удалён (копия сохранена)`, zh: `已删除 ${name}（已保存备份）`, hi: `${name} हटाया गया (बैकअप सहेजा गया)`,
    }, fr);
  }

  // 16. Vert = bon · Jaune = faible (<N) · Rouge = 0 (Non disponible Site 1) · Bleu = nouveau
  if ((m = fr.match(/^Vert = bon · Jaune = faible \(<(\d+)\) · Rouge = 0 \(Non disponible Site 1\) · Bleu = nouveau$/))) {
    const n = m[1];
    return pick(lang, {
      darija: `خضر = مزيان · صفر = قليل (<${n}) · حمر = 0 (تقاضا ف الموقع 1) · زرق = جديد`,
      tzm: `ⴰⵣⴳⵣⴰ = ⵉⴼⵓⵍⴽⵉ · ⴰⵡⵔⴰⵖ = ⵉⴷⵔⵓⵙ (<${n}) · ⴰⵣⴳⴳⵯⴰⵖ = 0 · ⴰⵣⵔⴳⴰ = ⴰⵎⴰⵢⵏⵓ`,
      ar: `أخضر = جيد · أصفر = منخفض (<${n}) · أحمر = 0 (غير متوفر بالموقع 1) · أزرق = جديد`,
      en: `Green = good · Yellow = low (<${n}) · Red = 0 (Unavailable Site 1) · Blue = new`,
      es: `Verde = bueno · Amarillo = bajo (<${n}) · Rojo = 0 (No disponible Sitio 1) · Azul = nuevo`,
      de: `Grün = gut · Gelb = niedrig (<${n}) · Rot = 0 (Nicht verfügbar Seite 1) · Blau = neu`,
      it: `Verde = buono · Giallo = basso (<${n}) · Rosso = 0 (Non disponibile Sito 1) · Blu = nuovo`,
      pt: `Verde = bom · Amarelo = baixo (<${n}) · Vermelho = 0 (Indisponível Site 1) · Azul = novo`,
      nl: `Groen = goed · Geel = laag (<${n}) · Rood = 0 (Niet beschikbaar Site 1) · Blauw = nieuw`,
      tr: `Yeşil = iyi · Sarı = düşük (<${n}) · Kırmızı = 0 (Site 1 yok) · Mavi = yeni`,
      ru: `Зелёный = норма · Жёлтый = мало (<${n}) · Красный = 0 (Нет на Сайте 1) · Синий = новый`,
      zh: `绿色 = 充足 · 黄色 = 偏低 (<${n}) · 红色 = 0 (网站 1 缺货) · 蓝色 = 新增`,
      hi: `हरा = अच्छा · पीला = कम (<${n}) · लाल = 0 (साइट 1 अनुपलब्ध) · नीला = नया`,
    }, fr);
  }

  // 17. NAME est en rupture de stock
  if ((m = fr.match(/^(.+) est en rupture de stock$/))) {
    const name = m[1];
    return pick(lang, {
      darija: `${name} تقاضا من الستوك`, tzm: `${name} ⵉⵙⵙⵓⵔ ⴳ ⵓⵙⵜⵓⴽ`, ar: `${name} غير متوفر بالمخزون`, en: `${name} is out of stock`,
      es: `${name} está agotado`, de: `${name} ist ausverkauft`, it: `${name} è esaurito`, pt: `${name} está esgotado`,
      nl: `${name} is uitverkocht`, tr: `${name} stokta yok`, ru: `${name} нет в наличии`, zh: `${name} 已缺货`, hi: `${name} स्टॉक में नहीं है`,
    }, fr);
  }

  // 18. Client dépasse le plafond (A > B). Il doit payer l'ancien d'abord.
  if ((m = fr.match(/^Client dépasse le plafond \((.+) > (.+)\)\. Il doit payer l['’]ancien d['’]abord\.$/))) {
    const [, a, b] = m;
    return pick(lang, {
      darija: `الكليان فات السقف (${a} > ${b}). خاصو يخلص القديم الأول.`, tzm: `ⴰⵎⵙⴰⵖ ⵉⵣⵔⵉ ⴰⵙقف (${a} > ${b}). ⵉⵅⵚⵚⴰ ⴰⴷ ⵉⴼⵔⵓ ⴰⵇⴱⵓⵔ.`, ar: `العميل تجاوز السقف (${a} > ${b}). يجب تسديد الرصيد السابق أولًا.`, en: `Client exceeds credit limit (${a} > ${b}). Must settle previous balance first.`,
      es: `El cliente supera el límite (${a} > ${b}). Debe pagar lo anterior primero.`, de: `Kunde überschreitet Limit (${a} > ${b}). Muss Altschuld zuerst begleichen.`, it: `Il cliente supera il fido (${a} > ${b}). Deve saldare il precedente prima.`, pt: `Cliente excede o limite (${a} > ${b}). Deve pagar o anterior primeiro.`,
      nl: `Klant overschrijdt limiet (${a} > ${b}). Eerst oud saldo betalen.`, tr: `Müşteri limiti aştı (${a} > ${b}). Önce eski borcu ödemeli.`, ru: `Клиент превысил лимит (${a} > ${b}). Сначала нужно погасить долг.`, zh: `客户超出信用额度 (${a} > ${b})，须先结清旧账。`, hi: `ग्राहक सीमा से अधिक है (${a} > ${b})। पहले पिछला बकाया चुकाएँ।`,
    }, fr);
  }

  // 19. BLOQUÉ : Client dépasse le plafond (A > B)...
  if ((m = fr.match(/^BLOQUÉ : Client dépasse le plafond \((.+) > (.+)\)\. Il doit payer l['’]ancien d['’]abord\.$/))) {
    const [, a, b] = m;
    return pick(lang, {
      darija: `بلوكي: الكليان فات السقف (${a} > ${b}). خاصو يخلص القديم الأول.`, tzm: `ⵉⵜⵜⵓⴱⵍⵓⴽⴰ : ⴰⵎⵙⴰⵖ ⵉⵣⵔⵉ ⴰⵙⵇⴼ (${a} > ${b}).`, ar: `محظور: العميل تجاوز السقف (${a} > ${b}). يجب تسديد الرصيد السابق أولًا.`, en: `BLOCKED: Client exceeds credit limit (${a} > ${b}). Must settle previous balance first.`,
      es: `BLOQUEADO: Cliente supera límite (${a} > ${b}). Debe saldar primero.`, de: `GESPERRT: Kunde überschreitet Limit (${a} > ${b}). Erst Altschuld zahlen.`, it: `BLOCCATO: Cliente supera il fido (${a} > ${b}). Saldare il precedente.`, pt: `BLOQUEADO: Cliente excede limite (${a} > ${b}). Pagar o anterior primeiro.`,
      nl: `GEBLOKKEERD: Klant boven limiet (${a} > ${b}). Eerst oud saldo voldoen.`, tr: `ENGELLENDİ: Müşteri limiti aştı (${a} > ${b}). Önce eski borcu ödeyin.`, ru: `ЗАБЛОКИРОВАНО: превышен лимит (${a} > ${b}). Погасите старый долг.`, zh: `已拦截：客户超出额度 (${a} > ${b})，须先结清旧账。`, hi: `अवरुद्ध: ग्राहक सीमा से अधिक (${a} > ${b})। पहले पुराना बकाया चुकाएँ।`,
    }, fr);
  }

  // 20. Alerte 80% : NAME proche du plafond (AMT restants)
  if ((m = fr.match(/^Alerte 80% : (.+) proche du plafond \((.+) restants\)\.?$/))) {
    const [, who, amt] = m;
    const isGeneric = who === 'Client';
    const target = isGeneric ? translateTerm('Client', lang) : who;
    return pick(lang, {
      darija: `تنبيه 80%: ${target} قريب من السقف (بقى ${amt})`, tzm: `ⴰⵍⵖⵓ 80% : ${target} ⵇⵔⵉⴱ ⴰⵙⵇⴼ (${amt} ⵢⴰⵇⵇⵉⵎ)`, ar: `تنبيه 80%: ${target} قريب من السقف (المتبقي ${amt})`, en: `80% Alert: ${target} near credit limit (${amt} remaining)`,
      es: `Alerta 80%: ${target} cerca del límite (${amt} restantes)`, de: `80%-Warnung: ${target} nahe am Limit (${amt} übrig)`, it: `Avviso 80%: ${target} vicino al limite (${amt} residui)`, pt: `Alerta 80%: ${target} perto do limite (${amt} restantes)`,
      nl: `80%-melding: ${target} bijna aan limiet (${amt} over)`, tr: `%80 Uyarı: ${target} limite yaklaştı (${amt} kaldı)`, ru: `Предупреждение 80%: ${target} близко к лимиту (осталось ${amt})`, zh: `80% 预警：${target} 接近信用额度（剩余 ${amt}）`, hi: `80% अलर्ट: ${target} सीमा के करीब (${amt} शेष)`,
    }, fr);
  }

  // 21. Vente validée · Facture INV créée & stock mis à jour
  if ((m = fr.match(/^Vente validée · Facture (.+) créée & stock mis à jour$/))) {
    const inv = m[1];
    return pick(lang, {
      darija: `البيع تافاليدا · الفاكتورة ${inv} تقادات والستوك تحدّث`, tzm: `ⵜⵉⵏⵣⵣⵉ ⵜⵙⵖⵏ · ⵜⴰⴼⴰⵜⵓⵔⵜ ${inv} ⵜⵜⵓⵙⵏⴼⵍ`, ar: `تم تأكيد البيع · إنشاء الفاتورة ${inv} وتحديث المخزون`, en: `Sale confirmed · Invoice ${inv} created & stock updated`,
      es: `Venta confirmada · Factura ${inv} creada y stock actualizado`, de: `Verkauf bestätigt · Rechnung ${inv} erstellt & Bestand aktualisiert`, it: `Vendita confermata · Fattura ${inv} creata e stock aggiornato`, pt: `Venda validada · Fatura ${inv} criada e stock atualizado`,
      nl: `Verkoop bevestigd · Factuur ${inv} aangemaakt & voorraad bijgewerkt`, tr: `Satış onaylandı · ${inv} faturası oluşturuldu ve stok güncellendi`, ru: `Продажа подтверждена · Счёт ${inv} создан, склад обновлён`, zh: `销售已确认 · 发票 ${inv} 已创建且库存已更新`, hi: `बिक्री पुष्ट · चालान ${inv} बना और स्टॉक अपडेट हुआ`,
    }, fr);
  }

  // 22. NUM (TYPE) créé
  if ((m = fr.match(/^(\S+) \((.+)\) créé$/))) {
    const [, num, type] = m;
    const tLabel = translateTerm(type, lang);
    return pick(lang, {
      darija: `${num} (${tLabel}) تقاد`, tzm: `${num} (${tLabel}) ⵉⵜⵜⵓⵙⵏⵓⵍⴼⴰ`, ar: `تم إنشاء ${num} (${tLabel})`, en: `${num} (${tLabel}) created`,
      es: `${num} (${tLabel}) creado`, de: `${num} (${tLabel}) erstellt`, it: `${num} (${tLabel}) creato`, pt: `${num} (${tLabel}) criado`,
      nl: `${num} (${tLabel}) aangemaakt`, tr: `${num} (${tLabel}) oluşturuldu`, ru: `${num} (${tLabel}) создан`, zh: `${num} (${tLabel}) 已创建`, hi: `${num} (${tLabel}) बनाया गया`,
    }, fr);
  }

  // 23. A → B (NEXT) généré sans ressaisie
  if ((m = fr.match(/^(\S+) → (\S+) \((.+)\) généré sans ressaisie$/))) {
    const [, a, b, next] = m;
    const nLabel = translateTerm(next, lang);
    return pick(lang, {
      darija: `${a} ← ${b} (${nLabel}) تقاد بلا ما تعاود تكتب`, tzm: `${a} → ${b} (${nLabel}) ⵉⵜⵜⵓⵙⵏⵓⵍⴼⴰ`, ar: `تم إنشاء ${a} ← ${b} (${nLabel}) تلقائيًا`, en: `${a} → ${b} (${nLabel}) generated automatically`,
      es: `${a} → ${b} (${nLabel}) generado sin reescribir`, de: `${a} → ${b} (${nLabel}) automatisch erstellt`, it: `${a} → ${b} (${nLabel}) generato automaticamente`, pt: `${a} → ${b} (${nLabel}) gerado automaticamente`,
      nl: `${a} → ${b} (${nLabel}) automatisch aangemaakt`, tr: `${a} → ${b} (${nLabel}) otomatik oluşturuldu`, ru: `${a} → ${b} (${nLabel}) создан автоматически`, zh: `${a} → ${b} (${nLabel}) 已自动生成`, hi: `${a} → ${b} (${nLabel}) स्वचालित रूप से बना`,
    }, fr);
  }

  // 24. Convertir en NEXT
  if ((m = fr.match(/^Convertir en (.+)$/))) {
    const nLabel = translateTerm(m[1], lang);
    return pick(lang, {
      darija: `حول لـ ${nLabel}`, tzm: `ⵙⵏⴼⵍ ⵖⵔ ${nLabel}`, ar: `تحويل إلى ${nLabel}`, en: `Convert to ${nLabel}`,
      es: `Convertir a ${nLabel}`, de: `Umwandeln in ${nLabel}`, it: `Converti in ${nLabel}`, pt: `Converter em ${nLabel}`,
      nl: `Omzetten naar ${nLabel}`, tr: `${nLabel} belgesine dönüştür`, ru: `Преобразовать в ${nLabel}`, zh: `转换为 ${nLabel}`, hi: `${nLabel} में बदलें`,
    }, fr);
  }

  // 25. Caisse clôturée : STATUS (DIFF)
  if ((m = fr.match(/^Caisse clôturée : (.+) \((.+)\)$/))) {
    const st = translateTerm(m[1], lang);
    const diff = m[2];
    return pick(lang, {
      darija: `الصندوق تسد: ${st} (${diff})`, tzm: `ⵜⴰⵙⵏⴷⵓⵇⵜ ⵜⵜⵓⵇⵇⵏ : ${st} (${diff})`, ar: `تم إغلاق الصندوق: ${st} (${diff})`, en: `Register closed: ${st} (${diff})`,
      es: `Caja cerrada: ${st} (${diff})`, de: `Kasse abgeschlossen: ${st} (${diff})`, it: `Cassa chiusa: ${st} (${diff})`, pt: `Caixa fechado: ${st} (${diff})`,
      nl: `Kas gesloten: ${st} (${diff})`, tr: `Kasa kapatıldı: ${st} (${diff})`, ru: `Касса закрыта: ${st} (${diff})`, zh: `已关账：${st} (${diff})`, hi: `कैश बंद: ${st} (${diff})`,
    }, fr);
  }

  // 26. Paiement partiel de AMT enregistré
  if ((m = fr.match(/^Paiement partiel de (.+) enregistré$/))) {
    const amt = m[1];
    return pick(lang, {
      darija: `خلاص جزئي ديال ${amt} تسجل`, tzm: `ⴰⴼⵔⵓ ⴰⵎⵣⵣⵢⴰⵏ ⵏ ${amt} ⵉⵜⵜⵓⵙⴽⵍⵙ`, ar: `تم تسجيل دفعة جزئية بقيمة ${amt}`, en: `Partial payment of ${amt} recorded`,
      es: `Pago parcial de ${amt} registrado`, de: `Teilzahlung von ${amt} erfasst`, it: `Pagamento parziale di ${amt} registrato`, pt: `Pagamento parcial de ${amt} registado`,
      nl: `Deelbetaling van ${amt} geregistreerd`, tr: `${amt} kısmi ödeme kaydedildi`, ru: `Частичная оплата ${amt} записана`, zh: `已登记部分付款 ${amt}`, hi: `${amt} का आंशिक भुगतान दर्ज`,
    }, fr);
  }

  // 27. Plafond crédit mis à jour : AMT
  if ((m = fr.match(/^Plafond crédit mis à jour : (.+)$/))) {
    const amt = m[1];
    return pick(lang, {
      darija: `سقف الكريدي تبدل: ${amt}`, tzm: `ⴰⵙⵇⴼ ⵏ ⵓⵔⴹⴰⵍ ⵉⵜⵜⵓⵙⵏⴼⵍ : ${amt}`, ar: `تم تحديث سقف الائتمان: ${amt}`, en: `Credit limit updated: ${amt}`,
      es: `Límite de crédito actualizado: ${amt}`, de: `Kreditlimit aktualisiert: ${amt}`, it: `Limite di credito aggiornato: ${amt}`, pt: `Limite de crédito atualizado: ${amt}`,
      nl: `Kredietlimiet bijgewerkt: ${amt}`, tr: `Kredi limiti güncellendi: ${amt}`, ru: `Кредитный лимит обновлён: ${amt}`, zh: `信用额度已更新：${amt}`, hi: `क्रेडिट सीमा अपडेट: ${amt}`,
    }, fr);
  }

  // 28. Filtrées automatiquement selon votre rôle (ROLE)
  if ((m = fr.match(/^Filtrées automatiquement selon votre rôle \((.*)\)$/))) {
    const r = translateTerm(m[1], lang);
    return pick(lang, {
      darija: `مصفيين أوتوماتيك على حساب الدور ديالك (${r})`, tzm: `ⵜⵜⵓⵙⵜⴰⵢⵏ ⵙ ⵜⵡⵓⵔⵉ ⵏⵏⴽ (${r})`, ar: `مُصفاة تلقائيًا حسب دورك (${r})`, en: `Automatically filtered by your role (${r})`,
      es: `Filtradas automáticamente según tu rol (${r})`, de: `Automatisch nach Ihrer Rolle gefiltert (${r})`, it: `Filtrate automaticamente per il tuo ruolo (${r})`, pt: `Filtradas automaticamente pelo seu cargo (${r})`,
      nl: `Automatisch gefilterd op uw rol (${r})`, tr: `Rolünüze göre otomatik filtrelendi (${r})`, ru: `Автоматически отфильтровано по вашей роли (${r})`, zh: `已按您的角色自动筛选 (${r})`, hi: `आपकी भूमिका के अनुसार स्वतः फ़िल्टर (${r})`,
    }, fr);
  }

  // 29. Sauvegarde restaurée depuis FILE
  if ((m = fr.match(/^Sauvegarde restaurée depuis (.+)$/))) {
    const file = m[1];
    return pick(lang, {
      darija: `النسخة الاحتياطية ترجعات من ${file}`, tzm: `ⴰⵃⵟⵟⵓ ⵉⵜⵜⵓⵙⵓⵖⵍ ⵙⴳ ${file}`, ar: `تمت استعادة النسخة الاحتياطية من ${file}`, en: `Backup restored from ${file}`,
      es: `Copia restaurada desde ${file}`, de: `Backup wiederhergestellt aus ${file}`, it: `Backup ripristinato da ${file}`, pt: `Backup restaurado de ${file}`,
      nl: `Back-up hersteld vanuit ${file}`, tr: `Yedek şuradan geri yüklendi: ${file}`, ru: `Копия восстановлена из ${file}`, zh: `已从 ${file} 恢复备份`, hi: `${file} से बैकअप पुनर्स्थापित`,
    }, fr);
  }

  // 30. Chaque jour 02:00 → Google Drive (FOLDER) · Dimanche 08:00 → EMAIL
  if ((m = fr.match(/^Chaque jour 02:00 → Google Drive \((.+)\) · Dimanche 08:00 → (.+)$/))) {
    const [, folder, email] = m;
    return pick(lang, {
      darija: `كل نهار 02:00 ← Google Drive (${folder}) · الأحد 08:00 ← ${email}`,
      tzm: `ⴽⵓ ⴰⵙⵙ 02:00 → Google Drive (${folder}) · ⴰⵙⴰⵎⴰⵙ 08:00 → ${email}`,
      ar: `يوميًا 02:00 ← Google Drive (${folder}) · الأحد 08:00 ← ${email}`,
      en: `Daily 02:00 → Google Drive (${folder}) · Sunday 08:00 → ${email}`,
      es: `Diario 02:00 → Google Drive (${folder}) · Domingo 08:00 → ${email}`,
      de: `Täglich 02:00 → Google Drive (${folder}) · Sonntag 08:00 → ${email}`,
      it: `Ogni giorno 02:00 → Google Drive (${folder}) · Domenica 08:00 → ${email}`,
      pt: `Diariamente 02:00 → Google Drive (${folder}) · Domingo 08:00 → ${email}`,
      nl: `Dagelijks 02:00 → Google Drive (${folder}) · Zondag 08:00 → ${email}`,
      tr: `Her gün 02:00 → Google Drive (${folder}) · Pazar 08:00 → ${email}`,
      ru: `Ежедневно 02:00 → Google Drive (${folder}) · Вс 08:00 → ${email}`,
      zh: `每天 02:00 → Google Drive (${folder}) · 周日 08:00 → ${email}`,
      hi: `प्रतिदिन 02:00 → Google Drive (${folder}) · रविवार 08:00 → ${email}`,
    }, fr);
  }

  // 31. Versions sauvegardées (N/30)
  if ((m = fr.match(/^Versions sauvegardées \((\d+)\/30\)$/))) {
    const n = m[1];
    return pick(lang, {
      darija: `النسخ المحفوظة (${n}/30)`, tzm: `ⵜⵉⵙⵓⵇⴰⵍ ⵉⵃⴹⴰⵏ (${n}/30)`, ar: `النسخ المحفوظة (${n}/30)`, en: `Saved Versions (${n}/30)`,
      es: `Versiones guardadas (${n}/30)`, de: `Gespeicherte Versionen (${n}/30)`, it: `Versioni salvate (${n}/30)`, pt: `Versões guardadas (${n}/30)`,
      nl: `Opgeslagen versies (${n}/30)`, tr: `Kaydedilen sürümler (${n}/30)`, ru: `Сохранённые версии (${n}/30)`, zh: `已保存版本 (${n}/30)`, hi: `सहेजे गए संस्करण (${n}/30)`,
    }, fr);
  }

  // 32. Version "LABEL" restaurée avec succès
  if ((m = fr.match(/^Version "(.+)" restaurée avec succès$/))) {
    const label = m[1];
    return pick(lang, {
      darija: `النسخة "${label}" ترجعات بنجاح`, tzm: `ⵜⴰⵙⵓⵇⵍⵜ "${label}" ⵜⵜⵓⵙⵓⵖⵍ`, ar: `تمت استعادة النسخة "${label}" بنجاح`, en: `Version "${label}" restored successfully`,
      es: `Versión "${label}" restaurada con éxito`, de: `Version "${label}" erfolgreich wiederhergestellt`, it: `Versione "${label}" ripristinata con successo`, pt: `Versão "${label}" restaurada com sucesso`,
      nl: `Versie "${label}" succesvol hersteld`, tr: `"${label}" sürümü başarıyla geri yüklendi`, ru: `Версия "${label}" успешно восстановлена`, zh: `版本 "${label}" 恢复成功`, hi: `संस्करण "${label}" सफलतापूर्वक पुनर्स्थापित`,
    }, fr);
  }

  // 33. Version "LABEL" restaurée depuis DEST
  if ((m = fr.match(/^Version "(.+)" restaurée depuis (.+)$/))) {
    const [, label, dest] = m;
    const dLabel = translateTerm(dest, lang);
    return pick(lang, {
      darija: `النسخة "${label}" ترجعات من ${dLabel}`, tzm: `ⵜⴰⵙⵓⵇⵍⵜ "${label}" ⵙⴳ ${dLabel}`, ar: `تمت استعادة النسخة "${label}" من ${dLabel}`, en: `Version "${label}" restored from ${dLabel}`,
      es: `Versión "${label}" restaurada desde ${dLabel}`, de: `Version "${label}" wiederhergestellt aus ${dLabel}`, it: `Versione "${label}" ripristinata da ${dLabel}`, pt: `Versão "${label}" restaurada de ${dLabel}`,
      nl: `Versie "${label}" hersteld vanuit ${dLabel}`, tr: `"${label}" sürümü ${dLabel} konumundan yüklendi`, ru: `Версия "${label}" восстановлена из ${dLabel}`, zh: `版本 "${label}" 已从 ${dLabel} 恢复`, hi: `संस्करण "${label}" ${dLabel} से पुनर्स्थापित`,
    }, fr);
  }

  // 34. NAME débloqué / bloqué
  if ((m = fr.match(/^(.+) (débloqué|bloqué)$/))) {
    const [, name, action] = m;
    const isUnblock = action === 'débloqué';
    return pick(lang, isUnblock ? {
      darija: `${name} تفتح`, tzm: `${name} ⵉⵜⵜⵓⵔⵥⵎ`, ar: `تم إلغاء حظر ${name}`, en: `${name} unblocked`,
      es: `${name} desbloqueado`, de: `${name} entsperrt`, it: `${name} sbloccato`, pt: `${name} desbloqueado`,
      nl: `${name} gedeblokkeerd`, tr: `${name} engeli kaldırıldı`, ru: `${name} разблокирован`, zh: `${name} 已解锁`, hi: `${name} अनब्लॉक हुआ`,
    } : {
      darija: `${name} تبلكا`, tzm: `${name} ⵉⵜⵜⵓⴱⵍⵓⴽⴰ`, ar: `تم حظر ${name}`, en: `${name} blocked`,
      es: `${name} bloqueado`, de: `${name} gesperrt`, it: `${name} bloccato`, pt: `${name} bloqueado`,
      nl: `${name} geblokkeerd`, tr: `${name} engellendi`, ru: `${name} заблокирован`, zh: `${name} 已封禁`, hi: `${name} ब्लॉक हुआ`,
    }, fr);
  }

  // 35. Nouveau PIN (CODE) enregistré pour NAME
  if ((m = fr.match(/^Nouveau PIN \((.+)\) enregistré pour (.+)$/))) {
    const [, code, name] = m;
    return pick(lang, {
      darija: `كود PIN جديد (${code}) تسجل لـ ${name}`, tzm: `PIN ⴰⵎⴰⵢⵏⵓ (${code}) ⵉ ${name}`, ar: `تم حفظ رمز PIN الجديد (${code}) لـ ${name}`, en: `New PIN (${code}) saved for ${name}`,
      es: `Nuevo PIN (${code}) guardado para ${name}`, de: `Neue PIN (${code}) gespeichert für ${name}`, it: `Nuovo PIN (${code}) salvato per ${name}`, pt: `Novo PIN (${code}) guardado para ${name}`,
      nl: `Nieuwe PIN (${code}) opgeslagen voor ${name}`, tr: `${name} için yeni PIN (${code}) kaydedildi`, ru: `Новый PIN (${code}) сохранён для ${name}`, zh: `已为 ${name} 保存新 PIN (${code})`, hi: `${name} के लिए नया PIN (${code}) सहेजा गया`,
    }, fr);
  }

  // 36. Activer TVA (RATE%)
  if ((m = fr.match(/^Activer TVA \((\d+(?:\.\d+)?)%\)$/))) {
    const rate = m[1];
    return pick(lang, {
      darija: `خدم TVA (${rate}%)`, tzm: `ⵙⵎⵀⵍ TVA (${rate}%)`, ar: `تفعيل الضريبة (${rate}%)`, en: `Enable VAT (${rate}%)`,
      es: `Activar IVA (${rate}%)`, de: `MwSt. aktivieren (${rate}%)`, it: `Attiva IVA (${rate}%)`, pt: `Ativar IVA (${rate}%)`,
      nl: `BTW activeren (${rate}%)`, tr: `KDV etkinleştir (${rate}%)`, ru: `Включить НДС (${rate}%)`, zh: `启用增值税 (${rate}%)`, hi: `VAT सक्षम करें (${rate}%)`,
    }, fr);
  }

  // 37. Basculer KEY
  if ((m = fr.match(/^Basculer (.+)$/))) {
    const k = translateTerm(m[1], lang);
    return pick(lang, {
      darija: `بدل ${k}`, tzm: `ⵙⵏⴼⵍ ${k}`, ar: `تبديل ${k}`, en: `Toggle ${k}`,
      es: `Alternar ${k}`, de: `Umschalten: ${k}`, it: `Attiva/disattiva ${k}`, pt: `Alternar ${k}`,
      nl: `Wissel ${k}`, tr: `${k} değiştir`, ru: `Переключить ${k}`, zh: `切换 ${k}`, hi: `${k} टॉगल करें`,
    }, fr);
  }

  // 38. Bienvenue NAME (ROLE)
  if ((m = fr.match(/^Bienvenue (.+) \((.+)\)$/))) {
    const [, name, role] = m;
    return pick(lang, {
      darija: `مرحبا بيك ${name} (${role})`, tzm: `ⴰⵏⵙⵓⴼ ${name} (${role})`, ar: `مرحبًا ${name} (${role})`, en: `Welcome ${name} (${role})`,
      es: `Bienvenido ${name} (${role})`, de: `Willkommen ${name} (${role})`, it: `Benvenuto ${name} (${role})`, pt: `Bem-vindo ${name} (${role})`,
      nl: `Welkom ${name} (${role})`, tr: `Hoş geldiniz ${name} (${role})`, ru: `Добро пожаловать, ${name} (${role})`, zh: `欢迎 ${name} (${role})`, hi: `स्वागत है ${name} (${role})`,
    }, fr);
  }

  // 39. Sauvegarde enregistrée → DEST
  if ((m = fr.match(/^Sauvegarde enregistrée → (.+)$/))) {
    const dest = translateTerm(m[1], lang);
    return pick(lang, {
      darija: `النسخة الاحتياطية تحفظات ← ${dest}`, tzm: `ⴰⵃⵟⵟⵓ ⵉⵃⴹⴰ → ${dest}`, ar: `تم حفظ النسخة الاحتياطية ← ${dest}`, en: `Backup saved → ${dest}`,
      es: `Copia guardada → ${dest}`, de: `Backup gespeichert → ${dest}`, it: `Backup salvato → ${dest}`, pt: `Backup salvo → ${dest}`,
      nl: `Back-up opgeslagen → ${dest}`, tr: `Yedek kaydedildi → ${dest}`, ru: `Копия сохранена → ${dest}`, zh: `备份已保存 → ${dest}`, hi: `बैकअप सहेजा गया → ${dest}`,
    }, fr);
  }

  // 40. Fichier Excel "NAME" exporté
  if ((m = fr.match(/^Fichier Excel "(.+)" exporté$/))) {
    const name = m[1];
    return pick(lang, {
      darija: `فيشيه إكسيل "${name}" تخرج`, tzm: `Excel "${name}" ⵉⵜⵜⵓⵙⵓⴼⵖ`, ar: `تم تصدير ملف إكسل "${name}"`, en: `Excel file "${name}" exported`,
      es: `Archivo Excel "${name}" exportado`, de: `Excel-Datei "${name}" exportiert`, it: `File Excel "${name}" esportato`, pt: `Ficheiro Excel "${name}" exportado`,
      nl: `Excel-bestand "${name}" geëxporteerd`, tr: `Excel dosyası "${name}" dışa aktarıldı`, ru: `Файл Excel "${name}" экспортирован`, zh: `Excel 文件 "${name}" 已导出`, hi: `Excel फ़ाइल "${name}" निर्यात की गई`,
    }, fr);
  }

  // 41. À relancer (Dj) / Actif (Dj)
  if ((m = fr.match(/^À relancer \((\d+)j\)$/))) {
    const d = m[1];
    return pick(lang, {
      darija: `خاصو تذكير (${d} يوم)`, tzm: `ⴰⵙⴽⵜⵉ (${d} ⵡ)`, ar: `يحتاج تذكيرًا (${d} يومًا)`, en: `Follow up (${d}d)`,
      es: `Seguimiento (${d}d)`, de: `Nachfassen (${d}T)`, it: `Da ricontattare (${d}g)`, pt: `Contactar (${d}d)`,
      nl: `Opvolgen (${d}d)`, tr: `Takip et (${d}g)`, ru: `Напомнить (${d}д)`, zh: `需跟进 (${d}天)`, hi: `फ़ॉलो-अप (${d}दिन)`,
    }, fr);
  }
  if ((m = fr.match(/^Actif \((\d+)j\)$/))) {
    const d = m[1];
    return pick(lang, {
      darija: `خدام (${d} يوم)`, tzm: `ⵉⵜⵜⵓⵙⵎⵀⵍ (${d} ⵡ)`, ar: `نشط (${d} يومًا)`, en: `Active (${d}d)`,
      es: `Activo (${d}d)`, de: `Aktiv (${d}T)`, it: `Attivo (${d}g)`, pt: `Ativo (${d}d)`,
      nl: `Actief (${d}d)`, tr: `Aktif (${d}g)`, ru: `Активен (${d}д)`, zh: `活跃 (${d}天)`, hi: `सक्रिय (${d}दिन)`,
    }, fr);
  }

  // 42. N clôture(s) avec manque — dernier écart : AMT (BY)
  if ((m = fr.match(/^(\d+) clôture\(s\) avec manque — dernier écart : (.+) \((.+)\)$/))) {
    const [, n, amt, by] = m;
    return pick(lang, {
      darija: `${n} سدة بالناقص — آخر فرق: ${amt} (${by})`, tzm: `${n} ⵜⴰⵇⵇⵏⵜ ⵙ ⵓⵅⵚⵚⴰ — ${amt} (${by})`, ar: `${n} إغلاق مع عجز — آخر فارق: ${amt} (${by})`, en: `${n} closing(s) with shortage — latest variance: ${amt} (${by})`,
      es: `${n} cierre(s) con faltante — última diferencia: ${amt} (${by})`, de: `${n} Abschluss/Abschlüsse mit Fehlbetrag — letzte Differenz: ${amt} (${by})`, it: `${n} chiusura/e con ammanco — ultimo scarto: ${amt} (${by})`, pt: `${n} fecho(s) com falta — último desvio: ${amt} (${by})`,
      nl: `${n} afsluiting(en) met tekort — laatste verschil: ${amt} (${by})`, tr: `${n} açık kapanış — son fark: ${amt} (${by})`, ru: `${n} закрытий с недостачей — посл. разница: ${amt} (${by})`, zh: `${n} 次关账短缺 — 最近差异：${amt} (${by})`, hi: `${n} क्लोजिंग में कमी — अंतिम अंतर: ${amt} (${by})`,
    }, fr);
  }

  // 43. QTY unité(s) déclarée(s) abîmée(s) sur MOVES mouvement(s).
  if ((m = fr.match(/^(\d+) unité\(s\) déclarée\(s\) abîmée\(s\) sur (\d+) mouvement\(s\)\.$/))) {
    const [, q, mv] = m;
    return pick(lang, {
      darija: `${q} بياسة مهرسة فـ ${mv} حركة.`, tzm: `${q} ⵜⵉⵖⴰⵡⵙⵉⵡⵉⵏ ⵉⵅⵙⵔⵏ ⴳ ${mv} ⵜⵎⵙⴽⴰⵔ.`, ar: `${q} وحدة مسجلة كتالفة ضمن ${mv} حركة مخزون.`, en: `${q} unit(s) reported damaged across ${mv} movement(s).`,
      es: `${q} unidad(es) dañadas en ${mv} movimiento(s).`, de: `${q} beschädigte Einheit(en) in ${mv} Bewegung(en).`, it: `${q} unità danneggiate in ${mv} movimento/i.`, pt: `${q} unidade(s) danificadas em ${mv} movimento(s).`,
      nl: `${q} beschadigde eenheid/eenheden in ${mv} beweging(en).`, tr: `${mv} harekette ${q} hasarlı birim bildirildi.`, ru: `${q} ед. повреждено в ${mv} операциях.`, zh: `${mv} 条变动中共记录 ${q} 件损坏。`, hi: `${mv} मूवमेंट में ${q} क्षतिग्रस्त इकाइयाँ दर्ज।`,
    }, fr);
  }

  // 44. N changement(s) enregistré(s) sous contrôle gérant.
  if ((m = fr.match(/^(\d+) changement\(s\) enregistré\(s\) sous contrôle gérant\.$/))) {
    const n = m[1];
    return pick(lang, {
      darija: `${n} تغيير مسجل تحت مراقبة المدير.`, tzm: `${n} ⵉⵙⵏⴼⴰⵍⵏ ⵜⵜⵓⵙⴽⵍⵙⵏ ⴷⴷⴰⵡ ⵓⵎⴰⵙⴰⵢ.`, ar: `${n} تغيير مسجل تحت إشراف المدير.`, en: `${n} change(s) logged under manager oversight.`,
      es: `${n} cambio(s) registrados bajo control de gerencia.`, de: `${n} Änderung(en) unter Aufsicht der Geschäftsleitung protokolliert.`, it: `${n} modifica/he registrate sotto controllo gestionale.`, pt: `${n} alteração(ões) registadas sob controlo do gerente.`,
      nl: `${n} wijziging(en) vastgelegd onder toezicht van beheerder.`, tr: `Yönetici denetiminde ${n} değişiklik kaydedildi.`, ru: `${n} изм. зафиксировано под контролем управляющего.`, zh: `经理监督下已记录 ${n} 项变更。`, hi: `प्रबंधक निगरानी में ${n} परिवर्तन दर्ज।`,
    }, fr);
  }

  return null;
}

export function tr(lang: Language, fr: string, ar: string, en: string): string {
  if (lang === 'fr') return fr;
  if (lang === 'ar') return ar;
  if (lang === 'en') return en;

  if (lang === 'darija') {
    const exact = DARIJA_DICT[fr];
    if (exact) return exact;
    const dyn = translateDynamic(lang, fr);
    if (dyn) return dyn;
    return ar || en || fr;
  }

  if (lang === 'tzm') {
    const exact = TZM_DICT[fr];
    if (exact) return exact;
    const dyn = translateDynamic(lang, fr);
    if (dyn) return dyn;
    return en || fr;
  }

  const idx = WORLD_LANG_INDEX[lang];
  if (idx !== undefined) {
    const tuple = WORLD_ALL[fr];
    if (tuple && tuple[idx]) return tuple[idx];
    const dyn = translateDynamic(lang, fr);
    if (dyn) return dyn;
  }

  return en || fr;
}

/* ---------------- ROLE / ENUM / STATUS TRANSLATION MAPS ---------------- */

export function translateTerm(term: string | undefined | null, lang: Language): string {
  if (!term) return '';
  if (lang === 'fr') return term;
  const idx = TERM_LANG_INDEX[lang];
  if (idx !== undefined) {
    const entry = TERM_ALL[term];
    if (entry && entry[idx]) return entry[idx];
  }
  return term;
}

/* ---------------- PRODUCT DESCRIPTIONS (MOTORXIA OIL names stay unchanged!) ---------------- */

export function getProductDescription(product: Product, lang: Language): string {
  if (lang === 'fr') return product.description;
  const idx = TERM_LANG_INDEX[lang];
  if (idx !== undefined) {
    const entry = PRODUCT_DESC_ALL[product.sku];
    if (entry && entry[idx]) return entry[idx];
  }
  return product.description;
}

export function getProductCategory(category: string, lang: Language): string {
  if (lang === 'fr') return category;
  const idx = TERM_LANG_INDEX[lang];
  if (idx !== undefined) {
    const entry = CATEGORY_ALL[category];
    if (entry && entry[idx]) return entry[idx];
  }
  return category;
}

export function getRoleLabel(role: string, fallback: string, lang: Language): string {
  if (lang === 'fr') return fallback;
  const idx = TERM_LANG_INDEX[lang];
  if (idx !== undefined) {
    const entry = ROLE_LABEL_ALL[role];
    if (entry && entry[idx]) return entry[idx];
  }
  return translateTerm(fallback, lang);
}

export function getRoleShortLabel(role: string, fallback: string, lang: Language): string {
  if (lang === 'fr') return fallback.split(' / ')[0];
  const idx = TERM_LANG_INDEX[lang];
  if (idx !== undefined) {
    const entry = ROLE_SHORT_ALL[role];
    if (entry && entry[idx]) return entry[idx];
  }
  return translateTerm(fallback.split(' / ')[0], lang);
}
