import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  FileText,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  ShoppingCart,
  Star,
  StickyNote,
  Target,
  Trash2,
  Truck,
} from 'lucide-react';
import { BusinessDocument, PartnerPaymentMethod } from '../types';
import { formatMAD } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { getTelHref, getWhatsAppHref } from '../utils/clientUtils';
import {
  buildPartnerOrdersList,
  getContractEndAlert,
  getPartnerInitials,
  getPartnerReliabilityLabel,
  UnifiedPartnerRecord,
} from '../utils/partnerUtils';

interface PartnerDetailModalProps {
  partner: UnifiedPartnerRecord;
  documents: BusinessDocument[];
  onClose: () => void;
  onEdit: (partner: UnifiedPartnerRecord) => void;
  onOrder: (partner: UnifiedPartnerRecord, productName?: string) => void;
  onDelete: (partner: UnifiedPartnerRecord) => void;
  onRecordPayment: (
    partner: UnifiedPartnerRecord,
    payload: { amount: number; method: PartnerPaymentMethod; note: string }
  ) => void;
  onMarkOrderDelivered?: (orderId: string, orderNumber?: string) => void;
}

export const PartnerDetailModal: React.FC<PartnerDetailModalProps> = ({
  partner,
  documents,
  onClose,
  onEdit,
  onOrder,
  onDelete,
  onRecordPayment,
  onMarkOrderDelivered,
}) => {
  const historyRef = useRef<HTMLDivElement | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmount, setPayAmount] = useState<string>(
    partner.amountWeOwe > 0 ? String(partner.amountWeOwe) : ''
  );
  const [payMethod, setPayMethod] = useState<PartnerPaymentMethod>('Virement');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [showPayConfirm, setShowPayConfirm] = useState(false);

  const orders = useMemo(
    () => buildPartnerOrdersList(partner, documents),
    [partner, documents]
  );
  const pendingOrders = orders.filter((o) => o.status !== 'Livré');
  const contractAlert =
    partner.kind === 'distributor' ? getContractEndAlert(partner.contractEnd) : null;
  const reliabilityLabel = getPartnerReliabilityLabel(partner.rating, partner.reliabilityPct);

  const targetPct =
    partner.monthlyTarget && partner.monthlyTarget > 0
      ? Math.min(100, Math.round((partner.salesMonthly / partner.monthlyTarget) * 100))
      : null;

  const waHref = getWhatsAppHref(partner.whatsapp || partner.phone);
  const telHref = getTelHref(partner.phone);

  const scrollToHistory = () => {
    historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenPayment = () => {
    setPayAmount(partner.amountWeOwe > 0 ? String(partner.amountWeOwe) : '');
    setPayMethod('Virement');
    setPayNote('');
    setPayError(null);
    setShowPaymentModal(true);
  };

  const handleReviewPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(payAmount) || 0;
    if (numeric <= 0) {
      setPayError('Entrez un montant supérieur à 0 DH.');
      return;
    }
    setPayError(null);
    setShowPayConfirm(true);
  };

  const handleConfirmPayment = () => {
    const numeric = Number(payAmount) || 0;
    setShowPayConfirm(false);
    setShowPaymentModal(false);
    onRecordPayment(partner, {
      amount: numeric,
      method: payMethod,
      note: payNote.trim(),
    });
  };

  return (
    <>
      <ModalPortal
        onClose={onClose}
        ariaLabel={`Fiche ${partner.name}`}
        zIndexClass="z-[105]"
        overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-4xl max-h-[calc(100dvh-20px)] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-[14px] bg-[#0F2A4A] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                {getPartnerInitials(partner.name)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-xl font-bold text-[#0F2A4A] dark:text-white truncate">
                    {partner.name}
                  </h2>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0F2A4A]/10 text-[#0F2A4A] dark:bg-white/15 dark:text-white inline-flex items-center gap-1">
                    {partner.kind === 'supplier' ? (
                      <>
                        <Building2 className="w-3 h-3" /> Fournisseur
                      </>
                    ) : (
                      <>
                        <Truck className="w-3 h-3" /> Distributeur
                      </>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#64748B] dark:text-slate-300 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {partner.city}
                  </span>
                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3 h-3 ${
                          s <= Math.round(partner.rating)
                            ? 'fill-[#FF7A00] text-[#FF7A00]'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    ))}
                  </span>
                  {partner.paymentTerms && (
                    <span className="font-semibold text-[#1A3A7A] dark:text-sky-300">
                      {partner.paymentTerms}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ModalCloseButton onClick={onClose} label="Fermer" />
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Action Buttons Bar */}
            <div className="flex flex-wrap gap-2">
              <a
                href={telHref}
                className="px-3.5 py-2 rounded-[12px] bg-[#0F2A4A] hover:bg-[#1a3f6e] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" /> Appeler
              </a>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a>
              <button
                type="button"
                onClick={() => onEdit(partner)}
                className="px-3.5 py-2 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#0F2A4A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Modifier
              </button>
              <button
                type="button"
                onClick={() => onOrder(partner)}
                className="px-3.5 py-2 rounded-[12px] bg-[#FF7A00] hover:bg-[#e56d00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> Commander
              </button>
              <button
                type="button"
                onClick={handleOpenPayment}
                className="px-3.5 py-2 rounded-[12px] bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Banknote className="w-3.5 h-3.5" /> Règlement
              </button>
              <button
                type="button"
                onClick={scrollToHistory}
                className="px-3.5 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-[#0F2A4A] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" /> Historique
              </button>
              <button
                type="button"
                onClick={() => onDelete(partner)}
                className="px-3.5 py-2 rounded-[12px] bg-red-50 hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/25 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-400/30 text-xs font-bold inline-flex items-center gap-1.5 ms-auto cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Supprimer
              </button>
            </div>

            {/* Key KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-[14px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] p-3.5">
                <div className="text-[11px] text-[#64748B] dark:text-slate-300">À payer</div>
                <div
                  className={`text-lg font-extrabold tabular-nums mt-0.5 ${
                    partner.amountWeOwe > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatMAD(partner.amountWeOwe)}
                </div>
                {partner.dueDate && (
                  <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                    Échéance : {partner.dueDate}
                  </div>
                )}
              </div>

              <div className="rounded-[14px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] p-3.5">
                <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                  Commandes en attente
                </div>
                <div className="text-lg font-extrabold tabular-nums text-[#0F2A4A] dark:text-white mt-0.5">
                  {pendingOrders.length}
                </div>
                <div className="text-[10px] text-[#64748B] mt-0.5">
                  Total historique : {orders.length}
                </div>
              </div>

              {partner.kind === 'distributor' ? (
                <>
                  <div className="rounded-[14px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] p-3.5">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                      CA mensuel / Volume
                    </div>
                    <div className="text-lg font-extrabold tabular-nums text-[#0F2A4A] dark:text-white mt-0.5">
                      {formatMAD(partner.salesMonthly)}
                    </div>
                    <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                      {partner.qtyMonthly} unités / mois
                    </div>
                  </div>
                  <div className="rounded-[14px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] p-3.5">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                      Remise spéciale
                    </div>
                    <div className="text-lg font-extrabold tabular-nums text-[#FF7A00] mt-0.5">
                      −{partner.specialDiscountPct}%
                    </div>
                    <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                      Fin contrat : {partner.contractEnd || '—'}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-[14px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] p-3.5">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                      Délai livraison moyen
                    </div>
                    <div className="text-lg font-extrabold tabular-nums text-[#0F2A4A] dark:text-white mt-0.5">
                      {partner.deliveryDelayDays != null ? `${partner.deliveryDelayDays} j` : '—'}
                    </div>
                    <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                      Livraison : {partner.deliveryFee != null ? formatMAD(partner.deliveryFee) : '—'}
                    </div>
                  </div>
                  <div className="rounded-[14px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349] p-3.5">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                      Remise / Fiabilité
                    </div>
                    <div className="text-lg font-extrabold tabular-nums text-[#FF7A00] mt-0.5">
                      {partner.supplierDiscountPct != null ? `−${partner.supplierDiscountPct}%` : '—'}
                    </div>
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                      {reliabilityLabel}
                    </div>
                  </div>
                </>
              )}
            </div>

            {contractAlert && (
              <div
                className={`rounded-[14px] p-3.5 flex items-center gap-2.5 text-xs font-bold border ${
                  contractAlert.expired
                    ? 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-400/40 text-red-700 dark:text-red-200'
                    : 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-200'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{contractAlert.text}</span>
              </div>
            )}

            {/* Infos + Professionnel Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white">
                  Coordonnées complètes
                </h3>
                <div className="space-y-2">
                  <InfoRow label="Contact" value={partner.contactName || '—'} />
                  <InfoRow label="Téléphone" value={partner.phone} />
                  {partner.phone2 && <InfoRow label="2ème Téléphone" value={partner.phone2} />}
                  <InfoRow label="WhatsApp" value={partner.whatsapp || partner.phone} />
                  <InfoRow
                    label="Email"
                    value={partner.email || '—'}
                    icon={partner.email ? <Mail className="w-3 h-3" /> : undefined}
                  />
                  <InfoRow label="Ville" value={partner.city} />
                  <InfoRow label="Adresse" value={partner.address || '—'} />
                </div>
              </section>

              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white">
                  Fiscalité & Banque
                </h3>
                <div className="space-y-2">
                  <InfoRow label="ICE" value={partner.ice || '—'} mono />
                  <InfoRow label="RC" value={partner.rc || '—'} mono />
                  <InfoRow label="Patente" value={partner.patente || '—'} mono />
                  <InfoRow label="IF" value={partner.ifNumber || '—'} mono />
                  <InfoRow label="Banque" value={partner.bankName || '—'} />
                  <InfoRow label="RIB" value={partner.rib || '—'} mono />
                  <InfoRow label="Conditions Paiement" value={partner.paymentTerms || '—'} />
                </div>
              </section>
            </div>

            {/* Distributor Commercial Section */}
            {partner.kind === 'distributor' && (
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#FF7A00]" />
                  Performance & Contrat Distributeur
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="text-[#64748B] dark:text-slate-300">Territoire / Zone</div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white mt-0.5">
                      {partner.territory || partner.city}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] dark:text-slate-300">Fin Contrat</div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white mt-0.5 tabular-nums">
                      {partner.contractEnd || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] dark:text-slate-300">Objectif Mensuel</div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white mt-0.5 tabular-nums">
                      {partner.monthlyTarget ? formatMAD(partner.monthlyTarget) : '—'}
                    </div>
                  </div>
                </div>
                {targetPct !== null && (
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span className="text-[#475569] dark:text-slate-300">
                        Atteinte de l&apos;objectif mensuel
                      </span>
                      <span className="text-[#0F2A4A] dark:text-white tabular-nums">
                        {targetPct}% ({formatMAD(partner.salesMonthly)} /{' '}
                        {formatMAD(partner.monthlyTarget || 0)})
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#E2EAF4] dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FF7A00] transition-all"
                        style={{ width: `${targetPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Produits / Tarifs */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#FF7A00]" />
                  Produits / Tarifs ({partner.products.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onOrder(partner)}
                  className="text-xs font-bold text-[#FF7A00] hover:text-[#e06a00] cursor-pointer"
                >
                  + Commander
                </button>
              </div>
              {partner.products.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-300">
                  Aucun produit tarifé pour ce partenaire. Ajoutez-en via Modifier.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {partner.products.map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 bg-white dark:bg-[#163063] rounded-[12px] px-3.5 py-2.5 border border-[#E8ECF1] dark:border-white/10 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F2A4A] dark:text-white truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-slate-300 tabular-nums">
                          MOQ {p.moq} — {formatMAD(p.unitPrice)}/u
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOrder(partner, p.name)}
                        className="px-2.5 py-1.5 rounded-[10px] bg-[#FF7A00] hover:bg-[#e56d00] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Commander
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Évaluation */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FF7A00]" />
                Évaluation & Fiabilité
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                  <div className="text-[10px] text-[#64748B] dark:text-slate-300">Qualité</div>
                  <div className="flex items-center gap-1 mt-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= Math.round(partner.rating)
                            ? 'fill-[#FF7A00] text-[#FF7A00]'
                            : 'text-slate-300'
                        }`}
                      />
                    ))}
                    <span className="font-bold text-[#0F2A4A] dark:text-white ms-1 tabular-nums">
                      {partner.rating}/5
                    </span>
                  </div>
                </div>
                <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                  <div className="text-[10px] text-[#64748B] dark:text-slate-300">
                    Délai livraison moyen
                  </div>
                  <div className="font-bold text-sm text-[#0F2A4A] dark:text-white mt-1 tabular-nums">
                    {partner.deliveryDelayDays != null
                      ? `${partner.deliveryDelayDays} jours`
                      : 'Non renseigné'}
                  </div>
                </div>
                <div className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10">
                  <div className="text-[10px] text-[#64748B] dark:text-slate-300">Fiabilité</div>
                  <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-1">
                    {reliabilityLabel}
                  </div>
                </div>
              </div>
            </section>

            {/* Commandes & Dettes/Paiements History */}
            <div ref={historyRef} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Commandes */}
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-[#FF7A00]" />
                    Historique Commandes ({orders.length})
                  </h3>
                  {pendingOrders.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 text-[10px] font-bold">
                      {pendingOrders.length} en attente
                    </span>
                  )}
                </div>
                {orders.length === 0 ? (
                  <p className="text-[#64748B] dark:text-slate-300">
                    Aucune commande enregistrée pour le moment.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pe-1">
                    {orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="bg-white dark:bg-[#163063] rounded-[12px] p-3 border border-[#E8ECF1] dark:border-white/10 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                            {ord.number || 'BC'} · {ord.date}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              ord.status === 'Livré'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </div>
                        <div className="text-[#475569] dark:text-slate-300">{ord.summary}</div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                            {ord.totalQty} u. · {formatMAD(ord.totalAmount)}
                          </span>
                          {ord.status !== 'Livré' && onMarkOrderDelivered && (
                            <button
                              type="button"
                              onClick={() => onMarkOrderDelivered(ord.id, ord.number)}
                              className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Marquer livré
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Paiements */}
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#FF7A00]" />
                    Dettes & Paiements ({partner.paymentHistory.length})
                  </h3>
                  <button
                    type="button"
                    onClick={handleOpenPayment}
                    className="text-xs font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    + Règlement
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-[12px] bg-white dark:bg-[#163063] px-3 py-2.5 border border-[#E8ECF1] dark:border-white/10">
                  <div>
                    <div className="text-[10px] text-[#64748B]">Solde À payer</div>
                    <div
                      className={`font-extrabold text-sm tabular-nums ${
                        partner.amountWeOwe > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatMAD(partner.amountWeOwe)}
                    </div>
                  </div>
                  {partner.dueDate && (
                    <div className="text-end text-[11px] text-[#64748B] inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5" /> {partner.dueDate}
                    </div>
                  )}
                </div>
                {partner.paymentHistory.length === 0 ? (
                  <p className="text-[#64748B] dark:text-slate-300">
                    Aucun paiement enregistré pour le moment.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pe-1">
                    {partner.paymentHistory.map((pay) => (
                      <div
                        key={pay.id}
                        className="bg-white dark:bg-[#163063] rounded-[12px] px-3 py-2.5 border border-[#E8ECF1] dark:border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F2A4A] dark:text-white flex items-center gap-1.5">
                            <Clock className="w-3 h-3 text-[#64748B]" /> {pay.date} · {pay.method}
                          </div>
                          {pay.note && (
                            <div className="text-[11px] text-[#64748B] truncate">{pay.note}</div>
                          )}
                        </div>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                          {formatMAD(pay.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Documents & Notes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2.5 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#FF7A00]" />
                  Documents ({partner.documents.length})
                </h3>
                {partner.documents.length === 0 ? (
                  <p className="text-[#64748B] dark:text-slate-300">Aucun document joint.</p>
                ) : (
                  <div className="space-y-1.5">
                    {partner.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 bg-white dark:bg-[#163063] rounded-[10px] px-3 py-2 border border-[#E8ECF1] dark:border-white/10"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#FF7A00] me-2">[{doc.kind}]</span>
                          <span className="text-[#0F2A4A] dark:text-white font-medium truncate">
                            {doc.name}
                          </span>
                        </div>
                        {doc.dataUrl ? (
                          <a
                            href={doc.dataUrl}
                            download={doc.name}
                            className="text-[11px] font-bold text-[#1A3A7A] dark:text-sky-300 hover:underline shrink-0"
                          >
                            Télécharger
                          </a>
                        ) : (
                          <span className="text-[10px] text-[#64748B] shrink-0">
                            {doc.uploadedAt}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <StickyNote className="w-4 h-4 text-[#FF7A00]" />
                  Notes internes
                </h3>
                <p className="text-[#475569] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {partner.notes || 'Aucune note enregistrée.'}
                </p>
              </section>
            </div>
          </div>
        </div>
      </ModalPortal>

      {/* Payment / Règlement Sub-modal */}
      {showPaymentModal && (
        <ModalPortal
          onClose={() => setShowPaymentModal(false)}
          ariaLabel="Enregistrer un règlement"
          zIndexClass="z-[112]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={handleReviewPayment}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                Nouveau Règlement — {partner.name}
              </h3>
              <ModalCloseButton onClick={() => setShowPaymentModal(false)} label="Fermer" />
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="rounded-[12px] bg-[#F8FAFD] dark:bg-[#0F2349] p-3 flex justify-between items-center border border-[#E8ECF1] dark:border-white/10">
                <span className="text-[#64748B] dark:text-slate-300">Solde À payer actuel</span>
                <span className="font-extrabold text-sm text-[#0F2A4A] dark:text-white tabular-nums">
                  {formatMAD(partner.amountWeOwe)}
                </span>
              </div>
              {payError && (
                <div className="rounded-[10px] bg-red-50 border border-red-300 text-red-700 px-3 py-2 font-bold">
                  {payError}
                </div>
              )}
              <label className="block">
                <span className="font-semibold text-[#475569] dark:text-slate-200">
                  Montant du règlement (DH) *
                </span>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-sm font-bold text-[#0F2A4A] dark:text-white tabular-nums"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#475569] dark:text-slate-200">
                  Mode de paiement
                </span>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PartnerPaymentMethod)}
                  className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-sm text-[#0F2A4A] dark:text-white"
                >
                  <option value="Virement">Virement</option>
                  <option value="Espèces">Espèces</option>
                  <option value="Chèque">Chèque</option>
                </select>
              </label>
              <label className="block">
                <span className="font-semibold text-[#475569] dark:text-slate-200">
                  Référence / Note
                </span>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Ex: Virement Attijari #4521"
                  className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-sm text-[#0F2A4A] dark:text-white"
                />
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-[#EEF1F5] dark:border-white/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="px-4 py-2 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-[12px] bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                Valider règlement
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Payment Confirmation */}
      {showPayConfirm && (
        <ModalPortal
          onClose={() => setShowPayConfirm(false)}
          role="alertdialog"
          ariaLabel="Confirmer règlement"
          zIndexClass="z-[122]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                Confirmer le règlement
              </h3>
              <ModalCloseButton onClick={() => setShowPayConfirm(false)} label="Fermer" />
            </div>
            <div className="p-5 text-sm text-[#0F2A4A] dark:text-slate-100 leading-relaxed">
              Enregistrer ce règlement de{' '}
              <strong className="text-sky-600 dark:text-sky-300 tabular-nums">
                {formatMAD(Number(payAmount) || 0)}
              </strong>{' '}
              pour <strong>{partner.name}</strong> ?
            </div>
            <div className="px-5 py-3.5 border-t border-[#EEF1F5] dark:border-white/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowPayConfirm(false)}
                className="px-4 py-2 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={handleConfirmPayment}
                className="px-5 py-2 rounded-[12px] bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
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

const InfoRow: React.FC<{
  label: string;
  value: string;
  mono?: boolean;
  icon?: React.ReactNode;
}> = ({ label, value, mono, icon }) => (
  <div className="flex items-start justify-between gap-3 border-b border-[#E8ECF1] dark:border-white/10 pb-1.5 last:border-0 last:pb-0">
    <span className="text-[#64748B] dark:text-slate-300 shrink-0">{label}</span>
    <span
      className={`text-end font-semibold text-[#0F2A4A] dark:text-white break-all inline-flex items-center gap-1 ${
        mono ? 'tabular-nums font-mono text-[11px]' : ''
      }`}
    >
      {icon}
      {value}
    </span>
  </div>
);
