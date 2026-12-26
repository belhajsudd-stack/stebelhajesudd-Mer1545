import React, { useState } from 'react';
import { Sparkles, Send, RefreshCw, AlertCircle } from 'lucide-react';
import { useApp } from '../store';
import { getLangOption } from '../i18n';

export const AiInsightsPanel: React.FC = () => {
  const { state, language, t } = useApp();
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const quickPrompts = [
    {
      label: t('Prévoir ruptures', 'توقع نفاد المخزون', 'Forecast Stockouts'),
      query: t(
        'Analyse le stock actuel magasin + dépôt et prédis quelles huiles risquent la rupture cette semaine.',
        'حلل المخزون الحالي في المتجر والمستودع وتوقع أي زيوت مهددة بالنفاد هذا الأسبوع.',
        'Analyze current shop and warehouse inventory and predict which oils risk running out this week.'
      ),
    },
    {
      label: t('Clients à relancer', 'العملاء الواجب متابعتهم', 'Clients to Follow Up'),
      query: t(
        'Liste les clients proches du plafond de crédit ou avec dettes anciennes à relancer en priorité.',
        'اعرض قائمة العملاء القريبين من سقف الائتمان أو ذوي الديون القديمة الواجب متابعتهم أولاً.',
        'List clients near their credit limit or with overdue balances to follow up on first.'
      ),
    },
    {
      label: t('Optimiser marges', 'تحسين الهوامش', 'Optimize Margins'),
      query: t(
        'Suggère les meilleurs ajustements de prix et packs promotionnels pour protéger la marge.',
        'اقترح أفضل تعديلات الأسعار والعروض الترويجية لحماية هامش الربح.',
        'Suggest the best price adjustments and promo packs to protect profit margins.'
      ),
    },
    {
      label: t('Résumé du jour', 'ملخص اليوم', 'Daily Summary'),
      query: t(
        'Fais un résumé exécutif rapide des ventes, profit net, commandes et actions urgentes du jour.',
        'قدّم ملخصًا تنفيذيًا سريعًا للمبيعات والربح الصافي والطلبات والإجراءات العاجلة لليوم.',
        'Give a quick executive summary of today’s sales, net profit, orders, and urgent actions.'
      ),
    },
  ];

  const askAi = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q || loading) return;
    setLoading(true);
    setError('');
    setReply('');
    try {
      const context = {
        produits: state.products.map((p) => ({
          nom: `${p.name} ${p.size}`,
          achat: p.purchasePrice,
          vente: p.salePrice,
          stock: p.stockShop + p.stockWarehouse,
          vendusCeMois: p.soldThisMonth,
        })),
        ventesTotalDH: state.sales.reduce((a, b) => a + b.total, 0),
        profitBrutDH: state.sales.reduce((a, b) => a + b.profit, 0),
        depensesDH: state.expenses.reduce((a, b) => a + b.amount, 0),
        commandesNouvelles: state.orders.filter((o) => o.status === 'Nouveau').length,
        dettesClients: state.clients
          .filter((c) => c.debt > 0)
          .map((c) => ({ client: c.name, dette: c.debt, plafond: c.creditLimit })),
      };

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          language,
          context,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        setError(data.error || t('Erreur lors de la génération des recommandations.', 'حدث خطأ أثناء إنشاء التوصيات.', 'Error generating recommendations.'));
      } else {
        setReply(data.text || '');
      }
    } catch {
      setError(t('Serveur indisponible pour le moment. Réessayez.', 'الخادم غير متاح حاليًا. أعد المحاولة.', 'Server unavailable right now. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] flex items-center justify-center text-[#1A3A7A]">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
              {t('Recommandations & Insights IA', 'توصيات وتحليلات ذكية', 'AI Recommendations & Insights')}
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-neutral-400">
              {t(
                'Analyse en temps réel des ventes, stocks, marges et dettes',
                'تحليل مباشر للمبيعات والمخزون والهوامش والديون',
                'Real-time analysis of sales, stock, margins, and receivables'
              )}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-medium text-[#1A3A7A]">
          {getLangOption(language).label}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {quickPrompts.map((qp) => (
          <button
            key={qp.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setPrompt(qp.query);
              askAi(qp.query);
            }}
            className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            {qp.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askAi();
        }}
        className="flex gap-2"
      >
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t(
            'Posez une question sur votre activité...',
            'اسأل عن المخزون أو الأرباح أو العملاء...',
            'Ask a question about your business...'
          )}
          className="mx-input flex-1 px-3.5 py-2 text-xs sm:text-sm"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {t('Analyser', 'تحليل', 'Analyze')}
        </button>
      </form>

      {error && (
        <div className="p-3 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {reply && (
        <div className="p-4 rounded-2xl bg-[#F8FAFD] dark:bg-[#1A1A1A] border border-[#E2EAF4] text-xs sm:text-sm text-[#0F172A] dark:text-neutral-100 whitespace-pre-wrap">
          {reply}
        </div>
      )}
    </div>
  );
};
