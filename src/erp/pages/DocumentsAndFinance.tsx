import React, { useState } from 'react';
import {
  ArrowRight,
  Printer,
  Plus,
  AlertTriangle,
  RotateCcw,
  Calculator,
  FileSignature,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../store';
import { BusinessDocument, DocType, ExpenseCategory } from '../types';
import { formatMAD, todayDate } from '../components/Brand';
import { SignaturePad } from '../components/SignaturePad';
import { isRtlLanguage, translateTerm } from '../i18n';
import { BreakdownRow, FinanceBreakdownModal } from '../components/FinanceBreakdownModal';

/* ---------------- 10. DOCUMENTS CHAIN ---------------- */
export const DocumentsPage: React.FC = () => {
  const { state, setState, currentUser, setPrintDoc, showToast, t, language } = useApp();
  const [filter, setFilter] = useState<'ALL' | DocType>('ALL');
  const [signingDocId, setSigningDocId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newDocType, setNewDocType] = useState<DocType>('Devis');
  const [newClientId, setNewClientId] = useState(state.clients[0]?.id || '');
  const [newProductId, setNewProductId] = useState(state.products[0]?.id || '');
  const [newQty, setNewQty] = useState(2);

  const chain: DocType[] = ['Devis', 'Bon Commande', 'Facture', 'Bon Sortie', 'Bon Livraison'];

  const createDocument = (e: React.FormEvent) => {
    e.preventDefault();
    const client = state.clients.find((c) => c.id === newClientId);
    const prod = state.products.find((p) => p.id === newProductId);
    if (!client || !prod) return;
    const prefix = newDocType === 'Devis' ? 'DEV' : newDocType === 'Bon Commande' ? 'BC' : newDocType === 'Facture' ? 'FAC' : newDocType === 'Bon Sortie' ? 'BS' : 'BL';
    const sub = prod.salePrice * newQty;
    const created: BusinessDocument = {
      id: `doc-${Date.now()}`,
      number: `${prefix}-2026-${String(120 + state.documents.length).padStart(4, '0')}`,
      type: newDocType,
      date: todayDate(),
      partyName: client.name,
      partyType: 'Client',
      city: client.city,
      address: client.address,
      phone: client.phone,
      items: [{ productId: prod.id, name: `${prod.name} (${prod.size})`, qty: newQty, unitPrice: prod.salePrice }],
      subtotal: sub,
      deliveryFee: 0,
      tvaRate: 0,
      tvaAmount: 0,
      total: sub,
      payment: 'Cash',
      driverName: newDocType === 'Bon Livraison' ? 'Hassan Amrani' : undefined,
      deliveryStatus: newDocType === 'Bon Livraison' ? 'Sorti' : undefined,
      createdBy: currentUser?.name || 'Owner',
    };
    setState((prev) => ({ ...prev, documents: [created, ...prev.documents] }));
    setCreating(false);
    showToast(
      t(
        `${created.number} (${newDocType}) créé`,
        `تم إنشاء ${created.number} (${translateTerm(newDocType, language)})`,
        `${created.number} (${translateTerm(newDocType, language)}) created`
      ),
      'success'
    );
  };

  const nextInChain = (type: DocType): DocType | null => {
    const idx = chain.indexOf(type);
    return idx >= 0 && idx < chain.length - 1 ? chain[idx + 1] : null;
  };

  const convertDoc = (doc: BusinessDocument) => {
    const next = nextInChain(doc.type);
    if (!next) return;
    const prefix = next === 'Bon Commande' ? 'BC' : next === 'Facture' ? 'FAC' : next === 'Bon Sortie' ? 'BS' : 'BL';
    const created: BusinessDocument = {
      ...doc,
      id: `doc-${Date.now()}`,
      number: `${prefix}-2026-${String(100 + state.documents.length).padStart(4, '0')}`,
      type: next,
      sourceDocNumber: doc.number,
      date: todayDate(),
      driverName: next === 'Bon Livraison' ? 'Hassan Amrani' : undefined,
      deliveryStatus: next === 'Bon Livraison' ? 'Sorti' : undefined,
      createdBy: currentUser?.name || 'Owner',
    };
    setState((prev) => ({ ...prev, documents: [created, ...prev.documents] }));
    showToast(
      t(
        `${doc.number} → ${created.number} (${next}) généré sans ressaisie`,
        `تم تحويل ${doc.number} ← ${created.number} (${translateTerm(next, language)}) تلقائيًا`,
        `${doc.number} → ${created.number} (${translateTerm(next, language)}) generated automatically`
      ),
      'success'
    );
  };

  const docs = state.documents.filter((d) => filter === 'ALL' || d.type === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Documents & Facturation', 'الوثائق والفواتير', 'Documents & Invoicing')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {t(
              'Devis → Bon Commande → Facture → Bon Sortie → Bon Livraison (infos société auto)',
              'عرض سعر ← طلب شراء ← فاتورة ← إذن صرف ← إذن تسليم (بيانات الشركة تلقائيًا)',
              'Quote → Purchase Order → Invoice → Dispatch Note → Delivery Note (auto company details)'
            )}
          </p>
        </div>
        <button onClick={() => setCreating(!creating)} className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> {t('Nouveau document', 'وثيقة جديدة', 'New Document')}
        </button>
      </div>

      {creating && (
        <form onSubmit={createDocument} className="mx-card p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs items-center">
          <select value={newDocType} onChange={(e) => setNewDocType(e.target.value as DocType)} className="mx-input px-3 py-2">
            {chain.map((dt) => <option key={dt} value={dt}>{translateTerm(dt, language)}</option>)}
          </select>
          <select value={newClientId} onChange={(e) => setNewClientId(e.target.value)} className="mx-input px-3 py-2">
            {state.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={newProductId} onChange={(e) => setNewProductId(e.target.value)} className="mx-input px-3 py-2">
            {state.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.size})</option>)}
          </select>
          <input type="number" min={1} value={newQty} onChange={(e) => setNewQty(Number(e.target.value))} className="mx-input px-3 py-2 tabular-nums" />
          <button type="submit" className="mx-btn-primary px-4 py-2 font-semibold">{t('Créer', 'إنشاء', 'Create')}</button>
        </form>
      )}

      {/* Pipeline visual */}
      <div className="mx-card p-4 flex items-center gap-2 overflow-x-auto text-xs">
        {chain.map((step, i) => (
          <React.Fragment key={step}>
            <button
              onClick={() => setFilter(filter === step ? 'ALL' : step)}
              className={`px-3.5 py-2 rounded-full font-semibold whitespace-nowrap ${ filter === step ? 'mx-btn-primary' : 'bg-[#F2F6FC] text-[#000000]' }`}
            >
              {translateTerm(step, language)}
            </button>
            {i < chain.length - 1 && <ArrowRight className={`w-4 h-4 text-[#1A3A7A] shrink-0 ${isRtlLanguage(language) ? 'rotate-180' : ''}`} />}
          </React.Fragment>
        ))}
        <button onClick={() => setFilter('ALL')} className="ms-auto text-[#1A3A7A] font-semibold whitespace-nowrap px-2">
          {t('Voir tout', 'عرض الكل', 'View All')}
        </button>
      </div>

      <div className="space-y-3">
        {docs.map((doc) => {
          const next = nextInChain(doc.type);
          return (
            <div key={doc.id} className="mx-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#1A3A7A]">
                    {translateTerm(doc.type, language)} · {doc.date}{doc.sourceDocNumber ? ` · ${t('Depuis', 'من', 'From')} ${doc.sourceDocNumber}` : ''}
                  </div>
                  <div className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white tabular-nums">
                    {doc.number} — {doc.partyName}
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {doc.address}, {doc.city} · {t('Paiement', 'الدفع', 'Payment')} : {translateTerm(doc.payment, language)}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-xl font-bold tabular-nums text-[#000000] dark:text-white">{formatMAD(doc.total)}</div>
                  {doc.deliveryStatus && (
                    <div className="text-[11px] font-semibold text-[#1A3A7A]">
                      {t('Statut', 'الحالة', 'Status')}: {translateTerm(doc.deliveryStatus, language)}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-xs text-[#334155] border-t border-[#F2F6FC] pt-2">
                {doc.items.map((it, idx) => (
                  <span key={idx}>{it.qty}× {it.name}{idx < doc.items.length - 1 ? ' · ' : ''}</span>
                ))}
              </div>

              {signingDocId === doc.id && (
                <div className="pt-2">
                  <SignaturePad
                    existing={doc.signatureDataUrl}
                    onSave={(url) => {
                      setState((prev) => ({
                        ...prev,
                        documents: prev.documents.map((d) => (d.id === doc.id ? { ...d, signatureDataUrl: url, deliveryStatus: 'Livré' } : d)),
                      }));
                      setSigningDocId(null);
                      showToast(t('Signature client enregistrée sur le BL', 'تم حفظ توقيع العميل على إذن التسليم', 'Client signature saved on delivery note'), 'success');
                    }}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button onClick={() => setPrintDoc(doc)} className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> {t('Imprimer / WhatsApp', 'طباعة / واتساب', 'Print / WhatsApp')}
                </button>
                {doc.type === 'Bon Livraison' && (
                  <button onClick={() => setSigningDocId(signingDocId === doc.id ? null : doc.id)} className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
                    <FileSignature className="w-3.5 h-3.5 text-[#1A3A7A]" /> {doc.signatureDataUrl ? t('Modifier signature', 'تعديل التوقيع', 'Edit Signature') : t('Signer BL', 'توقيع إذن التسليم', 'Sign Delivery Note')}
                  </button>
                )}
                {next && (
                  <button onClick={() => convertDoc(doc)} className="mx-btn-primary px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ms-auto">
                    {t(`Convertir en ${next}`, `تحويل إلى ${translateTerm(next, language)}`, `Convert to ${translateTerm(next, language)}`)}
                    <ArrowRight className={`w-3.5 h-3.5 ${isRtlLanguage(language) ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 11. CAISSE ---------------- */
export const CaissePage: React.FC = () => {
  const { state, setState, currentUser, showToast, t, language } = useApp();
  const today = todayDate();
  const cashIn = state.sales.filter((s) => s.payment === 'Cash').reduce((a, b) => a + b.total, 0);
  const virementIn = state.sales.filter((s) => s.payment === 'Virement').reduce((a, b) => a + b.total, 0);
  const creditIn = state.sales.filter((s) => s.payment === 'Crédit').reduce((a, b) => a + b.total, 0);
  const expensesOut = state.expenses.filter((e) => e.payment === 'Cash').reduce((a, b) => a + b.amount, 0);
  const expectedCash = Math.max(0, cashIn - expensesOut);

  const [actualCash, setActualCash] = useState<string>(String(expectedCash));
  const [note, setNote] = useState('');
  const [caisseBreakdown, setCaisseBreakdown] = useState<{
    title: string;
    totalAmount: number;
    totalPrefix?: string;
    rows: BreakdownRow[];
  } | null>(null);

  const actualNum = Number(actualCash || 0);
  const diff = actualNum - expectedCash;
  const status = diff === 0 ? 'Exact' : diff < 0 ? 'Manquant' : 'Surplus';

  const closeCaisse = (e: React.FormEvent) => {
    e.preventDefault();
    setState((prev) => ({
      ...prev,
      caisseHistory: [
        {
          id: `ca-${Date.now()}`,
          date: today,
          cashIn,
          virementIn,
          creditIn,
          expensesOut,
          expectedCash,
          actualCash: actualNum,
          difference: diff,
          status,
          closedBy: currentUser?.name || 'Owner',
          note,
        },
        ...prev.caisseHistory,
      ],
    }));
    showToast(
      t(
        `Caisse clôturée : ${status} (${diff >= 0 ? '+' : ''}${diff} DH)`,
        `تم إغلاق الصندوق: ${translateTerm(status, language)} (${diff >= 0 ? '+' : ''}${diff} درهم)`,
        `Register closed: ${translateTerm(status, language)} (${diff >= 0 ? '+' : ''}${diff} MAD)`
      ),
      status === 'Manquant' ? 'error' : 'success'
    );
    setNote('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Caisse Journalière', 'الصندوق اليومي', 'Daily Cash Register')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Cash, virement, crédit, dépenses et clôture avec écart automatique',
            'نقدًا، تحويل بنكي، آجل، مصاريف وإغلاق الصندوق مع حساب الفارق تلقائيًا',
            'Cash, bank transfer, credit, expenses and closing with automatic variance'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Cash entré', 'النقد الداخل', 'Cash In'),
              totalAmount: cashIn,
              rows: state.sales
                .filter((s) => s.payment === 'Cash')
                .map((s) => ({
                  id: s.id,
                  title: `${s.invoiceNumber} — ${s.clientName}`,
                  subtitle: `${s.date}`,
                  amount: s.total,
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Cash entré', 'النقد الداخل', 'Cash In')}</div>
          <div className="text-xl font-bold tabular-nums text-[#000000] mt-1 break-words">{formatMAD(cashIn)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Virement', 'تحويل بنكي', 'Bank Transfer'),
              totalAmount: virementIn,
              rows: state.sales
                .filter((s) => s.payment === 'Virement')
                .map((s) => ({
                  id: s.id,
                  title: `${s.invoiceNumber} — ${s.clientName}`,
                  subtitle: `${s.date}`,
                  amount: s.total,
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Virement', 'تحويل بنكي', 'Bank Transfer')}</div>
          <div className="text-xl font-bold tabular-nums text-[#1A3A7A] mt-1 break-words">{formatMAD(virementIn)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Crédit', 'آجل', 'Credit'),
              totalAmount: creditIn,
              rows: state.sales
                .filter((s) => s.payment === 'Crédit')
                .map((s) => ({
                  id: s.id,
                  title: `${s.invoiceNumber} — ${s.clientName}`,
                  subtitle: `${s.date}`,
                  amount: s.total,
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Crédit', 'آجل', 'Credit')}</div>
          <div className="text-xl font-bold tabular-nums text-[#1A3A7A] mt-1 break-words">{formatMAD(creditIn)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Dépenses Cash', 'مصاريف نقدية', 'Cash Expenses'),
              totalAmount: expensesOut,
              totalPrefix: '−',
              rows: state.expenses
                .filter((e) => e.payment === 'Cash')
                .map((e) => ({
                  id: e.id,
                  title: translateTerm(e.category, language),
                  subtitle: translateTerm(e.description, language),
                  meta: e.date,
                  amount: e.amount,
                  amountPrefix: '−',
                  amountClass: 'text-[#FF7A00]',
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Dépenses Cash', 'مصاريف نقدية', 'Cash Expenses')}</div>
          <div className="text-xl font-bold tabular-nums text-[#FF7A00] mt-1 break-words">−{formatMAD(expensesOut)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
      </div>
      <FinanceBreakdownModal
        open={caisseBreakdown !== null}
        title={caisseBreakdown?.title || ''}
        totalAmount={caisseBreakdown?.totalAmount || 0}
        totalPrefix={caisseBreakdown?.totalPrefix}
        rows={caisseBreakdown?.rows || []}
        onClose={() => setCaisseBreakdown(null)}
      />

      <form onSubmit={closeCaisse} className="mx-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-[16px] font-semibold text-[#0F2A4A] dark:text-white">
          <Calculator className="w-5 h-5 text-[#1A3A7A] shrink-0" /> {t('Fermer la caisse du jour', 'إغلاق صندوق اليوم', 'Close Today’s Register')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="p-3.5 rounded-2xl bg-[#F8FAFD] border border-[#E2EAF4] min-w-0">
            <div className="text-xs text-[#64748B]">{t('Attendu dans la caisse', 'المبلغ المتوقع في الصندوق', 'Expected in Register')}</div>
            <div className="text-[20px] sm:text-[24px] font-bold tabular-nums text-[#000000] break-words">{formatMAD(expectedCash)}</div>
          </div>
          <label className="space-y-1 text-xs min-w-0">
            <span className="font-semibold text-[#000000]">{t('Montant réel compté (DH)', 'المبلغ الفعلي المعدود (درهم)', 'Actual Counted Amount (MAD)')}</span>
            <input type="number" value={actualCash} onChange={(e) => setActualCash(e.target.value)} className="mx-input w-full px-3 py-2.5 text-lg font-bold tabular-nums" />
          </label>
          <div className={`p-3.5 rounded-2xl border min-w-0 ${diff === 0 ? 'bg-[#F2F6FC] border-[#D6E2F0] text-[#000000]' : diff < 0 ? 'bg-[#F2F6FC] border-[#C7D6EA] text-[#1A3A7A]' : 'bg-[#FFF4E8] border-[#D6E2F0] text-[#1A3A7A]'}`}>
            <div className="text-xs font-medium">{translateTerm(status, language)}</div>
            <div className="text-[20px] sm:text-[24px] font-bold tabular-nums break-words">{diff > 0 ? '+' : ''}{formatMAD(diff)}</div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Remarque de clôture...', 'ملاحظة الإغلاق...', 'Closing note...')} className="mx-input flex-1 px-3 py-2 text-xs" />
          <button type="submit" className="mx-btn-primary px-6 py-2.5 text-xs font-semibold w-full sm:w-auto">{t('Clôturer la caisse', 'إغلاق الصندوق', 'Close Register')}</button>
        </div>
      </form>

      <div className="mx-card p-4 sm:p-5 min-w-0">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">{t('Historique des clôtures', 'سجل الإغلاقات', 'Closing History')}</h2>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.caisseHistory.map((c) => (
            <div key={c.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{c.date}</div>
                  <div className="text-[#64748B]">{c.closedBy}</div>
                </div>
                <span className="font-semibold text-[#1A3A7A] dark:text-white shrink-0">{translateTerm(c.status, language)}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10 tabular-nums">
                <div className="min-w-0">
                  <div className="text-[#64748B] text-[11px]">{t('Attendu', 'المتوقع', 'Expected')}</div>
                  <div className="font-medium break-words">{formatMAD(c.expectedCash)}</div>
                </div>
                <div className="min-w-0">
                  <div className="text-[#64748B] text-[11px]">{t('Trouvé', 'الموجود', 'Counted')}</div>
                  <div className="font-bold break-words">{formatMAD(c.actualCash)}</div>
                </div>
                <div className="min-w-0 text-end">
                  <div className="text-[#64748B] text-[11px]">{t('Écart', 'الفارق', 'Variance')}</div>
                  <div className={`font-bold break-words ${c.difference < 0 ? 'text-[#FF7A00]' : 'text-[#000000] dark:text-white'}`}>{c.difference > 0 ? '+' : ''}{formatMAD(c.difference)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2 px-2 text-end">{t('Attendu', 'المتوقع', 'Expected')}</th>
                <th className="py-2 px-2 text-end">{t('Trouvé', 'الموجود', 'Counted')}</th>
                <th className="py-2 px-2 text-end">{t('Écart', 'الفارق', 'Variance')}</th>
                <th className="py-2 px-2 text-start">{t('État', 'الحالة', 'Status')}</th>
                <th className="py-2 ps-2 text-start">{t('Par', 'بواسطة', 'By')}</th>
              </tr>
            </thead>
            <tbody>
              {state.caisseHistory.map((c) => (
                <tr key={c.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 tabular-nums">{c.date}</td>
                  <td className="py-2.5 px-2 text-end tabular-nums">{formatMAD(c.expectedCash)}</td>
                  <td className="py-2.5 px-2 text-end tabular-nums font-bold">{formatMAD(c.actualCash)}</td>
                  <td className={`py-2.5 px-2 text-end tabular-nums font-bold ${c.difference < 0 ? 'text-[#FF7A00]' : 'text-[#000000]'}`}>{c.difference > 0 ? '+' : ''}{formatMAD(c.difference)}</td>
                  <td className="py-2.5 px-2 font-semibold">{translateTerm(c.status, language)}</td>
                  <td className="py-2.5 ps-2 text-[#64748B]">{c.closedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 12. RETURNS (Bon de Retour) ---------------- */
export const ReturnsPage: React.FC = () => {
  const { state, setState, currentUser, showToast, t, language } = useApp();
  const [clientId, setClientId] = useState(state.clients[0]?.id || '');
  const [productId, setProductId] = useState(state.products[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [condition, setCondition] = useState<'Bon état' | 'Endommagé'>('Bon état');
  const [refundMethod, setRefundMethod] = useState<'Cash' | 'Déduit dette' | 'Échange'>('Déduit dette');
  const [reason, setReason] = useState(translateTerm('Erreur taille', language));

  const submitReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const c = state.clients.find((x) => x.id === clientId);
    const p = state.products.find((x) => x.id === productId);
    if (!c || !p) return;
    const total = p.salePrice * qty;
    setState((prev) => ({
      ...prev,
      returns: [
        {
          id: `ret-${Date.now()}`,
          number: `BR-2026-${String(20 + prev.returns.length).padStart(3, '0')}`,
          date: todayDate(),
          clientId: c.id,
          clientName: c.name,
          productId: p.id,
          productName: `${p.name} (${p.size})`,
          qty,
          unitPrice: p.salePrice,
          totalAmount: total,
          condition,
          reason,
          refundMethod,
          processedBy: currentUser?.name || 'Owner',
        },
        ...prev.returns,
      ],
      products: prev.products.map((prod) =>
        prod.id === p.id
          ? {
              ...prod,
              stockShop: condition === 'Bon état' ? prod.stockShop + qty : prod.stockShop,
              stockDamaged: condition === 'Endommagé' ? prod.stockDamaged + qty : prod.stockDamaged,
            }
          : prod
      ),
      clients: prev.clients.map((cl) =>
        cl.id === c.id && refundMethod === 'Déduit dette' ? { ...cl, debt: Math.max(0, cl.debt - total) } : cl
      ),
    }));
    showToast(
      condition === 'Bon état'
        ? t('Bon de retour créé (retourné en stock)', 'تم إنشاء إذن الإرجاع (أُعيد إلى المخزون)', 'Return note created (returned to stock)')
        : t('Bon de retour créé (placé en stock endommagé)', 'تم إنشاء إذن الإرجاع (وُضع في المخزون التالف)', 'Return note created (moved to damaged stock)'),
      'success'
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Retours (Bon de Retour)', 'المرتجعات (إذن إرجاع)', 'Returns (Return Note)')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Bon état → stock normal · Endommagé → stock abîmé · Cash / Déduit dette / Échange',
            'حالة جيدة ← المخزون العادي · تالف ← المخزون التالف · نقدًا / خصم من الدين / استبدال',
            'Good condition → normal stock · Damaged → damaged stock · Cash / Deducted from Debt / Exchange'
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={submitReturn} className="mx-card p-5 space-y-3 text-xs h-fit">
          <label className="block space-y-1"><span className="font-semibold text-[#000000]">{t('Client', 'العميل', 'Client')}</span>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="mx-input w-full px-3 py-2">
              {state.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1"><span className="font-semibold text-[#000000]">{t('Produit', 'المنتج', 'Product')}</span>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="mx-input w-full px-3 py-2">
              {state.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.size})</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Quantité', 'الكمية', 'Quantity')}</span>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mx-input w-full px-3 py-2 tabular-nums" />
            </label>
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('État', 'الحالة', 'Condition')}</span>
              <select value={condition} onChange={(e) => setCondition(e.target.value as 'Bon état' | 'Endommagé')} className="mx-input w-full px-3 py-2">
                <option value="Bon état">{translateTerm('Bon état', language)}</option>
                <option value="Endommagé">{translateTerm('Endommagé', language)}</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1"><span className="font-semibold text-[#000000]">{t('Remboursement', 'طريقة التعويض', 'Refund Method')}</span>
            <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as 'Cash' | 'Déduit dette' | 'Échange')} className="mx-input w-full px-3 py-2">
              <option value="Déduit dette">{translateTerm('Déduit dette', language)}</option>
              <option value="Cash">{translateTerm('Cash', language)}</option>
              <option value="Échange">{translateTerm('Échange', language)}</option>
            </select>
          </label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Motif du retour', 'سبب الإرجاع', 'Return reason')} className="mx-input w-full px-3 py-2" />
          <button type="submit" className="mx-btn-primary w-full py-2.5 font-semibold inline-flex items-center justify-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> {t('Créer Bon de Retour', 'إنشاء إذن إرجاع', 'Create Return Note')}
          </button>
        </form>

        <div className="mx-card p-4 sm:p-5 lg:col-span-2 min-w-0">
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {state.returns.map((r) => (
              <div key={r.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{r.number}</span>
                  <span className="font-bold tabular-nums shrink-0">{formatMAD(r.totalAmount)}</span>
                </div>
                <div className="font-medium text-[#0F2A4A] dark:text-white break-words">{r.clientName}</div>
                <div className="text-[#64748B] break-words">{r.qty}× {r.productName}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2EAF4] dark:border-white/10">
                  <span className={`font-semibold ${r.condition === 'Endommagé' ? 'text-[#FF7A00]' : 'text-[#1A3A7A]'}`}>{translateTerm(r.condition, language)}</span>
                  <span className="text-[#64748B]">{translateTerm(r.refundMethod, language)}</span>
                </div>
              </div>
            ))}
          </div>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2EAF4] text-[#777777]">
                  <th className="py-2 pe-2 text-start">{t('N°', 'الرقم', 'No.')}</th>
                  <th className="py-2 px-2 text-start">{t('Client', 'العميل', 'Client')}</th>
                  <th className="py-2 px-2 text-start">{t('Produit', 'المنتج', 'Product')}</th>
                  <th className="py-2 px-2 text-start">{t('État', 'الحالة', 'Condition')}</th>
                  <th className="py-2 px-2 text-start">{t('Règlement', 'التسوية', 'Settlement')}</th>
                  <th className="py-2 ps-2 text-end">{t('Montant', 'المبلغ', 'Amount')}</th>
                </tr>
              </thead>
              <tbody>
                {state.returns.map((r) => (
                  <tr key={r.id} className="border-b border-[#F2F6FC] last:border-0">
                    <td className="py-2.5 pe-2 font-semibold text-[#000000] tabular-nums">{r.number}</td>
                    <td className="py-2.5 px-2">{r.clientName}</td>
                    <td className="py-2.5 px-2">{r.qty}× {r.productName}</td>
                    <td className={`py-2.5 px-2 font-semibold ${r.condition === 'Endommagé' ? 'text-[#FF7A00]' : 'text-[#1A3A7A]'}`}>{translateTerm(r.condition, language)}</td>
                    <td className="py-2.5 px-2">{translateTerm(r.refundMethod, language)}</td>
                    <td className="py-2.5 ps-2 text-end tabular-nums font-bold">{formatMAD(r.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 13. EXPENSES ---------------- */
export const ExpensesPage: React.FC = () => {
  const { state, setState, currentUser, showToast, t, language } = useApp();
  const [cat, setCat] = useState<ExpenseCategory>('Carburant');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(200);
  const [payment, setPayment] = useState<'Cash' | 'Virement'>('Cash');
  const [expenseModal, setExpenseModal] = useState<'sales' | 'expenses' | 'net' | null>(null);

  const totalSales = state.sales.reduce((a, b) => a + b.total, 0);
  const totalExpenses = state.expenses.reduce((a, b) => a + b.amount, 0);
  const net = totalSales - totalExpenses;

  const expenseByCategory = Array.from(
    state.expenses.reduce((acc, ex) => {
      acc.set(ex.category, (acc.get(ex.category) || 0) + ex.amount);
      return acc;
    }, new Map<ExpenseCategory, number>())
  ).sort((a, b) => b[1] - a[1]);

  const addExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!desc.trim() || amount <= 0) return;
    setState((prev) => ({
      ...prev,
      expenses: [{ id: `ex-${Date.now()}`, date: todayDate(), category: cat, description: desc.trim(), amount, payment, by: currentUser?.name || 'Owner' }, ...prev.expenses],
    }));
    setDesc('');
    showToast(t('Dépense enregistrée', 'تم تسجيل المصروف', 'Expense saved'), 'success');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Dépenses', 'المصاريف', 'Expenses')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Marchandise, loyer, livraison, publicité, voiture (carburant, vidange, réparation)',
            'بضاعة، إيجار، توصيل، إعلانات، سيارة (وقود، تغيير الزيت، إصلاح)',
            'Merchandise, rent, delivery, advertising, vehicle (fuel, oil change, repair)'
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button type="button" onClick={() => setExpenseModal('sales')} className="text-start mx-card p-4 hover:border-[#FF7A00] transition cursor-pointer">
          <div className="text-xs text-[#64748B]">{t('Ventes totales', 'إجمالي المبيعات', 'Total Sales')}</div>
          <div className="text-xl font-bold tabular-nums text-[#000000]">{formatMAD(totalSales)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{state.sales.length} {t('facture(s) · Détail →', 'فاتورة · التفاصيل ←', 'invoice(s) · Details →')}</div>
        </button>
        <button type="button" onClick={() => setExpenseModal('expenses')} className="text-start mx-card p-4 hover:border-[#FF7A00] transition cursor-pointer">
          <div className="text-xs text-[#64748B]">{t('Total dépenses', 'إجمالي المصاريف', 'Total Expenses')}</div>
          <div className="text-xl font-bold tabular-nums text-[#FF7A00]">−{formatMAD(totalExpenses)}</div>
          <div className="text-[11px] font-semibold text-[#FF7A00]/80 mt-0.5">{expenseByCategory.length} {t('catégorie(s) · Détail →', 'فئات · التفاصيل ←', 'category(ies) · Details →')}</div>
        </button>
        <button type="button" onClick={() => setExpenseModal('net')} className="text-start mx-card p-4 bg-[#FF7A00] text-white border-[#FF7A00] hover:brightness-95 transition cursor-pointer">
          <div className="text-xs text-[#F2F6FC]">{t('Net (Ventes − Dépenses)', 'الصافي (المبيعات − المصاريف)', 'Net (Sales − Expenses)')}</div>
          <div className="text-xl font-bold tabular-nums">{formatMAD(net)}</div>
          <div className="text-[11px] font-semibold text-white/90 mt-0.5">{t('Voir le calcul →', 'عرض الحساب ←', 'View calculation →')}</div>
        </button>
      </div>
      <FinanceBreakdownModal
        open={expenseModal === 'sales'}
        title={t('Ventes totales', 'إجمالي المبيعات', 'Total Sales')}
        totalAmount={totalSales}
        rows={state.sales.map((s) => ({
          id: s.id,
          title: `${s.invoiceNumber} — ${s.clientName}`,
          subtitle: `${s.date} · ${translateTerm(s.payment, language)}`,
          amount: s.total,
        }))}
        onClose={() => setExpenseModal(null)}
      />
      <FinanceBreakdownModal
        open={expenseModal === 'expenses'}
        title={t('Total dépenses par catégorie', 'إجمالي المصاريف حسب الفئة', 'Total Expenses by Category')}
        totalAmount={totalExpenses}
        totalPrefix="−"
        rows={expenseByCategory.map(([category, sum]) => ({
          id: category,
          title: translateTerm(category, language),
          subtitle: `${state.expenses.filter((e) => e.category === category).length} ${t('écriture(s)', 'عملية', 'entry(ies)')}`,
          amount: sum,
          amountPrefix: '−',
          amountClass: 'text-[#FF7A00]',
        }))}
        onClose={() => setExpenseModal(null)}
      />
      <FinanceBreakdownModal
        open={expenseModal === 'net'}
        title={t('Net (Ventes − Dépenses)', 'الصافي (المبيعات − المصاريف)', 'Net (Sales − Expenses)')}
        totalAmount={net}
        rows={[
          {
            id: 'sum-sales',
            title: t('Ventes totales', 'إجمالي المبيعات', 'Total Sales'),
            subtitle: `${state.sales.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
            amount: totalSales,
            amountPrefix: '+',
            amountClass: 'text-emerald-700',
          },
          {
            id: 'sum-exp',
            title: t('Total dépenses', 'إجمالي المصاريف', 'Total Expenses'),
            subtitle: `${state.expenses.length} ${t('écriture(s)', 'عملية', 'entry(ies)')}`,
            amount: totalExpenses,
            amountPrefix: '−',
            amountClass: 'text-[#FF7A00]',
          },
        ]}
        onClose={() => setExpenseModal(null)}
      />

      <form onSubmit={addExpense} className="mx-card p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 text-xs">
        <select value={cat} onChange={(e) => setCat(e.target.value as ExpenseCategory)} className="mx-input w-full sm:w-auto px-3 py-2">
          {(['Marchandise', 'Loyer', 'Livraison', 'Publicité', 'Carburant', 'Vidange', 'Réparation'] as ExpenseCategory[]).map((c) => (
            <option key={c} value={c}>{translateTerm(c, language)}</option>
          ))}
        </select>
        <input required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('Description de la dépense...', 'وصف المصروف...', 'Expense description...')} className="mx-input w-full sm:flex-1 sm:min-w-[180px] px-3 py-2" />
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="mx-input flex-1 sm:flex-none sm:w-28 px-3 py-2 tabular-nums" />
          <select value={payment} onChange={(e) => setPayment(e.target.value as 'Cash' | 'Virement')} className="mx-input flex-1 sm:flex-none px-3 py-2">
            <option value="Cash">{translateTerm('Cash', language)}</option>
            <option value="Virement">{translateTerm('Virement', language)}</option>
          </select>
        </div>
        <button type="submit" className="mx-btn-primary w-full sm:w-auto px-5 py-2 font-semibold inline-flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" /> {t('Ajouter', 'إضافة', 'Add')}
        </button>
      </form>

      <div className="mx-card p-4 sm:p-5 min-w-0">
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.expenses.map((ex) => (
            <div key={ex.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{translateTerm(ex.category, language)}</div>
                  <div className="text-[#64748B] tabular-nums">{ex.date} · {translateTerm(ex.payment, language)}</div>
                </div>
                <span className="font-bold text-[#FF7A00] tabular-nums shrink-0">−{formatMAD(ex.amount)}</span>
              </div>
              <div className="text-[#334155] dark:text-slate-200 break-words pt-1 border-t border-[#E2EAF4] dark:border-white/10">
                {translateTerm(ex.description, language)}
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2 px-2 text-start">{t('Catégorie', 'الفئة', 'Category')}</th>
                <th className="py-2 px-2 text-start">{t('Description', 'الوصف', 'Description')}</th>
                <th className="py-2 px-2 text-start">{t('Mode', 'طريقة الدفع', 'Method')}</th>
                <th className="py-2 ps-2 text-end">{t('Montant', 'المبلغ', 'Amount')}</th>
              </tr>
            </thead>
            <tbody>
              {state.expenses.map((ex) => (
                <tr key={ex.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 tabular-nums text-[#64748B]">{ex.date}</td>
                  <td className="py-2.5 px-2 font-semibold text-[#000000]">{translateTerm(ex.category, language)}</td>
                  <td className="py-2.5 px-2">{translateTerm(ex.description, language)}</td>
                  <td className="py-2.5 px-2">{translateTerm(ex.payment, language)}</td>
                  <td className="py-2.5 ps-2 text-end tabular-nums font-bold text-[#FF7A00]">−{formatMAD(ex.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 14. DEBTS + CREDIT LIMIT PLAFOND ---------------- */
export const DebtsPage: React.FC = () => {
  const { state, setState, isOwner, showToast, setActivePage, setFocusTarget, t } = useApp();
  const [simClientId, setSimClientId] = useState(state.clients[0]?.id || '');
  const [simOrderAmount, setSimOrderAmount] = useState(1000);
  const [payAmount, setPayAmount] = useState(500);
  const [debtModal, setDebtModal] = useState<'receivable' | 'payable' | null>(null);

  const simClient = state.clients.find((c) => c.id === simClientId);
  const projected = (simClient?.debt || 0) + simOrderAmount;
  const blocked = simClient ? projected > simClient.creditLimit : false;
  const nearLimit = simClient ? !blocked && simClient.creditLimit > 0 && projected >= simClient.creditLimit * 0.8 : false;

  const totalWeAreOwed = state.clients.reduce((a, c) => a + c.debt, 0);
  const totalWeOwe = state.suppliers.reduce((a, s) => a + s.amountWeOwe, 0);

  const payClientDebt = (id: string, amt: number) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, debt: Math.max(0, c.debt - amt) } : c)),
    }));
    showToast(
      t(
        `Paiement partiel de ${formatMAD(amt)} enregistré`,
        `تم تسجيل دفعة جزئية بقيمة ${formatMAD(amt)}`,
        `Partial payment of ${formatMAD(amt)} recorded`
      ),
      'success'
    );
  };

  const updateLimit = (id: string, nextLimit: number) => {
    if (!isOwner) return;
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, creditLimit: Math.max(0, nextLimit) } : c)),
    }));
    showToast(
      t(
        `Plafond crédit mis à jour : ${formatMAD(nextLimit)}`,
        `تم تحديث سقف الائتمان: ${formatMAD(nextLimit)}`,
        `Credit limit updated: ${formatMAD(nextLimit)}`
      ),
      'success'
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Dettes & Plafond Crédit', 'الديون وسقف الائتمان', 'Debts & Credit Limit')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Alerte à 80% · Blocage automatique au-delà du plafond (seul le propriétaire modifie le plafond)',
            'تنبيه عند 80% · حظر تلقائي عند تجاوز السقف (المالك فقط يعدّل السقف)',
            '80% alert · Automatic block above limit (only the owner can modify the limit)'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setDebtModal('receivable')}
          className="text-start mx-card p-5 hover:border-[#1A3A7A] hover:shadow-[0_10px_24px_-10px_rgba(26,58,122,0.22)] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Clients qui nous doivent', 'مستحقاتنا لدى العملاء', 'Receivable from Clients')}</div>
          <div className="text-[24px] font-bold tabular-nums text-[#1A3A7A] mt-1">{formatMAD(totalWeAreOwed)}</div>
          <div className="text-xs font-semibold text-[#1A3A7A]/80 mt-1">
            {state.clients.filter((c) => c.debt > 0).length} {t('client(s) · Voir détail →', 'عميل · التفاصيل ←', 'client(s) · Details →')}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setDebtModal('payable')}
          className="text-start mx-card p-5 hover:border-[#FF7A00] hover:shadow-[0_10px_24px_-10px_rgba(255,122,0,0.22)] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Fournisseurs que nous devons', 'مستحقات المورّدين علينا', 'Payable to Suppliers')}</div>
          <div className="text-[24px] font-bold tabular-nums text-[#000000] mt-1">{formatMAD(totalWeOwe)}</div>
          <div className="text-xs font-semibold text-[#FF7A00] mt-1">
            {state.suppliers.filter((s) => s.amountWeOwe > 0).length} {t('fournisseur(s) · Voir détail →', 'مورّد · التفاصيل ←', 'supplier(s) · Details →')}
          </div>
        </button>
      </div>
      <FinanceBreakdownModal
        open={debtModal === 'receivable'}
        title={t('Total à recevoir — Clients', 'إجمالي المستحقات لدى العملاء', 'Total Receivable — Clients')}
        subtitle={t('Cliquez sur un client pour ouvrir sa fiche.', 'اضغط على عميل لفتح ملفه.', 'Click a client to open their profile.')}
        totalLabel={t('TOTAL À RECEVOIR', 'إجمالي المستحقات', 'TOTAL RECEIVABLE')}
        totalAmount={totalWeAreOwed}
        rows={state.clients
          .filter((c) => c.debt > 0)
          .sort((a, b) => b.debt - a.debt)
          .map((c) => {
            const pct = c.creditLimit > 0 ? Math.round((c.debt / c.creditLimit) * 100) : 100;
            return {
              id: c.id,
              title: c.name,
              subtitle: `${c.city} · ${t('Plafond', 'السقف', 'Limit')}: ${formatMAD(c.creditLimit)}`,
              meta: `${t('Depuis', 'منذ', 'Since')}: ${c.debtSince || '—'}`,
              badge: `${pct}%`,
              badgeClass:
                pct >= 100
                  ? 'bg-red-100 text-red-700'
                  : pct >= 80
                    ? 'bg-orange-100 text-[#C2410C]'
                    : 'bg-emerald-50 text-emerald-700',
              amount: c.debt,
              amountClass: 'text-[#1A3A7A]',
              onClick: () => {
                setFocusTarget({ page: 'clients', id: c.id });
                setActivePage('clients');
              },
            };
          })}
        emptyMessage={t('Aucun client ne doit d’argent.', 'لا توجد ديون على العملاء.', 'No clients currently owe money.')}
        footerActionLabel={t('Ouvrir Clients', 'فتح العملاء', 'Open Clients')}
        onFooterAction={() => setActivePage('clients')}
        onClose={() => setDebtModal(null)}
      />
      <FinanceBreakdownModal
        open={debtModal === 'payable'}
        title={t('Total à payer — Fournisseurs', 'إجمالي المستحقات للمورّدين', 'Total Payable — Suppliers')}
        subtitle={t('Cliquez sur un fournisseur pour ouvrir sa fiche.', 'اضغط على مورّد لفتح ملفه.', 'Click a supplier to open their profile.')}
        totalLabel={t('TOTAL À PAYER', 'إجمالي المستحق دفعه', 'TOTAL PAYABLE')}
        totalAmount={totalWeOwe}
        rows={state.suppliers
          .filter((s) => s.amountWeOwe > 0)
          .sort((a, b) => b.amountWeOwe - a.amountWeOwe)
          .map((s) => ({
            id: s.id,
            title: s.name,
            subtitle: `${s.city} · ${s.phone}`,
            meta: `${t('Dernière commande', 'آخر طلب', 'Last order')}: ${s.lastOrderDate || '—'}`,
            amount: s.amountWeOwe,
            amountClass: 'text-[#FF7A00]',
            onClick: () => {
              setFocusTarget({ page: 'suppliers', id: s.id });
              setActivePage('suppliers');
            },
          }))}
        emptyMessage={t('Aucune dette fournisseur en cours.', 'لا توجد ديون للمورّدين.', 'No outstanding supplier balances.')}
        footerActionLabel={t('Ouvrir Fournisseurs', 'فتح المورّدين', 'Open Suppliers')}
        onFooterAction={() => setActivePage('suppliers')}
        onClose={() => setDebtModal(null)}
      />

      {/* Interactive Plafond Guard Simulator */}
      <div className="mx-card p-5 space-y-3">
        <div className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white">
          {t('Testeur de blocage plafond', 'مختبر حظر سقف الائتمان', 'Credit Limit Block Simulator')}
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 text-xs sm:items-center">
          <select value={simClientId} onChange={(e) => setSimClientId(e.target.value)} className="mx-input w-full sm:w-auto sm:max-w-full px-3 py-2">
            {state.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({t('dette', 'الدين', 'debt')} {c.debt} / {t('plafond', 'السقف', 'limit')} {c.creditLimit})
              </option>
            ))}
          </select>
          <input type="number" value={simOrderAmount} onChange={(e) => setSimOrderAmount(Number(e.target.value))} className="mx-input w-full sm:w-32 px-3 py-2 tabular-nums" />
          <span className="text-[#777777] tabular-nums break-words">{t('Total projeté', 'المجموع المتوقع', 'Projected Total')} : <strong>{formatMAD(projected)}</strong></span>
        </div>
        {blocked ? (
          <div className="p-3.5 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold break-words">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {t(
                `BLOQUÉ : Client dépasse le plafond (${formatMAD(projected)} > ${formatMAD(simClient?.creditLimit || 0)}). Il doit payer l’ancien d’abord.`,
                `محظور: العميل تجاوز السقف (${formatMAD(projected)} > ${formatMAD(simClient?.creditLimit || 0)}). يجب تسديد الرصيد السابق أولًا.`,
                `BLOCKED: Client exceeds credit limit (${formatMAD(projected)} > ${formatMAD(simClient?.creditLimit || 0)}). Must settle previous balance first.`
              )}
            </span>
            {isOwner && simClient && (
              <button onClick={() => updateLimit(simClient.id, projected + 1000)} className="px-3 py-1.5 rounded-full bg-[#FF7A00] text-white font-semibold shrink-0">
                {t('Augmenter plafond', 'رفع السقف', 'Increase Limit')}
              </button>
            )}
          </div>
        ) : nearLimit ? (
          <div className="p-3.5 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] font-semibold break-words">
            {t(
              `Alerte 80% : Client presque au plafond (${formatMAD((simClient?.creditLimit || 0) - projected)} restants).`,
              `تنبيه 80%: العميل قريب من السقف (المتبقي ${formatMAD((simClient?.creditLimit || 0) - projected)}).`,
              `80% Alert: Client near credit limit (${formatMAD((simClient?.creditLimit || 0) - projected)} remaining).`
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#000000] font-semibold inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {t('Autorisé dans le plafond crédit.', 'مسموح ضمن سقف الائتمان.', 'Allowed within credit limit.')}
          </div>
        )}
      </div>

      {/* Clients Debt — Cards on mobile, Table on desktop */}
      <div className="mx-card p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{t('Détail par client', 'التفاصيل حسب العميل', 'Breakdown by Client')}</h2>
          <div className="flex items-center gap-2 text-xs">
            <span>{t('Montant encaissé', 'المبلغ المحصّل', 'Payment Amount')} :</span>
            <input type="number" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="mx-input w-24 px-2.5 py-1 tabular-nums" />
          </div>
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.clients.map((c) => {
            const pct = c.creditLimit > 0 ? Math.min(100, Math.round((c.debt / c.creditLimit) * 100)) : c.debt > 0 ? 100 : 0;
            return (
              <div key={c.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{c.name}</div>
                    <div className="text-[#64748B] tabular-nums">{t('Depuis', 'منذ', 'Since')}: {c.debtSince || '—'}</div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="font-bold text-[#1A3A7A] dark:text-white tabular-nums">{formatMAD(c.debt)}</div>
                    <div className="text-[10px] text-[#64748B] tabular-nums">{pct}%</div>
                  </div>
                </div>
                <div className="h-2 bg-[#E8EEF8] rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-[#FF7A00]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2EAF4] dark:border-white/10">
                  <div className="flex items-center gap-1.5 text-[#64748B]">
                    <span>{t('Plafond', 'السقف', 'Limit')}:</span>
                    {isOwner ? (
                      <input
                        type="number"
                        value={c.creditLimit}
                        onChange={(e) => updateLimit(c.id, Number(e.target.value))}
                        className="mx-input w-24 px-2 py-1 text-end tabular-nums"
                      />
                    ) : (
                      <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">{formatMAD(c.creditLimit)}</span>
                    )}
                  </div>
                  <button disabled={c.debt === 0} onClick={() => payClientDebt(c.id, payAmount)} className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40 shrink-0">
                    {t('Encaisser', 'تحصيل', 'Collect')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Client', 'العميل', 'Client')}</th>
                <th className="py-2 px-2 text-start">{t('Depuis', 'منذ', 'Since')}</th>
                <th className="py-2 px-2 text-end">{t('Dette', 'الدين', 'Debt')}</th>
                <th className="py-2 px-2 text-end">{t('Plafond', 'السقف', 'Limit')}</th>
                <th className="py-2 px-2 text-start">{t('Utilisation', 'الاستخدام', 'Usage')}</th>
                <th className="py-2 ps-2 text-end">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {state.clients.map((c) => {
                const pct = c.creditLimit > 0 ? Math.min(100, Math.round((c.debt / c.creditLimit) * 100)) : c.debt > 0 ? 100 : 0;
                return (
                  <tr key={c.id} className="border-b border-[#F2F6FC] last:border-0">
                    <td className="py-3 pe-2 font-semibold text-[#000000] dark:text-white">{c.name}</td>
                    <td className="py-3 px-2 tabular-nums text-[#64748B]">{c.debtSince || '—'}</td>
                    <td className="py-3 px-2 text-end tabular-nums font-bold text-[#1A3A7A]">{formatMAD(c.debt)}</td>
                    <td className="py-3 px-2 text-end tabular-nums">
                      {isOwner ? (
                        <input
                          type="number"
                          value={c.creditLimit}
                          onChange={(e) => updateLimit(c.id, Number(e.target.value))}
                          className="mx-input w-24 px-2 py-1 text-end tabular-nums"
                        />
                      ) : (
                        formatMAD(c.creditLimit)
                      )}
                    </td>
                    <td className="py-3 px-2 w-32">
                      <div className="h-2 bg-[#E8EEF8] rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-[#FF7A00]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] tabular-nums text-[#64748B] mt-0.5">{pct}%</div>
                    </td>
                    <td className="py-3 ps-2 text-end">
                      <button disabled={c.debt === 0} onClick={() => payClientDebt(c.id, payAmount)} className="mx-btn-outline px-3 py-1 text-[11px] font-semibold disabled:opacity-40">
                        {t('Encaisser', 'تحصيل', 'Collect')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
