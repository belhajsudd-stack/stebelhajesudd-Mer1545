import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Star,
  Plus,
  Phone,
  CheckCircle2,
  XCircle,
  FileText,
  Truck,
  Building2,
  Lock,
} from 'lucide-react';
import { useApp } from '../store';
import { Order, OrderStatus, Worker } from '../types';
import { formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { translateTerm } from '../i18n';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from '../components/ModalPortal';

/* ---------------- 5. ORDERS (Site 1 + Chat) ---------------- */
export const OrdersPage: React.FC = () => {
  const { state, setState, currentUser, focusTarget, clearFocusTarget, showToast, t, language } = useApp();
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [activeOrderId, setActiveOrderId] = useState<string>(state.orders[0]?.id || '');
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');
  const orderRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'orders') return;
    const matched =
      (focusTarget.id && state.orders.find((o) => o.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.orders.find((o) => o.clientName.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setStatusFilter('ALL');
    setActiveOrderId(matched.id);
    setHighlightedOrderId(matched.id);
    window.setTimeout(() => {
      orderRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.orders, clearFocusTarget]);

  const statuses: OrderStatus[] = ['Nouveau', 'Appelé', 'Vendu', 'Livré', 'Annulé'];
  const filtered = state.orders.filter((o) => statusFilter === 'ALL' || o.status === statusFilter);
  const activeOrder = state.orders.find((o) => o.id === activeOrderId) || filtered[0];

  const updateStatus = (o: Order, next: OrderStatus) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((x) => (x.id === o.id ? { ...x, status: next } : x)),
    }));
    showToast(
      t(
        `Commande ${o.id} → ${next}`,
        `الطلب ${o.id} ← ${translateTerm(next, language)}`,
        `Order ${o.id} → ${translateTerm(next, language)}`
      ),
      'success'
    );
  };

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !msgText.trim()) return;
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === activeOrder.id
          ? {
              ...o,
              messages: [
                ...o.messages,
                {
                  id: `m-${Date.now()}`,
                  sender: 'team',
                  author: currentUser?.name || 'STE BELHAJ SUD',
                  text: msgText.trim(),
                  time: nowTimestamp().slice(11, 16),
                },
              ],
            }
          : o
      ),
    }));
    setMsgText('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Commandes Site 1', 'طلبات الموقع 1', 'Site 1 Orders')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
          {t(
            'Nouveau → Appelé → Vendu → Livré → Annulé · Chat client intégré',
            'جديد ← تم الاتصال ← مباع ← تم التوصيل ← ملغى · محادثة العميل المدمجة',
            'New → Called → Sold → Delivered → Cancelled · Integrated client chat'
          )}
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {(['ALL', ...statuses] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium ${statusFilter === s ? 'mx-btn-primary' : 'bg-white border border-[#D6E2F0] text-[#000000]'}`}
          >
            {s === 'ALL'
              ? t(`Toutes (${state.orders.length})`, `الكل (${state.orders.length})`, `All (${state.orders.length})`)
              : translateTerm(s, language)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <div className="lg:col-span-3 space-y-3">
          {filtered.map((o) => (
            <div
              key={o.id}
              ref={(el) => {
                orderRefs.current[o.id] = el;
              }}
              onClick={() => {
                setHighlightedOrderId(null);
                setActiveOrderId(o.id);
              }}
              className={`mx-card p-4 cursor-pointer transition-all ${
                highlightedOrderId === o.id
                  ? 'border-2 border-[#FF7A00] ring-2 ring-[#FF7A00]/30 bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10'
                  : activeOrder?.id === o.id
                    ? 'border-2 border-[#1A3A7A]'
                    : 'hover:border-[#C7D6EA]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[#64748B] tabular-nums">{o.id} · {translateTerm(o.source, language)} · {o.createdAt}</div>
                  <div className="font-bold text-base text-[#000000] dark:text-white mt-0.5">{o.clientName}</div>
                  <div className="text-xs text-[#777777]">{o.city} — {o.address} · {o.phone}</div>
                </div>
                <div className="text-end">
                  <div className="text-lg font-bold tabular-nums text-[#000000] dark:text-white">{formatMAD(o.total)}</div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {t('Livraison', 'التوصيل', 'Delivery')}: {formatMAD(o.deliveryFee)}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 text-xs text-[#334155] dark:text-neutral-200">
                {o.items.map((it, idx) => (
                  <span key={idx}>{it.qty}× {it.name}{idx < o.items.length - 1 ? ' · ' : ''}</span>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-[#F2F6FC] flex items-center gap-1.5 flex-wrap">
                {statuses.map((st) => (
                  <button
                    key={st}
                    onClick={(e) => { e.stopPropagation(); updateStatus(o, st); }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${ o.status === st ? 'bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#777777] hover:bg-[#E2EAF4]' }`}
                  >
                    {translateTerm(st, language)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Chat panel */}
        <div className="mx-card p-5 lg:col-span-2 flex flex-col h-[460px]">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E2EAF4]">
            <MessageSquare className="w-4 h-4 text-[#1A3A7A]" />
            <div className="min-w-0">
              <div className="font-bold text-sm text-[#000000] dark:text-white truncate">
                {t('Chat', 'محادثة', 'Chat')} · {activeOrder?.clientName || t('Sélectionner', 'اختر طلبًا', 'Select')}
              </div>
              <div className="text-[11px] text-[#64748B]">{activeOrder?.phone}</div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
            {activeOrder?.messages.length === 0 ? (
              <div className="text-center text-xs text-[#64748B] py-10">
                {t('Aucun message pour cette commande', 'لا توجد رسائل لهذا الطلب', 'No messages for this order')}
              </div>
            ) : (
              activeOrder?.messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${ m.sender === 'team' ? 'ms-auto bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#0F172A] border border-[#E2EAF4]' }`}
                >
                  <div className="font-medium">{m.text}</div>
                  <div className={`text-[10px] mt-1 ${m.sender === 'team' ? 'text-white/80' : 'text-[#64748B]'}`}>
                    {m.author} · {m.time}
                  </div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendMessage} className="pt-2 border-t border-[#E2EAF4] flex gap-2">
            <input
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder={t('Écrire au client...', 'اكتب رسالة للعميل...', 'Write to client...')}
              className="mx-input flex-1 px-3 py-2 text-xs"
            />
            <button type="submit" aria-label={t('Envoyer', 'إرسال', 'Send')} className="mx-btn-primary w-9 h-9 flex items-center justify-center shrink-0">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 6. CLIENTS ---------------- */
export const ClientsPage: React.FC = () => {
  const { state, setState, currentUser, focusTarget, clearFocusTarget, showToast, t, language } = useApp();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [highlightedClientId, setHighlightedClientId] = useState<string | null>(null);
  const clientRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [form, setForm] = useState({ name: '', phone: '', city: 'Agadir', address: '', type: 'Garage' as const, creditLimit: 2000, notes: '' });

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'clients') return;
    const matched =
      (focusTarget.id && state.clients.find((c) => c.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.clients.find((c) => c.name.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setSearch('');
    setHighlightedClientId(matched.id);
    window.setTimeout(() => {
      clientRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.clients, clearFocusTarget]);

  const visibleClients = state.clients.filter((c) => {
    const allowed = currentUser?.role === 'commercial' ? c.commercialId === currentUser.id : true;
    const match = !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.city.toLowerCase().includes(search.toLowerCase());
    return allowed && match;
  });

  const addClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name) return;
    setState((prev) => ({
      ...prev,
      clients: [
        {
          id: `c-${Date.now()}`,
          ...form,
          debt: 0,
          purchasesCount: 0,
          totalSpent: 0,
          loyaltyPoints: 0,
          rating: 5,
          commercialId: currentUser?.id || 'u-owner',
          lastPurchase: todayDate(),
          history: [],
        },
        ...prev.clients,
      ],
    }));
    setAdding(false);
    setForm({ name: '', phone: '', city: 'Agadir', address: '', type: 'Garage', creditLimit: 2000, notes: '' });
    showToast(t('Client ajouté', 'تمت إضافة العميل', 'Client added'), 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Clients', 'العملاء', 'Clients')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {t(
              'Historique, points fidélité, notes et note client',
              'السجل، نقاط الولاء، الملاحظات وتقييم العميل',
              'Purchase history, loyalty points, notes and client rating'
            )}
          </p>
        </div>
        <button onClick={() => setAdding(!adding)} className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> {t('Nouveau client', 'عميل جديد', 'New Client')}
        </button>
      </div>

      {adding && (
        <form onSubmit={addClient} className="mx-card p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input required placeholder={t('Nom client / Garage', 'اسم العميل / الكراج', 'Client / Garage Name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mx-input px-3 py-2" />
          <input placeholder={t('Téléphone', 'الهاتف', 'Phone')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mx-input px-3 py-2" />
          <input placeholder={t('Ville', 'المدينة', 'City')} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="mx-input px-3 py-2" />
          <input placeholder={t('Adresse', 'العنوان', 'Address')} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mx-input px-3 py-2 sm:col-span-2" />
          <button type="submit" className="mx-btn-primary px-4 py-2 font-semibold">{t('Enregistrer', 'حفظ', 'Save')}</button>
        </form>
      )}

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('Rechercher par nom ou ville...', 'البحث بالاسم أو المدينة...', 'Search by name or city...')}
        className="mx-input w-full max-w-md px-4 py-2.5 text-sm"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleClients.map((c) => {
          const isHighlighted = highlightedClientId === c.id;
          return (
          <div
            key={c.id}
            ref={(el) => {
              clientRefs.current[c.id] = el;
            }}
            onClick={() => isHighlighted && setHighlightedClientId(null)}
            className={`mx-card p-4 sm:p-5 space-y-3 min-w-0 transition-all ${
              isHighlighted ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/45 dark:bg-[#FF7A00]/10 shadow-[0_8px_24px_-8px_rgba(255,122,0,0.4)]' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium text-[#1A3A7A] break-words">{translateTerm(c.type, language)} · {c.city}</div>
                <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start break-words">{c.name}</h3>
                <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-1 mt-0.5 break-words min-w-0">
                  <Phone className="w-3 h-3 shrink-0" /> <span>{c.phone}</span> <span>· {c.address}</span>
                </div>
              </div>
              <div className="flex items-center gap-0.5 text-[#1A3A7A] shrink-0" aria-label={t(`${c.rating} étoiles`, `${c.rating} نجوم`, `${c.rating} stars`)}>
                {Array.from({ length: c.rating }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-current" />)}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#F2F6FC] text-xs tabular-nums">
              <div className="min-w-0">
                <div className="text-[#64748B]">{t('Achats', 'المشتريات', 'Purchases')} ({c.purchasesCount})</div>
                <div className="font-bold text-[#000000] dark:text-white break-words">{formatMAD(c.totalSpent)}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[#64748B]">{t('Fidélité', 'الولاء', 'Loyalty')}</div>
                <div className="font-bold text-[#1A3A7A]">{c.loyaltyPoints} {t('pts', 'نقطة', 'pts')}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[#64748B]">{t('Dette / Plafond', 'الدين / السقف', 'Debt / Limit')}</div>
                <div className="font-bold text-[#1A3A7A] break-words">{formatMAD(c.debt)}</div>
              </div>
            </div>
            {c.notes && <div className="text-xs text-[#777777] bg-[#F8FAFD] rounded-xl px-3 py-2 break-words">{c.notes}</div>}
          </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 7. WORKERS (HR + Self-Sheet for Worker/Guard) ---------------- */
export const WorkersPage: React.FC = () => {
  const { state, setState, currentUser, isOwner, canSeeSalaries, requireOwner, focusTarget, clearFocusTarget, showToast, t, language } = useApp();
  const [advanceModal, setAdvanceModal] = useState<Worker | null>(null);
  const [confirmDiscardAdvance, setConfirmDiscardAdvance] = useState(false);
  const [advAmount, setAdvAmount] = useState(200);
  const defaultAdvReason = translateTerm('Avance salaire', language);
  const [advReason, setAdvReason] = useState(defaultAdvReason);
  const isAdvanceDirty = advAmount !== 200 || (advReason.trim() !== '' && advReason !== defaultAdvReason);
  const requestCloseAdvance = () => {
    if (isAdvanceDirty) {
      setConfirmDiscardAdvance(true);
    } else {
      setAdvanceModal(null);
    }
  };
  const [highlightedWorkerId, setHighlightedWorkerId] = useState<string | null>(null);
  const workerRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'workers') return;
    const matched =
      (focusTarget.id && state.workers.find((w) => w.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.workers.find((w) => w.name.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setHighlightedWorkerId(matched.id);
    window.setTimeout(() => {
      workerRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.workers, clearFocusTarget]);

  const isWorkerRole = currentUser?.role === 'worker';
  const workersToShow = isWorkerRole
    ? state.workers.filter((w) => w.id === currentUser.workerId)
    : state.workers;

  const calcNet = (w: Worker) => {
    const gross = w.salaryMode === 'Mensuel' ? w.baseRate : w.baseRate * w.daysWorked;
    return gross + w.deplacement + w.primes - w.advances;
  };

  const togglePresence = (id: string) => {
    if (!requireOwner()) return;
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) =>
        w.id === id ? { ...w, presentToday: !w.presentToday, daysWorked: w.presentToday ? Math.max(0, w.daysWorked - 1) : w.daysWorked + 1 } : w
      ),
    }));
  };

  const addAdvance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;
    if (!advanceModal || advAmount <= 0) return;
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) =>
        w.id === advanceModal.id
          ? {
              ...w,
              advances: w.advances + advAmount,
              advanceHistory: [{ date: todayDate(), amount: advAmount, reason: advReason }, ...w.advanceHistory],
            }
          : w
      ),
    }));
    showToast(
      t(
        `Avance de ${formatMAD(advAmount)} déduite automatiquement`,
        `تم خصم سلفة ${formatMAD(advAmount)} تلقائيًا`,
        `Advance of ${formatMAD(advAmount)} deducted automatically`
      ),
      'success'
    );
    setAdvanceModal(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {isWorkerRole ? t('Ma Fiche Employé', 'ملفي الوظيفي', 'My Employee Sheet') : t('Employés & Paie', 'الموظفون والرواتب', 'Employees & Payroll')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
          {isWorkerRole
            ? canSeeSalaries
              ? t('Jours travaillés, avances, reste à payer et congés', 'أيام العمل، السلف، الصافي المستحق والإجازات', 'Days worked, advances, net balance due and leave')
              : t('Informations personnelles, jours travaillés et congés', 'المعلومات الشخصية، أيام العمل والإجازات', 'Personal info, days worked and leave')
            : t('Ouvrier / Employé / Chauffeur / Gardien · Calcul salaire auto, avances, CNSS, CDD/CDI', 'عامل / موظف / سائق / حارس · حساب الراتب التلقائي، السلف، CNSS، CDD/CDI', 'Worker / Employee / Driver / Guard · Auto salary calc, advances, CNSS, CDD/CDI')}
        </p>
      </div>

      {!isOwner && (
        <div className="mx-card px-4 py-3 bg-[#FFF4E8] border border-[#FF7A00]/35 text-xs font-semibold text-[#0F2A4A] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
          <span>{t('Seul le Propriétaire peut modifier.', 'المالك فقط يمكنه التعديل.', 'Only the Owner can edit.')}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {workersToShow.map((w) => {
          const gross = w.salaryMode === 'Mensuel' ? w.baseRate : w.baseRate * w.daysWorked;
          const net = calcNet(w);
          const expiringSoon = w.contractType === 'CDD' && w.contractEnd;
          return (
            <div
              key={w.id}
              ref={(el) => {
                workerRefs.current[w.id] = el;
              }}
              onClick={() => highlightedWorkerId === w.id && setHighlightedWorkerId(null)}
              className={`mx-card p-5 space-y-4 transition-all ${
                highlightedWorkerId === w.id ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#1A3A7A]">
                    {translateTerm(w.type, language)} · {w.contractType}{w.contractEnd ? ` (${t('fin', 'نهاية', 'ends')} ${w.contractEnd})` : ''} · {w.cnss ? t('CNSS Oui', 'CNSS نعم', 'CNSS Yes') : t('Sans CNSS', 'بدون CNSS', 'No CNSS')}
                  </div>
                  <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{w.name}</h3>
                  <div className="text-xs text-[#64748B]">{w.phone}</div>
                </div>
                {isOwner && (
                  <button
                    onClick={() => togglePresence(w.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${ w.presentToday ? 'bg-[#F2F6FC] text-[#000000] border border-[#D6E2F0]' : 'bg-[#F2F6FC] text-[#1A3A7A] border border-[#C7D6EA]' }`}
                  >
                    {w.presentToday ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    {w.presentToday ? t('Présent', 'حاضر', 'Present') : t('Absent', 'غائب', 'Absent')}
                  </button>
                )}
              </div>

              <div className={`grid ${canSeeSalaries ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-xs tabular-nums bg-[#F8FAFD] dark:bg-[#1A1A1A] rounded-2xl p-3`}>
                <div>
                  <div className="text-[#64748B]">{t('Jours', 'الأيام', 'Days')}</div>
                  <div className="font-bold text-[#000000] dark:text-white">{w.daysWorked} {t('j', 'ي', 'd')}</div>
                </div>
                {canSeeSalaries && (
                  <div>
                    <div className="text-[#64748B]">{t('Brut', 'الإجمالي', 'Gross')} ({translateTerm(w.salaryMode, language)})</div>
                    <div className="font-bold text-[#000000] dark:text-white">{formatMAD(gross)}</div>
                  </div>
                )}
                <div>
                  <div className="text-[#64748B]">{t('Congé restant', 'رصيد الإجازة', 'Leave Left')}</div>
                  <div className="font-bold text-[#1A3A7A]">{w.leaveDaysLeft} {t('j', 'ي', 'd')}</div>
                </div>
                {canSeeSalaries && (
                  <>
                    <div>
                      <div className="text-[#64748B]">{t('Déplacement', 'بدل التنقل', 'Travel')}</div>
                      <div className="font-semibold">+{formatMAD(w.deplacement)}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">{t('Primes', 'المكافآت', 'Bonuses')}</div>
                      <div className="font-semibold">+{formatMAD(w.primes)}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">{t('Avances', 'السلف', 'Advances')}</div>
                      <div className="font-semibold text-[#FF7A00]">−{formatMAD(w.advances)}</div>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                {canSeeSalaries ? (
                  <div>
                    <div className="text-[11px] text-[#64748B]">{t('Reste à payer net', 'الصافي المستحق للدفع', 'Net Balance Due')}</div>
                    <div className="text-xl font-bold tabular-nums text-[#000000] dark:text-white">{formatMAD(net)}</div>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-[#64748B] inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> {t('Salaire masqué', 'الراتب مخفي', 'Salary hidden')}
                  </div>
                )}
                <div className="flex gap-2">
                  {isWorkerRole && (
                    <button
                      onClick={() => {
                        setState((prev) => ({
                          ...prev,
                          workers: prev.workers.map((x) => (x.id === w.id ? { ...x, leaveRequest: t(`Demande envoyée le ${todayDate()}`, `تم إرسال الطلب يوم ${todayDate()}`, `Request sent on ${todayDate()}`) } : x)),
                        }));
                        showToast(t('Demande de congé envoyée au Propriétaire', 'تم إرسال طلب الإجازة للمالك', 'Leave request sent to the Owner'), 'success');
                      }}
                      className="mx-btn-primary px-4 py-1.5 text-xs font-semibold"
                    >
                      {t('Demander congé', 'طلب إجازة', 'Request Leave')}
                    </button>
                  )}
                  {isOwner && (
                    <>
                      <button onClick={() => { setAdvReason(translateTerm('Avance salaire', language)); setAdvanceModal(w); }} className="mx-btn-outline px-3 py-1.5 text-xs font-semibold">
                        + {t('Avance', 'سلفة', 'Advance')}
                      </button>
                      <button
                        onClick={() =>
                          showToast(
                            t(
                              `Contrat ${w.contractType} PDF prêt pour ${w.name}`,
                              `عقد ${w.contractType} بصيغة PDF جاهز لـ ${w.name}`,
                              `${w.contractType} contract PDF ready for ${w.name}`
                            ),
                            'info'
                          )
                        }
                        className="mx-btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" /> {t('Contrat', 'العقد', 'Contract')}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(expiringSoon || w.leaveRequest) && (
                <div className="text-[11px] text-[#1A3A7A] bg-[#FFF4E8] border border-[#D6E2F0] rounded-xl px-3 py-2">
                  {expiringSoon && <div>{t('Alerte fin CDD', 'تنبيه انتهاء عقد CDD', 'CDD end alert')} : {w.contractEnd}</div>}
                  {w.leaveRequest && <div>{t('Congé', 'الإجازة', 'Leave')} : {w.leaveRequest}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {advanceModal && (
        <ModalPortal
          onClose={requestCloseAdvance}
          ariaLabel={`${t('Nouvelle avance', 'سلفة جديدة', 'New Advance')} · ${advanceModal.name}`}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={addAdvance}
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-sm p-5 sm:p-6 space-y-3.5 text-xs shadow-2xl max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.4] text-start min-w-0 flex-1 break-words">
                {t('Nouvelle avance', 'سلفة جديدة', 'New Advance')} · {advanceModal.name}
              </h3>
              <ModalCloseButton
                onClick={requestCloseAdvance}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <input type="number" min={1} value={advAmount} onChange={(e) => setAdvAmount(Number(e.target.value))} className="mx-input w-full px-3 py-2 tabular-nums" />
            <input value={advReason} onChange={(e) => setAdvReason(e.target.value)} className="mx-input w-full px-3 py-2" placeholder={t('Motif', 'السبب', 'Reason')} />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={requestCloseAdvance} className="mx-btn-outline px-4 py-2 font-semibold cursor-pointer">{t('Annuler', 'إلغاء', 'Cancel')}</button>
              <button type="submit" className="mx-btn-primary px-4 py-2 font-semibold cursor-pointer">{t('Déduire du salaire', 'خصم من الراتب', 'Deduct from Salary')}</button>
            </div>
          </form>
        </ModalPortal>
      )}
      <DiscardConfirmDialog
        open={confirmDiscardAdvance}
        onCancel={() => setConfirmDiscardAdvance(false)}
        onConfirm={() => {
          setConfirmDiscardAdvance(false);
          setAdvAmount(200);
          setAdvReason(defaultAdvReason);
          setAdvanceModal(null);
        }}
      />
    </div>
  );
};

/* ---------------- 8. SUPPLIERS ---------------- */
export const SuppliersPage: React.FC = () => {
  const { state, setState, currentUser, focusTarget, clearFocusTarget, showToast, t } = useApp();
  const [highlightedSupplierId, setHighlightedSupplierId] = useState<string | null>(null);
  const supplierRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'suppliers') return;
    const matched =
      (focusTarget.id && state.suppliers.find((s) => s.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.suppliers.find((s) => s.name.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setHighlightedSupplierId(matched.id);
    window.setTimeout(() => {
      supplierRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.suppliers, clearFocusTarget]);

  const orderDirect = (supName: string, prodName: string, price: number, moq: number) => {
    setState((prev) => ({
      ...prev,
      documents: [
        {
          id: `doc-${Date.now()}`,
          number: `BC-F-${Date.now().toString().slice(-4)}`,
          type: 'Bon Commande',
          date: todayDate(),
          partyName: supName,
          partyType: 'Fournisseur',
          city: 'Maroc',
          address: 'Livraison Dépôt Sidi Ghanem',
          phone: state.settings.phone,
          items: [{ productId: 'sup', name: prodName, qty: moq, unitPrice: price }],
          subtotal: price * moq,
          deliveryFee: 0,
          tvaRate: 0,
          tvaAmount: 0,
          total: price * moq,
          payment: 'Virement',
          createdBy: currentUser?.name || 'Owner',
        },
        ...prev.documents,
      ],
    }));
    showToast(
      t(
        `Bon de commande envoyé à ${supName} (${moq}× ${prodName})`,
        `تم إرسال طلب الشراء إلى ${supName} (${moq}× ${prodName})`,
        `Purchase order sent to ${supName} (${moq}× ${prodName})`
      ),
      'success'
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Fournisseurs', 'المورّدون', 'Suppliers')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t('Comparaison des prix et commande directe', 'مقارنة الأسعار والطلب المباشر', 'Price comparison and direct ordering')}
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {state.suppliers.map((s) => (
          <div
            key={s.id}
            ref={(el) => {
              supplierRefs.current[s.id] = el;
            }}
            onClick={() => highlightedSupplierId === s.id && setHighlightedSupplierId(null)}
            className={`mx-card p-5 space-y-3 transition-all ${
              highlightedSupplierId === s.id ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10' : ''
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#1A3A7A] inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {s.city}</div>
                <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{s.name}</h3>
                <div className="text-xs text-[#64748B]">{s.phone}</div>
              </div>
              <div className="text-end text-xs">
                <div className="text-[#64748B]">{t('À payer', 'المستحق دفعه', 'Amount Due')}</div>
                <div className="font-bold tabular-nums text-[#1A3A7A]">{formatMAD(s.amountWeOwe)}</div>
              </div>
            </div>
            <div className="space-y-2 border-t border-[#F2F6FC] pt-3">
              {s.products.map((p, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs bg-[#F8FAFD] rounded-xl px-3 py-2">
                  <div>
                    <div className="font-semibold text-[#000000]">{p.name}</div>
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      MOQ: {p.moq} · {formatMAD(p.unitPrice)}/{t('u.', 'وحدة', 'unit')}
                    </div>
                  </div>
                  <button onClick={() => orderDirect(s.name, p.name, p.unitPrice, p.moq)} className="mx-btn-primary px-3 py-1 text-[11px] font-semibold">
                    {t('Commander', 'طلب', 'Order')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 9. DISTRIBUTORS ---------------- */
export const DistributorsPage: React.FC = () => {
  const { state, t } = useApp();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Distributeurs', 'الموزّعون', 'Distributors')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Tarifs spéciaux, quantités et ventes mensuelles par distributeur',
            'الأسعار الخاصة، الكميات والمبيعات الشهرية لكل موزّع',
            'Special pricing, volumes and monthly sales per distributor'
          )}
        </p>
      </div>
      <div className="mx-card p-4 sm:p-5 min-w-0">
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.distributors.map((d) => (
            <div key={d.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2 font-bold text-[#0F2A4A] dark:text-white">
                  <Truck className="w-4 h-4 text-[#1A3A7A] shrink-0" />
                  <span className="break-words">{d.name}</span>
                </div>
                <span className="font-bold text-[#1A3A7A] tabular-nums shrink-0">−{d.specialDiscountPct}%</span>
              </div>
              <div className="text-[#64748B]">{d.city} · {t('Fin contrat', 'نهاية العقد', 'Contract End')}: <span className="tabular-nums">{d.contractEnd}</span></div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10 tabular-nums">
                <div>
                  <div className="text-[#64748B]">{t('Volume / mois', 'الحجم / شهر', 'Volume / mo')}</div>
                  <div className="font-semibold text-[#0F2A4A] dark:text-white">{d.qtyMonthly} {t('u.', 'وحدة', 'u.')}</div>
                </div>
                <div className="text-end">
                  <div className="text-[#64748B]">{t('CA mensuel', 'المبيعات الشهرية', 'Monthly Revenue')}</div>
                  <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{formatMAD(d.salesMonthly)}</div>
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
                <th className="py-2 pe-3 text-start">{t('Distributeur', 'الموزّع', 'Distributor')}</th>
                <th className="py-2 px-2 text-start">{t('Ville', 'المدينة', 'City')}</th>
                <th className="py-2 px-2 text-start">{t('Remise spéciale', 'الخصم الخاص', 'Special Discount')}</th>
                <th className="py-2 px-2 text-end">{t('Volume / mois', 'الحجم / شهر', 'Volume / mo')}</th>
                <th className="py-2 px-2 text-end">{t('CA mensuel', 'المبيعات الشهرية', 'Monthly Revenue')}</th>
                <th className="py-2 ps-2 text-end">{t('Fin contrat', 'نهاية العقد', 'Contract End')}</th>
              </tr>
            </thead>
            <tbody>
              {state.distributors.map((d) => (
                <tr key={d.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-3 pe-3 font-semibold text-[#000000] dark:text-white inline-flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#1A3A7A]" /> {d.name}
                  </td>
                  <td className="py-3 px-2">{d.city}</td>
                  <td className="py-3 px-2 font-bold text-[#1A3A7A] tabular-nums">−{d.specialDiscountPct}%</td>
                  <td className="py-3 px-2 text-end tabular-nums">{d.qtyMonthly} {t('u.', 'وحدة', 'u.')}</td>
                  <td className="py-3 px-2 text-end tabular-nums font-bold text-[#000000]">{formatMAD(d.salesMonthly)}</td>
                  <td className="py-3 ps-2 text-end tabular-nums text-[#64748B]">{d.contractEnd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
