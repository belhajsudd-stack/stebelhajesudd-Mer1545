import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Edit3,
  Eye,
  Filter,
  MapPin,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { BusinessDocument, DeliveryStatus, DeliveryTask, DeliveryZone } from '../types';
import { todayDate } from './Brand';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { formatInvoiceDate } from '../utils/frenchNumbers';
import { getCompanyInfo } from '../utils/companyInfo';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  DELIVERY_STATUS_META,
  DeliveryVoucherSheet,
  getDisplayDeliveryNumber,
} from './DeliveryVoucherSheet';

type DeliveryMethodOption = NonNullable<DeliveryTask['method']>;
type CostBearerOption = NonNullable<DeliveryTask['costBearer']>;

const METHOD_OPTIONS: Array<{ value: DeliveryMethodOption; label: string }> = [
  { value: 'سيارة الشركة', label: 'سيارة الشركة' },
  { value: 'طاكسي', label: 'طاكسي' },
  { value: 'أمانة', label: 'أمانة' },
  { value: 'CTM', label: 'CTM' },
  { value: 'Retrait magasin', label: 'الزبون يجي للمحل (Retrait magasin 0 DH)' },
];

const BEARER_OPTIONS: CostBearerOption[] = ['الزبون', 'الشركة', 'مجاني'];

const STATUS_SELECT_OPTIONS: DeliveryStatus[] = [
  'Sorti',
  'En Route',
  'Livré',
  'En attente',
  'Annulé',
];

function fmtDH(val: number): string {
  const n = Math.round((Number(val) || 0) * 100) / 100;
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  })} درهم`;
}

function getTomorrowDate(todayStr: string): string {
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function resolveTaskDate(task: DeliveryTask, todayStr: string, tomorrowStr: string): string {
  if (task.deliveryDate && /^\d{4}-\d{2}-\d{2}/.test(task.deliveryDate)) {
    return task.deliveryDate.slice(0, 10);
  }
  return task.date === 'tomorrow' ? tomorrowStr : todayStr;
}

function getNextLivNumber(deliveries: DeliveryTask[], year: number): string {
  let maxSeq = 94;
  deliveries.forEach((d) => {
    const raw = d.deliveryNumber || d.bonNumber || '';
    const m = raw.match(/(\d+)/);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
  });
  return `LIV ${String(maxSeq + 1).padStart(6, '0')} / ${year}`;
}

export const DeliveryView: React.FC = () => {
  const { state, setState, currentUser, isOwner, focusTarget, clearFocusTarget, showToast } = useApp();
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const isDriver = currentUser?.role === 'driver';
  const today = todayDate();
  const tomorrow = useMemo(() => getTomorrowDate(today), [today]);

  const [highlightedDeliveryId, setHighlightedDeliveryId] = useState<string | null>(null);
  const deliveryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const formRef = useRef<HTMLFormElement | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCity, setFilterCity] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');

  // Form state ("توصيل جديد" / "تعديل توصيل")
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formNumber, setFormNumber] = useState('');
  const [formDate, setFormDate] = useState(today);
  const [formTime, setFormTime] = useState('15:00');
  const [formLinkedDocId, setFormLinkedDocId] = useState('');
  const [formClient, setFormClient] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formCity, setFormCity] = useState(() => state.settings.deliveryZones[0]?.city || 'Marrakech Centre');
  const [formDriver, setFormDriver] = useState('');
  const [formMethod, setFormMethod] = useState<DeliveryMethodOption>('سيارة الشركة');
  const [formPrice, setFormPrice] = useState<string>('0');
  const [formBearer, setFormBearer] = useState<CostBearerOption>('الزبون');
  const [formStatus, setFormStatus] = useState<DeliveryStatus>('Sorti');
  const [formItemsSummary, setFormItemsSummary] = useState('');
  const [formItems, setFormItems] = useState<Array<{ name: string; qty: number; unitPrice: number }>>([]);
  const [formNote, setFormNote] = useState('');

  // Zone add/edit modal
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<DeliveryZone | null>(null);
  const [zoneCity, setZoneCity] = useState('');
  const [zoneEta, setZoneEta] = useState('24h');
  const [zoneOption, setZoneOption] = useState('');
  const [zonePrice, setZonePrice] = useState<string>('50');
  const [deleteZoneTarget, setDeleteZoneTarget] = useState<DeliveryZone | null>(null);

  // Detail / Delete / Print modals
  const [viewingTask, setViewingTask] = useState<DeliveryTask | null>(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<DeliveryTask | null>(null);
  const [printingTask, setPrintingTask] = useState<{ task: DeliveryTask; deliveryNumber: string; displayDate: string } | null>(null);

  // Focus target highlighting (preserved from original DeliveryPage)
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'delivery') return;
    const matched =
      (focusTarget.id && state.deliveries.find((d) => d.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.deliveries.find((d) => d.clientName.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setHighlightedDeliveryId(matched.id);
    window.setTimeout(() => {
      deliveryRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.deliveries, clearFocusTarget]);

  // Automatic A4 print handling
  useEffect(() => {
    if (!printingTask) {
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
      if (!cancelled) setPrintingTask(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);

    const triggerPrint = () => {
      if (cancelled || printed) return;
      printed = true;
      try {
        window.print();
      } catch {
        // ignore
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
  }, [printingTask]);

  // Driver options (employees / chauffeurs)
  const driverOptions = useMemo(() => {
    const names = new Set<string>();
    state.workers
      .filter((w) => w.type === 'Chauffeur' || w.type === 'Employé' || w.type === 'Ouvrier' || w.type === 'Vendeur')
      .forEach((w) => w.name && names.add(w.name));
    state.deliveries.forEach((d) => d.driverName && names.add(d.driverName));
    if (names.size === 0) names.add('Hassan Amrani');
    return Array.from(names);
  }, [state.workers, state.deliveries]);

  // Undelivered BL / Factures for linking
  const linkableDocuments = useMemo(() => {
    return state.documents.filter(
      (doc) =>
        (doc.type === 'Bon Livraison' || doc.type === 'Facture') &&
        doc.partyType === 'Client' &&
        doc.deliveryStatus !== 'Livré'
    );
  }, [state.documents]);

  // Visible base deliveries (Driver sees today only)
  const baseDeliveries = useMemo(
    () =>
      isDriver
        ? state.deliveries.filter((d) => resolveTaskDate(d, today, tomorrow) === today)
        : state.deliveries,
    [state.deliveries, isDriver, today, tomorrow]
  );

  // Top 4 auto-calculated KPIs
  const kpiStats = useMemo(() => {
    const todayList = state.deliveries.filter(
      (d) => resolveTaskDate(d, today, tomorrow) === today && d.status !== 'Annulé'
    );
    const inRouteCount = state.deliveries.filter((d) => d.status === 'En Route').length;
    const deliveredTodayCount = todayList.filter((d) => d.status === 'Livré').length;
    const todayCostTotal = todayList.reduce((sum, d) => {
      if (d.costBearer === 'مجاني' || d.method === 'Retrait magasin') return sum;
      return sum + (Number(d.priceTotal) || 0);
    }, 0);
    return {
      todayCount: todayList.length,
      inRouteCount,
      deliveredTodayCount,
      todayCostTotal,
    };
  }, [state.deliveries, today, tomorrow]);

  // Filtered deliveries list
  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseDeliveries.filter((d) => {
      const taskDate = resolveTaskDate(d, today, tomorrow);
      if (filterDate && taskDate !== filterDate) return false;
      if (filterCity !== 'ALL' && d.city.toLowerCase() !== filterCity.toLowerCase()) return false;
      if (filterStatus !== 'ALL' && d.status !== filterStatus) return false;
      if (q) {
        const hay = [
          d.clientName,
          d.bonNumber,
          d.deliveryNumber,
          d.linkedDocNumber,
          d.driverName,
          d.phone,
          d.city,
          d.address,
          d.itemsSummary,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseDeliveries, filterDate, filterCity, filterStatus, searchQuery, today, tomorrow]);

  const hasFilters = Boolean(searchQuery.trim()) || filterCity !== 'ALL' || filterStatus !== 'ALL' || Boolean(filterDate);

  const resetFilters = () => {
    setSearchQuery('');
    setFilterCity('ALL');
    setFilterStatus('ALL');
    setFilterDate('');
  };

  // Match zone price by city name
  const getZonePriceForCity = (cityName: string): number => {
    const lower = cityName.trim().toLowerCase();
    const matched = state.settings.deliveryZones.find(
      (z) => z.city.trim().toLowerCase() === lower || lower.includes(z.city.trim().toLowerCase())
    );
    return matched ? Number(matched.price) || 0 : 0;
  };

  const resetForm = () => {
    const defaultZone = state.settings.deliveryZones[0];
    setEditingId(null);
    setFormNumber(getNextLivNumber(state.deliveries, Number(today.slice(0, 4)) || 2026));
    setFormDate(today);
    setFormTime('15:00');
    setFormLinkedDocId('');
    setFormClient('');
    setFormPhone('');
    setFormAddress('');
    setFormCity(defaultZone?.city || 'Marrakech Centre');
    setFormDriver(driverOptions[0] || 'Hassan Amrani');
    setFormMethod('سيارة الشركة');
    setFormPrice(String(defaultZone?.price ?? 20));
    setFormBearer('الزبون');
    setFormStatus('Sorti');
    setFormItemsSummary('');
    setFormItems([]);
    setFormNote('');
  };

  const openNewForm = () => {
    resetForm();
    setFormOpen(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const openEditForm = (task: DeliveryTask) => {
    setViewingTask(null);
    setEditingId(task.id);
    setFormNumber(getDisplayDeliveryNumber(task));
    setFormDate(resolveTaskDate(task, today, tomorrow));
    setFormTime(task.scheduledTime || '15:00');
    setFormLinkedDocId(task.linkedDocId || '');
    setFormClient(task.clientName || '');
    setFormPhone(task.phone || '');
    setFormAddress(task.address || '');
    setFormCity(task.city || state.settings.deliveryZones[0]?.city || '');
    setFormDriver(task.driverName || driverOptions[0] || '');
    setFormMethod(task.method || 'سيارة الشركة');
    setFormPrice(String(task.priceTotal ?? 0));
    setFormBearer(task.costBearer || 'الزبون');
    setFormStatus(task.status);
    setFormItemsSummary(task.itemsSummary || '');
    setFormItems(task.items || []);
    setFormNote(task.note || '');
    setFormOpen(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleSelectLinkedDoc = (docId: string) => {
    setFormLinkedDocId(docId);
    if (!docId) return;
    const doc: BusinessDocument | undefined = state.documents.find((d) => d.id === docId);
    if (!doc) return;
    setFormClient(doc.partyName || '');
    setFormPhone(doc.phone || '');
    setFormAddress(doc.address || '');
    if (doc.city) {
      setFormCity(doc.city);
      const zoneRate = getZonePriceForCity(doc.city);
      if (zoneRate > 0 || doc.deliveryFee > 0) {
        setFormPrice(String(doc.deliveryFee > 0 ? doc.deliveryFee : zoneRate));
      }
    }
    const items = (doc.items || []).map((it) => ({
      name: it.name,
      qty: Number(it.qty) || 1,
      unitPrice: Number(it.unitPrice) || 0,
    }));
    setFormItems(items);
    setFormItemsSummary(items.map((it) => `${it.name} x ${it.qty}`).join(', '));
    if (doc.driverName) setFormDriver(doc.driverName);
  };

  const handleCityChange = (nextCity: string) => {
    setFormCity(nextCity);
    if (formMethod === 'Retrait magasin' || formBearer === 'مجاني') {
      setFormPrice('0');
    } else {
      setFormPrice(String(getZonePriceForCity(nextCity)));
    }
  };

  const handleMethodChange = (nextMethod: DeliveryMethodOption) => {
    setFormMethod(nextMethod);
    if (nextMethod === 'Retrait magasin') {
      setFormPrice('0');
      setFormBearer('مجاني');
    } else if (Number(formPrice) === 0 && formBearer !== 'مجاني') {
      setFormPrice(String(getZonePriceForCity(formCity)));
    }
  };

  const handleBearerChange = (nextBearer: CostBearerOption) => {
    setFormBearer(nextBearer);
    if (nextBearer === 'مجاني') {
      setFormPrice('0');
    } else if (formMethod !== 'Retrait magasin' && Number(formPrice) === 0) {
      setFormPrice(String(getZonePriceForCity(formCity)));
    }
  };

  const saveDelivery = (shouldPrintAfter: boolean) => {
    if (!formClient.trim()) {
      showToast('يرجى إدخال اسم العميل', 'error');
      return;
    }

    const linkedDoc = formLinkedDocId
      ? state.documents.find((d) => d.id === formLinkedDocId)
      : undefined;
    const linkedDocNum = linkedDoc
      ? formatDocNumberDisplay(linkedDoc.type, linkedDoc.number, linkedDoc.date)
      : undefined;

    const cleanPrice =
      formMethod === 'Retrait magasin' || formBearer === 'مجاني'
        ? 0
        : Math.max(0, Number(String(formPrice).replace(',', '.')) || 0);

    const isTomorrow = formDate === tomorrow;
    const matchedWorker = state.workers.find((w) => w.name === formDriver);

    const record: DeliveryTask = {
      id: editingId || `del-${Date.now()}`,
      deliveryNumber: formNumber.trim() || getNextLivNumber(state.deliveries, Number(formDate.slice(0, 4)) || 2026),
      bonNumber: linkedDocNum || formNumber.trim() || `BL ${Date.now().toString().slice(-6)}`,
      linkedDocId: linkedDoc?.id,
      linkedDocNumber: linkedDocNum,
      clientName: formClient.trim(),
      phone: formPhone.trim(),
      city: formCity.trim() || 'Marrakech Centre',
      address: formAddress.trim(),
      itemsSummary: formItemsSummary.trim() || '—',
      items: formItems.length > 0 ? formItems : undefined,
      scheduledTime: formTime || '15:00',
      date: isTomorrow ? 'tomorrow' : 'today',
      deliveryDate: formDate || today,
      driverId: matchedWorker?.id || 'drv-1',
      driverName: formDriver.trim() || 'Hassan Amrani',
      method: formMethod,
      costBearer: formBearer,
      note: formNote.trim() || undefined,
      status: formStatus,
      priceTotal: cleanPrice,
    };

    setState((prev) => {
      const nextDeliveries = editingId
        ? prev.deliveries.map((d) => (d.id === editingId ? record : d))
        : [record, ...prev.deliveries];
      const nextDocs = linkedDoc
        ? prev.documents.map((doc) =>
            doc.id === linkedDoc.id
              ? { ...doc, deliveryStatus: formStatus, driverName: record.driverName }
              : doc
          )
        : prev.documents;
      return { ...prev, deliveries: nextDeliveries, documents: nextDocs };
    });

    showToast(editingId ? 'تم تحديث بيانات التوصيل بنجاح' : 'تم حفظ التوصيل بنجاح', 'success');
    setFormOpen(false);
    resetForm();

    if (shouldPrintAfter) {
      window.setTimeout(() => {
        setPrintingTask({
          task: record,
          deliveryNumber: getDisplayDeliveryNumber(record),
          displayDate: record.deliveryDate || today,
        });
      }, 120);
    }
  };

  const setStatus = (id: string, status: DeliveryStatus) => {
    setState((prev) => ({
      ...prev,
      deliveries: prev.deliveries.map((d) => (d.id === id ? { ...d, status } : d)),
    }));
    const meta = DELIVERY_STATUS_META[status];
    showToast(`تم تحديث حالة التوصيل: ${meta.ar}`, 'success');
  };

  const handleConfirmDeleteTask = () => {
    if (!deleteTaskTarget) return;
    setState((prev) => ({
      ...prev,
      deliveries: prev.deliveries.filter((d) => d.id !== deleteTaskTarget.id),
    }));
    if (viewingTask?.id === deleteTaskTarget.id) setViewingTask(null);
    setDeleteTaskTarget(null);
    showToast('تم حذف التوصيل', 'success');
  };

  // Zone CRUD (live-reflected in "توصيل جديد" form)
  const openAddZoneModal = () => {
    setEditingZone(null);
    setZoneCity('');
    setZoneEta('24h');
    setZoneOption('');
    setZonePrice('50');
    setZoneModalOpen(true);
  };

  const openEditZoneModal = (z: DeliveryZone) => {
    setEditingZone(z);
    setZoneCity(z.city);
    setZoneEta(z.eta || '24h');
    setZoneOption(z.freeOptionLabel || '');
    setZonePrice(String(z.price ?? 0));
    setZoneModalOpen(true);
  };

  const handleSaveZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneCity.trim()) {
      showToast('يرجى إدخال اسم المدينة أو المنطقة', 'error');
      return;
    }
    const priceNum = Math.max(0, Number(String(zonePrice).replace(',', '.')) || 0);
    setState((prev) => {
      const zones = prev.settings.deliveryZones;
      const nextZones = editingZone
        ? zones.map((z) =>
            z.id === editingZone.id
              ? {
                  ...z,
                  city: zoneCity.trim(),
                  eta: zoneEta.trim() || '24h',
                  freeOptionLabel: zoneOption.trim() || undefined,
                  price: priceNum,
                }
              : z
          )
        : [
            ...zones,
            {
              id: `z-${Date.now()}`,
              city: zoneCity.trim(),
              eta: zoneEta.trim() || '24h',
              freeOptionLabel: zoneOption.trim() || undefined,
              price: priceNum,
            },
          ];
      return { ...prev, settings: { ...prev.settings, deliveryZones: nextZones } };
    });
    showToast(editingZone ? 'تم تعديل سعر التوصيل بنجاح' : 'تمت إضافة المدينة بنجاح', 'success');
    setZoneModalOpen(false);
  };

  const handleConfirmDeleteZone = () => {
    if (!deleteZoneTarget) return;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        deliveryZones: prev.settings.deliveryZones.filter((z) => z.id !== deleteZoneTarget.id),
      },
    }));
    setDeleteZoneTarget(null);
    showToast('تم حذف المدينة', 'success');
  };

  const openPrintForTask = (task: DeliveryTask) => {
    setViewingTask(null);
    setPrintingTask({
      task,
      deliveryNumber: getDisplayDeliveryNumber(task),
      displayDate: resolveTaskDate(task, today, tomorrow),
    });
  };

  return (
    <div dir="rtl" className="space-y-5 text-right">
      {/* Header + New Delivery Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            {isDriver ? 'توصيلات اليوم' : 'التوصيل والمناطق بالمغرب'}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            {isDriver
              ? 'توصيلات اليوم فقط (دون أسعار أو توصيلات الغد)'
              : 'إدارة التوصيلات، ربطها بوثائق BL والفواتير، وأسعار التوصيل حسب المدينة'}
          </p>
        </div>

        {!isDriver && (
          <button
            type="button"
            onClick={openNewForm}
            className="mx-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>توصيل جديد</span>
          </button>
        )}
      </div>

      {/* 1. Top 4 Auto-Calculated Summary Cards */}
      <div className={`grid grid-cols-2 ${isDriver ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3 sm:gap-4`}>
        <div className="mx-card p-4 sm:p-5 border-t-4 border-t-[#0F2A4A]">
          <div className="text-xs font-semibold text-[#64748B]">توصيلات اليوم</div>
          <div className="text-2xl font-extrabold tabular-nums text-[#0F2A4A] mt-1.5">
            {kpiStats.todayCount}
          </div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">توصيلات مبرمجة</div>
        </div>

        <div className="mx-card p-4 sm:p-5 border-t-4 border-t-[#FF7A00]">
          <div className="text-xs font-semibold text-[#64748B]">في الطريق</div>
          <div className="text-2xl font-extrabold tabular-nums text-[#FF7A00] mt-1.5">
            {kpiStats.inRouteCount}
          </div>
          <div className="text-[11px] font-semibold text-[#C2410C] mt-0.5">جاري التوصيل الآن</div>
        </div>

        <div className="mx-card p-4 sm:p-5 border-t-4 border-t-emerald-600">
          <div className="text-xs font-semibold text-[#64748B]">تم التوصيل اليوم</div>
          <div className="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1.5">
            {kpiStats.deliveredTodayCount}
          </div>
          <div className="text-[11px] font-semibold text-emerald-700/85 mt-0.5">مكتملة بنجاح</div>
        </div>

        {!isDriver && (
          <div className="mx-card p-4 sm:p-5 border-t-4 border-t-[#0F172A] bg-[#0F2A4A] text-white">
            <div className="text-xs font-semibold text-white/80">إجمالي تكلفة التوصيل اليوم</div>
            <div className="text-2xl font-extrabold tabular-nums text-[#FFB26B] mt-1.5">
              {fmtDH(kpiStats.todayCostTotal)}
            </div>
            <div className="text-[11px] font-semibold text-white/75 mt-0.5">محسوب تلقائياً</div>
          </div>
        )}
      </div>

      {/* 2. Collapsible Form: "توصيل جديد" */}
      {formOpen && !isDriver && (
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            saveDelivery(false);
          }}
          className="mx-card border-2 border-[#FF7A00]/30 p-5 sm:p-6 space-y-4 shadow-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E2EAF4] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF4E8] text-[#FF7A00] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F2A4A]">
                  {editingId ? 'تعديل توصيل' : 'توصيل جديد'}
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  اختر وثيقة BL أو فاتورة لملء بيانات العميل والمنتجات تلقائياً
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              aria-label="إغلاق"
              className="w-8 h-8 rounded-lg border border-[#E2EAF4] hover:bg-[#F2F6FC] text-[#475569] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Row 1: Number | Date & Time | Linked Doc */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">رقم التوصيل</span>
              <input
                type="text"
                value={formNumber}
                onChange={(e) => setFormNumber(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-bold tabular-nums"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#0F2A4A]">التاريخ</span>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="mx-input w-full px-2.5 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#0F2A4A]">الوقت</span>
                <input
                  type="time"
                  value={formTime}
                  onChange={(e) => setFormTime(e.target.value)}
                  className="mx-input w-full px-2.5 py-2 text-xs tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">الوثيقة المرتبطة (BL / فاتورة)</span>
              <select
                value={formLinkedDocId}
                onChange={(e) => handleSelectLinkedDoc(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs font-semibold"
              >
                <option value="">— اختيار يدوي أو اختر وثيقة —</option>
                {linkableDocuments.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {formatDocNumberDisplay(doc.type, doc.number, doc.date)} — {doc.partyName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Row 2: Client | Phone | Full Address */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">العميل <span className="text-red-500">*</span></span>
              <input
                type="text"
                required
                value={formClient}
                onChange={(e) => setFormClient(e.target.value)}
                placeholder="مثال: Garage Atlas Marrakech"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">الهاتف</span>
              <input
                type="text"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="06 XX XX XX XX"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm tabular-nums"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">العنوان الكامل</span>
              <input
                type="text"
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="Marrakech - Sidi Ghanem, Rue 13, Lot 19"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>
          </div>

          {/* Row 3: City/Zone | Driver | Method */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">المدينة / المنطقة</span>
              <select
                value={formCity}
                onChange={(e) => handleCityChange(e.target.value)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-semibold"
              >
                {state.settings.deliveryZones.map((z) => (
                  <option key={z.id} value={z.city}>
                    {z.city} ({fmtDH(z.price)})
                  </option>
                ))}
                {!state.settings.deliveryZones.some((z) => z.city === formCity) && formCity && (
                  <option value={formCity}>{formCity}</option>
                )}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">السائق / الموصل</span>
              <input
                type="text"
                list="delivery-drivers-list"
                value={formDriver}
                onChange={(e) => setFormDriver(e.target.value)}
                placeholder="Hassan Amrani"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
              <datalist id="delivery-drivers-list">
                {driverOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">وسيلة التوصيل</span>
              <select
                value={formMethod}
                onChange={(e) => handleMethodChange(e.target.value as DeliveryMethodOption)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-semibold"
              >
                {METHOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Row 4: Cost | Bearer | Status */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">تكلفة التوصيل</span>
              <div className="relative flex items-center">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="mx-input w-full ps-3 pe-14 py-2 text-sm font-extrabold text-[#0F2A4A] tabular-nums"
                />
                <span className="pointer-events-none absolute left-3 text-xs font-bold text-[#FF7A00]">
                  درهم
                </span>
              </div>
            </label>

            <div className="space-y-1">
              <span className="block text-xs font-bold text-[#0F2A4A]">من يتحمل التكلفة ؟</span>
              <div className="grid grid-cols-3 gap-1.5">
                {BEARER_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleBearerChange(opt)}
                    className={`py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                      formBearer === opt
                        ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#C2410C]'
                        : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFD]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">حالة التوصيل</span>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as DeliveryStatus)}
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm font-semibold"
              >
                {STATUS_SELECT_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {DELIVERY_STATUS_META[st].ar}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Items Summary + Note for driver */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">المنتجات (تُملأ تلقائياً من الوثيقة أو يدوياً)</span>
              <input
                type="text"
                value={formItemsSummary}
                onChange={(e) => setFormItemsSummary(e.target.value)}
                placeholder="مثال: SAE 40 (4L) x 10, 10W-40 (5L) x 5"
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#0F2A4A]">ملاحظة للسائق</span>
              <input
                type="text"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder='مثال: "عيط للزبون قبل ما توصل بـ 30 دقيقة"'
                className="mx-input w-full px-3 py-2 text-xs sm:text-sm"
              />
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E2EAF4]">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFD] text-[#0F2A4A] text-xs sm:text-sm font-bold cursor-pointer"
            >
              حفظ التوصيل
            </button>
            <button
              type="button"
              onClick={() => saveDelivery(true)}
              className="mx-btn-primary px-5 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>حفظ و طباعة وصل التوصيل</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. Filters Bar */}
      <div className="mx-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#94A3B8] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالعميل، رقم BL / LIV، الهاتف أو السائق..."
            className="mx-input w-full pe-3 ps-9 py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <select
            value={filterCity}
            onChange={(e) => setFilterCity(e.target.value)}
            aria-label="فلتر بالمدينة"
            className="mx-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">جميع المدن</option>
            {state.settings.deliveryZones.map((z) => (
              <option key={z.id} value={z.city}>
                {z.city}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="فلتر بالحالة"
            className="mx-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">جميع الحالات</option>
            {STATUS_SELECT_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {DELIVERY_STATUS_META[st].ar}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            aria-label="فلتر بالتاريخ"
            className="mx-input px-2.5 py-2 text-xs tabular-nums"
          />

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F2F6FC] text-[#475569] text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> إعادة ضبط
            </button>
          )}
        </div>
      </div>

      {/* Deliveries Cards Grid */}
      {filteredDeliveries.length === 0 ? (
        <div className="mx-card py-10 px-4 text-center space-y-2">
          <Truck className="w-9 h-9 text-[#94A3B8] mx-auto" />
          <div className="text-sm font-bold text-[#0F2A4A]">لا توجد توصيلات مطابقة</div>
          <p className="text-xs text-[#64748B]">جرّب تغيير الفلاتر أو إضافة توصيل جديد</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDeliveries.map((d) => {
            const taskDate = resolveTaskDate(d, today, tomorrow);
            const livNumber = getDisplayDeliveryNumber(d);
            const statusMeta = DELIVERY_STATUS_META[d.status] || DELIVERY_STATUS_META['Sorti'];
            const cleanTel = (d.phone || '').replace(/[^\d+]/g, '');

            return (
              <div
                key={d.id}
                ref={(el) => {
                  deliveryRefs.current[d.id] = el;
                }}
                onClick={() => highlightedDeliveryId === d.id && setHighlightedDeliveryId(null)}
                className={`mx-card p-4 sm:p-5 space-y-3 transition-all ${
                  highlightedDeliveryId === d.id ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40' : ''
                }`}
              >
                {/* Top row: Doc N° / Time / Price */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#1A3A7A] tabular-nums">
                      <Truck className="w-3.5 h-3.5 shrink-0" />
                      <span>{livNumber}</span>
                      {d.linkedDocNumber && (
                        <span className="text-[#64748B] font-semibold">({d.linkedDocNumber})</span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[#475569]">
                        · <Clock className="w-3 h-3" /> {formatInvoiceDate(taskDate)} {d.scheduledTime}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#0F2A4A] leading-snug">
                      {d.clientName}
                    </h3>
                    <div className="text-xs text-[#64748B] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#FF7A00]" />
                      <span className="truncate">{d.city}{d.address ? ` — ${d.address}` : ''}</span>
                    </div>
                    {d.phone && (
                      <div className="text-xs text-[#475569] tabular-nums flex items-center gap-1">
                        <Phone className="w-3 h-3 shrink-0" /> {d.phone}
                      </div>
                    )}
                  </div>

                  <div className="text-end shrink-0 space-y-1">
                    {!isDriver && (
                      <div className="text-base font-extrabold tabular-nums text-[#0F2A4A]">
                        {d.costBearer === 'مجاني' ? 'مجاني' : fmtDH(d.priceTotal)}
                      </div>
                    )}
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${statusMeta.badgeClass}`}>
                      {statusMeta.ar}
                    </span>
                  </div>
                </div>

                {/* Products & Driver */}
                <div className="rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] px-3 py-2 text-xs space-y-1">
                  <div className="font-semibold text-[#1E293B] break-words">
                    {d.itemsSummary || '—'}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3" /> السائق: <strong className="text-[#0F2A4A]">{d.driverName}</strong>
                    </span>
                    <span>الوسيلة: <strong>{d.method || 'سيارة الشركة'}</strong></span>
                    {!isDriver && d.costBearer && (
                      <span>التكلفة على: <strong>{d.costBearer}</strong></span>
                    )}
                  </div>
                  {d.note && (
                    <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-1">
                      ملاحظة: {d.note}
                    </div>
                  )}
                </div>

                {/* 3-step Clickable Status Buttons */}
                <div className="flex items-center gap-2">
                  {(['Sorti', 'En Route', 'Livré'] as DeliveryStatus[]).map((st) => {
                    const active = d.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(d.id, st)}
                        className={`flex-1 py-2 rounded-full text-[11.5px] font-bold transition cursor-pointer ${
                          active
                            ? 'mx-btn-primary shadow-2xs'
                            : 'bg-[#F2F6FC] text-[#0F2A4A] hover:bg-[#E2EAF4]'
                        }`}
                      >
                        {DELIVERY_STATUS_META[st].ar}
                      </button>
                    );
                  })}
                </div>

                {/* Card Actions: Voir / Modifier / Imprimer / Appeler */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewingTask(d)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> عرض
                    </button>
                    {!isDriver && (
                      <button
                        type="button"
                        onClick={() => openEditForm(d)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> تعديل
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openPrintForTask(d)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#FFF4E8] hover:border-[#FF7A00] text-[#FF7A00] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> طباعة الوصل
                    </button>
                  </div>

                  {cleanTel && (
                    <a
                      href={`tel:${cleanTel}`}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5" /> اتصال بالعميل
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Editable Delivery Rates by City Table (hidden from driver) */}
      {!isDriver && (
        <div className="mx-card p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
                أسعار التوصيل حسب المدينة
              </h2>
              <p className="text-[11.5px] text-[#64748B]">
                أي تعديل أو إضافة مدينة هنا يُطبق مباشرة في نموذج "توصيل جديد"
              </p>
            </div>
            <button
              type="button"
              onClick={openAddZoneModal}
              className="mx-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> إضافة مدينة
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-[#E2EAF4] bg-[#F8FAFD] text-[#64748B]">
                  <th className="py-2.5 px-3 font-bold rounded-tr-xl">المدينة / المنطقة</th>
                  <th className="py-2.5 px-3 font-bold">المدة</th>
                  <th className="py-2.5 px-3 font-bold">خيار</th>
                  <th className="py-2.5 px-3 text-left font-bold">السعر (درهم)</th>
                  <th className="py-2.5 px-3 text-center font-bold rounded-tl-xl">إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {state.settings.deliveryZones.map((z) => (
                  <tr key={z.id} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFD]">
                    <td className="py-2.5 px-3 font-bold text-[#0F2A4A]">{z.city}</td>
                    <td className="py-2.5 px-3 text-[#475569]">{z.eta}</td>
                    <td className="py-2.5 px-3 text-[#1A3A7A]">{z.freeOptionLabel || '—'}</td>
                    <td className="py-2.5 px-3 text-left font-extrabold tabular-nums text-[#FF7A00]">
                      {fmtDH(z.price)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditZoneModal(z)}
                          title="تعديل"
                          className="p-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => setDeleteZoneTarget(z)}
                            title="حذف"
                            className="p-1.5 rounded-lg border border-[#E2EAF4] bg-white hover:bg-red-50 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delivery Detail Modal */}
      {viewingTask && (
        <ModalPortal
          onClose={() => setViewingTask(null)}
          ariaLabel="تفاصيل التوصيل"
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 bg-[#F8FAFD]">
              <div>
                <h3 className="text-base font-extrabold text-[#0F2A4A]">
                  {getDisplayDeliveryNumber(viewingTask)}
                </h3>
                <div className="text-[11px] text-[#64748B] tabular-nums">
                  {formatInvoiceDate(resolveTaskDate(viewingTask, today, tomorrow))} — {viewingTask.scheduledTime}
                </div>
              </div>
              <ModalCloseButton onClick={() => setViewingTask(null)} label="إغلاق" />
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                  <div className="text-[10.5px] text-[#64748B]">العميل</div>
                  <div className="font-bold text-[#0F2A4A] mt-0.5">{viewingTask.clientName}</div>
                </div>
                <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                  <div className="text-[10.5px] text-[#64748B]">الهاتف</div>
                  <div className="font-bold text-[#0F2A4A] mt-0.5 tabular-nums">{viewingTask.phone || '—'}</div>
                </div>
                <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3 col-span-2">
                  <div className="text-[10.5px] text-[#64748B]">العنوان الكامل</div>
                  <div className="font-bold text-[#0F2A4A] mt-0.5">{viewingTask.city} — {viewingTask.address || '—'}</div>
                </div>
                <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3">
                  <div className="text-[10.5px] text-[#64748B]">السائق / الوسيلة</div>
                  <div className="font-bold text-[#0F2A4A] mt-0.5">{viewingTask.driverName} · {viewingTask.method || 'سيارة الشركة'}</div>
                </div>
                {!isDriver && (
                  <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3">
                    <div className="text-[10.5px] text-[#9A3412]">تكلفة التوصيل</div>
                    <div className="font-extrabold text-[#C2410C] mt-0.5 tabular-nums">
                      {viewingTask.costBearer === 'مجاني' ? 'مجاني' : fmtDH(viewingTask.priceTotal)}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E2EAF4] bg-white p-3">
                <div className="text-[10.5px] font-bold text-[#64748B] mb-1">المنتجات</div>
                <div className="text-sm text-[#0F2A4A]">{viewingTask.itemsSummary || '—'}</div>
              </div>

              {viewingTask.note && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 font-semibold">
                  ملاحظة للسائق: {viewingTask.note}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex flex-wrap items-center justify-between gap-2">
              {!isDriver ? (
                <button
                  type="button"
                  onClick={() => setDeleteTaskTarget(viewingTask)}
                  className="px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                {!isDriver && (
                  <button
                    type="button"
                    onClick={() => openEditForm(viewingTask)}
                    className="mx-btn-outline px-3.5 py-2 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> تعديل
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openPrintForTask(viewingTask)}
                  className="mx-btn-primary px-4 py-2 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> طباعة الوصل
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Add / Edit City Zone Modal */}
      {zoneModalOpen && (
        <ModalPortal
          onClose={() => setZoneModalOpen(false)}
          ariaLabel={editingZone ? 'تعديل مدينة' : 'إضافة مدينة'}
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveZone}
            className="mx-card w-full max-w-md overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between bg-[#F8FAFD]">
              <h3 className="text-base font-extrabold text-[#0F2A4A]">
                {editingZone ? 'تعديل سعر المدينة' : 'إضافة مدينة / منطقة جديدة'}
              </h3>
              <ModalCloseButton onClick={() => setZoneModalOpen(false)} label="إغلاق" />
            </div>
            <div className="p-5 space-y-3">
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">المدينة / المنطقة *</span>
                <input
                  type="text"
                  required
                  value={zoneCity}
                  onChange={(e) => setZoneCity(e.target.value)}
                  placeholder="مثال: Agadir / Tanger / Fès"
                  className="mx-input w-full px-3 py-2 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">المدة</span>
                  <input
                    type="text"
                    value={zoneEta}
                    onChange={(e) => setZoneEta(e.target.value)}
                    placeholder="24h"
                    className="mx-input w-full px-3 py-2 text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">السعر (درهم) *</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={zonePrice}
                    onChange={(e) => setZonePrice(e.target.value)}
                    className="mx-input w-full px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">خيار إضافي (اختياري)</span>
                <input
                  type="text"
                  value={zoneOption}
                  onChange={(e) => setZoneOption(e.target.value)}
                  placeholder="مثال: Retrait magasin 0 DH"
                  className="mx-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-[#E2EAF4] bg-[#F8FAFD] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setZoneModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#E2E8F0] text-[#334155] font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-bold cursor-pointer">
                حفظ
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Delete Confirmations */}
      <ConfirmActionModal
        open={Boolean(deleteTaskTarget)}
        variant="danger"
        title="حذف التوصيل؟"
        message={deleteTaskTarget ? `هل أنت متأكد من حذف توصيل "${deleteTaskTarget.clientName}"؟` : ''}
        cancelLabel="إلغاء"
        confirmLabel="نعم، حذف"
        onCancel={() => setDeleteTaskTarget(null)}
        onConfirm={handleConfirmDeleteTask}
      />

      <ConfirmActionModal
        open={Boolean(deleteZoneTarget)}
        variant="danger"
        title="حذف المدينة؟"
        message={deleteZoneTarget ? `هل أنت متأكد من حذف "${deleteZoneTarget.city}" من جدول الأسعار؟` : ''}
        cancelLabel="إلغاء"
        confirmLabel="نعم، حذف"
        onCancel={() => setDeleteZoneTarget(null)}
        onConfirm={handleConfirmDeleteZone}
      />

      {/* 5. Clean A4 Print Portal — Delivery Voucher */}
      {printingTask && (
        <ModalPortal
          onClose={() => setPrintingTask(null)}
          zIndexClass="z-[120]"
          ariaLabel={`وصل توصيل ${printingTask.deliveryNumber}`}
          overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div className="no-print sticky top-0 z-20 w-full bg-[#0F2A4A] text-white px-4 py-2.5 flex items-center justify-between shadow">
            <span className="text-xs sm:text-sm font-bold">
              طباعة وصل التوصيل — {printingTask.deliveryNumber}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7A00] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> طباعة / PDF
              </button>
              <button
                type="button"
                onClick={() => setPrintingTask(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>

          <div
            ref={printAreaRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full py-4 px-2 flex flex-col items-center bg-white print:p-0"
          >
            <DeliveryVoucherSheet
              task={printingTask.task}
              deliveryNumber={printingTask.deliveryNumber}
              displayDate={printingTask.displayDate}
              company={company}
            />
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
