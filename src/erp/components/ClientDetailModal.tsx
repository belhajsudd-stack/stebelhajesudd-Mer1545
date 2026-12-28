import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Building2,
  CreditCard,
  Edit3,
  FileText,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingCart,
  Star,
  Trash2,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import {
  BusinessDocument,
  Client,
  ClientPaymentPreference,
  Order,
  ReturnRecord,
  Sale,
} from '../types';
import { formatMAD, todayDate } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  UnifiedHistoryKind,
  buildClientUnifiedHistory,
  getClientInitials,
  getClientPreferredProducts,
  getDebtStatus,
  getLoyaltyTier,
  getTelHref,
  getWhatsAppHref,
} from '../utils/clientUtils';

const HISTORY_TABS: Array<{ key: 'ALL' | UnifiedHistoryKind; label: string }> = [
  { key: 'ALL', label: 'Tout' },
  { key: 'vente', label: 'Ventes' },
  { key: 'commande', label: 'Commandes' },
  { key: 'paiement', label: 'Paiements' },
  { key: 'facture', label: 'Factures' },
  { key: 'retour', label: 'Retours' },
];

const KIND_BADGE: Record<UnifiedHistoryKind, { label: string; className: string }> = {
  vente: {
    label: 'Vente',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
  },
  commande: {
    label: 'Commande',
    className: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  paiement: {
    label: 'Paiement',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  },
  facture: {
    label: 'Facture',
    className: 'bg-[#0F2A4A]/10 text-[#0F2A4A] border-[#0F2A4A]/20 dark:bg-white/15 dark:text-white dark:border-white/25',
  },
  retour: {
    label: 'Retour',
    className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
  },
};

interface ClientDetailModalProps {
  client: Client;
  sales: Sale[];
  orders: Order[];
  documents: BusinessDocument[];
  returns: ReturnRecord[];
  onClose: () => void;
  onEdit: (client: Client) => void;
  canDelete?: boolean;
  onDelete: (client: Client) => void;
  onNewSale: (client: Client) => void;
  onRecordPayment: (
    client: Client,
    amount: number,
    method: ClientPaymentPreference,
    note: string
  ) => void;
}

export const ClientDetailModal: React.FC<ClientDetailModalProps> = ({
  client,
  sales,
  orders,
  documents,
  returns,
  onClose,
  onEdit,
  canDelete = true,
  onDelete,
  onNewSale,
  onRecordPayment,
}) => {
  const [historyTab, setHistoryTab] = useState<'ALL' | UnifiedHistoryKind>('ALL');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);

  // Payment / Règlement Dette sub-modal
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<ClientPaymentPreference>('Espèces');
  const [payNote, setPayNote] = useState<string>('');
  const [payError, setPayError] = useState<string>('');
  const [confirmPaymentOpen, setConfirmPaymentOpen] = useState(false);

  const debtStatus = useMemo(
    () => getDebtStatus(client.debt, client.creditLimit),
    [client.debt, client.creditLimit]
  );

  const loyalty = useMemo(
    () => getLoyaltyTier(client.loyaltyPoints),
    [client.loyaltyPoints]
  );

  const preferredProducts = useMemo(
    () => getClientPreferredProducts(client, sales, orders, documents),
    [client, sales, orders, documents]
  );

  const unifiedHistory = useMemo(
    () => buildClientUnifiedHistory(client, sales, orders, documents, returns),
    [client, sales, orders, documents, returns]
  );

  const filteredHistory = useMemo(() => {
    if (historyTab === 'ALL') return unifiedHistory;
    return unifiedHistory.filter((item) => item.kind === historyTab);
  }, [unifiedHistory, historyTab]);

  const visibleHistory = showAllHistory ? filteredHistory : filteredHistory.slice(0, 6);

  const waHref = getWhatsAppHref(
    client.whatsapp || client.phone,
    `Bonjour ${client.name}, `
  );
  const telHref = getTelHref(client.phone);

  const openPaymentModal = () => {
    setPayAmount(client.debt > 0 ? String(client.debt) : '');
    setPayMethod(client.preferredPayment === 'Crédit' ? 'Espèces' : client.preferredPayment || 'Espèces');
    setPayNote('');
    setPayError('');
    setPaymentOpen(true);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError('Veuillez saisir un montant supérieur à 0 DH.');
      return;
    }
    setPayError('');
    setConfirmPaymentOpen(true);
  };

  const scrollToFullHistory = () => {
    setShowAllHistory(true);
    setHistoryTab('ALL');
    window.setTimeout(() => {
      historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <>
      <ModalPortal
        onClose={onClose}
        ariaLabel={`Fiche client : ${client.name}`}
        zIndexClass="z-[95]"
        overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-4xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-[16px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-xl overflow-hidden shrink-0 border-2 border-[#FF7A00]/30 shadow-sm">
                {client.photo ? (
                  <img
                    src={client.photo}
                    alt={client.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{getClientInitials(client.name)}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 dark:bg-white/15 text-[#0F2A4A] dark:text-white text-[11px] font-bold">
                    {client.type}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${loyalty.badgeClass}`}>
                    {loyalty.label}
                  </span>
                  <div className="flex items-center gap-0.5" aria-label={`${client.rating} étoiles`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < (client.rating || 0)
                            ? 'text-[#FF7A00] fill-[#FF7A00]'
                            : 'text-slate-300 dark:text-slate-500'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0F2A4A] dark:text-white leading-tight mt-1 break-words">
                  {client.name}
                </h2>
                <div className="text-xs text-[#64748B] dark:text-slate-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  {client.contactName && (
                    <span className="inline-flex items-center gap-1 font-medium">
                      <UserIcon className="w-3 h-3" /> {client.contactName} ·
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {[client.city, client.district].filter(Boolean).join(' · ') || '—'}
                  </span>
                </div>
              </div>
            </div>
            <ModalCloseButton onClick={onClose} label="Fermer" />
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Quick Action Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {telHref ? (
                <a
                  href={telHref}
                  className="px-3 py-2.5 rounded-[12px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" /> Appeler
                </a>
              ) : (
                <span className="px-3 py-2.5 rounded-[12px] bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> Appeler
                </span>
              )}

              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2.5 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              ) : (
                <span className="px-3 py-2.5 rounded-[12px] bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </span>
              )}

              <button
                type="button"
                onClick={() => onEdit(client)}
                className="px-3 py-2.5 rounded-[12px] border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#0F2349] hover:bg-[#F2F4F7] text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#FF7A00]" /> Modifier
              </button>

              <button
                type="button"
                onClick={() => onNewSale(client)}
                className="px-3 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> Nouvelle Vente
              </button>

              <button
                type="button"
                onClick={openPaymentModal}
                className="px-3 py-2.5 rounded-[12px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer col-span-2 sm:col-span-1 lg:col-span-2"
              >
                <Wallet className="w-3.5 h-3.5" /> Nouveau Paiement / Règlement Dette
              </button>

              <button
                type="button"
                onClick={scrollToFullHistory}
                className="px-3 py-2.5 rounded-[12px] bg-[#F2F4F7] hover:bg-[#E2E8F0] dark:bg-white/10 dark:hover:bg-white/15 text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5" /> Historique complet
              </button>

              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(client)}
                  className="px-3 py-2.5 rounded-[12px] bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 dark:bg-red-500/15 dark:border-red-400/30 dark:text-red-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                </button>
              )}
            </div>

            {/* Debt / Plafond Progress Card */}
            <div className={`rounded-[16px] border p-4 sm:p-5 space-y-3 ${debtStatus.bgClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className={`w-4 h-4 ${debtStatus.textClass}`} />
                  <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
                    Dette / Plafond Crédit
                  </h3>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${debtStatus.badgeClass}`}>
                  {debtStatus.label} · {debtStatus.rawPct}%
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm tabular-nums">
                <div>
                  <span className="text-xs text-[#64748B] dark:text-slate-300">Solde / Dette actuelle : </span>
                  <strong className={`text-lg sm:text-xl font-bold ${debtStatus.textClass}`}>
                    {formatMAD(client.debt)}
                  </strong>
                  <span className="text-xs text-[#64748B] dark:text-slate-300">
                    {' '} / Plafond {formatMAD(client.creditLimit)}
                  </span>
                </div>
                <div className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Disponible :{' '}
                  {formatMAD(Math.max(0, (client.creditLimit || 0) - (client.debt || 0)))}
                </div>
              </div>

              <div className="w-full h-3 rounded-full bg-white/80 dark:bg-black/25 overflow-hidden border border-black/5">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${debtStatus.barClass}`}
                  style={{ width: `${debtStatus.pct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569] dark:text-slate-300">
                <span>
                  Mode préféré : <strong>{client.preferredPayment || 'Espèces'}</strong>
                </span>
                <span>
                  Délai paiement : <strong>{client.paymentDelayDays ?? 30} j</strong>
                </span>
                <span>
                  Remise : <strong>{client.discountPct ?? 0}%</strong>
                </span>
                {client.debt > 0 && client.debtSince && (
                  <span className="text-red-600 dark:text-red-300 font-semibold">
                    Depuis le : {client.debtSince}
                  </span>
                )}
              </div>
            </div>

            {/* KPIs: Achats + Fidélité */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Achats */}
              <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A] dark:text-white">
                  <ShoppingCart className="w-4 h-4 text-[#FF7A00]" /> Achats
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-2.5 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[#64748B] dark:text-slate-300 text-[10px]">Total Achats</div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white text-sm mt-0.5 break-words">
                      {formatMAD(client.totalSpent)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-2.5 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[#64748B] dark:text-slate-300 text-[10px]">Nb Achats</div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white text-sm mt-0.5">
                      {client.purchasesCount}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#163063] rounded-[12px] p-2.5 border border-[#E8ECF1] dark:border-white/10">
                    <div className="text-[#64748B] dark:text-slate-300 text-[10px]">Dernier Achat</div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white text-xs mt-1 break-words">
                      {client.lastPurchase || '—'}
                    </div>
                  </div>
                </div>
                <div className="pt-1">
                  <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300 mb-1.5">
                    Produits préférés
                  </div>
                  {preferredProducts.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {preferredProducts.map((p) => (
                        <span
                          key={p.label}
                          className="px-2.5 py-1 rounded-[8px] bg-[#0F2A4A]/[0.08] dark:bg-white/10 text-[#0F2A4A] dark:text-white text-[11px] font-bold"
                        >
                          {p.label}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-[#94A3B8]">Pas encore de données produit</span>
                  )}
                </div>
              </div>

              {/* Fidélité + Coordonnées */}
              <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A] dark:text-white">
                    <Award className="w-4 h-4 text-[#FF7A00]" /> Fidélité
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${loyalty.badgeClass}`}>
                    Niveau {loyalty.label}
                  </span>
                </div>
                <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10 space-y-2">
                  <div className="flex items-baseline justify-between tabular-nums">
                    <span className="text-2xl font-bold text-[#FF7A00]">
                      {client.loyaltyPoints} pts
                    </span>
                    <span className="text-[11px] text-[#64748B] dark:text-slate-300">
                      {loyalty.nextThreshold
                        ? `${loyalty.nextThreshold - client.loyaltyPoints} pts avant niveau suivant`
                        : 'Niveau maximum atteint'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E8ECF1] dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${loyalty.barClass}`}
                      style={{
                        width: `${
                          loyalty.nextThreshold
                            ? Math.min(100, Math.round((client.loyaltyPoints / loyalty.nextThreshold) * 100))
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* Coordonnées résumées */}
                <div className="space-y-1.5 text-xs pt-1">
                  <div className="flex items-center gap-2 text-[#0F2A4A] dark:text-slate-200 break-all">
                    <Phone className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span className="font-semibold">{client.phone || '—'}</span>
                    {client.phone2 && <span className="text-[#64748B]">/ {client.phone2}</span>}
                  </div>
                  <div className="flex items-center gap-2 text-[#0F2A4A] dark:text-slate-200 break-all">
                    <Mail className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span>{client.email || '—'}</span>
                  </div>
                  <div className="flex items-start gap-2 text-[#0F2A4A] dark:text-slate-200">
                    <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                    <span>
                      {[client.address, client.district, client.city].filter(Boolean).join(', ') || '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Informations Professionnelles (ICE, RC, Patente, IF, CNSS) */}
            <div className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A] dark:text-white">
                <Building2 className="w-4 h-4 text-[#0F2A4A] dark:text-[#FF7A00]" />
                Informations Professionnelles
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs tabular-nums">
                {[
                  { label: 'ICE', value: client.ice },
                  { label: 'RC', value: client.rc },
                  { label: 'Patente', value: client.patente },
                  { label: 'IF', value: client.ifNumber },
                  { label: 'N° CNSS', value: client.cnssNumber },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="bg-white dark:bg-[#163063] rounded-[10px] px-3 py-2 border border-[#E8ECF1] dark:border-white/10 min-w-0"
                  >
                    <div className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
                      {item.label}
                    </div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white mt-0.5 truncate" title={item.value || ''}>
                      {item.value || '—'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Notes internes */}
            <div className="rounded-[16px] border border-amber-200 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                <FileText className="w-3.5 h-3.5" /> Notes internes
              </div>
              <p className="text-sm text-[#0F2A4A] dark:text-slate-100 whitespace-pre-wrap break-words">
                {client.notes || 'Aucune note interne pour ce client.'}
              </p>
            </div>

            {/* Historique complet */}
            <div
              ref={historyRef}
              className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-white dark:bg-[#0F2349]/50 p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#FF7A00]" />
                  <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">
                    Historique ({filteredHistory.length})
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {HISTORY_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setHistoryTab(tab.key)}
                      className={`px-2.5 py-1 rounded-[8px] text-[11px] font-bold transition-colors cursor-pointer ${
                        historyTab === tab.key
                          ? 'bg-[#0F2A4A] text-white'
                          : 'bg-[#F2F4F7] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleHistory.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#64748B] dark:text-slate-300">
                  Aucun élément trouvé dans cette catégorie.
                </div>
              ) : (
                <div className="divide-y divide-[#EEF1F5] dark:divide-white/10">
                  {visibleHistory.map((item) => {
                    const badge = KIND_BADGE[item.kind];
                    return (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-300 tabular-nums">
                              {item.date || '—'}
                            </span>
                            {item.reference && (
                              <span className="text-[10px] font-bold text-[#0F2A4A]/70 dark:text-slate-300">
                                #{item.reference}
                              </span>
                            )}
                          </div>
                          <div className="text-[#0F2A4A] dark:text-white font-medium break-words">
                            {item.summary}
                          </div>
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 tabular-nums">
                          <span
                            className={`text-sm font-bold ${
                              item.kind === 'paiement'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : item.kind === 'retour'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-[#0F2A4A] dark:text-white'
                            }`}
                          >
                            {item.kind === 'paiement'
                              ? `-${formatMAD(Math.abs(item.amount))}`
                              : formatMAD(item.amount)}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#F2F4F7] dark:bg-white/10 text-[10px] font-semibold text-[#475569] dark:text-slate-200">
                            {item.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredHistory.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllHistory((v) => !v)}
                  className="w-full py-2 rounded-[10px] bg-[#F2F4F7] hover:bg-[#E2E8F0] dark:bg-white/10 text-[#0F2A4A] dark:text-white text-xs font-bold cursor-pointer"
                >
                  {showAllHistory
                    ? 'Réduire l’historique'
                    : `Afficher tout (${filteredHistory.length} éléments)`}
                </button>
              )}
            </div>
          </div>
        </div>
      </ModalPortal>

      {/* Sub-modal: Nouveau Paiement / Règlement Dette */}
      {paymentOpen && (
        <ModalPortal
          onClose={() => setPaymentOpen(false)}
          ariaLabel={`Règlement dette — ${client.name}`}
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={handlePaymentSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-md max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[10px] bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white truncate">
                    Règlement Dette
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-300 truncate">
                    {client.name} · Dette actuelle : {formatMAD(client.debt)}
                  </p>
                </div>
              </div>
              <ModalCloseButton onClick={() => setPaymentOpen(false)} label="Fermer" />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Montant encaissé (DH) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={payAmount}
                  onChange={(e) => {
                    setPayAmount(e.target.value);
                    if (payError) setPayError('');
                  }}
                  placeholder="Ex: 1500"
                  className={`mx-input w-full px-3.5 py-2.5 text-base font-bold tabular-nums rounded-[12px] ${
                    payError ? '!border-red-500 ring-2 ring-red-100' : ''
                  }`}
                />
                {payError && <p className="text-xs font-semibold text-red-600">{payError}</p>}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Mode de paiement
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as ClientPaymentPreference)}
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                >
                  <option value="Espèces">Espèces</option>
                  <option value="Chèque">Chèque</option>
                  <option value="Virement">Virement</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Référence / Note
                </label>
                <input
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Ex: Chèque N°..., virement reçu le..."
                  className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                />
              </div>

              {Number(payAmount) > 0 && (
                <div className="rounded-[12px] bg-[#F2F4F7] dark:bg-[#0F2349] p-3 text-xs flex items-center justify-between tabular-nums">
                  <span className="text-[#64748B] dark:text-slate-300">Nouvelle dette estimée</span>
                  <strong className="text-[#0F2A4A] dark:text-white">
                    {formatMAD(Math.max(0, (client.debt || 0) - Number(payAmount)))}
                  </strong>
                </div>
              )}
            </div>

            <div className="sticky bottom-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-t border-[#EEF1F5] dark:border-white/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentOpen(false)}
                className="px-4 py-2.5 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-[12px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Continuer
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Mandatory Confirmation for Debt Payment */}
      {confirmPaymentOpen && (
        <ModalPortal
          onClose={() => setConfirmPaymentOpen(false)}
          role="alertdialog"
          ariaLabel="Confirmer le règlement"
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                  Enregistrer ce règlement de {formatMAD(Number(payAmount))} pour {client.name} ?
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">
                  Mode : {payMethod} · Date : {todayDate()}
                </p>
              </div>
              <ModalCloseButton onClick={() => setConfirmPaymentOpen(false)} label="Non" />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPaymentOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  const amt = Number(payAmount);
                  setConfirmPaymentOpen(false);
                  setPaymentOpen(false);
                  onRecordPayment(client, amt, payMethod, payNote.trim());
                }}
                className="px-5 py-2 rounded-[10px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
