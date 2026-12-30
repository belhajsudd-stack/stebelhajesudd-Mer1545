import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Send, X, Trash2, Sparkles, Mic, MicOff, Volume2, VolumeX, Square } from 'lucide-react';
import { useApp } from '../store';
import { todayDate } from './Brand';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  lang?: 'ar' | 'fr';
  isError?: boolean;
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

const detectTextLang = (text: string, fallback: 'ar' | 'fr'): 'ar' | 'fr' => {
  const arMatches = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latMatches = (text.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
  if (arMatches > 0 && arMatches >= latMatches) return 'ar';
  if (latMatches > 0) return 'fr';
  return fallback;
};

const cleanAssistantText = (raw: string): string =>
  (raw || '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/`/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const QUICK_SUGGESTIONS = [
  'مبيعات اليوم',
  'ديون العملاء',
  'المنتجات الناقصة',
  'صندوق اليوم',
];

function sameDay(d: string | undefined, target: string): boolean {
  return Boolean(d && d.slice(0, 10) === target);
}

function sameMonth(d: string | undefined, monthPrefix: string): boolean {
  return Boolean(d && d.slice(0, 7) === monthPrefix);
}

export const GlobalAiAssistant: React.FC = () => {
  const { state, activePage, language } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'مرحبا بك! أنا المساعد الذكي ديال STE BELHAJ SUD. سولني أي حاجة بالدارجة، العربية، الفرنسية أو الإنجليزية على المبيعات، الستوك، ديون الكليان، المصاريف أو الصندوق ديال اليوم.',
      lang: 'ar',
    },
  ]);

  const defaultVoiceLang: 'ar' | 'fr' =
    language === 'fr' || language === 'en' || language === 'es' || language === 'de' || language === 'it' || language === 'pt' || language === 'nl' || language === 'tr'
      ? 'fr'
      : 'ar';

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const transcriptRef = useRef<string>('');
  const autoSubmittedRef = useRef<boolean>(false);
  const voiceErrorRef = useRef<boolean>(false);
  const voiceMutedRef = useRef<boolean>(false);
  const lastVoiceLangRef = useRef<'ar' | 'fr'>(defaultVoiceLang);
  const isListeningRequestedRef = useRef<boolean>(false);
  const sendMessageRef = useRef<(rawText: string, opts?: { viaVoice?: boolean; forceLang?: 'ar' | 'fr' }) => Promise<void>>(async () => {});
  const startListeningRef = useRef<(langOverride?: 'ar' | 'fr') => void>(() => {});

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => {
    lastVoiceLangRef.current = defaultVoiceLang;
  }, [defaultVoiceLang]);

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
          // Ignore
        }
      }
    }
    setListening(false);
  }, [clearSilenceTimer]);

  const speakText = useCallback(
    (rawText: string, langHint: 'ar' | 'fr', msgId?: string, onDone?: () => void) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onDone?.();
        return;
      }
      const clean = cleanAssistantText(rawText);
      if (!clean) {
        onDone?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        const voices = window.speechSynthesis.getVoices();
        const targetLang = detectTextLang(clean, langHint);
        if (targetLang === 'ar') {
          const bestAr =
            voices.find((v) => /ar[-_]ma/i.test(v.lang)) ||
            voices.find((v) => /ar[-_]sa|ar[-_]eg|ar[-_]dz|ar[-_]tn/i.test(v.lang)) ||
            voices.find((v) => /^ar/i.test(v.lang));
          utter.lang = bestAr?.lang || 'ar-MA';
          if (bestAr) utter.voice = bestAr;
        } else {
          const bestFr =
            voices.find((v) => /fr[-_]fr/i.test(v.lang)) ||
            voices.find((v) => /^fr/i.test(v.lang));
          utter.lang = bestFr?.lang || 'fr-FR';
          if (bestFr) utter.voice = bestFr;
        }
        utter.rate = 0.98;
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

  // Stop mic & TTS when chat closes or component unmounts
  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
      setVoiceNotice(null);
    }
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [open, stopListening, stopSpeaking]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      if (!listening) {
        window.setTimeout(() => inputRef.current?.focus(), 120);
      }
    }
  }, [open, messages, loading, listening]);

  // Build exact, pre-calculated live snapshot from localStorage-backed app state
  const liveContext = useMemo(() => {
    const today = todayDate();
    const currentMonth = today.slice(0, 7);

    // Avoid double-counting Factures that already exist in sales
    const saleKeys = new Set<string>();
    const normalizeKey = (s: string) => (s || '').replace(/[^0-9a-z]/gi, '').toLowerCase();

    let todaySalesTotal = 0;
    let todaySalesCount = 0;
    let todayCashIn = 0;
    let todayProfit = 0;
    let monthSalesTotal = 0;
    let monthSalesCount = 0;
    const productSalesAgg = new Map<string, { name: string; qty: number; revenue: number }>();

    const addProductAgg = (name: string, qty: number, revenue: number) => {
      const k = name.trim().toLowerCase();
      if (!k) return;
      const cur = productSalesAgg.get(k) || { name: name.trim(), qty: 0, revenue: 0 };
      cur.qty += qty;
      cur.revenue += revenue;
      productSalesAgg.set(k, cur);
    };

    const todayDocumentsList: Array<{ number: string; type: string; client: string; total: number; payment: string }> = [];

    state.sales.forEach((s) => {
      saleKeys.add(normalizeKey(s.invoiceNumber));
      const total = Number(s.total) || 0;
      if (sameDay(s.date, today)) {
        todaySalesTotal += total;
        todaySalesCount += 1;
        todayProfit += Number(s.profit) || 0;
        if (s.payment === 'Cash' || s.payment === 'Espèces') todayCashIn += total;
        todayDocumentsList.push({
          number: s.invoiceNumber,
          type: 'Facture',
          client: s.clientName,
          total,
          payment: s.payment,
        });
      }
      if (sameMonth(s.date, currentMonth)) {
        monthSalesTotal += total;
        monthSalesCount += 1;
      }
      (s.items || []).forEach((it) => {
        addProductAgg(
          `${it.name}${it.size ? ` (${it.size})` : ''}`,
          Number(it.qty) || 0,
          (Number(it.qty) || 0) * (Number(it.unitSalePrice) || 0)
        );
      });
    });

    state.documents
      .filter((d) => d.type === 'Facture' || d.type === 'Bon Livraison')
      .forEach((d) => {
        if (d.type === 'Facture' && saleKeys.has(normalizeKey(d.number))) return;
        const total = Number(d.total) || 0;
        if (sameDay(d.date, today)) {
          todaySalesTotal += total;
          todaySalesCount += 1;
          if (d.payment === 'Cash' || d.payment === 'Espèces') todayCashIn += total;
          todayDocumentsList.push({
            number: d.number,
            type: d.type,
            client: d.partyName,
            total,
            payment: d.type === 'Facture' ? d.payment : 'N/A',
          });
        }
        if (sameMonth(d.date, currentMonth)) {
          monthSalesTotal += total;
          monthSalesCount += 1;
        }
        (d.items || []).forEach((it) => {
          addProductAgg(
            it.name,
            Number(it.qty) || 0,
            (Number(it.qty) || 0) * (Number(it.unitPrice) || 0)
          );
        });
      });

    const todayExpensesTotal = state.expenses
      .filter((e) => sameDay(e.date, today))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const todayExpensesCash = state.expenses
      .filter((e) => sameDay(e.date, today) && e.payment === 'Cash')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const monthExpensesTotal = state.expenses
      .filter((e) => sameMonth(e.date, currentMonth))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const lastClosing = [...state.caisseHistory]
      .filter((c) => !c.isDraft)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const openingBalance = lastClosing && lastClosing.date < today ? Number(lastClosing.actualCash) || 0 : 0;

    let todayDebtPayments = 0;
    state.clients.forEach((cl) => {
      (cl.history || []).forEach((h) => {
        if (h.kind === 'paiement' && sameDay(h.date, today)) {
          todayDebtPayments += Number(h.amount) || 0;
        }
      });
    });

    const totalClientDebt = state.clients.reduce((sum, c) => sum + (Number(c.debt) || 0), 0);

    const topSellingProducts = Array.from(productSalesAgg.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10);

    const lowStockProducts = state.products
      .map((p) => ({
        name: p.name,
        size: p.size,
        unit: p.unit,
        stockShop: p.stockShop || 0,
        stockWarehouse: p.stockWarehouse || 0,
        totalStock: (p.stockShop || 0) + (p.stockWarehouse || 0),
        salePrice: p.salePrice || 0,
      }))
      .filter((p) => p.totalStock <= (state.settings.stockLowThreshold || 5))
      .sort((a, b) => a.totalStock - b.totalStock)
      .slice(0, 20);

    return {
      todayDate: today,
      currentMonth,
      currency: 'DH / درهم',
      summary: {
        todaySalesTotal: Math.round(todaySalesTotal * 100) / 100,
        todaySalesCount,
        todayProfit: Math.round(todayProfit * 100) / 100,
        todayExpensesTotal: Math.round(todayExpensesTotal * 100) / 100,
        monthSalesTotal: Math.round(monthSalesTotal * 100) / 100,
        monthSalesCount,
        monthExpensesTotal: Math.round(monthExpensesTotal * 100) / 100,
        totalClientDebt: Math.round(totalClientDebt * 100) / 100,
        totalProductsCount: state.products.length,
        totalClientsCount: state.clients.length,
        totalSuppliersCount: state.suppliers.length,
        totalEmployeesCount: state.workers.length,
        totalDocumentsCount: state.documents.length,
      },
      caisseToday: {
        openingBalance,
        cashInToday: todayCashIn,
        debtsCollectedToday: todayDebtPayments,
        cashExpensesToday: todayExpensesCash,
        expectedCashNow: Math.max(0, openingBalance + todayCashIn + todayDebtPayments - todayExpensesCash),
        lastClosing: lastClosing
          ? {
              date: lastClosing.date,
              expectedCash: lastClosing.expectedCash,
              actualCash: lastClosing.actualCash,
              difference: lastClosing.difference,
              status: lastClosing.status,
              closedBy: lastClosing.closedBy,
            }
          : null,
      },
      todayDocumentsList: todayDocumentsList.slice(0, 25),
      topSellingProducts,
      lowStockProducts,
      clientsWithDebt: state.clients
        .filter((c) => (Number(c.debt) || 0) > 0)
        .sort((a, b) => (b.debt || 0) - (a.debt || 0))
        .slice(0, 25)
        .map((c) => ({ name: c.name, city: c.city, debt: c.debt, phone: c.phone })),
      clients: state.clients.slice(0, 40).map((c) => ({
        name: c.name,
        city: c.city,
        debt: c.debt,
        totalSpent: c.totalSpent,
        phone: c.phone,
        ice: c.ice || '',
      })),
      products: state.products.slice(0, 80).map((p) => ({
        name: p.name,
        brand: p.brand,
        size: p.size,
        unit: p.unit,
        salePrice: p.salePrice,
        purchasePrice: p.purchasePrice,
        stockShop: p.stockShop || 0,
        stockWarehouse: p.stockWarehouse || 0,
        stockDamaged: p.stockDamaged || 0,
        totalStock: (p.stockShop || 0) + (p.stockWarehouse || 0),
        variants: (p.variants || []).map((v) => ({
          size: v.size,
          price: v.price,
          stock: v.stock,
        })),
      })),
      suppliers: state.suppliers.slice(0, 25).map((s) => ({
        name: s.name,
        city: s.city,
        phone: s.phone,
        amountWeOwe: s.amountWeOwe,
      })),
      employees: state.workers.slice(0, 25).map((w) => ({
        name: w.name,
        role: w.type,
        salaryMode: w.salaryMode,
        baseRate: w.baseRate,
        advances: w.advances,
        phone: w.phone,
      })),
      recentReturns: state.returns.slice(0, 15).map((r) => ({
        number: r.number,
        date: r.date,
        party: r.clientName,
        totalAmount: r.totalAmount,
        reason: r.reason,
        decision: r.decision || r.refundMethod,
      })),
      recentExpenses: state.expenses.slice(0, 20).map((e) => ({
        date: e.date,
        category: e.category,
        description: e.description,
        amount: e.amount,
        payment: e.payment,
      })),
    };
  }, [state]);

  const askRepeatAndRelisten = useCallback(
    (langHint: 'ar' | 'fr') => {
      const repeatText =
        langHint === 'ar'
          ? 'سمح ليا، ما سمعتكش مزيان، عاود شنو قلتي ؟'
          : "Pardon, je n'ai pas bien compris, peux-tu répéter ?";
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
          window.setTimeout(() => startListeningRef.current(langHint), 350);
        });
      } else {
        window.setTimeout(() => startListeningRef.current(langHint), 450);
      }
    },
    [speakText]
  );

  const sendMessage = async (
    rawText: string,
    opts?: { viaVoice?: boolean; forceLang?: 'ar' | 'fr' }
  ) => {
    const question = rawText.trim();
    if (!question || loading) return;

    const qLang = opts?.forceLang || detectTextLang(question, lastVoiceLangRef.current);
    lastVoiceLangRef.current = qLang;

    // Very short / unclear voice capture -> ask to repeat and re-open mic
    if (opts?.viaVoice && question.replace(/[^\p{L}\p{N}]/gu, '').length < 2) {
      setInput('');
      askRepeatAndRelisten(qLang);
      return;
    }

    stopListening();
    stopSpeaking();
    setVoiceNotice(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
      lang: qLang,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: question,
          context: liveContext,
          history: nextHistory
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .slice(-8)
            .map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };

      if (!res.ok) {
        throw new Error(data.error || `Erreur serveur (${res.status})`);
      }

      const cleanedReply = cleanAssistantText(data.text || '');
      const replyText =
        cleanedReply ||
        (qLang === 'ar' ? 'سمح ليا، ما لقيتش جواب مناسب.' : "Désolé, je n'ai pas trouvé de réponse.");
      const replyLang = detectTextLang(replyText, qLang);
      const replyId = `a-${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: 'assistant',
          text: replyText,
          lang: replyLang,
        },
      ]);

      // Read answer aloud automatically if not muted
      if (!voiceMutedRef.current) {
        speakText(replyText, replyLang, replyId);
      }
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Erreur lors de la communication avec l’assistant.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: errMsg,
          lang: qLang,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  sendMessageRef.current = sendMessage;

  const startListening = useCallback(
    (langOverride?: 'ar' | 'fr') => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceNotice(
          defaultVoiceLang === 'ar'
            ? 'المتصفح ديالك ما كيدعمش الميكروفون. جرب Chrome أو Edge.'
            : 'Votre navigateur ne supporte pas la dictée vocale. Essayez Chrome ou Edge.'
        );
        return;
      }

      stopSpeaking();
      stopListening();
      setVoiceNotice(null);

      const recLang = langOverride || lastVoiceLangRef.current || defaultVoiceLang;
      lastVoiceLangRef.current = recLang;

      const rec = new Ctor();
      rec.lang = recLang === 'ar' ? 'ar-MA' : 'fr-FR';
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
            void sendMessageRef.current(captured, {
              viaVoice: true,
              forceLang: detectTextLang(captured, recLang),
            });
          } else {
            askRepeatAndRelisten(recLang);
          }
        }, 2000);
      };

      rec.onresult = (ev) => {
        let full = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          full += ev.results[i][0]?.transcript || '';
          if (i < ev.results.length - 1) full += ' ';
        }
        const cleaned = full.replace(/\s+/g, ' ').trim();
        transcriptRef.current = cleaned;
        setInput(cleaned);
        if (cleaned) {
          scheduleAutoSend();
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          voiceErrorRef.current = true;
          isListeningRequestedRef.current = false;
          setVoiceNotice(
            recLang === 'ar'
              ? 'خاصك تسمح باستعمال الميكروفون في المتصفح.'
              : "Veuillez autoriser l'accès au microphone dans le navigateur."
          );
          stopListening();
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'audio-capture' || ev.error === 'network') {
          voiceErrorRef.current = true;
        }
      };

      rec.onend = () => {
        clearSilenceTimer();
        recognitionRef.current = null;
        setListening(false);
        if (autoSubmittedRef.current) return;
        const captured = transcriptRef.current.trim();
        if (isListeningRequestedRef.current) {
          isListeningRequestedRef.current = false;
          if (captured.length >= 2) {
            autoSubmittedRef.current = true;
            void sendMessageRef.current(captured, {
              viaVoice: true,
              forceLang: detectTextLang(captured, recLang),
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
    [askRepeatAndRelisten, clearSilenceTimer, defaultVoiceLang, stopListening, stopSpeaking]
  );

  startListeningRef.current = startListening;

  const toggleMic = () => {
    if (listening) {
      const captured = transcriptRef.current.trim();
      autoSubmittedRef.current = true;
      stopListening();
      if (captured.length >= 2) {
        void sendMessage(captured, {
          viaVoice: true,
          forceLang: detectTextLang(captured, lastVoiceLangRef.current),
        });
      }
      return;
    }
    startListening(defaultVoiceLang);
  };

  if (activePage === 'settings') return null;

  return (
    <div data-ai-chat="true" className="no-print">
      {/* Floating AI Button — bottom LEFT, stays untouched relative to orange + on bottom RIGHT */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="المساعد الذكي"
        title="المساعد الذكي STE BELHAJ SUD"
        className="fixed bottom-20 left-4 lg:bottom-6 lg:left-6 z-[70] w-[60px] h-[60px] rounded-full bg-gradient-to-br from-[#4F46E5] via-[#2563EB] to-[#7C3AED] text-white shadow-[0_10px_28px_rgba(79,70,229,0.45)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer ring-4 ring-white/80"
      >
        {open ? <X className="w-6 h-6 stroke-[2.5]" /> : <Bot className="w-7 h-7" />}
      </button>

      {/* Modern Chat Panel on the right */}
      {open && (
        <div
          dir="auto"
          className="fixed bottom-36 lg:bottom-24 right-3 left-3 sm:left-auto sm:right-6 z-[95] sm:w-[400px] h-[540px] max-h-[calc(100dvh-160px)] rounded-2xl bg-white dark:bg-[#163063] border border-[#D6E2F0] dark:border-white/15 shadow-[0_20px_60px_rgba(15,42,74,0.28)] flex flex-col overflow-hidden"
        >
          {/* Chat Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#0F2A4A] via-[#1E3A8A] to-[#4F46E5] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  المساعد الذكي STE BELHAJ SUD
                </div>
                <div className="text-[11px] text-white/80 truncate">
                  اسألني أي شيء عن بياناتك
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !voiceMuted;
                  setVoiceMuted(nextMuted);
                  if (nextMuted) stopSpeaking();
                }}
                title={voiceMuted ? 'تفعيل الصوت / Activer la voix' : 'كتم الصوت / Couper la voix'}
                aria-label={voiceMuted ? 'Activer la voix' : 'Couper la voix'}
                className={`h-8 px-2 rounded-lg flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                  voiceMuted ? 'bg-white/20 text-white' : 'bg-[#FF7A00] text-white hover:bg-[#E86E00]'
                }`}
              >
                {voiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">
                  {voiceMuted ? 'الصوت مقطوع' : 'Couper la voix'}
                </span>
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
                      text: 'تم مسح المحادثة. سولني أي سؤال جديد على بياناتك.',
                      lang: 'ar',
                    },
                  ]);
                }}
                title="مسح المحادثة"
                aria-label="مسح المحادثة"
                className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="إغلاق"
                aria-label="إغلاق"
                className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Quick Suggestion Chips */}
          <div className="px-3 py-2.5 bg-[#F8FAFD] dark:bg-white/5 border-b border-[#E2EAF4] dark:border-white/10 flex flex-wrap gap-1.5 shrink-0">
            {QUICK_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={loading}
                onClick={() => sendMessage(s)}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-[#0F2A4A] border border-[#CBD5E1] dark:border-white/15 text-[11px] font-bold text-[#0F2A4A] dark:text-white hover:border-[#FF7A00] hover:text-[#FF7A00] transition-colors cursor-pointer disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Messages List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 bg-[#F4F7FB] dark:bg-[#0F2349]">
            {messages.map((m) => {
              const isSpeakingThis = speakingMsgId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    dir="auto"
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap shadow-xs ${
                      m.role === 'user'
                        ? 'bg-[#FF7A00] text-white rounded-ee-sm'
                        : m.isError
                          ? 'bg-red-50 text-red-700 border border-red-200 rounded-es-sm'
                          : 'bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white border border-[#E2EAF4] dark:border-white/10 rounded-es-sm'
                    }`}
                  >
                    <div>{m.text}</div>
                    {m.role === 'assistant' && !m.isError && (
                      <div className="mt-2 pt-1.5 border-t border-[#E2EAF4]/70 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSpeakingThis) {
                              stopSpeaking();
                            } else {
                              speakText(
                                m.text,
                                m.lang || detectTextLang(m.text, defaultVoiceLang),
                                m.id
                              );
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                            isSpeakingThis
                              ? 'bg-[#FF7A00] text-white'
                              : 'bg-[#F2F6FC] text-[#0F2A4A] hover:bg-[#E2EAF4]'
                          }`}
                        >
                          {isSpeakingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>Écouter</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-es-sm bg-white border border-[#E2EAF4] px-4 py-2.5 text-xs font-semibold text-[#FF7A00] flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#FF7A00] animate-pulse" />
                  جاري تحليل بياناتك...
                </div>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Live Listening / Voice Notice Banner */}
          {(listening || voiceNotice) && (
            <div
              dir="auto"
              className={`px-3.5 py-2 text-[12px] font-bold flex items-center justify-between gap-2 border-t shrink-0 ${
                listening
                  ? 'bg-red-600/15 border-red-500/40 text-red-700'
                  : 'bg-[#FFF4E8] border-[#FF7A00]/40 text-[#0F2A4A]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {listening && (
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
                )}
                <span className="truncate">
                  {listening
                    ? 'كنهضر... هضر دابا... (غادي يتصيفط تلقائياً بعد 2 ثواني)'
                    : voiceNotice}
                </span>
              </div>
              {voiceNotice && !listening && (
                <button
                  type="button"
                  onClick={() => setVoiceNotice(null)}
                  className="p-0.5 cursor-pointer shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3 bg-white dark:bg-[#163063] border-t border-[#E2EAF4] dark:border-white/10 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'كنسمعك دابا...' : 'اكتب سؤالك هنا...'}
              className="flex-1 min-w-0 h-11 px-3.5 rounded-xl border border-[#CBD5E1] dark:border-white/15 bg-[#F8FAFD] dark:bg-white/5 text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:border-[#FF7A00]"
            />
            <button
              type="button"
              onClick={toggleMic}
              disabled={loading}
              aria-label={listening ? 'إيقاف الميكروفون' : 'التحدث بالميكروفون'}
              title={listening ? 'إيقاف وإرسال' : 'هضر بالميكروفون'}
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all disabled:opacity-45 ${
                listening
                  ? 'bg-red-600 text-white animate-pulse ring-4 ring-red-500/40'
                  : 'bg-[#FF7A00] hover:bg-[#E86E00] text-white'
              }`}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="إرسال"
              title="إرسال"
              className="w-11 h-11 rounded-full bg-[#FF7A00] hover:bg-[#E86E00] text-white flex items-center justify-center cursor-pointer disabled:opacity-45 shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
