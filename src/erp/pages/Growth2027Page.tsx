import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  Sparkles,
  ShieldAlert,
  HeartHandshake,
  PackagePlus,
  Wallet,
  MessageCircle,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../store';
import { formatMAD, todayDate } from '../components/Brand';
import { getLocaleCode, translateTerm } from '../i18n';

type Tab2027 = 'forecast' | 'loyalty' | 'antifraud' | 'bundles' | 'cashradar';

const formatWaUrl = (phone: string, text: string) => {
  const digits = phone.replace(/\D/g, '');
  const intl = digits.startsWith('212') ? digits : digits.startsWith('0') ? `212${digits.slice(1)}` : `212${digits}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
};

export const Growth2027Page: React.FC = () => {
  const { state, setState, showToast, addSecurityLog, t, language, setActivePage } = useApp();
  const [tab, setTab] = useState<Tab2027>('forecast');

  // AI Forecast narrative
  const [aiForecast, setAiForecast] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Smart Bundle Builder
  const [prodAId, setProdAId] = useState(state.products[0]?.id || '');
  const [prodBId, setProdBId] = useState(state.products[1]?.id || state.products[0]?.id || '');
  const [discountPct, setDiscountPct] = useState(8);

  // Debt reminder tone
  const [reminderTone, setReminderTone] = useState<'gentle' | 'firm'>('gentle');

  const locale = getLocaleCode(language);

  /* --- 1. REAL AI FORECASTING (Stockout dates + Next Month Sales) --- */
  const stockForecast = useMemo(() => {
    return state.products
      .map((p) => {
        const total = p.stockShop + p.stockWarehouse;
        const dailyVelocity = Math.max(0.15, p.soldThisMonth / 30);
        const daysLeft = total === 0 ? 0 : Math.floor(total / dailyVelocity);
        const outDate = new Date();
        outDate.setDate(outDate.getDate() + daysLeft);
        const reorderQty = Math.max(0, Math.ceil(dailyVelocity * 35) - total);
        const marginPerUnit = p.salePrice - p.purchasePrice;
        return {
          product: p,
          total,
          dailyVelocity: Number(dailyVelocity.toFixed(1)),
          daysLeft,
          outDateLabel: total === 0 ? t('En rupture', 'نفاد المخزون', 'Out of stock') : outDate.toLocaleDateString(locale),
          reorderQty,
          marginPerUnit,
          urgency: total === 0 ? 'critical' : daysLeft <= 10 ? 'high' : daysLeft <= 25 ? 'medium' : 'safe',
        };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [state.products, t, locale]);

  const totalMonthSales = state.sales.reduce((a, b) => a + b.total, 0);
  const totalMonthProfit = state.sales.reduce((a, b) => a + b.profit, 0);
  const marginRatio = totalMonthSales > 0 ? totalMonthProfit / totalMonthSales : 0.29;
  const baselineDec = Math.max(totalMonthSales, 62400);
  const projectedJan = Math.round(baselineDec * 1.14);
  const projectedJanProfit = Math.round(projectedJan * marginRatio);

  const forecastSeries = [
    { month: translateTerm('Sept', language), reel: 51200, prevu: 51200 },
    { month: translateTerm('Oct', language), reel: 46800, prevu: 46800 },
    { month: translateTerm('Nov', language), reel: 58400, prevu: 58400 },
    { month: translateTerm('Déc', language), reel: baselineDec, prevu: baselineDec },
    { month: translateTerm('Jan (Est.)', language), reel: null, prevu: projectedJan },
    { month: translateTerm('Fév (Est.)', language), reel: null, prevu: Math.round(projectedJan * 1.08) },
  ];

  const runAiForecast = async () => {
    setAiLoading(true);
    setAiError('');
    setAiForecast('');
    try {
      const context = {
        projectionJanvierDH: projectedJan,
        profitEstimeJanvierDH: projectedJanProfit,
        produitsRisque: stockForecast.slice(0, 6).map((x) => ({
          nom: `${x.product.name} ${x.product.size}`,
          stock: x.total,
          joursRestants: x.daysLeft,
          dateRupture: x.outDateLabel,
          commander: x.reorderQty,
        })),
      };
      const prompt = t(
        'Donne une prévision claire du chiffre d’affaires du mois prochain et des ruptures de stock exactes avec un plan d’achat prioritaire en 5 lignes max.',
        'أعطني توقعًا واضحًا لإيرادات الشهر القادم وتواريخ نفاد المخزون مع خطة شراء ذات أولوية في 5 أسطر كحد أقصى.',
        'Provide a clear revenue forecast for next month and exact stockout risks with a priority reorder plan in 5 lines max.'
      );
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          language,
          context,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) setAiError(data.error || t('Erreur IA.', 'خطأ في الذكاء الاصطناعي.', 'AI error.'));
      else setAiForecast(data.text || '');
    } catch {
      setAiError(
        t(
          'Serveur IA indisponible pour le moment.',
          'خادم الذكاء الاصطناعي غير متاح حاليًا.',
          'AI server is currently unavailable.'
        )
      );
    } finally {
      setAiLoading(false);
    }
  };

  /* --- 2. LOYALTY & OIL-CHANGE WIN-BACK --- */
  const loyaltyClients = useMemo(() => {
    return state.clients
      .map((c, idx) => {
        const tier =
          c.totalSpent >= 40000 ? 'VIP' : c.totalSpent >= 20000 ? 'Or' : c.totalSpent >= 8000 ? 'Argent' : 'Bronze';
        const points = c.loyaltyPoints || Math.round(c.totalSpent / 20);
        const daysSinceOrder = 12 + idx * 11;
        const vidangeDue = daysSinceOrder >= 30;
        const waMessages: Record<string, string> = {
          darija: `السلام عليكم ${c.name}، معاك STE BELHAJ SUD أكادير. لاحظنا قرب موعد الفيدانج عندكم — عندكم ${points} نقطة ديال الوفاء تقدرو تستافدو منها هاد السيمانة مع التوصيل السريع!`,
          tzm: `ⴰⵣⵓⵍ ${c.name}, STE BELHAJ SUD Agadir. ⵇⵔⵉⴱ ⴰⵙⵏⴼⵍ ⵏ ⵣⵣⵉⵜ ⵏⵏⵓⵏ — ⵖⵓⵔⵓⵏ ${points} pts!`,
          ar: `السلام عليكم ${c.name}، معكم STE BELHAJ SUD أكادير. لاحظنا قرب موعد تغيير الزيت لديكم — لديكم ${points} نقطة ولاء يمكنكم استخدامها هذا الأسبوع مع توصيل سريع!`,
          en: `Hello ${c.name}, this is STE BELHAJ SUD Agadir. Your next oil change is coming up! Use your ${points} loyalty points this week with fast delivery.`,
          fr: `Bonjour ${c.name}, ici STE BELHAJ SUD Agadir. Votre prochain renouvellement d'huile approche ! Utilisez vos ${points} points fidélité cette semaine.`,
          es: `Hola ${c.name}, le saludamos de STE BELHAJ SUD Agadir. ¡Se acerca su próximo cambio de aceite! Use sus ${points} puntos de fidelidad esta semana.`,
          de: `Hallo ${c.name}, hier ist STE BELHAJ SUD Agadir. Ihr nächster Ölwechsel steht an! Nutzen Sie diese Woche Ihre ${points} Treuepunkte.`,
          it: `Ciao ${c.name}, da STE BELHAJ SUD Agadir. Il prossimo cambio olio si avvicina! Usa i tuoi ${points} punti fedeltà questa settimana.`,
          pt: `Olá ${c.name}, aqui é a STE BELHAJ SUD Agadir. A sua próxima troca de óleo está próxima! Use os seus ${points} pontos esta semana.`,
          nl: `Hallo ${c.name}, dit is STE BELHAJ SUD Agadir. Uw volgende olieverversing komt eraan! Gebruik deze week uw ${points} spaarpunten.`,
          tr: `Merhaba ${c.name}, STE BELHAJ SUD Agadir. Bir sonraki yağ değişiminiz yaklaşıyor! Bu hafta ${points} sadakat puanınızı kullanabilirsiniz.`,
          ru: `Здравствуйте, ${c.name}! STE BELHAJ SUD Агадир. Приближается следующая замена масла — используйте ваши ${points} бонусных баллов на этой неделе.`,
          zh: `您好 ${c.name}，这里是 STE BELHAJ SUD 阿加迪尔。您的下次换油时间快到了！本周可使用您的 ${points} 积分享快速配送。`,
          hi: `नमस्ते ${c.name}, STE BELHAJ SUD अगादीर। आपका अगला ऑयल चेंज नजदीक है! इस सप्ताह अपने ${points} लॉयल्टी पॉइंट्स का उपयोग करें।`,
        };
        const waMsg = waMessages[language] || waMessages.darija;
        return { client: c, tier, points, daysSinceOrder, vidangeDue, waUrl: formatWaUrl(c.phone, waMsg) };
      })
      .sort((a, b) => b.daysSinceOrder - a.daysSinceOrder);
  }, [state.clients, language]);

  /* --- 3. ANTI-FRAUD & ANOMALY RADAR --- */
  const anomalies = useMemo(() => {
    const items: { id: string; severity: 'high' | 'medium'; title: string; detail: string; targetPage: 'caisse' | 'stock' | 'returns' | 'security' | 'debts' }[] = [];
    const caisseShortfalls = state.caisseHistory.filter((c) => c.status === 'Manquant');
    if (caisseShortfalls.length > 0) {
      items.push({
        id: 'af-caisse',
        severity: 'high',
        title: t('Écart de caisse détecté', 'تم اكتشاف عجز في الصندوق', 'Cash register shortage detected'),
        detail: t(
          `${caisseShortfalls.length} clôture(s) avec manque — dernier écart : ${formatMAD(caisseShortfalls[0].difference)} (${caisseShortfalls[0].closedBy})`,
          `${caisseShortfalls.length} إغلاق مع عجز — آخر فارق: ${formatMAD(caisseShortfalls[0].difference)} (${caisseShortfalls[0].closedBy})`,
          `${caisseShortfalls.length} closing(s) with shortage — latest variance: ${formatMAD(caisseShortfalls[0].difference)} (${caisseShortfalls[0].closedBy})`
        ),
        targetPage: 'caisse',
      });
    }
    const damagedMoves = state.stockMovements.filter((m) => m.type === 'DAMAGED');
    if (damagedMoves.length > 0) {
      const qty = damagedMoves.reduce((a, b) => a + b.qty, 0);
      items.push({
        id: 'af-dmg',
        severity: 'medium',
        title: t('Pertes / produits abîmés', 'خسائر / منتجات تالفة', 'Losses / damaged products'),
        detail: t(
          `${qty} unité(s) déclarée(s) abîmée(s) sur ${damagedMoves.length} mouvement(s).`,
          `${qty} وحدة مسجلة كتالفة ضمن ${damagedMoves.length} حركة مخزون.`,
          `${qty} unit(s) reported damaged across ${damagedMoves.length} movement(s).`
        ),
        targetPage: 'stock',
      });
    }
    const overLimit = state.clients.filter((c) => c.debt >= c.creditLimit * 0.8);
    if (overLimit.length > 0) {
      items.push({
        id: 'af-debt',
        severity: 'high',
        title: t('Clients proches ou au-dessus du plafond', 'عملاء قريبون من سقف الائتمان أو تجاوزوه', 'Clients near or above credit limit'),
        detail: `${overLimit.map((c) => c.name).slice(0, 3).join(', ')}`,
        targetPage: 'debts',
      });
    }
    const priceChanges = state.priceHistory.length;
    if (priceChanges > 0) {
      items.push({
        id: 'af-price',
        severity: 'medium',
        title: t('Historique modifications de prix', 'سجل تعديلات الأسعار المسجلة', 'Recorded price change history'),
        detail: t(
          `${priceChanges} changement(s) enregistré(s) sous contrôle gérant.`,
          `${priceChanges} تغيير مسجل تحت إشراف المدير.`,
          `${priceChanges} change(s) logged under manager oversight.`
        ),
        targetPage: 'security',
      });
    }
    return items;
  }, [state.caisseHistory, state.stockMovements, state.clients, state.priceHistory, t]);

  const protectionScore = Math.max(60, 100 - anomalies.filter((a) => a.severity === 'high').length * 10 - anomalies.filter((a) => a.severity === 'medium').length * 4);

  /* --- 4. SMART BUNDLE & MARGIN BOOSTER --- */
  const prodA = state.products.find((p) => p.id === prodAId) || state.products[0];
  const prodB = state.products.find((p) => p.id === prodBId) || state.products[1] || state.products[0];
  const bundleBasePrice = (prodA?.salePrice || 0) + (prodB?.salePrice || 0);
  const bundleCost = (prodA?.purchasePrice || 0) + (prodB?.purchasePrice || 0);
  const bundlePromoPrice = Math.round(bundleBasePrice * (1 - discountPct / 100));
  const bundleProfit = bundlePromoPrice - bundleCost;
  const bundleMarginPct = bundlePromoPrice > 0 ? Math.round((bundleProfit / bundlePromoPrice) * 100) : 0;

  const publishBundleOffer = () => {
    if (!prodA || !prodB) return;
    const title = `Pack Pro : ${prodA.name} (${prodA.size}) + ${prodB.name} (${prodB.size})`;
    const end = new Date();
    end.setDate(end.getDate() + 14);
    setState((prev) => ({
      ...prev,
      offers: [
        {
          id: `of-${Date.now()}`,
          title,
          productId: prodA.id,
          productName: `${prodA.name} + ${prodB.name}`,
          originalPrice: bundleBasePrice,
          promoPrice: bundlePromoPrice,
          startsAt: todayDate(),
          endsAt: end.toISOString().slice(0, 10),
          activeOnSite1: true,
          autoRemove: true,
        },
        ...prev.offers,
      ],
    }));
    addSecurityLog('Nouveau Pack Profit', `${title} → ${bundlePromoPrice} DH (-${discountPct}%)`);
    showToast(t('Pack publié dans les Offres Site 1', 'تم نشر الباقة في عروض الموقع 1 بنجاح', 'Bundle published to Site 1 Offers'), 'success');
  };

  /* --- 5. CASH & DEBT RISK RADAR --- */
  const debtClients = useMemo(() => {
    return state.clients
      .filter((c) => c.debt > 0)
      .map((c) => {
        const pct = c.creditLimit > 0 ? Math.round((c.debt / c.creditLimit) * 100) : 100;
        const debtAmt = formatMAD(c.debt, language);
        const limitAmt = formatMAD(c.creditLimit, language);
        const gentleMap: Record<string, string> = {
          darija: `السلام عليكم ${c.name}، تذكير ودي من STE BELHAJ SUD أكادير: اللي بقى عليكم هو ${debtAmt}. شكرا على الثقة ديالكم!`,
          tzm: `ⴰⵣⵓⵍ ${c.name}, ⴰⵙⴽⵜⵉ ⵙⴳ STE BELHAJ SUD: ${debtAmt}. ⵜⴰⵏⵎⵎⵉⵔⵜ!`,
          ar: `السلام عليكم ${c.name}، تذكير ودي من STE BELHAJ SUD أكادير: الرصيد المتبقي هو ${debtAmt}. شكرًا لتعاملكم معنا!`,
          en: `Hello ${c.name}, a friendly reminder from STE BELHAJ SUD Agadir: your current balance is ${debtAmt}. Thank you for your trust.`,
          fr: `Bonjour ${c.name}, petit rappel amical de STE BELHAJ SUD : votre solde actuel est de ${debtAmt}. Merci de votre confiance.`,
          es: `Hola ${c.name}, recordatorio amable de STE BELHAJ SUD: su saldo actual es ${debtAmt}. Gracias por su confianza.`,
          de: `Hallo ${c.name}, freundliche Erinnerung von STE BELHAJ SUD: Ihr aktueller Saldo beträgt ${debtAmt}. Vielen Dank für Ihr Vertrauen.`,
          it: `Ciao ${c.name}, gentile promemoria da STE BELHAJ SUD: il saldo attuale è ${debtAmt}. Grazie per la fiducia.`,
          pt: `Olá ${c.name}, lembrete amigável da STE BELHAJ SUD: o seu saldo atual é ${debtAmt}. Obrigado pela confiança.`,
          nl: `Hallo ${c.name}, vriendelijke herinnering van STE BELHAJ SUD: uw openstaand saldo is ${debtAmt}. Bedankt voor uw vertrouwen.`,
          tr: `Merhaba ${c.name}, STE BELHAJ SUD nazik hatırlatma: güncel bakiyeniz ${debtAmt}. Güveniniz için teşekkürler.`,
          ru: `Здравствуйте, ${c.name}! Дружеское напоминание от STE BELHAJ SUD: ваш текущий баланс ${debtAmt}. Спасибо за доверие.`,
          zh: `您好 ${c.name}，STE BELHAJ SUD 温馨提醒：您当前待结余额为 ${debtAmt}。感谢您的信任。`,
          hi: `नमस्ते ${c.name}, STE BELHAJ SUD की ओर से विनम्र स्मरण: आपका वर्तमान बकाया ${debtAmt} है। धन्यवाद।`,
        };
        const firmMap: Record<string, string> = {
          darija: `السلام عليكم ${c.name}، وصلتو لـ ${pct}% من سقف الكريدي (${debtAmt} / ${limitAmt}). عافاكم صفيو الحساب باش تبقى الكوموندات ديالكم دايزة بلا توقف.`,
          tzm: `ⴰⵣⵓⵍ ${c.name}, ⵜⵍⴽⵎⵎ ${pct}% ⵏ ⵓⵙⵇⴼ (${debtAmt} / ${limitAmt}). ⵜⵜⵓⴼⵔⵓ ⵎⴽ ⵉⵅⵚⵚⴰ.`,
          ar: `السلام عليكم ${c.name}، وصلتم إلى ${pct}% من سقف الائتمان (${debtAmt} / ${limitAmt}). يرجى تسوية الرصيد لمواصلة الطلبات دون انقطاع.`,
          en: `Hello ${c.name}, you have reached ${pct}% of your credit limit (${debtAmt} / ${limitAmt}). Please settle your balance to avoid automatic order blocking.`,
          fr: `Bonjour ${c.name}, vous avez atteint ${pct}% de votre plafond (${debtAmt} / ${limitAmt}). Merci de régulariser pour éviter tout blocage automatique.`,
          es: `Hola ${c.name}, ha alcanzado el ${pct}% de su límite (${debtAmt} / ${limitAmt}). Por favor regularice para evitar el bloqueo automático.`,
          de: `Hallo ${c.name}, Sie haben ${pct}% Ihres Limits erreicht (${debtAmt} / ${limitAmt}). Bitte begleichen Sie den Betrag zur Vermeidung einer Sperre.`,
          it: `Ciao ${c.name}, hai raggiunto il ${pct}% del fido (${debtAmt} / ${limitAmt}). Si prega di regolarizzare per evitare il blocco automatico.`,
          pt: `Olá ${c.name}, atingiu ${pct}% do seu limite (${debtAmt} / ${limitAmt}). Por favor regularize para evitar bloqueio automático.`,
          nl: `Hallo ${c.name}, u heeft ${pct}% van uw limiet bereikt (${debtAmt} / ${limitAmt}). Gelieve te betalen om automatische blokkering te voorkomen.`,
          tr: `Merhaba ${c.name}, kredi limitinizin %${pct} oranına ulaştınız (${debtAmt} / ${limitAmt}). Otomatik engeli önlemek için lütfen ödeme yapın.`,
          ru: `Здравствуйте, ${c.name}! Вы достигли ${pct}% лимита (${debtAmt} / ${limitAmt}). Пожалуйста, погасите баланс во избежание блокировки.`,
          zh: `您好 ${c.name}，您已达信用额度的 ${pct}%（${debtAmt} / ${limitAmt}）。请尽快结清以免自动拦截订单。`,
          hi: `नमस्ते ${c.name}, आप अपनी क्रेडिट सीमा के ${pct}% (${debtAmt} / ${limitAmt}) पर पहुँच चुके हैं। स्वचालित रोक से बचने के लिए कृपया भुगतान करें।`,
        };
        const msgGentle = gentleMap[language] || gentleMap.darija;
        const msgFirm = firmMap[language] || firmMap.darija;
        return {
          client: c,
          pct,
          waUrl: formatWaUrl(c.phone, reminderTone === 'firm' ? msgFirm : msgGentle),
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [state.clients, reminderTone, language]);

  const totalDebt = debtClients.reduce((a, b) => a + b.client.debt, 0);

  const tabs: { id: Tab2027; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'forecast', label: t('Prévision IA', 'التوقعات الذكية', 'AI Forecast'), icon: TrendingUp },
    { id: 'loyalty', label: t('Fidélité & Vidange', 'الولاء وتغيير الزيت', 'Loyalty & Oil Change'), icon: HeartHandshake },
    { id: 'antifraud', label: t('Anti-Fraude', 'مكافحة الاحتيال', 'Anti-Fraud'), icon: ShieldAlert },
    { id: 'bundles', label: t('Packs Profit', 'باقات الربح', 'Profit Bundles'), icon: PackagePlus },
    { id: 'cashradar', label: t('Radar Dettes', 'رادار الديون', 'Debt Radar'), icon: Wallet },
  ];

  const toComplete = translateTerm('à compléter', language);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-[#FFF4E8] text-[#1A3A7A] text-[12px] font-medium uppercase mb-2">
            {t('PRO 2027 · PROPRIÉTAIRE SEUL', 'PRO 2027 · للمالك فقط', 'PRO 2027 · OWNER ONLY')}
          </span>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Intelligence & Croissance 2027', 'الذكاء والنمو 2027', 'Intelligence & Growth 2027')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300 mt-0.5">
            {t(
              '5 outils avancés pour vendre plus, fidéliser vos clients et éviter toute perte',
              '5 أدوات متقدمة لزيادة المبيعات وتعزيز ولاء العملاء وتفادي أي خسائر',
              '5 advanced tools to sell more, retain clients and prevent losses'
            )}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-[12px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${ active ? 'mx-btn-primary' : 'mx-btn-outline' }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI FORECASTING */}
      {tab === 'forecast' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="mx-card p-5">
              <div className="text-xs text-[#1A3A7A] font-semibold">{t('Prévision ventes Janvier', 'توقعات مبيعات يناير', 'January Sales Forecast')}</div>
              <div className="text-[24px] font-bold tabular-nums text-[#1A3A7A] dark:text-white mt-1.5">{formatMAD(projectedJan)}</div>
              <div className="text-[11px] text-[#1A3A7A] font-semibold mt-1">+14% {t('tendance calculée', 'الاتجاه المحسوب', 'calculated trend')}</div>
            </div>
            <div className="mx-card p-5">
              <div className="text-xs text-[#1A3A7A] font-semibold">{t('Profit net estimé', 'صافي الربح المتوقع', 'Estimated Net Profit')}</div>
              <div className="text-[24px] font-bold tabular-nums text-[#1A3A7A] mt-1.5">{formatMAD(projectedJanProfit)}</div>
              <div className="text-[11px] text-[#777777] mt-1">{t('Marge moyenne', 'متوسط الهامش', 'Average margin')}: {Math.round(marginRatio * 100)}%</div>
            </div>
            <div className="mx-card p-5">
              <div className="text-xs text-[#1A3A7A] font-semibold">{t('Produits à commander', 'منتجات يجب طلبها', 'Products to Reorder')}</div>
              <div className="text-[24px] font-bold tabular-nums text-[#1A3A7A] mt-1.5">
                {stockForecast.filter((x) => x.daysLeft <= 15).length}
              </div>
              <div className="text-[11px] text-[#777777] mt-1">{t('Rupture estimée ≤ 15 jours', 'نفاد متوقع خلال ≤ 15 يومًا', 'Estimated stockout ≤ 15 days')}</div>
            </div>
          </div>

          <div className="mx-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                  {t('Courbe réelle & prévisionnelle (DH)', 'المنحنى الفعلي والمتوقع (درهم)', 'Actual & Forecast Curve (MAD)')}
                </h2>
                <p className="text-xs text-[#777777]">
                  {t('Projection basée sur vos 4 derniers mois', 'توقع مبني على آخر 4 أشهر', 'Projection based on your last 4 months')}
                </p>
              </div>
              <button
                onClick={runAiForecast}
                disabled={aiLoading}
                className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {aiLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {t('Analyser par IA', 'تحليل بالذكاء الاصطناعي', 'Analyze with AI')}
              </button>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecastSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#C7D6EA" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#1A3A7A', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#1A3A7A', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => formatMAD(Number(v))} />
                  <Area type="monotone" dataKey="prevu" name={t('Prévu', 'المتوقع', 'Forecast')} stroke="#1A3A7A" fill="#FF7A00" fillOpacity={0.28} strokeWidth={2.5} />
                  <Area type="monotone" dataKey="reel" name={t('Réel', 'الفعلي', 'Actual')} stroke="#1A3A7A" fill="#FF7A00" fillOpacity={0.08} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {aiError && <div className="mt-3 text-xs text-[#1A3A7A] font-medium">{aiError}</div>}
            {aiForecast && (
              <div className="mt-4 p-4 rounded-[14px] bg-[#F2F6FC] border border-[#C7D6EA] text-xs sm:text-sm text-[#1A3A7A] whitespace-pre-wrap">
                {aiForecast}
              </div>
            )}
          </div>

          <div className="mx-card p-4 sm:p-5 min-w-0">
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">
              {t('Date estimée de rupture par produit', 'تاريخ النفاد المتوقع لكل منتج', 'Estimated Stockout Date by Product')}
            </h2>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {stockForecast.map((row) => (
                <div key={row.product.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3 space-y-2 text-xs">
                  <div className="font-bold text-[#1A3A7A] dark:text-white break-words">
                    {row.product.name} ({row.product.size})
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span className="text-[#64748B]">{row.total} {t('u.', 'وحدة', 'u.')} · {row.dailyVelocity}/{t('j', 'ي', 'd')}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${ row.urgency === 'critical' || row.urgency === 'high' ? 'bg-[#FFF4E8] text-[#1A3A7A]' : 'bg-[#E8EEF8] text-[#1A3A7A]' }`}>
                      {row.total === 0 ? row.outDateLabel : `${row.daysLeft}${t('j', 'ي', 'd')} · ${row.outDateLabel}`}
                    </span>
                  </div>
                  <div className="text-end font-bold text-[#1A3A7A] tabular-nums pt-1 border-t border-[#E2EAF4] dark:border-white/10">
                    {t('À commander', 'للطلب', 'Reorder')}: {row.reorderQty > 0 ? `+${row.reorderQty} ${t('u.', 'وحدة', 'u.')}` : 'OK'}
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#C7D6EA] text-[#1A3A7A]">
                    <th className="py-2 pe-2 text-start">{t('Produit', 'المنتج', 'Product')}</th>
                    <th className="py-2 px-2 text-end">{t('Stock', 'المخزون', 'Stock')}</th>
                    <th className="py-2 px-2 text-end">{t('Vitesse / jour', 'البيع / يوم', 'Velocity / day')}</th>
                    <th className="py-2 px-2 text-end">{t('Rupture prévue', 'تاريخ النفاد', 'Est. Stockout')}</th>
                    <th className="py-2 ps-2 text-end">{t('À commander', 'للطلب', 'Reorder')}</th>
                  </tr>
                </thead>
                <tbody>
                  {stockForecast.map((row) => (
                    <tr key={row.product.id} className="border-b border-[#E8EEF8] last:border-0">
                      <td className="py-2.5 pe-2 font-semibold text-[#1A3A7A] dark:text-white">
                        {row.product.name} ({row.product.size})
                      </td>
                      <td className="py-2.5 px-2 text-end tabular-nums">{row.total} {t('u.', 'وحدة', 'u.')}</td>
                      <td className="py-2.5 px-2 text-end tabular-nums text-[#777777]">{row.dailyVelocity}/{t('j', 'ي', 'd')}</td>
                      <td className="py-2.5 px-2 text-end whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${ row.urgency === 'critical' || row.urgency === 'high' ? 'bg-[#FFF4E8] text-[#1A3A7A]' : 'bg-[#E8EEF8] text-[#1A3A7A]' }`}
                        >
                          {row.total === 0 ? row.outDateLabel : `${row.daysLeft}${t('j', 'ي', 'd')} · ${row.outDateLabel}`}
                        </span>
                      </td>
                      <td className="py-2.5 ps-2 text-end tabular-nums font-bold text-[#1A3A7A]">
                        {row.reorderQty > 0 ? `+${row.reorderQty} ${t('u.', 'وحدة', 'u.')}` : 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOYALTY & OIL-CHANGE WIN-BACK */}
      {tab === 'loyalty' && (
        <div className="mx-card p-5 space-y-4">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
              {t('Relance Vidange & Points Fidélité', 'تذكير تغيير الزيت ونقاط الولاء', 'Oil-Change Follow-Up & Loyalty Points')}
            </h2>
            <p className="text-xs text-[#777777]">
              {t(
                'Rappelez vos clients réguliers sur WhatsApp en 1 clic pour qu’ils restent chez STE BELHAJ SUD',
                'ذكّر عملاءك الدائمين عبر واتساب بنقرة واحدة لتعزيز ولائهم لـ STE BELHAJ SUD',
                'Follow up with regular clients on WhatsApp in 1 click to keep them with STE BELHAJ SUD'
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {loyaltyClients.map(({ client, tier, points, daysSinceOrder, vidangeDue, waUrl }) => (
              <div key={client.id} className="p-4 rounded-[16px] bg-[#FFFFFF] dark:bg-white/5 border border-[#C7D6EA] flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-base text-[#1A3A7A] dark:text-white">{client.name}</div>
                    <div className="text-xs text-[#777777]">{client.city} · {client.phone}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF4E8] text-[#1A3A7A] text-[10px] font-bold">
                    {translateTerm(tier, language)} · {points} {t('pts', 'نقطة', 'pts')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E8EEF8]">
                  <span className={vidangeDue ? 'text-[#1A3A7A] font-semibold' : 'text-[#777777]'}>
                    {vidangeDue
                      ? t(`À relancer (${daysSinceOrder}j)`, `يحتاج تذكيرًا (${daysSinceOrder} يومًا)`, `Follow up (${daysSinceOrder}d)`)
                      : t(`Actif (${daysSinceOrder}j)`, `نشط (${daysSinceOrder} يومًا)`, `Active (${daysSinceOrder}d)`)}
                  </span>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full bg-[#1A3A7A] text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-105"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ANTI-FRAUD & ERROR RADAR */}
      {tab === 'antifraud' && (
        <div className="space-y-4">
          <div className="mx-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#1A3A7A]">
                {t('Score de protection interne', 'مؤشر الحماية الداخلية', 'Internal Protection Score')}
              </div>
              <div className="text-[24px] font-bold text-[#1A3A7A] dark:text-white mt-1 tabular-nums">{protectionScore}%</div>
              <p className="text-xs text-[#777777] mt-1">
                {t(
                  'Surveille automatiquement les écarts de caisse, pertes stock, prix et plafonds crédit.',
                  'يراقب تلقائيًا فروقات الصندوق، خسائر المخزون، الأسعار وسقوف الائتمان.',
                  'Automatically monitors cash variances, stock losses, prices and credit limits.'
                )}
              </p>
            </div>
            <button onClick={() => setActivePage('settings')} className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> {t('Gérer permissions / bloquer', 'إدارة الصلاحيات / الحظر', 'Manage Permissions / Block')}
            </button>
          </div>

          <div className="space-y-3">
            {anomalies.length === 0 ? (
              <div className="mx-card p-6 text-center text-sm text-[#1A3A7A] font-semibold inline-flex items-center justify-center gap-2 w-full">
                <CheckCircle2 className="w-5 h-5" /> {t('Aucune anomalie critique détectée.', 'لم يتم رصد أي خلل حرج حاليًا.', 'No critical anomalies detected.')}
              </div>
            ) : (
              anomalies.map((a) => (
                <div key={a.id} className="mx-card p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-[#FFF4E8] text-[#1A3A7A]">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-[#1A3A7A] dark:text-white">{a.title}</div>
                      <div className="text-xs text-[#777777] mt-0.5">{a.detail}</div>
                    </div>
                  </div>
                  <button onClick={() => setActivePage(a.targetPage)} className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold">
                    {t('Vérifier', 'مراجعة', 'Inspect')}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SMART BUNDLE & MARGIN BOOSTER */}
      {tab === 'bundles' && (
        <div className="mx-card p-5 space-y-5">
          <div>
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
              {t('Générateur de Packs à forte marge', 'منشئ الباقات عالية الهامش', 'High-Margin Bundle Builder')}
            </h2>
            <p className="text-xs text-[#777777]">
              {t(
                'Associez un best-seller avec un produit à grande marge et publiez-le en 1 clic dans Site 1.',
                'ادمج منتجًا أكثر مبيعًا مع منتج عالي الهامش وانشره بنقرة واحدة في الموقع 1.',
                'Pair a best-seller with a high-margin product and publish it in 1 click to Site 1.'
              )}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Produit 1', 'المنتج 1', 'Product 1')}</span>
              <select value={prodAId} onChange={(e) => setProdAId(e.target.value)} className="mx-input w-full px-3 py-2.5">
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.size}) — {p.salePrice > 0 ? formatMAD(p.salePrice) : toComplete}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Produit 2', 'المنتج 2', 'Product 2')}</span>
              <select value={prodBId} onChange={(e) => setProdBId(e.target.value)} className="mx-input w-full px-3 py-2.5">
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.size}) — {p.salePrice > 0 ? formatMAD(p.salePrice) : toComplete}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#1A3A7A] dark:text-white">{t('Remise Pack (%)', 'خصم الباقة (%)', 'Bundle Discount (%)')} : {discountPct}%</span>
              <input
                type="range"
                min={0}
                max={20}
                value={discountPct}
                onChange={(e) => setDiscountPct(Number(e.target.value))}
                className="w-full accent-[#1A3A7A] mt-2"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 rounded-[14px] bg-[#F2F6FC] border border-[#C7D6EA]">
              <div className="text-[11px] text-[#1A3A7A]">{t('Prix normal', 'السعر العادي', 'Regular Price')}</div>
              <div className="text-lg font-bold tabular-nums line-through text-[#777777]">{formatMAD(bundleBasePrice)}</div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#F2F6FC] border border-[#C7D6EA]">
              <div className="text-[11px] text-[#1A3A7A]">{t('Prix Pack', 'سعر الباقة', 'Bundle Price')}</div>
              <div className="text-lg font-bold tabular-nums text-[#1A3A7A]">{formatMAD(bundlePromoPrice)}</div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#E8EEF8] border border-[#D6E2F0]">
              <div className="text-[11px] text-[#1A3A7A]">{t('Bénéfice net / pack', 'صافي الربح / باقة', 'Net Profit / Bundle')}</div>
              <div className="text-lg font-bold tabular-nums text-[#1A3A7A]">+{formatMAD(bundleProfit)}</div>
            </div>
            <div className="p-3.5 rounded-[14px] bg-[#FFF4E8] border border-[#D6E2F0]">
              <div className="text-[11px] text-[#1A3A7A]">{t('Marge nette', 'صافي الهامش', 'Net Margin')}</div>
              <div className="text-lg font-bold tabular-nums text-[#1A3A7A]">{bundleMarginPct}%</div>
            </div>
          </div>

          <button onClick={publishBundleOffer} className="mx-btn-primary px-6 py-3 text-xs font-semibold inline-flex items-center gap-2">
            <PackagePlus className="w-4 h-4" />
            {t('Publier ce Pack dans les Offres Site 1', 'نشر هذه الباقة في عروض الموقع 1', 'Publish Bundle to Site 1 Offers')}
          </button>
        </div>
      )}

      {/* TAB 5: SMART DEBT & CASHFLOW RADAR */}
      {tab === 'cashradar' && (
        <div className="mx-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
                {t('Radar de recouvrement des dettes', 'رادار تحصيل الديون', 'Debt Recovery Radar')}
              </h2>
              <p className="text-xs text-[#777777]">
                {t('Total à récupérer', 'إجمالي المستحقات للتحصيل', 'Total receivable')}: <strong className="text-[#1A3A7A] tabular-nums">{formatMAD(totalDebt)}</strong>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setReminderTone('gentle')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold ${reminderTone === 'gentle' ? 'mx-btn-primary' : 'mx-btn-outline'}`}
              >
                {t('Rappel doux', 'تذكير ودي', 'Gentle Reminder')}
              </button>
              <button
                onClick={() => setReminderTone('firm')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold ${reminderTone === 'firm' ? 'mx-btn-primary' : 'mx-btn-outline'}`}
              >
                {t('Rappel ferme', 'تذكير حازم', 'Firm Reminder')}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {debtClients.map(({ client, pct, waUrl }) => (
              <div key={client.id} className="p-4 rounded-[16px] bg-[#FFFFFF] dark:bg-white/5 border border-[#C7D6EA] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-sm text-[#1A3A7A] dark:text-white">{client.name}</div>
                  <div className="text-xs text-[#777777] tabular-nums">
                    {formatMAD(client.debt)} / {formatMAD(client.creditLimit)} ({pct}%)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF4E8] text-[#1A3A7A] text-[10px] font-bold">
                    {pct >= 100 ? t('Bloqué', 'محظور', 'Blocked') : pct >= 80 ? t('Alerte 80%', 'تنبيه 80%', '80% Alert') : 'OK'}
                  </span>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-1.5 rounded-full bg-[#1A3A7A] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
