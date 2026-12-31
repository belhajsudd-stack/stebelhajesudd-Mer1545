import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Search,
  Send,
  ShoppingBag,
  StickyNote,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../store';
import { Client, Order, OrderStatus } from '../types';
import { formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { translateTerm } from '../i18n';
import { ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { getWhatsAppHref } from '../utils/clientUtils';
import { canRoleDoAction } from '../utils/rolesStore';
import { GlobalSelectionBar, SelectCheckbox, getSelectionGestureProps } from '../components/GlobalSelectionBar';
import { exportRowsToCsv, moveItemsToGlobalTrash } from '../utils/globalTrash';

const AUTO_STEPS: OrderStatus[] = ['Nouveau', 'Contacté', 'Confirmé', 'Vendu', 'Livré'];
const STATUS_LIST: OrderStatus[] = ['Nouveau', 'Contacté', 'Confirmé', 'Vendu', 'Livré', 'Annulé'];

function getStepIndex(status: OrderStatus): number {
  if (status === 'Appelé') return 1; // Treat legacy Appelé as Contacté
  return AUTO_STEPS.indexOf(status);
}

function getStatusBadgeClasses(status: OrderStatus): string {
  switch (status) {
    case 'Nouveau':
      return 'bg-[#FFF3E0] text-[#E67E22] dark:bg-[#E67E22]/25 dark:text-[#FDBA74]';
    case 'Appelé':
    case 'Contacté':
      return 'bg-[#E3F2FD] text-[#1976D2] dark:bg-[#1976D2]/25 dark:text-[#93C5FD]';
    case 'Confirmé':
      return 'bg-[#EDE7F6] text-[#5E35B1] dark:bg-[#5E35B1]/25 dark:text-[#C4B5FD]';
    case 'Vendu':
      return 'bg-[#E8F5E9] text-[#2E7D32] dark:bg-[#2E7D32]/25 dark:text-[#86EFAC]';
    case 'Livré':
      return 'bg-[#E0F2F1] text-[#00796B] dark:bg-[#00796B]/25 dark:text-[#5EEAD4]';
    case 'Annulé':
      return 'bg-[#FFEBEE] text-[#C62828] dark:bg-[#C62828]/25 dark:text-[#FCA5A5]';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function getInitial(name: string): string {
  const clean = (name || '?').trim();
  return clean ? clean.charAt(0).toUpperCase() : '?';
}

function normalizePhoneDigits(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('212') && digits.length >= 11) {
    return `0${digits.slice(3)}`;
  }
  return digits;
}

function renderAddressWithLinks(address: string): React.ReactNode {
  if (!address) return '—';
  const parts = address.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={idx}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-[#1976D2] dark:text-[#7DD3FC] font-bold hover:underline break-all"
      >
        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        <span>Google Maps</span>
      </a>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

interface EditFormState {
  clientName: string;
  phone: string;
  city: string;
  address: string;
  note: string;
}

export const OrdersSite1Page: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    rolesStore,
    focusTarget,
    clearFocusTarget,
    setFocusTarget,
    setActivePage,
    showToast,
    triggerBackup,
    logTaskActivity,
    t,
    language,
  } = useApp();

  const canEdit = canRoleDoAction(currentUser, 'orders', 'edit', rolesStore);
  const canDelete = canRoleDoAction(currentUser, 'orders', 'delete', rolesStore);
  const canCreateClient = canRoleDoAction(currentUser, 'clients', 'create', rolesStore);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [activeOrderId, setActiveOrderId] = useState<string>(state.orders[0]?.id || '');
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);

  // Modals (zero window.alert / confirm / prompt)
  const [editTarget, setEditTarget] = useState<Order | null>(null);
  const [editForm, setEditForm] = useState<EditFormState>({
    clientName: '',
    phone: '',
    city: '',
    address: '',
    note: '',
  });
  const [editError, setEditError] = useState('');
  const [verifyTarget, setVerifyTarget] = useState<Order | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [msgText, setMsgText] = useState('');

  const orderRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedOrderIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.orders.map((o) => o.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.orders]);

  const toggleOrderSelection = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedOrderObjs = useMemo(
    () => state.orders.filter((o) => selectedOrderIds.includes(o.id)),
    [state.orders, selectedOrderIds]
  );

  const handleBulkDeleteOrders = () => {
    if (!canDelete || selectedOrderObjs.length === 0) return;
    const ids = new Set(selectedOrderIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedOrderObjs.map((o) => ({
        id: o.id,
        nom: o.clientName,
        type: 'Commande',
        page: 'Commandes Site 1',
        data: o,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => !ids.has(o.id)),
    }));
    logTaskActivity(
      'Suppression Commandes (Corbeille)',
      `${currentUser?.name || 'Utilisateur'} a déplacé ${selectedOrderObjs.length} commande(s) vers la Corbeille`
    );
    setSelectedOrderIds([]);
    showToast(
      t(
        `✅ ${selectedOrderObjs.length} commande(s) déplacée(s) vers la Corbeille`,
        `✅ تمسحو ${selectedOrderObjs.length} كوموند و مشاو لـ Corbeille`,
        `✅ ${selectedOrderObjs.length} order(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportOrders = () => {
    if (selectedOrderObjs.length === 0) return;
    exportRowsToCsv(
      'commandes-site1-belhaj-sud',
      ['ID', 'Client', 'Téléphone', 'Ville', 'Adresse', 'Total (DH)', 'Livraison (DH)', 'Statut', 'Date'],
      selectedOrderObjs.map((o) => [
        o.id,
        o.clientName,
        o.phone,
        o.city,
        o.address,
        o.total,
        o.deliveryFee,
        o.status,
        o.createdAt,
      ])
    );
    showToast(
      t(
        `📤 ${selectedOrderObjs.length} commande(s) exportée(s) en CSV`,
        `📤 تم تصدير ${selectedOrderObjs.length} كوموند فـ Excel/CSV`,
        `📤 ${selectedOrderObjs.length} order(s) exported to CSV`
      ),
      'success'
    );
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'orders') return;
    const matched =
      (focusTarget.id && state.orders.find((o) => o.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.orders.find((o) =>
          o.clientName.toLowerCase().includes(focusTarget.query!.toLowerCase())
        )) ||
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

  // Fast phone / ID lookup to check if an order's client is already saved in state.clients
  const findExistingClientForOrder = useMemo(() => {
    const byId = new Map<string, Client>();
    const byPhone = new Map<string, Client>();
    state.clients.forEach((c) => {
      byId.set(c.id, c);
      const p1 = normalizePhoneDigits(c.phone);
      const p2 = normalizePhoneDigits(c.phone2);
      if (p1) byPhone.set(p1, c);
      if (p2) byPhone.set(p2, c);
    });
    return (o: Order): Client | undefined => {
      if (o.clientId && byId.has(o.clientId)) return byId.get(o.clientId);
      const norm = normalizePhoneDigits(o.phone);
      if (norm && byPhone.has(norm)) return byPhone.get(norm);
      return undefined;
    };
  }, [state.clients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.orders.filter((o) => {
      const normStatus = o.status === 'Appelé' ? 'Contacté' : o.status;
      if (statusFilter !== 'ALL' && normStatus !== statusFilter) return false;
      if (!q) return true;
      const itemsText = o.items.map((it) => it.name).join(' ').toLowerCase();
      return (
        o.id.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        (o.city || '').toLowerCase().includes(q) ||
        (o.phone || '').toLowerCase().includes(q) ||
        (o.address || '').toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [state.orders, search, statusFilter]);

  const activeOrder = useMemo(
    () => state.orders.find((o) => o.id === activeOrderId) || filtered[0] || null,
    [state.orders, activeOrderId, filtered]
  );

  const activeMatchedClient = activeOrder ? findExistingClientForOrder(activeOrder) : undefined;

  // 4 Exact KPI Stats matching user's HTML
  const kpis = useMemo(() => {
    const totalAmount = state.orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const pendingCount = state.orders.filter((o) => !findExistingClientForOrder(o)).length;
    return {
      totalAmount,
      ordersCount: state.orders.length,
      clientsCount: state.clients.length,
      pendingCount,
    };
  }, [state.orders, state.clients.length, findExistingClientForOrder]);

  const buildClientRecordFromOrder = (order: Order, nextStatus: OrderStatus): Client => {
    const today = todayDate();
    const dateVal = (order.createdAt || '').slice(0, 10) || today;
    return {
      id: `cli-${Date.now()}`,
      name: order.clientName.trim(),
      phone: order.phone.trim(),
      whatsapp: order.phone.trim(),
      city: order.city.trim() || 'Agadir',
      address: order.address.trim() || order.city.trim() || 'Agadir',
      type: 'Particulier',
      creditLimit: 0,
      debt: 0,
      purchasesCount: 1,
      totalSpent: Number(order.total) || 0,
      loyaltyPoints: 0,
      rating: 5,
      notes: [`Site 1 - ${order.id}`, order.note ? order.note.trim() : '']
        .filter(Boolean)
        .join(' · '),
      commercialId: currentUser?.id || 'emp-1',
      lastPurchase: dateVal,
      history: [
        {
          date: dateVal,
          summary: `Commande Site 1 #${order.id}`,
          amount: Number(order.total) || 0,
          status: nextStatus,
          kind: 'commande',
        },
      ],
    };
  };

  /**
   * Automatic workflow transition:
   * - Clicking Vendu or Livré automatically registers the client (if missing)
   *   AND posts a confirmation message in the order chat (once).
   */
  const setStatutAuto = (o: Order, next: OrderStatus) => {
    if (!canEdit) return;
    if (next === 'Annulé') {
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((x) => (x.id === o.id ? { ...x, status: 'Annulé' } : x)),
      }));
      showToast(
        t(`Commande ${o.id} → Annulé`, `الطلب ${o.id} ← ملغى`, `Order ${o.id} → Cancelled`),
        'info'
      );
      return;
    }

    const nextIdx = getStepIndex(next);
    const shouldFinalize = nextIdx >= 3; // Vendu (3) or Livré (4)
    const existingClient = findExistingClientForOrder(o);
    let createdClient: Client | null = null;
    let addedConfirmMsg = false;

    if (shouldFinalize) {
      triggerBackup('Cloud Auto', 'Avant modification');
      if (!existingClient) {
        createdClient = buildClientRecordFromOrder(o, next);
      }
      const alreadyConfirmed = (o.messages || []).some((m) =>
        m.text.includes('تم تأكيد')
      );
      addedConfirmMsg = !alreadyConfirmed;
    }

    const linkedClientId = existingClient?.id || createdClient?.id || o.clientId;
    const confirmMsgText = `✅ تم تأكيد الكوموند ديالك ${o.clientName}، المجموع ${formatMAD(o.total)}. شكرا على الثقة ديالك فـ STE BELHAJ SUD 🔥`;

    setState((prev) => ({
      ...prev,
      clients: createdClient ? [createdClient, ...prev.clients] : prev.clients,
      orders: prev.orders.map((x) => {
        if (x.id !== o.id) return x;
        const nextMessages = addedConfirmMsg
          ? [
              ...(x.messages || []),
              {
                id: `m-auto-${Date.now()}`,
                sender: 'team' as const,
                author: 'STE BELHAJ SUD (Auto)',
                text: confirmMsgText,
                time: nowTimestamp().slice(11, 16),
              },
            ]
          : x.messages || [];
        return {
          ...x,
          status: next,
          clientId: linkedClientId,
          messages: nextMessages,
        };
      }),
    }));

    if (createdClient && addedConfirmMsg) {
      showToast(
        t(
          `✅ ${next} : Client ajouté + message de confirmation envoyé !`,
          `✅ ${translateTerm(next, language)} : الكليان تزاد أوتوماتيك + ميساج التأكيد تصيفط !`,
          `✅ ${next}: Client registered + confirmation sent!`
        ),
        'success'
      );
    } else if (createdClient) {
      showToast(
        t(
          `✅ ${next} : ${createdClient.name} ajouté automatiquement aux Clients !`,
          `✅ ${translateTerm(next, language)} : ${createdClient.name} تزاد أوتوماتيك لسجل الكليان !`,
          `✅ ${next}: ${createdClient.name} auto-added to Clients!`
        ),
        'success'
      );
    } else if (addedConfirmMsg) {
      showToast(
        t(
          `✅ ${next} : message de confirmation envoyé dans le chat !`,
          `✅ ${translateTerm(next, language)} : ميساج التأكيد تصيفط فـ الشات !`,
          `✅ ${next}: confirmation message posted!`
        ),
        'success'
      );
    } else {
      showToast(
        t(
          `Commande ${o.id} → ${next}`,
          `الطلب ${o.id} ← ${translateTerm(next, language)}`,
          `Order ${o.id} → ${translateTerm(next, language)}`
        ),
        'success'
      );
    }
  };

  const markContactedIfNew = (o: Order) => {
    if (!canEdit || o.status !== 'Nouveau') return;
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((x) =>
        x.id === o.id && x.status === 'Nouveau' ? { ...x, status: 'Contacté' } : x
      ),
    }));
    showToast(
      t(
        `Commande ${o.id} passée automatiquement à Contacté`,
        `الطلب ${o.id} تحول أوتوماتيك لـ Contacté`,
        `Order ${o.id} automatically set to Contacted`
      ),
      'info'
    );
  };

  const openEditModal = (o: Order) => {
    setEditForm({
      clientName: o.clientName || '',
      phone: o.phone || '',
      city: o.city || '',
      address: o.address || '',
      note: o.note || '',
    });
    setEditError('');
    setEditTarget(o);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const clientName = editForm.clientName.trim();
    const phone = editForm.phone.trim();
    if (!clientName || !phone) {
      setEditError(
        t(
          'Veuillez remplir le nom complet et le téléphone.',
          'المرجو إدخال الاسم الكامل ورقم الهاتف.',
          'Please fill in full name and phone number.'
        )
      );
      return;
    }
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === editTarget.id
          ? {
              ...o,
              clientName,
              phone,
              city: editForm.city.trim() || o.city,
              address: editForm.address.trim(),
              note: editForm.note.trim(),
            }
          : o
      ),
    }));
    setEditTarget(null);
    setEditError('');
    showToast(
      t('Infos du formulaire mises à jour ✅', 'تم حفظ التعديل بنجاح ✅', 'Form info updated ✅'),
      'success'
    );
  };

  const handleConfirmAddToClients = () => {
    if (!verifyTarget) return;
    const order = verifyTarget;
    const existing = findExistingClientForOrder(order);
    if (existing) {
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === order.id ? { ...o, clientId: existing.id } : o
        ),
      }));
      setVerifyTarget(null);
      showToast(
        t(
          `Ce client est déjà enregistré dans Clients (${existing.name}).`,
          `هاد الكليان راه مسجل أصلا فـ سجل الكليان (${existing.name}).`,
          `This client is already registered (${existing.name}).`
        ),
        'info'
      );
      return;
    }

    triggerBackup('Cloud Auto', 'Avant modification');

    const newClient = buildClientRecordFromOrder(order, order.status);

    setState((prev) => ({
      ...prev,
      clients: [newClient, ...prev.clients],
      orders: prev.orders.map((o) =>
        o.id === order.id ? { ...o, clientId: newClient.id } : o
      ),
    }));

    setVerifyTarget(null);
    showToast(
      t(
        `✅ ${newClient.name} a été ajouté au registre Clients.`,
        `✅ تم! ${newClient.name} تزاد لسجل الكليان.`,
        `✅ ${newClient.name} added to Clients.`
      ),
      'success'
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    triggerBackup('Cloud Auto', 'Avant modification');
    const deletedId = deleteTarget.id;
    const remaining = state.orders.filter((o) => o.id !== deletedId);
    setState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== deletedId),
    }));
    if (activeOrderId === deletedId) {
      setActiveOrderId(remaining[0]?.id || '');
    }
    setDeleteTarget(null);
    showToast(t('Commande supprimée', 'تم مسح الكوموند', 'Order deleted'), 'info');
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeOrder?.id, activeOrder?.messages?.length]);

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !msgText.trim()) return;
    const cleanText = msgText.trim();
    const autoContact = canEdit && activeOrder.status === 'Nouveau';
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === activeOrder.id
          ? {
              ...o,
              status: autoContact ? 'Contacté' : o.status,
              messages: [
                ...(o.messages || []),
                {
                  id: `m-${Date.now()}`,
                  sender: 'team',
                  author: currentUser?.name || 'STE BELHAJ SUD',
                  text: cleanText,
                  time: nowTimestamp().slice(11, 16),
                },
              ],
            }
          : o
      ),
    }));
    setMsgText('');
    if (autoContact) {
      showToast(
        t(
          `Statut passé automatiquement à Contacté`,
          `الحالة تحولات أوتوماتيك لـ Contacté`,
          `Status auto-updated to Contacted`
        ),
        'info'
      );
    }
  };

  const openClientProfile = (client: Client) => {
    setFocusTarget({ page: 'clients', id: client.id, query: client.name });
    setActivePage('clients');
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="mx-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-[22px] sm:text-[26px] font-bold text-[#0F2A4A] dark:text-white leading-tight text-start">
              {t('Commandes Site 1', 'طلبات الموقع 1', 'Site 1 Orders')}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#D0D8E8]">
              {t(
                'Commandes Site 1 • Commandes reçues depuis le formulaire produits',
                'طلبات الموقع 1 • كوموندات جاية من عرض المنتوجات',
                'Site 1 Orders • Orders received from the product showcase form'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] sm:w-[250px] sm:flex-none">
              <Search className="w-4 h-4 text-[#64748B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  'Chercher : nom, ville, n°...',
                  'قلب: سمية، مدينة، رقم...',
                  'Search: name, city, #id...'
                )}
                className="mx-input w-full ps-9 pe-3 py-2 text-xs sm:text-sm rounded-full"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrderStatus)}
              aria-label={t('Filtrer par statut', 'تصفية حسب الحالة', 'Filter by status')}
              className="mx-input px-3.5 py-2 text-xs sm:text-sm rounded-full"
            >
              <option value="ALL">
                {t('Tous les statuts', 'كاع الحالات', 'All statuses')}
              </option>
              {STATUS_LIST.map((st) => (
                <option key={st} value={st}>
                  {translateTerm(st, language)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Exact KPI Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl p-3.5 bg-[#FFF7ED] dark:bg-[#FF7A00]/20 border border-[#FED7AA] dark:border-[#FF7A00]/40">
            <p className="text-[11px] font-semibold text-[#9A3412] dark:text-[#FDBA74]">
              {t('Total Commandes Site 1', 'مجموع طلبات الموقع 1', 'Total Site 1 Orders')}
            </p>
            <p className="font-black text-lg sm:text-xl text-[#0F2A4A] dark:text-white tabular-nums mt-0.5">
              {formatMAD(kpis.totalAmount)}
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[#EFF6FF] dark:bg-[#1466A8]/40 border border-[#BFDBFE] dark:border-[#2FA8F0]/40">
            <p className="text-[11px] font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
              {t('Commandes', 'الكوموندات', 'Orders')}
            </p>
            <p className="font-black text-lg sm:text-xl text-[#0F2A4A] dark:text-white tabular-nums mt-0.5">
              {kpis.ordersCount}
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[#F0FDF4] dark:bg-emerald-600/20 border border-[#BBF7D0] dark:border-emerald-400/40">
            <p className="text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC]">
              {t('Clients Enregistrés', 'الكليان المسجلين', 'Registered Clients')}
            </p>
            <p className="font-black text-lg sm:text-xl text-[#0F2A4A] dark:text-white tabular-nums mt-0.5">
              {kpis.clientsCount}
            </p>
          </div>

          <div className="rounded-2xl p-3.5 bg-[#FEF2F2] dark:bg-red-600/20 border border-[#FECACA] dark:border-red-400/40">
            <p className="text-[11px] font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
              {t(
                "En attente d'enregistrement",
                'في انتظار التسجيل',
                'Pending registration'
              )}
            </p>
            <p className="font-black text-lg sm:text-xl text-[#0F2A4A] dark:text-white tabular-nums mt-0.5">
              {kpis.pendingCount}
            </p>
          </div>
        </div>
      </div>

      {/* Status Quick Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {(['ALL', ...STATUS_LIST] as const).map((s) => {
          const count =
            s === 'ALL'
              ? state.orders.length
              : state.orders.filter(
                  (o) => (o.status === 'Appelé' ? 'Contacté' : o.status) === s
                ).length;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                statusFilter === s
                  ? 'mx-btn-primary'
                  : 'bg-white dark:bg-[#0F3A66] border border-[#D6E2F0] dark:border-[#1B8FE0]/60 text-[#0F2A4A] dark:text-white hover:border-[#FF7A00]'
              }`}
            >
              {s === 'ALL'
                ? t(`Toutes (${count})`, `الكل (${count})`, `All (${count})`)
                : `${translateTerm(s, language)} (${count})`}
            </button>
          );
        })}
      </div>

      {/* Master-Detail Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-4 items-start">
        {/* LEFT: Orders List */}
        <div className="space-y-3 max-h-[calc(100vh-220px)] lg:overflow-y-auto pe-0.5">
          {filtered.length === 0 ? (
            <div className="mx-card p-8 text-center text-sm text-[#64748B] dark:text-[#D0D8E8]">
              {t('Aucune commande trouvée', 'ماكاين حتى كوموند', 'No orders found')}
            </div>
          ) : (
            filtered.map((o) => {
              const isSelected = activeOrder?.id === o.id;
              const isHighlighted = highlightedOrderId === o.id;
              const isRegistered = Boolean(findExistingClientForOrder(o));
              return (
                <div
                  key={o.id}
                  ref={(el) => {
                    orderRefs.current[o.id] = el;
                  }}
                  {...getSelectionGestureProps({
                    onToggle: () => toggleOrderSelection(o.id),
                    hasSelection: selectedOrderIds.length > 0,
                  })}
                  onClick={() => {
                    setHighlightedOrderId(null);
                    setActiveOrderId(o.id);
                  }}
                  className={`mx-card p-4 cursor-pointer transition-all hover:-translate-y-0.5 ${
                    isHighlighted
                      ? 'border-2 border-[#FF7A00] ring-2 ring-[#FF7A00]/30'
                      : isSelected
                        ? 'border-2 border-[#FF7A00] ring-2 ring-[#FF7A00]/15'
                        : 'hover:border-[#1B8FE0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {selectedOrderIds.length > 0 && (
                        <div className="pt-1.5 shrink-0">
                          <SelectCheckbox
                            checked={selectedOrderIds.includes(o.id)}
                            onToggle={() => toggleOrderSelection(o.id)}
                            label={t(`Sélectionner ${o.clientName}`, `تحديد ${o.clientName}`, `Select ${o.clientName}`)}
                          />
                        </div>
                      )}
                      <div className="w-10 h-10 rounded-full bg-[#0F2A4A] dark:bg-[#FF7A00] text-white flex items-center justify-center font-black text-base shrink-0">
                        {getInitial(o.clientName)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#0F2A4A] dark:text-white leading-tight truncate">
                          {o.clientName}{' '}
                          <span className="text-[11px] font-medium text-[#64748B] dark:text-white/70">
                            #{o.id}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#D0D8E8] mt-0.5 truncate">
                          {o.city} • {o.createdAt}
                        </p>
                        <p
                          className={`text-[11px] mt-1 font-bold flex items-center gap-1 ${
                            isRegistered
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : 'text-[#E67E22] dark:text-[#FDBA74]'
                          }`}
                        >
                          {isRegistered ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {t(
                                  'Enregistré dans Clients',
                                  'مسجل فـ سجل الكليان',
                                  'Registered in Clients'
                                )}
                              </span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {t(
                                  'Non enregistré — Formulaire Site 1',
                                  'ماشي مسجل - جاي من الفورميل',
                                  'Not registered — Site 1 Form'
                                )}
                              </span>
                            </>
                          )}
                        </p>
                        {o.messages && o.messages.length > 0 && (
                          <p className="text-[11px] text-blue-600 dark:text-[#7DD3FC] mt-0.5 truncate flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {o.messages.length}{' '}
                              {t('msg', 'رسائل', 'msg')} ·{' '}
                              {o.messages[o.messages.length - 1].text.slice(0, 26)}
                              {o.messages[o.messages.length - 1].text.length > 26 ? '…' : ''}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${getStatusBadgeClasses(o.status)}`}
                    >
                      {translateTerm(o.status, language)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#F1F5F9] dark:border-[#1B8FE0]/30 text-xs">
                    <span className="text-[#475569] dark:text-white/85 truncate">
                      {o.items.map((it, idx) => (
                        <React.Fragment key={idx}>
                          {it.qty}× {it.name}
                          {idx < o.items.length - 1 ? ' · ' : ''}
                        </React.Fragment>
                      ))}
                    </span>
                    <span className="font-black text-sm text-[#0F2A4A] dark:text-white tabular-nums shrink-0">
                      {formatMAD(o.total)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* RIGHT: Detail Panel */}
        <div className="mx-card overflow-hidden min-h-[540px]">
          {!activeOrder ? (
            <div className="p-12 text-center text-sm text-[#64748B] dark:text-[#D0D8E8]">
              {t(
                'Cliquez sur une commande pour voir tous les détails ici.',
                'كليكي على شي كوموند باش تشوف التفاصيل كاملة هنا.',
                'Click on an order to view full details here.'
              )}
            </div>
          ) : (
            <div>
              {/* Detail Header */}
              <div className="p-5 border-b border-[#E2EAF4] dark:border-[#1B8FE0]/40 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-[#0F2A4A] dark:bg-[#FF7A00] text-white flex items-center justify-center text-2xl font-black shrink-0">
                    {getInitial(activeOrder.clientName)}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-black text-lg sm:text-xl text-[#0F2A4A] dark:text-white leading-tight truncate">
                      {activeOrder.clientName}{' '}
                      <span className="text-sm font-semibold text-[#64748B] dark:text-white/70">
                        #{activeOrder.id}
                      </span>
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#D0D8E8] mt-1">
                      {translateTerm(activeOrder.source, language)} • {activeOrder.createdAt} •{' '}
                      {activeOrder.city}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${getStatusBadgeClasses(activeOrder.status)}`}
                      >
                        {translateTerm(activeOrder.status, language)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold ${
                          activeMatchedClient
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300'
                            : 'bg-orange-100 text-orange-700 dark:bg-orange-500/25 dark:text-orange-300'
                        }`}
                      >
                        {activeMatchedClient ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('Enregistré', 'مسجل', 'Registered')}</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>{t('Non enregistré', 'ماشي مسجل', 'Not registered')}</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {!activeMatchedClient && canCreateClient && (
                    <button
                      type="button"
                      onClick={() => setVerifyTarget(activeOrder)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors shadow-sm"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          'Vérifier + Ajouter aux Clients',
                          'تحقق + إضافة إلى الكليان',
                          'Verify + Add to Clients'
                        )}
                      </span>
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditModal(activeOrder)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{t('Modifier', 'تعديل', 'Edit')}</span>
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(activeOrder)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-red-600 hover:bg-red-700 text-white cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('Supprimer', 'مسح', 'Delete')}</span>
                    </button>
                  )}
                </div>

                {/* Automatic 5-Step Progress Stepper */}
                <div className="w-full pt-4 mt-1 border-t border-[#E2EAF4]/70 dark:border-[#1B8FE0]/30">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#D0D8E8] mb-2">
                    {t(
                      'Étapes automatiques — cliquez sur une étape :',
                      'المراحل - كليكي على أي مرحلة و هي كتكمل بوحدها :',
                      'Automatic workflow steps — click any step:'
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {AUTO_STEPS.map((step, idx) => {
                      const currentIdx = getStepIndex(activeOrder.status);
                      const isDone = activeOrder.status !== 'Annulé' && idx < currentIdx;
                      const isActive = activeOrder.status !== 'Annulé' && idx === currentIdx;
                      return (
                        <React.Fragment key={step}>
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => setStatutAuto(activeOrder, step)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                              canEdit ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
                            } ${
                              isDone
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : isActive
                                  ? 'bg-[#0F2A44] dark:bg-[#FF7A00] border-[#0F2A44] dark:border-[#FF7A00] text-white shadow-sm'
                                  : 'bg-white dark:bg-[#0F3A66] border-[#D6E2F0] dark:border-[#1B8FE0]/50 text-[#334155] dark:text-white hover:border-[#FF7A00]'
                            }`}
                          >
                            {isDone ? '✓ ' : ''}
                            {translateTerm(step, language)}
                          </button>
                          {idx < AUTO_STEPS.length - 1 && (
                            <span className="text-[#CBD5E1] dark:text-white/40 text-xs font-bold">
                              →
                            </span>
                          )}
                        </React.Fragment>
                      );
                    })}
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setStatutAuto(activeOrder, 'Annulé')}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                        canEdit ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
                      } ${
                        activeOrder.status === 'Annulé'
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'bg-red-50 dark:bg-red-500/20 border-red-200 dark:border-red-400/40 text-red-600 dark:text-red-300 hover:bg-red-100'
                      }`}
                    >
                      {translateTerm('Annulé', language)}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#D0D8E8] mt-2 leading-relaxed">
                    {t(
                      '💡 Cliquer sur Vendu (ou Livré) ajoute automatiquement le client au registre Clients, met à jour le statut et envoie le message de confirmation.',
                      '💡 إلا كليكيتي على Vendu، أوتوماتيك غادي : يزيد الكليان لسجل الكليان + يبدل الحالة + يصيفط ميساج تأكيد.',
                      '💡 Clicking Sold (or Delivered) automatically adds the client, updates status, and posts a confirmation message.'
                    )}
                  </p>
                </div>
              </div>

              {/* 2-Column Content */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
                {/* Client Info Card */}
                <div className="rounded-2xl p-4 bg-[#F8FAFC] dark:bg-[#0A2547]/80 border border-[#E2EAF4] dark:border-[#1B8FE0]/40 space-y-3">
                  <div className="flex items-center gap-2 font-black text-sm text-[#0F2A4A] dark:text-white">
                    <User className="w-4 h-4 text-[#FF7A00]" />
                    <span>
                      {t(
                        'Informations client — Formulaire Site 1',
                        'معلومات الكليان - من الفورميل ديال الموقع 1',
                        'Client info — Site 1 Form'
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-[#1976D2]" />
                      {activeOrder.phone}
                    </span>
                    <a
                      href={getWhatsAppHref(activeOrder.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markContactedIfNew(activeOrder)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-600/20"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <a
                      href={`tel:${activeOrder.phone}`}
                      onClick={() => markContactedIfNew(activeOrder)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600/10 text-blue-700 dark:bg-blue-500/25 dark:text-blue-300 text-xs font-bold hover:bg-blue-600/20"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {t('Appeler', 'اتصال', 'Call')}
                    </a>
                  </div>

                  <div className="flex items-start gap-2 text-xs sm:text-sm text-[#334155] dark:text-white/90">
                    <MapPin className="w-4 h-4 text-[#FF7A00] shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0">
                      <p className="break-words">{renderAddressWithLinks(activeOrder.address)}</p>
                      <p className="text-xs font-semibold text-[#64748B] dark:text-[#D0D8E8]">
                        {activeOrder.city}
                      </p>
                    </div>
                  </div>

                  {activeOrder.note && (
                    <div className="flex items-start gap-2 text-xs bg-amber-50 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-400/40 text-amber-900 dark:text-amber-100 p-2.5 rounded-xl">
                      <StickyNote className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="whitespace-pre-wrap">{activeOrder.note}</span>
                    </div>
                  )}

                  {/* Registration Status Callout */}
                  {!activeMatchedClient ? (
                    <div className="rounded-xl p-3.5 bg-orange-50 dark:bg-orange-500/20 border border-orange-200 dark:border-orange-400/40 text-xs text-orange-950 dark:text-orange-100 space-y-1">
                      <div className="flex items-center gap-1.5 font-extrabold">
                        <AlertTriangle className="w-4 h-4 text-[#E67E22] shrink-0" />
                        <span>
                          {t(
                            "Ce client n'est pas encore enregistré.",
                            'هاد الكليان مازال ماشي مسجل.',
                            'This client is not registered yet.'
                          )}
                        </span>
                      </div>
                      <p className="leading-relaxed">
                        {t(
                          'Sera enregistré automatiquement dès le passage à Vendu (ou cliquez sur « Vérifier + Ajouter aux Clients » maintenant).',
                          'مازال ماشي مسجل - غادي يتسجل أوتوماتيك ملي توصل لـ Vendu (أو كليكي على تحقق + إضافة إلى الكليان).',
                          'Will be auto-registered when marked Sold (or click "Verify + Add to Clients" now).'
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl p-3.5 bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/40 text-xs text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold">
                        <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                        <span>
                          {t(
                            'Ce client est enregistré dans le registre Clients.',
                            'هاد الكليان مسجل فـ سجل الكليان.',
                            'This client is registered in Clients.'
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openClientProfile(activeMatchedClient)}
                        className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        {t('Voir fiche', 'شوف الملف', 'View card')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Order Details Card */}
                <div className="rounded-2xl p-4 bg-[#F8FAFC] dark:bg-[#0A2547]/80 border border-[#E2EAF4] dark:border-[#1B8FE0]/40 space-y-3">
                  <div className="flex items-center gap-2 font-black text-sm text-[#0F2A4A] dark:text-white">
                    <ShoppingBag className="w-4 h-4 text-[#FF7A00]" />
                    <span>{t('Détails de la commande', 'تفاصيل الكوموند', 'Order details')}</span>
                  </div>

                  <div className="space-y-2 max-h-[180px] overflow-y-auto">
                    {activeOrder.items.map((it, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 bg-white dark:bg-[#0F3A66] border border-[#E2EAF4] dark:border-[#1B8FE0]/40 px-3 py-2.5 rounded-xl"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-[#0F2A4A] dark:text-white truncate">
                            {it.name}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#D0D8E8] tabular-nums">
                            {it.qty} × {formatMAD(it.unitPrice)}
                          </p>
                        </div>
                        <b className="text-xs sm:text-sm text-[#0F2A4A] dark:text-white tabular-nums shrink-0">
                          {formatMAD(it.qty * it.unitPrice)}
                        </b>
                      </div>
                    ))}
                  </div>

                  <div className="text-xs sm:text-sm space-y-1.5 pt-1">
                    <div className="flex justify-between text-[#475569] dark:text-[#D0D8E8]">
                      <span>{t('Sous-total', 'المجموع الجزئي', 'Subtotal')}</span>
                      <span className="tabular-nums">{formatMAD(activeOrder.subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-[#475569] dark:text-[#D0D8E8]">
                      <span>{t('Livraison', 'التوصيل', 'Delivery')}</span>
                      <span className="tabular-nums">{formatMAD(activeOrder.deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between font-black text-base text-[#0F2A4A] dark:text-white pt-2 border-t border-[#E2EAF4] dark:border-[#1B8FE0]/40">
                      <span>{t('Total', 'المجموع', 'Total')}</span>
                      <span className="tabular-nums text-[#FF7A00]">
                        {formatMAD(activeOrder.total)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E2EAF4] dark:border-[#1B8FE0]/30 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-[#334155] dark:text-white/90">
                      <CreditCard className="w-3.5 h-3.5 text-[#FF7A00]" />
                      <b>{activeOrder.paymentMethod || 'COD - عند التوصيل'}</b>
                    </div>

                    <select
                      value={activeOrder.status === 'Appelé' ? 'Contacté' : activeOrder.status}
                      disabled={!canEdit}
                      onChange={(e) => setStatutAuto(activeOrder, e.target.value as OrderStatus)}
                      className="mx-input w-full px-3 py-2.5 text-xs sm:text-sm font-semibold"
                    >
                      {STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {translateTerm(st, language)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Client Chat Panel */}
              <div className="px-5 pb-5">
                <div className="rounded-2xl border border-[#E2EAF4] dark:border-[#1B8FE0]/40 overflow-hidden bg-white dark:bg-[#0A2547]/70">
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E2EAF4] dark:border-[#1B8FE0]/30 bg-[#F8FAFC] dark:bg-[#050B14]/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageSquare className="w-4 h-4 text-[#FF7A00] shrink-0" />
                      <p className="font-black text-sm text-[#0F2A4A] dark:text-white truncate">
                        {t(
                          `Messages avec ${activeOrder.clientName}`,
                          `الرسائل مع ${activeOrder.clientName}`,
                          `Messages with ${activeOrder.clientName}`
                        )}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] bg-emerald-100 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 rounded-full font-bold shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {t('En ligne', 'متصل', 'Online')}
                    </span>
                  </div>

                  <div className="p-3.5 space-y-2.5 max-h-[260px] overflow-y-auto bg-[#F8FAFC] dark:bg-[#0A2547]/40">
                    {(activeOrder.messages || []).length === 0 ? (
                      <p className="text-center text-xs text-[#64748B] dark:text-white/60 py-8 leading-relaxed">
                        {t(
                          'Aucun message pour le moment. Dès que le client écrit depuis le site, le message apparaît ici.',
                          'ماكاين حتى ميساج دابا. ملي يصيفط ليك الكليان من الموقع، غادي يبان هنا نيشان.',
                          'No messages yet. Client messages from the site will appear here.'
                        )}
                      </p>
                    ) : (
                      (activeOrder.messages || []).map((m) => {
                        const isTeam = m.sender === 'team';
                        return (
                          <div
                            key={m.id}
                            className={`flex ${isTeam ? 'justify-end' : 'justify-start'}`}
                          >
                            <div className="max-w-[82%]">
                              <div
                                dir="auto"
                                className={`rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed shadow-xs ${
                                  isTeam
                                    ? 'bg-[#0F2A4A] dark:bg-[#FF7A00] text-white'
                                    : 'bg-white dark:bg-[#0F3A66] text-[#0F172A] dark:text-white border border-[#E2EAF4] dark:border-[#1B8FE0]/40'
                                }`}
                              >
                                {m.text}
                              </div>
                              <p
                                className={`text-[10px] text-[#64748B] dark:text-white/60 mt-1 ${
                                  isTeam ? 'text-end' : 'text-start'
                                }`}
                              >
                                {m.author ? `${m.author} · ` : ''}
                                {m.time || ''}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={sendMessage}
                    className="flex gap-2 p-3 border-t border-[#E2EAF4] dark:border-[#1B8FE0]/30 bg-white dark:bg-[#050B14]/60"
                  >
                    <input
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      placeholder={t(
                        'Écrire votre réponse ici...',
                        'كتب الجواب ديالك هنا...',
                        'Write your reply here...'
                      )}
                      className="mx-input flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-full"
                    />
                    <button
                      type="submit"
                      disabled={!msgText.trim()}
                      className="mx-btn-primary px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t('Envoyer', 'إرسال', 'Send')}</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* EDIT FORM INFOS MODAL ONLY */}
      {editTarget && (
        <ModalPortal
          onClose={() => setEditTarget(null)}
          ariaLabel={t(
            'Modifier les infos du formulaire',
            'تعديل معلومات الفورميل',
            'Edit form info'
          )}
          zIndexClass="z-[120]"
          overlayClassName="bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-[520px] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2EAF4] dark:border-[#1B8FE0]/40">
              <h3 className="font-black text-lg text-[#0F2A4A] dark:text-white">
                {t(
                  'Modifier les infos du formulaire',
                  'تعديل معلومات الفورميل',
                  'Edit form info'
                )}
              </h3>
              <ModalCloseButton onClick={() => setEditTarget(null)} />
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              {editError && (
                <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                  {editError}
                </div>
              )}

              <input
                value={editForm.clientName}
                onChange={(e) => setEditForm((f) => ({ ...f, clientName: e.target.value }))}
                placeholder={t('Nom complet *', 'الاسم الكامل *', 'Full name *')}
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
              <input
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder={t('Téléphone *', 'الهاتف *', 'Phone *')}
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
              <input
                value={editForm.city}
                onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))}
                placeholder={t('Ville', 'المدينة', 'City')}
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
              <input
                value={editForm.address}
                onChange={(e) => setEditForm((f) => ({ ...f, address: e.target.value }))}
                placeholder={t(
                  'Adresse complète',
                  'العنوان الكامل',
                  'Full address'
                )}
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
              <textarea
                rows={3}
                value={editForm.note}
                onChange={(e) => setEditForm((f) => ({ ...f, note: e.target.value }))}
                placeholder={t(
                  'Note / Remarque...',
                  'ملاحظة / تعليق...',
                  'Note / Remark...'
                )}
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />

              <button
                type="submit"
                className="mx-btn-primary w-full py-3 rounded-xl font-bold text-sm cursor-pointer"
              >
                {t('Enregistrer les modifications ✅', 'حفظ التعديل ✅', 'Save changes ✅')}
              </button>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* VERIFY + ADD TO CLIENTS MODAL */}
      {verifyTarget && (
        <ModalPortal
          onClose={() => setVerifyTarget(null)}
          ariaLabel={t(
            'Vérifier et ajouter aux Clients',
            'تحقق وإضافة إلى الكليان',
            'Verify and add to Clients'
          )}
          zIndexClass="z-[125]"
          overlayClassName="bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-[440px] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4] dark:border-[#1B8FE0]/40">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <h3 className="font-black text-base text-[#0F2A4A] dark:text-white">
                  {t(
                    'Vérifier avant ajout',
                    'واش فيريفيتي قبل الإضافة؟',
                    'Verify before adding'
                  )}
                </h3>
              </div>
              <ModalCloseButton onClick={() => setVerifyTarget(null)} />
            </div>

            <div className="rounded-2xl p-4 bg-[#F8FAFC] dark:bg-[#0A2547] border border-[#E2EAF4] dark:border-[#1B8FE0]/40 space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B] dark:text-[#D0D8E8]">
                  {t('Nom', 'السمية', 'Name')}
                </span>
                <b className="text-[#0F2A4A] dark:text-white text-end">{verifyTarget.clientName}</b>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B] dark:text-[#D0D8E8]">
                  {t('Téléphone', 'الهاتف', 'Phone')}
                </span>
                <b className="text-[#0F2A4A] dark:text-white tabular-nums">{verifyTarget.phone}</b>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B] dark:text-[#D0D8E8]">
                  {t('Ville', 'المدينة', 'City')}
                </span>
                <b className="text-[#0F2A4A] dark:text-white">{verifyTarget.city}</b>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B] dark:text-[#D0D8E8]">
                  {t('Commande', 'الكوموند', 'Order')}
                </span>
                <b className="text-[#FF7A00] tabular-nums">
                  #{verifyTarget.id} · {formatMAD(verifyTarget.total)}
                </b>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="mx-btn-outline flex-1 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmAddToClients}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors"
              >
                {t(
                  '✅ Ajouter aux Clients',
                  '✅ زيدو لسجل الكليان',
                  '✅ Add to Clients'
                )}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* DELETE CONFIRM MODAL */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title={t('Supprimer la commande ?', 'واش متأكد تمسح هاد الكوموند؟', 'Delete order?')}
        message={
          deleteTarget
            ? t(
                `La commande #${deleteTarget.id} (${deleteTarget.clientName}) sera supprimée.`,
                `سيتم مسح الكوموند #${deleteTarget.id} (${deleteTarget.clientName}).`,
                `Order #${deleteTarget.id} (${deleteTarget.clientName}) will be deleted.`
              )
            : ''
        }
        confirmLabel={t('Supprimer', 'مسح', 'Delete')}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <GlobalSelectionBar
        items={selectedOrderObjs.map((o) => ({ id: o.id, nom: o.clientName }))}
        pageLabel="Commandes Site 1"
        typeLabel="Commande"
        canDelete={canDelete}
        onDeleteConfirm={handleBulkDeleteOrders}
        onExport={handleBulkExportOrders}
        onClear={() => setSelectedOrderIds([])}
      />
    </div>
  );
};
