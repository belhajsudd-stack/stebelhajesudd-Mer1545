import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FilePlus2,
  FileText,
  Lock,
  Printer,
  Search,
  ShieldAlert,
  TrendingDown,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { Client, PartnerPaymentMethod, Supplier } from '../types';
import { todayDate } from './Brand';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import { getCompanyInfo } from '../utils/companyInfo';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { formatInvoiceDate } from '../utils/frenchNumbers';
import {
  ClientPaymentRow,
  ClientStatementSheet,
  PaymentReceiptData,
  PaymentReceiptSheet,
  UnpaidInvoiceRow,
} from './DebtPrintSheets';

type PaymentModeChoice = 'Espèces' | 'Chèque' | 'Virement' | 'Traite';

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} DH`;
}

function getMonthPart(dateStr: string): string {
  return (dateStr || '').slice(0, 7);
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return todayDate().slice(0, 7);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getNextReceiptNumber(clients: Client[]): string {
  let maxSeq = 0;
  clients.forEach((cl) => {
    (cl.history || []).forEach((h) => {
      if (h.kind !== 'paiement') return;
      const m = (h.summary || '').match(/REC\s*0*(\d+)/i);
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
    });
  });
  return `REC ${String(maxSeq + 1).padStart(6, '0')}`;
}

function getClientPayments(client: Client): ClientPaymentRow[] {
  return (client.history || [])
    .filter((h) => h.kind === 'paiement')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .map((h) => ({
      date: (h.date || '').slice(0, 10),
      summary: h.summary || 'Paiement client',
      amount: Math.max(0, Number(h.amount) || 0),
    }));
}

export const DebtsView: React.FC = () => {
  const { state, setState, isOwner, currentUser, showToast, setActivePage, setFocusTarget } = useApp();
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const today = todayDate();

  // Month selector
  const [selectedMonth, setSelectedMonth] = useState<string>(() => today.slice(0, 7));

  // Client filters
  const [clientSearch, setClientSearch] = useState('');
  const [clientStatusFilter, setClientStatusFilter] = useState<'all' | 'debt' | 'near' | 'blocked'>('all');

  // Collect modal ("ENCAISSER / تسديد دين")
  const [collectClient, setCollectClient] = useState<Client | null>(null);
  const [collectAmount, setCollectAmount] = useState<string>('');
  const [collectMode, setCollectMode] = useState<PaymentModeChoice>('Espèces');
  const [collectChequeNo, setCollectChequeNo] = useState<string>('');
  const [collectChequeDue, setCollectChequeDue] = useState<string>('');
  const [collectDate, setCollectDate] = useState<string>(today);

  // Supplier pay modal
  const [paySupplier, setPaySupplier] = useState<Supplier | null>(null);
  const [supPayAmount, setSupPayAmount] = useState<string>('');
  const [supPayMethod, setSupPayMethod] = useState<PartnerPaymentMethod>('Espèces');
  const [supPayDate, setSupPayDate] = useState<string>(today);
  const [supPayNote, setSupPayNote] = useState<string>('');

  // Detail modals
  const [detailClient, setDetailClient] = useState<Client | null>(null);
  const [detailSupplier, setDetailSupplier] = useState<Supplier | null>(null);

  // Print portal state (Receipt or Client Statement)
  const [printingReceipt, setPrintingReceipt] = useState<PaymentReceiptData | null>(null);
  const [printingStatement, setPrintingStatement] = useState<Client | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  const isPrinting = Boolean(printingReceipt || printingStatement);

  // Automatic A4 print handling
  useEffect(() => {
    if (!isPrinting) {
      document.body.classList.remove('mx-printing-modal');
      return;
    }

    document.body.classList.add('mx-printing-modal', 'format-a4', 'orient-portrait');
    document.body.classList.remove('format-ticket', 'orient-landscape');

    let styleEl = document.getElementById('mx-dynamic-print-page') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'mx-dynamic-print-page';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@page { size: A4 portrait; margin: 10mm; }';

    let cancelled = false;
    let printed = false;
    let timerId: number | null = null;
    const listeners: Array<{ img: HTMLImageElement; handler: () => void }> = [];

    const handleAfterPrint = () => {
      if (!cancelled) {
        setPrintingReceipt(null);
        setPrintingStatement(null);
      }
    };
    window.addEventListener('afterprint', handleAfterPrint);

    const triggerPrint = () => {
      if (cancelled || printed) return;
      printed = true;
      try {
        window.print();
      } catch {
        // ignore if blocked
      }
    };

    const container = printAreaRef.current;
    const imgs = container ? Array.from(container.querySelectorAll('img')) : [];
    const pendingImgs = imgs.filter((img) => !img.complete);

    if (pendingImgs.length > 0) {
      let remaining = pendingImgs.length;
      const onDone = () => {
        remaining -= 1;
        if (remaining <= 0 && !cancelled) {
          if (timerId !== null) window.clearTimeout(timerId);
          timerId = window.setTimeout(triggerPrint, 120);
        }
      };
      pendingImgs.forEach((img) => {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
        listeners.push({ img, handler: onDone });
      });
      timerId = window.setTimeout(triggerPrint, 650);
    } else {
      timerId = window.setTimeout(triggerPrint, 280);
    }

    return () => {
      cancelled = true;
      document.body.classList.remove('mx-printing-modal');
      window.removeEventListener('afterprint', handleAfterPrint);
      if (timerId !== null) window.clearTimeout(timerId);
      listeners.forEach(({ img, handler }) => {
        img.removeEventListener('load', handler);
        img.removeEventListener('error', handler);
      });
    };
  }, [isPrinting]);

  // Build unpaid invoices list for any client from real state.documents + state.sales
  const getClientUnpaidInvoices = useMemo(() => {
    return (client: Client): UnpaidInvoiceRow[] => {
      const rows: UnpaidInvoiceRow[] = [];
      const seenNumbers = new Set<string>();

      // From documents (Factures / BL à crédit)
      state.documents.forEach((doc) => {
        if (doc.partyType !== 'Client') return;
        const matchesClient =
          (doc.partyName || '').trim().toLowerCase() === client.name.trim().toLowerCase();
        if (!matchesClient) return;
        if (doc.type !== 'Facture' && doc.type !== 'Bon Livraison') return;
        const isCredit = doc.payment === 'Crédit' || (doc.payment || '').toLowerCase().includes('crédit');
        if (!isCredit) return;
        const formatted = formatDocNumberDisplay(doc.type, doc.number, doc.date);
        seenNumbers.add(formatted);
        const total = Number(doc.total ?? 0);
        rows.push({
          id: doc.id,
          number: formatted,
          date: (doc.date || '').slice(0, 10),
          paymentMode: doc.payment || 'Crédit',
          totalAmount: total,
          remainingAmount: total,
          status: 'Crédit / Impayé',
        });
      });

      // From sales marked Crédit
      state.sales.forEach((sale) => {
        const matchesClient =
          sale.clientId === client.id ||
          (sale.clientName || '').trim().toLowerCase() === client.name.trim().toLowerCase();
        if (!matchesClient) return;
        const formatted = formatDocNumberDisplay('Facture', sale.invoiceNumber, sale.date);
        if (seenNumbers.has(formatted)) return;
        if (sale.payment !== 'Crédit') return;
        const total = Number(sale.total || 0);
        rows.push({
          id: `sale-${sale.id}`,
          number: formatted,
          date: (sale.date || '').slice(0, 10),
          paymentMode: sale.payment,
          totalAmount: total,
          remainingAmount: total,
          status: 'Crédit / Impayé',
        });
      });

      return rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    };
  }, [state.documents, state.sales]);

  // Top 4 KPIs (auto-calculated)
  const clientsWithDebt = useMemo(() => state.clients.filter((c) => c.debt > 0), [state.clients]);
  const suppliersWithDebt = useMemo(() => state.suppliers.filter((s) => s.amountWeOwe > 0), [state.suppliers]);

  const totalReceivable = useMemo(
    () => state.clients.reduce((sum, c) => sum + (Number(c.debt) || 0), 0),
    [state.clients]
  );
  const totalPayable = useMemo(
    () => state.suppliers.reduce((sum, s) => sum + (Number(s.amountWeOwe) || 0), 0),
    [state.suppliers]
  );

  const collectedThisMonthStats = useMemo(() => {
    let total = 0;
    let count = 0;
    state.clients.forEach((cl) => {
      (cl.history || []).forEach((h) => {
        if (h.kind === 'paiement' && getMonthPart(h.date) === selectedMonth) {
          total += Math.max(0, Number(h.amount) || 0);
          count += 1;
        }
      });
    });
    return { total, count };
  }, [state.clients, selectedMonth]);

  const blockedClients = useMemo(
    () => state.clients.filter((c) => c.debt > 0 && c.creditLimit > 0 && c.debt > c.creditLimit),
    [state.clients]
  );

  // Filtered clients list
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    return [...state.clients]
      .filter((c) => {
        const isBlocked = c.debt > 0 && c.creditLimit > 0 && c.debt > c.creditLimit;
        const pct = c.creditLimit > 0 ? (c.debt / c.creditLimit) * 100 : c.debt > 0 ? 101 : 0;
        const isNear = !isBlocked && c.debt > 0 && pct >= 80;
        if (clientStatusFilter === 'debt' && c.debt <= 0) return false;
        if (clientStatusFilter === 'near' && !isNear) return false;
        if (clientStatusFilter === 'blocked' && !isBlocked) return false;
        if (q) {
          const hay = [c.name, c.city, c.phone, c.ice].filter(Boolean).join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.debt - a.debt);
  }, [state.clients, clientSearch, clientStatusFilter]);

  const updateClientLimit = (id: string, nextLimit: number) => {
    if (!isOwner) return;
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, creditLimit: Math.max(0, nextLimit) } : c)),
    }));
    showToast(`Plafond crédit mis à jour : ${fmtDH(Math.max(0, nextLimit))}`, 'success');
  };

  const updateSupplierLimit = (id: string, nextLimit: number) => {
    if (!isOwner) return;
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, creditLimit: Math.max(0, nextLimit) } : s)),
    }));
    showToast(`Plafond fournisseur mis à jour : ${fmtDH(Math.max(0, nextLimit))}`, 'success');
  };

  const openCollectModal = (client: Client) => {
    setDetailClient(null);
    setCollectClient(client);
    setCollectAmount(String(client.debt > 0 ? Math.min(1000, client.debt) : ''));
    setCollectMode('Espèces');
    setCollectChequeNo('');
    setCollectChequeDue('');
    setCollectDate(today);
  };

  const parsedCollectAmt = Number(String(collectAmount).replace(',', '.').trim()) || 0;
  const remainingAfterCollect = collectClient
    ? Math.max(0, Math.round((collectClient.debt - parsedCollectAmt) * 100) / 100)
    : 0;
  const collectExceedsDebt = collectClient ? parsedCollectAmt > collectClient.debt : false;

  const handleConfirmCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectClient) return;
    if (!Number.isFinite(parsedCollectAmt) || parsedCollectAmt <= 0) {
      showToast('Veuillez saisir un montant valide supérieur à 0.', 'error');
      return;
    }
    if (parsedCollectAmt > collectClient.debt) {
      showToast(`Le montant ne peut pas dépasser la dette (${fmtDH(collectClient.debt)}).`, 'error');
      return;
    }
    if (collectMode === 'Chèque' && !collectChequeNo.trim()) {
      showToast('Veuillez saisir le numéro du chèque.', 'error');
      return;
    }

    const receiptNumber = getNextReceiptNumber(state.clients);
    const debtBefore = collectClient.debt;
    const debtAfter = Math.max(0, Math.round((debtBefore - parsedCollectAmt) * 100) / 100);
    const modeDetail =
      collectMode === 'Chèque'
        ? `Chèque N° ${collectChequeNo.trim()}${collectChequeDue ? ` (échéance ${collectChequeDue})` : ''}`
        : collectMode;

    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => {
        if (c.id !== collectClient.id) return c;
        const nextHistory = [
          {
            date: collectDate || today,
            summary: `Reçu ${receiptNumber} — ${modeDetail}`,
            amount: Math.round(parsedCollectAmt * 100) / 100,
            status: 'Payé',
            kind: 'paiement' as const,
          },
          ...(c.history || []),
        ];
        return {
          ...c,
          debt: debtAfter,
          history: nextHistory,
        };
      }),
    }));

    const receiptData: PaymentReceiptData = {
      receiptNumber,
      date: collectDate || today,
      clientName: collectClient.name,
      clientCity: collectClient.city,
      clientPhone: collectClient.phone,
      clientIce: collectClient.ice,
      amount: Math.round(parsedCollectAmt * 100) / 100,
      paymentMode: collectMode,
      chequeNumber: collectMode === 'Chèque' ? collectChequeNo.trim() : undefined,
      chequeDueDate: collectMode === 'Chèque' ? collectChequeDue || undefined : undefined,
      debtBefore,
      debtAfter,
      collectedBy: currentUser?.name || 'Owner',
    };

    showToast(`Paiement de ${fmtDH(parsedCollectAmt)} enregistré (${receiptNumber}).`, 'success');
    setCollectClient(null);

    // Trigger A4 Payment Receipt Print automatically
    window.setTimeout(() => {
      setPrintingReceipt(receiptData);
    }, 120);
  };

  const openSupplierPayModal = (supplier: Supplier) => {
    setDetailSupplier(null);
    setPaySupplier(supplier);
    setSupPayAmount(String(supplier.amountWeOwe > 0 ? supplier.amountWeOwe : ''));
    setSupPayMethod('Espèces');
    setSupPayDate(today);
    setSupPayNote('');
  };

  const handleConfirmSupplierPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySupplier) return;
    const amt = Number(String(supPayAmount).replace(',', '.').trim()) || 0;
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('Veuillez saisir un montant valide.', 'error');
      return;
    }
    if (amt > paySupplier.amountWeOwe) {
      showToast(`Le montant ne peut pas dépasser le solde dû (${fmtDH(paySupplier.amountWeOwe)}).`, 'error');
      return;
    }
    const nextBalance = Math.max(0, Math.round((paySupplier.amountWeOwe - amt) * 100) / 100);
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id !== paySupplier.id
          ? s
          : {
              ...s,
              amountWeOwe: nextBalance,
              paymentHistory: [
                {
                  id: `spay-${Date.now()}`,
                  date: supPayDate || today,
                  amount: Math.round(amt * 100) / 100,
                  method: supPayMethod,
                  note: supPayNote.trim() || 'Règlement fournisseur',
                },
                ...(s.paymentHistory || []),
              ],
            }
      ),
    }));
    showToast(`Paiement fournisseur de ${fmtDH(amt)} enregistré.`, 'success');
    setPaySupplier(null);
  };

  const handlePrintStatement = (client: Client) => {
    setDetailClient(null);
    window.setTimeout(() => {
      setPrintingStatement(client);
    }, 80);
  };

  const handleCreateDocumentForClient = (client: Client) => {
    const isBlocked = client.debt > 0 && client.creditLimit > 0 && client.debt > client.creditLimit;
    if (isBlocked) {
      showToast(
        `BLOQUÉ — ${client.name} a dépassé son plafond crédit. Il doit payer l'ancien d'abord.`,
        'error'
      );
      return;
    }
    setFocusTarget({ page: 'documents', id: client.id });
    setActivePage('documents');
  };

  const liveDetailClient = detailClient
    ? state.clients.find((c) => c.id === detailClient.id) || detailClient
    : null;
  const liveDetailSupplier = detailSupplier
    ? state.suppliers.find((s) => s.id === detailSupplier.id) || detailSupplier
    : null;

  return (
    <div className="space-y-5">
      {/* Page Header + Month Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            Dettes & Plafond Crédit
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Alerte à 80% · Blocage automatique au-delà du plafond (seul le propriétaire modifie le plafond)
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[#D6E2F0] bg-white px-2 py-1.5 shadow-2xs self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
            aria-label="Mois précédent"
            className="w-7 h-7 rounded-lg hover:bg-[#F2F6FC] text-[#0F2A4A] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 px-1">
            <Calendar className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              aria-label="Sélecteur de mois"
              className="text-xs font-bold text-[#0F2A4A] bg-transparent outline-none cursor-pointer tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
            aria-label="Mois suivant"
            className="w-7 h-7 rounded-lg hover:bg-[#F2F6FC] text-[#0F2A4A] flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {selectedMonth !== today.slice(0, 7) && (
            <button
              type="button"
              onClick={() => setSelectedMonth(today.slice(0, 7))}
              className="ms-1 px-2 py-1 rounded-lg bg-[#FFF4E8] text-[#C2410C] text-[11px] font-bold hover:bg-[#FFE4C7] cursor-pointer"
            >
              Ce mois
            </button>
          )}
        </div>
      </div>

      {/* 1. Top 4 Auto-Calculated KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Clients qui nous doivent - RED */}
        <div className="mx-card p-5 border-t-4 border-t-red-600">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Clients qui nous doivent</span>
            <TrendingDown className="w-4 h-4 text-red-600 shrink-0" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-red-600 mt-1.5">
            {fmtDH(totalReceivable)}
          </div>
          <div className="text-[11.5px] font-semibold text-red-700/80 mt-1">
            {clientsWithDebt.length} client{clientsWithDebt.length > 1 ? 's' : ''}
          </div>
        </div>

        {/* Fournisseurs que nous devons - ORANGE */}
        <div className="mx-card p-5 border-t-4 border-t-[#FF7A00]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Fournisseurs que nous devons</span>
            <Building2 className="w-4 h-4 text-[#FF7A00] shrink-0" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[#FF7A00] mt-1.5">
            {fmtDH(totalPayable)}
          </div>
          <div className="text-[11.5px] font-semibold text-[#C2410C] mt-1">
            {suppliersWithDebt.length} fournisseur{suppliersWithDebt.length > 1 ? 's' : ''}
          </div>
        </div>

        {/* Dettes encaissées ce mois - GREEN */}
        <div className="mx-card p-5 border-t-4 border-t-emerald-600">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Dettes encaissées ce mois</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1.5">
            {fmtDH(collectedThisMonthStats.total)}
          </div>
          <div className="text-[11.5px] font-semibold text-emerald-700/85 mt-1">
            {collectedThisMonthStats.count} encaissement{collectedThisMonthStats.count > 1 ? 's' : ''} · {selectedMonth}
          </div>
        </div>

        {/* Clients bloqués - BLACK */}
        <button
          type="button"
          onClick={() => setClientStatusFilter((cur) => (cur === 'blocked' ? 'all' : 'blocked'))}
          className="text-start mx-card p-5 border-t-4 border-t-[#0F172A] hover:bg-[#F8FAFD] transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Clients bloqués (plafond dépassé)</span>
            <ShieldAlert className="w-4 h-4 text-[#0F172A] shrink-0" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[#0F172A] mt-1.5">
            {blockedClients.length} client{blockedClients.length > 1 ? 's' : ''}
          </div>
          <div className="text-[11.5px] font-semibold text-[#475569] mt-1">
            {blockedClients.length > 0 ? 'Cliquez pour filtrer les bloqués' : 'Aucun client bloqué'}
          </div>
        </button>
      </div>

      {/* 2. Détail par Client — Full Table */}
      <div className="mx-card p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
              Détail par client
            </h2>
            <p className="text-[11.5px] text-[#64748B]">
              Cliquez sur un client pour voir toutes ses factures impayées et son historique de paiements
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Rechercher un client..."
                className="mx-input pl-8 pr-3 py-1.5 text-xs w-48"
              />
            </div>
            {(
              [
                ['all', 'Tous'],
                ['debt', 'Avec dette'],
                ['near', 'Alerte 80%'],
                ['blocked', 'Bloqués'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setClientStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  clientStatusFilter === key
                    ? key === 'blocked'
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-[#FF7A00] text-white border-[#FF7A00]'
                    : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFD]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="lg:hidden space-y-3">
          {filteredClients.map((c) => {
            const rawPct = c.creditLimit > 0 ? Math.round((c.debt / c.creditLimit) * 100) : c.debt > 0 ? 100 : 0;
            const barPct = Math.min(100, rawPct);
            const isBlocked = c.debt > 0 && c.creditLimit > 0 && c.debt > c.creditLimit;
            const isNear = !isBlocked && c.debt > 0 && rawPct >= 80;
            const payments = getClientPayments(c);
            const lastPay = payments[0];

            const barColor = isBlocked ? 'bg-red-600' : isNear ? 'bg-[#FF7A00]' : 'bg-emerald-500';
            return (
              <div
                key={c.id}
                className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                  isBlocked ? 'border-red-300 bg-red-50/40' : isNear ? 'border-orange-300 bg-orange-50/30' : 'border-[#E2EAF4] bg-[#F8FAFD]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailClient(c)}
                    className="text-start min-w-0 cursor-pointer"
                  >
                    <div className="font-bold text-sm text-[#0F2A4A] hover:underline">{c.name}</div>
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      Depuis : {c.debtSince || '—'} · {c.city}
                    </div>
                  </button>
                  <div className="text-end shrink-0">
                    <div className="font-extrabold text-sm text-red-700 tabular-nums">{fmtDH(c.debt)}</div>
                    <div className="text-[10.5px] font-bold text-[#64748B] tabular-nums">{rawPct}%</div>
                  </div>
                </div>

                <div className="h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${barPct}%` }} />
                </div>

                {isBlocked ? (
                  <div className="rounded-lg bg-red-100 border border-red-300 px-2.5 py-1.5 text-[11px] font-bold text-red-800 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    BLOQUÉ - Client dépassé le plafond, il doit payer l'ancien d'abord
                  </div>
                ) : isNear ? (
                  <div className="rounded-lg bg-orange-100 border border-orange-300 px-2.5 py-1.5 text-[11px] font-bold text-[#C2410C] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ⚠️ Proche plafond — Alerte à 80%
                  </div>
                ) : (
                  <div className="text-[11px] font-bold text-emerald-700">✅ OK</div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
                  <span>Plafond : <strong className="tabular-nums">{fmtDH(c.creditLimit)}</strong></span>
                  <span>
                    Dernier :{' '}
                    <strong className="tabular-nums">
                      {lastPay ? `${lastPay.date} : ${fmtDH(lastPay.amount)}` : '--'}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2EAF4]">
                  <button
                    type="button"
                    disabled={c.debt <= 0}
                    onClick={() => openCollectModal(c)}
                    className="mx-btn-primary px-3 py-1.5 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Encaisser
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailClient(c)}
                    className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    Voir détails
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintStatement(c)}
                    className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" /> Relevé
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-[#E2EAF4] bg-[#F8FAFD] text-[#64748B]">
                <th className="py-3 px-3 font-bold rounded-tl-xl">CLIENT</th>
                <th className="py-3 px-2.5 font-bold">DEPUIS</th>
                <th className="py-3 px-2.5 text-right font-bold">DETTE TOTALE</th>
                <th className="py-3 px-2.5 text-right font-bold">PLAFOND</th>
                <th className="py-3 px-3 font-bold min-w-[140px]">UTILISATION %</th>
                <th className="py-3 px-2.5 font-bold">DERNIER PAIEMENT</th>
                <th className="py-3 px-2.5 font-bold">STATUT</th>
                <th className="py-3 px-3 text-right font-bold rounded-tr-xl">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredClients.map((c) => {
                const rawPct = c.creditLimit > 0 ? Math.round((c.debt / c.creditLimit) * 100) : c.debt > 0 ? 100 : 0;
                const barPct = Math.min(100, rawPct);
                const isBlocked = c.debt > 0 && c.creditLimit > 0 && c.debt > c.creditLimit;
                const isNear = !isBlocked && c.debt > 0 && rawPct >= 80;
                const payments = getClientPayments(c);
                const lastPay = payments[0];

                const barColor = isBlocked ? 'bg-red-600' : isNear ? 'bg-[#FF7A00]' : 'bg-emerald-500';
                return (
                  <tr
                    key={c.id}
                    className={`border-b border-[#F1F5F9] transition ${
                      isBlocked ? 'bg-red-50/40 hover:bg-red-50/70' : isNear ? 'bg-orange-50/30 hover:bg-orange-50/60' : 'hover:bg-[#F8FAFD]'
                    }`}
                  >
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => setDetailClient(c)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-bold text-[#0F2A4A] group-hover:text-[#FF7A00] group-hover:underline">
                          {c.name}
                        </div>
                        <div className="text-[10.5px] text-[#64748B]">{c.city}</div>
                      </button>
                    </td>
                    <td className="py-3 px-2.5 tabular-nums text-[#475569] whitespace-nowrap">
                      {c.debtSince || '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums font-extrabold text-red-700 whitespace-nowrap">
                      {fmtDH(c.debt)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums whitespace-nowrap">
                      {isOwner ? (
                        <input
                          type="number"
                          min={0}
                          value={c.creditLimit}
                          onChange={(e) => updateClientLimit(c.id, Number(e.target.value))}
                          className="mx-input w-24 px-2 py-1 text-right tabular-nums font-semibold"
                        />
                      ) : (
                        <span className="font-semibold text-[#0F2A4A]">{fmtDH(c.creditLimit)}</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barPct}%` }} />
                      </div>
                      <div className="text-[10.5px] font-bold tabular-nums text-[#475569] mt-0.5 flex items-center justify-between">
                        <span>{rawPct}%</span>
                        {isNear && <span className="text-[#C2410C]">Alerte à 80%</span>}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 tabular-nums text-[#334155] whitespace-nowrap">
                      {lastPay ? (
                        <span className="font-medium">
                          {lastPay.date} : <strong className="text-emerald-700">{fmtDH(lastPay.amount)}</strong>
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">--</span>
                      )}
                    </td>
                    <td className="py-3 px-2.5">
                      {isBlocked ? (
                        <div className="space-y-1 max-w-[190px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[10.5px] font-extrabold">
                            <Lock className="w-3 h-3" /> BLOQUÉ
                          </span>
                          <div className="text-[10px] font-semibold text-red-700 leading-tight">
                            Client dépassé le plafond, il doit payer l'ancien d'abord
                          </div>
                        </div>
                      ) : isNear ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-orange-100 border border-orange-300 text-[#C2410C] text-[10.5px] font-bold whitespace-nowrap">
                          ⚠️ Proche plafond
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold whitespace-nowrap">
                          ✅ OK
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={c.debt <= 0}
                          onClick={() => openCollectModal(c)}
                          className="mx-btn-primary px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-35 cursor-pointer"
                        >
                          Encaisser
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailClient(c)}
                          className="mx-btn-outline px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Voir détails"
                        >
                          <Eye className="w-3.5 h-3.5" /> Détails
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintStatement(c)}
                          className="mx-btn-outline px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Imprimer relevé"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#FF7A00]" /> Relevé
                        </button>
                        <button
                          type="button"
                          disabled={isBlocked}
                          onClick={() => handleCreateDocumentForClient(c)}
                          title={isBlocked ? "BLOQUÉ - Client dépassé le plafond, il doit payer l'ancien d'abord" : 'Créer document'}
                          className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isBlocked ? <Lock className="w-3.5 h-3.5 text-red-600" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Détail par Fournisseur — Same Table at Bottom */}
      <div className="mx-card p-4 sm:p-5 space-y-4 min-w-0">
        <div>
          <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
            Détail par fournisseur
          </h2>
          <p className="text-[11.5px] text-[#64748B]">
            Suivi des montants dus aux fournisseurs et enregistrement des règlements
          </p>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.suppliers.map((s) => {
            const limit = s.creditLimit || 0;
            const pct = limit > 0 ? Math.min(100, Math.round((s.amountWeOwe / limit) * 100)) : s.amountWeOwe > 0 ? 100 : 0;
            const barColor = limit > 0 && s.amountWeOwe > limit ? 'bg-red-600' : pct >= 80 && limit > 0 ? 'bg-[#FF7A00]' : 'bg-emerald-500';
            return (
              <div key={s.id} className="rounded-2xl border border-[#E2EAF4] bg-[#F8FAFD] p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#0F2A4A]">{s.name}</div>
                    <div className="text-[11px] text-[#64748B] tabular-nums">Depuis : {s.lastOrderDate || '—'}</div>
                  </div>
                  <div className="font-extrabold text-[#FF7A00] tabular-nums">{fmtDH(s.amountWeOwe)}</div>
                </div>
                {limit > 0 && (
                  <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-[#E2EAF4]">
                  <button
                    type="button"
                    disabled={s.amountWeOwe <= 0}
                    onClick={() => openSupplierPayModal(s)}
                    className="mx-btn-primary px-3 py-1.5 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Payer
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailSupplier(s)}
                    className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    Voir
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-[#E2EAF4] bg-[#F8FAFD] text-[#64748B]">
                <th className="py-3 px-3 font-bold rounded-tl-xl">FOURNISSEUR</th>
                <th className="py-3 px-3 font-bold">DEPUIS</th>
                <th className="py-3 px-3 text-right font-bold">NOUS DEVONS</th>
                <th className="py-3 px-3 text-right font-bold">PLAFOND</th>
                <th className="py-3 px-3 font-bold min-w-[140px]">UTILISATION</th>
                <th className="py-3 px-3 text-right font-bold rounded-tr-xl">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {state.suppliers.map((s) => {
                const limit = s.creditLimit || 0;
                const rawPct = limit > 0 ? Math.round((s.amountWeOwe / limit) * 100) : 0;
                const barPct = Math.min(100, rawPct);
                const barColor =
                  limit > 0 && s.amountWeOwe > limit
                    ? 'bg-red-600'
                    : rawPct >= 80 && limit > 0
                      ? 'bg-[#FF7A00]'
                      : 'bg-emerald-500';
                return (
                  <tr key={s.id} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFD]">
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => setDetailSupplier(s)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-bold text-[#0F2A4A] group-hover:text-[#FF7A00] group-hover:underline">
                          {s.name}
                        </div>
                        <div className="text-[10.5px] text-[#64748B]">{s.city} · {s.phone}</div>
                      </button>
                    </td>
                    <td className="py-3 px-3 tabular-nums text-[#475569]">
                      {s.dueDate || s.lastOrderDate || '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-extrabold text-[#FF7A00]">
                      {fmtDH(s.amountWeOwe)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {isOwner ? (
                        <input
                          type="number"
                          min={0}
                          value={s.creditLimit || 0}
                          onChange={(e) => updateSupplierLimit(s.id, Number(e.target.value))}
                          className="mx-input w-24 px-2 py-1 text-right tabular-nums font-semibold"
                        />
                      ) : limit > 0 ? (
                        fmtDH(limit)
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {limit > 0 ? (
                        <>
                          <div className="h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barPct}%` }} />
                          </div>
                          <div className="text-[10.5px] font-bold tabular-nums text-[#475569] mt-0.5">
                            {rawPct}%
                          </div>
                        </>
                      ) : (
                        <span className="text-[11px] text-[#94A3B8]">Non défini</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={s.amountWeOwe <= 0}
                          onClick={() => openSupplierPayModal(s)}
                          className="mx-btn-primary px-3 py-1.5 text-[11px] font-bold disabled:opacity-35 cursor-pointer"
                        >
                          Payer
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailSupplier(s)}
                          className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Voir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. MODAL "ENCAISSER / تسديد دين" */}
      {collectClient && (
        <ModalPortal
          onClose={() => setCollectClient(null)}
          ariaLabel="Encaisser un paiement client"
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmCollect}
            className="mx-card w-full max-w-lg overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 bg-[#F8FAFD]">
              <div>
                <h3 className="text-base font-extrabold text-[#0F2A4A]">
                  Encaisser un paiement
                </h3>
                <div dir="rtl" className="text-xs font-bold text-[#FF7A00]">
                  تسديد دين عميل
                </div>
              </div>
              <ModalCloseButton onClick={() => setCollectClient(null)} label="Fermer" />
            </div>

            <div className="p-5 space-y-4">
              {/* Auto Client & Debt Total */}
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] p-3.5">
                <div>
                  <div className="text-[10.5px] font-semibold text-[#64748B]">Client</div>
                  <div className="text-sm font-extrabold text-[#0F2A4A] mt-0.5">{collectClient.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10.5px] font-semibold text-[#64748B]">Dette totale</div>
                  <div className="text-base font-extrabold text-red-700 tabular-nums mt-0.5">
                    {fmtDH(collectClient.debt)}
                  </div>
                </div>
              </div>

              {/* Amount to Collect */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Montant à encaisser (DH) *</span>
                  <input
                    type="number"
                    min="0.01"
                    max={collectClient.debt}
                    step="any"
                    required
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    placeholder="1000"
                    className={`mx-input w-full px-3.5 py-2.5 text-base font-extrabold tabular-nums ${
                      collectExceedsDebt ? 'border-red-500 ring-1 ring-red-400' : ''
                    }`}
                  />
                  {collectExceedsDebt && (
                    <span className="text-[10.5px] font-bold text-red-600 block">
                      Ne peut pas dépasser {fmtDH(collectClient.debt)}
                    </span>
                  )}
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Date de paiement *</span>
                  <input
                    type="date"
                    required
                    value={collectDate}
                    onChange={(e) => setCollectDate(e.target.value)}
                    className="mx-input w-full px-3.5 py-2.5 text-sm font-semibold tabular-nums"
                  />
                </label>
              </div>

              {/* Payment Mode */}
              <div className="space-y-1.5">
                <span className="font-bold text-[#0F2A4A] block">Mode de paiement</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['Espèces', Banknote],
                      ['Chèque', CreditCard],
                      ['Virement', Building2],
                      ['Traite', Wallet],
                    ] as Array<[PaymentModeChoice, React.FC<{ className?: string }>]>
                  ).map(([mode, Icon]) => {
                    const active = collectMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCollectMode(mode)}
                        className={`px-2.5 py-2.5 rounded-xl border text-[11.5px] font-bold flex flex-col items-center gap-1 cursor-pointer transition ${
                          active
                            ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#C2410C]'
                            : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFD]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{mode === 'Chèque' ? 'Chèque N°' : mode}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Extra Cheque fields */}
              {collectMode === 'Chèque' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">N° Chèque *</span>
                    <input
                      type="text"
                      required
                      value={collectChequeNo}
                      onChange={(e) => setCollectChequeNo(e.target.value)}
                      placeholder="Ex: 458921"
                      className="mx-input w-full px-3 py-2 text-xs tabular-nums bg-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">Date d'échéance</span>
                    <input
                      type="date"
                      value={collectChequeDue}
                      onChange={(e) => setCollectChequeDue(e.target.value)}
                      className="mx-input w-full px-3 py-2 text-xs tabular-nums bg-white"
                    />
                  </label>
                </div>
              )}

              {/* Remaining After Payment (auto) */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex items-center justify-between">
                <span className="font-bold text-emerald-900">Reste après paiement</span>
                <span className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {fmtDH(remainingAfterCollect)}
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2EAF4] bg-[#F8FAFD] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCollectClient(null)}
                className="px-4 py-2.5 rounded-xl bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#334155] font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={collectExceedsDebt || parsedCollectAmt <= 0}
                className="mx-btn-primary px-5 py-2.5 font-bold inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>Enregistrer + Imprimer le reçu</span>
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Client History Detail Modal (Unpaid Invoices + Payments) */}
      {liveDetailClient && (() => {
        const unpaidInvoices = getClientUnpaidInvoices(liveDetailClient);
        const payments = getClientPayments(liveDetailClient);
        const isBlocked =
          liveDetailClient.debt > 0 &&
          liveDetailClient.creditLimit > 0 &&
          liveDetailClient.debt > liveDetailClient.creditLimit;
        return (
          <ModalPortal
            onClose={() => setDetailClient(null)}
            ariaLabel={`Historique ${liveDetailClient.name}`}
            zIndexClass="z-[115]"
            overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-card w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 shrink-0 bg-[#F8FAFD]">
                <div>
                  <h3 className="text-base font-extrabold text-[#0F2A4A]">{liveDetailClient.name}</h3>
                  <div className="text-[11px] text-[#64748B]">
                    {liveDetailClient.city} · Tél: {liveDetailClient.phone || '—'} · ICE: {liveDetailClient.ice || '—'}
                  </div>
                </div>
                <ModalCloseButton onClick={() => setDetailClient(null)} label="Fermer" />
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {isBlocked && (
                  <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-red-800 font-bold flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    BLOQUÉ — Client dépassé le plafond, il doit payer l'ancien d'abord. Création de document bloquée.
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                  <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
                    <div className="text-[10.5px] font-semibold text-red-700">Dette totale</div>
                    <div className="text-base font-extrabold text-red-700 mt-0.5">{fmtDH(liveDetailClient.debt)}</div>
                  </div>
                  <div className="rounded-xl border border-[#CBD5E1] bg-white p-3">
                    <div className="text-[10.5px] font-semibold text-[#64748B]">Plafond crédit</div>
                    <div className="text-base font-extrabold text-[#0F2A4A] mt-0.5">{fmtDH(liveDetailClient.creditLimit)}</div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <div className="text-[10.5px] font-semibold text-emerald-700">Total paiements</div>
                    <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                      {fmtDH(payments.reduce((a, p) => a + p.amount, 0))}
                    </div>
                  </div>
                </div>

                {/* Unpaid Invoices */}
                <div className="space-y-2">
                  <div className="font-bold text-[#0F2A4A] flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#FF7A00]" />
                    Factures / Documents impayés ({unpaidInvoices.length})
                  </div>
                  {unpaidInvoices.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] py-4 text-center text-[#64748B]">
                      Aucune facture impayée trouvée dans les documents.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-[#E2EAF4]">
                      <table className="w-full text-left border-collapse text-[11.5px]">
                        <thead className="bg-[#F8FAFD] border-b border-[#E2EAF4] text-[#64748B]">
                          <tr>
                            <th className="py-2 px-3">N° Facture</th>
                            <th className="py-2 px-2">Date</th>
                            <th className="py-2 px-2 text-right">Montant</th>
                            <th className="py-2 px-3 text-right">Reste à payer</th>
                          </tr>
                        </thead>
                        <tbody>
                          {unpaidInvoices.map((inv) => (
                            <tr key={inv.id} className="border-b border-[#F1F5F9] last:border-0">
                              <td className="py-2 px-3 font-bold text-[#0F2A4A] tabular-nums">{inv.number}</td>
                              <td className="py-2 px-2 tabular-nums text-[#475569]">{inv.date}</td>
                              <td className="py-2 px-2 text-right tabular-nums">{fmtDH(inv.totalAmount)}</td>
                              <td className="py-2 px-3 text-right font-extrabold text-red-700 tabular-nums">
                                {fmtDH(inv.remainingAmount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Payments History */}
                <div className="space-y-2">
                  <div className="font-bold text-[#0F2A4A]">Historique des paiements ({payments.length})</div>
                  {payments.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] py-4 text-center text-[#64748B]">
                      Aucun paiement enregistré.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {payments.map((p, idx) => (
                        <div
                          key={`${p.date}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F2A4A] truncate">{p.summary}</div>
                            <div className="text-[10.5px] text-[#64748B] tabular-nums">{p.date}</div>
                          </div>
                          <span className="font-extrabold text-emerald-700 tabular-nums shrink-0">
                            −{fmtDH(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => handleCreateDocumentForClient(liveDetailClient)}
                  className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] font-bold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isBlocked ? <Lock className="w-3.5 h-3.5 text-red-600" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                  Créer document
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintStatement(liveDetailClient)}
                    className="mx-btn-outline px-3.5 py-2 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#FF7A00]" /> Imprimer relevé
                  </button>
                  <button
                    type="button"
                    disabled={liveDetailClient.debt <= 0}
                    onClick={() => openCollectModal(liveDetailClient)}
                    className="mx-btn-primary px-4 py-2 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Encaisser
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Supplier Pay Modal */}
      {paySupplier && (
        <ModalPortal
          onClose={() => setPaySupplier(null)}
          ariaLabel={`Payer fournisseur ${paySupplier.name}`}
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmSupplierPay}
            className="mx-card w-full max-w-md overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 bg-[#F8FAFD]">
              <h3 className="text-base font-extrabold text-[#0F2A4A]">
                Payer — {paySupplier.name}
              </h3>
              <ModalCloseButton onClick={() => setPaySupplier(null)} label="Fermer" />
            </div>
            <div className="p-5 space-y-3.5">
              <div className="rounded-xl border border-orange-200 bg-orange-50/70 px-4 py-2.5 flex items-center justify-between">
                <span className="font-bold text-[#9A3412]">Nous devons</span>
                <span className="text-lg font-extrabold text-[#C2410C] tabular-nums">
                  {fmtDH(paySupplier.amountWeOwe)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Montant (DH) *</span>
                  <input
                    type="number"
                    min="0.01"
                    max={paySupplier.amountWeOwe}
                    step="any"
                    required
                    value={supPayAmount}
                    onChange={(e) => setSupPayAmount(e.target.value)}
                    className="mx-input w-full px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Date *</span>
                  <input
                    type="date"
                    required
                    value={supPayDate}
                    onChange={(e) => setSupPayDate(e.target.value)}
                    className="mx-input w-full px-3 py-2 text-xs tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Mode de paiement</span>
                <select
                  value={supPayMethod}
                  onChange={(e) => setSupPayMethod(e.target.value as PartnerPaymentMethod)}
                  className="mx-input w-full px-3 py-2 text-xs font-semibold"
                >
                  <option value="Espèces">Espèces</option>
                  <option value="Virement">Virement</option>
                  <option value="Chèque">Chèque</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Note / Référence</span>
                <input
                  type="text"
                  value={supPayNote}
                  onChange={(e) => setSupPayNote(e.target.value)}
                  placeholder="Ex: Virement facture #120"
                  className="mx-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaySupplier(null)}
                className="px-4 py-2 rounded-xl bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#334155] font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-bold cursor-pointer">
                Enregistrer le paiement
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Supplier Detail Modal */}
      {liveDetailSupplier && (
        <ModalPortal
          onClose={() => setDetailSupplier(null)}
          ariaLabel={`Détails fournisseur ${liveDetailSupplier.name}`}
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 bg-[#F8FAFD]">
              <div>
                <h3 className="text-base font-extrabold text-[#0F2A4A]">{liveDetailSupplier.name}</h3>
                <div className="text-[11px] text-[#64748B]">{liveDetailSupplier.city} · {liveDetailSupplier.phone}</div>
              </div>
              <ModalCloseButton onClick={() => setDetailSupplier(null)} label="Fermer" />
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5 flex items-center justify-between">
                <span className="font-bold text-[#9A3412]">Solde restant dû</span>
                <span className="text-xl font-extrabold text-[#C2410C] tabular-nums">
                  {fmtDH(liveDetailSupplier.amountWeOwe)}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="font-bold text-[#0F2A4A]">Historique des paiements</div>
                {(liveDetailSupplier.paymentHistory || []).length === 0 ? (
                  <div className="text-center text-[#64748B] py-4 border border-dashed border-[#CBD5E1] rounded-xl">
                    Aucun paiement enregistré.
                  </div>
                ) : (
                  (liveDetailSupplier.paymentHistory || []).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] px-3 py-2"
                    >
                      <div>
                        <div className="font-semibold text-[#0F2A4A]">{p.method} {p.note ? `— ${p.note}` : ''}</div>
                        <div className="text-[10.5px] text-[#64748B] tabular-nums">{p.date}</div>
                      </div>
                      <span className="font-extrabold text-emerald-700 tabular-nums">−{fmtDH(p.amount)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={liveDetailSupplier.amountWeOwe <= 0}
                onClick={() => openSupplierPayModal(liveDetailSupplier)}
                className="mx-btn-primary px-4 py-2 font-bold disabled:opacity-40 cursor-pointer"
              >
                Payer
              </button>
              <button
                type="button"
                onClick={() => setDetailSupplier(null)}
                className="mx-btn-outline px-4 py-2 font-bold cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* 5A & 5B) Clean A4 Print Portal (Receipt or Client Statement) */}
      {isPrinting && (
        <ModalPortal
          onClose={() => {
            setPrintingReceipt(null);
            setPrintingStatement(null);
          }}
          zIndexClass="z-[120]"
          ariaLabel={printingReceipt ? `Reçu ${printingReceipt.receiptNumber}` : 'Relevé de compte client'}
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              {printingReceipt
                ? `Reçu de paiement — ${printingReceipt.receiptNumber}`
                : `Relevé de compte — ${printingStatement?.name || ''}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Imprimer / PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrintingReceipt(null);
                  setPrintingStatement(null);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>

          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full py-4 px-2 flex flex-col items-center bg-white print:p-0"
          >
            {printingReceipt && (
              <PaymentReceiptSheet receipt={printingReceipt} company={company} />
            )}
            {printingStatement && (
              <ClientStatementSheet
                client={printingStatement}
                unpaidInvoices={getClientUnpaidInvoices(printingStatement)}
                payments={getClientPayments(printingStatement)}
                company={company}
                printDate={today}
              />
            )}
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
