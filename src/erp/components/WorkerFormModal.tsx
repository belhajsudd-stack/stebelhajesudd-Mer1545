import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  FileText,
  ImagePlus,
  Lock,
  MessageCircle,
  Save,
  Trash2,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import {
  UserRole,
  Worker,
  WorkerContractType,
  WorkerDocument,
  WorkerPaymentMode,
  WorkerStatus,
  WorkerType,
} from '../types';
import { todayDate } from './Brand';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from './ModalPortal';
import { getWorkerEffectiveStatus, getWorkerInitials } from '../utils/workerUtils';

const WORKER_TYPES: WorkerType[] = [
  'Ouvrier',
  'Employé',
  'Chauffeur',
  'Gardien',
  'Vendeur',
  'Gérant',
];
const CONTRACT_TYPES: WorkerContractType[] = ['CDI', 'CDD', 'Stage', 'Journalier'];
const STATUS_OPTIONS: WorkerStatus[] = ['Présent', 'Absent', 'Congé'];
const PAYMENT_MODES: WorkerPaymentMode[] = ['Espèces', 'Virement', 'Chèque'];

const mapWorkerTypeToRole = (t: WorkerType): UserRole => {
  switch (t) {
    case 'Gérant':
      return 'owner';
    case 'Chauffeur':
      return 'driver';
    case 'Vendeur':
      return 'commercial';
    case 'Employé':
      return 'secretary';
    default:
      return 'worker';
  }
};

interface WorkerFormValues {
  // Personnel
  name: string;
  photo: string;
  cin: string;
  birthDate: string;
  phone: string;
  phone2: string;
  whatsappSameAsPhone: boolean;
  whatsapp: string;
  email: string;
  address: string;
  city: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  // Professionnel
  type: WorkerType;
  contractType: WorkerContractType;
  startDate: string;
  contractEnd: string;
  trialPeriod: string;
  status: WorkerStatus;
  daysWorked: string;
  leaveDaysLeft: string;
  // Salaire & Paie
  salaryMode: 'Mensuel' | 'Journalier';
  baseRate: string;
  paymentMode: WorkerPaymentMode;
  bankName: string;
  rib: string;
  advancesAllowed: boolean;
  deplacement: string;
  primes: string;
  cnss: boolean;
  cnssNumber: string;
  mutuelle: boolean;
  retraite: boolean;
  // Documents
  documents: WorkerDocument[];
  // Accès
  pinCode: string;
  accessRole: UserRole;
  canSeeCaisse: boolean;
  canSeeStock: boolean;
  canSeeClients: boolean;
  // Notes
  notes: string;
}

const buildInitialValues = (worker?: Worker | null): WorkerFormValues => {
  if (!worker) {
    return {
      name: '',
      photo: '',
      cin: '',
      birthDate: '',
      phone: '',
      phone2: '',
      whatsappSameAsPhone: true,
      whatsapp: '',
      email: '',
      address: '',
      city: 'Marrakech',
      emergencyContactName: '',
      emergencyContactPhone: '',
      type: 'Ouvrier',
      contractType: 'CDI',
      startDate: todayDate(),
      contractEnd: '',
      trialPeriod: '3 mois',
      status: 'Présent',
      daysWorked: '0',
      leaveDaysLeft: '18',
      salaryMode: 'Mensuel',
      baseRate: '',
      paymentMode: 'Espèces',
      bankName: '',
      rib: '',
      advancesAllowed: true,
      deplacement: '0',
      primes: '0',
      cnss: false,
      cnssNumber: '',
      mutuelle: false,
      retraite: false,
      documents: [],
      pinCode: '',
      accessRole: 'worker',
      canSeeCaisse: false,
      canSeeStock: true,
      canSeeClients: false,
      notes: '',
    };
  }
  const wa = worker.whatsapp || '';
  const waSame = !wa || wa.trim() === worker.phone.trim();
  const status = getWorkerEffectiveStatus(worker);
  return {
    name: worker.name || '',
    photo: worker.photo || '',
    cin: worker.cin || '',
    birthDate: worker.birthDate || '',
    phone: worker.phone || '',
    phone2: worker.phone2 || '',
    whatsappSameAsPhone: waSame,
    whatsapp: wa || worker.phone || '',
    email: worker.email || '',
    address: worker.address || '',
    city: worker.city || '',
    emergencyContactName: worker.emergencyContactName || '',
    emergencyContactPhone: worker.emergencyContactPhone || '',
    type: worker.type || 'Ouvrier',
    contractType: worker.contractType || 'CDI',
    startDate: worker.startDate || todayDate(),
    contractEnd: worker.contractEnd || '',
    trialPeriod: worker.trialPeriod || '',
    status,
    daysWorked: String(worker.daysWorked ?? 0),
    leaveDaysLeft: String(worker.leaveDaysLeft ?? 0),
    salaryMode: worker.salaryMode || 'Mensuel',
    baseRate: String(worker.baseRate ?? ''),
    paymentMode: worker.paymentMode || 'Espèces',
    bankName: worker.bankName || '',
    rib: worker.rib || '',
    advancesAllowed: worker.advancesAllowed !== false,
    deplacement: String(worker.deplacement ?? 0),
    primes: String(worker.primes ?? 0),
    cnss: Boolean(worker.cnss),
    cnssNumber: worker.cnssNumber || '',
    mutuelle: Boolean(worker.mutuelle),
    retraite: Boolean(worker.retraite),
    documents: Array.isArray(worker.documents) ? [...worker.documents] : [],
    pinCode: worker.pinCode || '',
    accessRole: worker.accessRole || mapWorkerTypeToRole(worker.type),
    canSeeCaisse: worker.accessPermissions?.caisse ?? false,
    canSeeStock: worker.accessPermissions?.stock ?? true,
    canSeeClients: worker.accessPermissions?.clients ?? false,
    notes: worker.notes || '',
  };
};

interface WorkerFormModalProps {
  mode: 'create' | 'edit';
  initialWorker?: Worker | null;
  onClose: () => void;
  onSave: (worker: Worker) => void;
}

export const WorkerFormModal: React.FC<WorkerFormModalProps> = ({
  mode,
  initialWorker,
  onClose,
  onSave,
}) => {
  const initialValues = useMemo(() => buildInitialValues(initialWorker), [initialWorker]);
  const [values, setValues] = useState<WorkerFormValues>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);
  const [pendingWorker, setPendingWorker] = useState<Worker | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(initialValues),
    [values, initialValues]
  );

  const setField = <K extends keyof WorkerFormValues>(key: K, val: WorkerFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as string];
        return next;
      });
    }
  };

  const requestClose = () => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
    } else {
      onClose();
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, photo: 'Photo trop lourde (max 2 Mo).' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setField('photo', reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDocUpload = (kind: WorkerDocument['kind']) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 3 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, documents: 'Document trop lourd (max 3 Mo).' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      const newDoc: WorkerDocument = {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        name: file.name,
        dataUrl,
        uploadedAt: todayDate(),
      };
      setValues((prev) => ({
        ...prev,
        documents:
          kind === 'Autre'
            ? [newDoc, ...prev.documents]
            : [newDoc, ...prev.documents.filter((d) => d.kind !== kind)],
      }));
      if (errors.documents) {
        setErrors((prev) => {
          const next = { ...prev };
          delete next.documents;
          return next;
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const removeDoc = (docId: string) => {
    setValues((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== docId),
    }));
  };

  const validateAndBuildWorker = (): Worker | null => {
    const nextErrors: Record<string, string> = {};
    const cleanName = values.name.trim();
    const cleanCin = values.cin.trim();
    const cleanPhone = values.phone.trim();
    const cleanStart = values.startDate.trim();
    const cleanEmail = values.email.trim();
    const parsedRate = values.baseRate.trim() === '' ? NaN : Number(values.baseRate);

    if (!cleanName) {
      nextErrors.name = 'Le nom complet est obligatoire.';
    }
    if (!cleanCin) {
      nextErrors.cin = 'Le numéro CIN est obligatoire.';
    }
    if (!cleanPhone) {
      nextErrors.phone = 'Le téléphone est obligatoire.';
    } else if (cleanPhone.replace(/\D/g, '').length < 8) {
      nextErrors.phone = 'Numéro de téléphone invalide (minimum 8 chiffres).';
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextErrors.email = 'Adresse email invalide.';
    }
    if (!cleanStart) {
      nextErrors.startDate = 'La date de début est obligatoire.';
    }
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      nextErrors.baseRate = 'Le salaire brut doit être supérieur à 0 DH.';
    }
    if (values.contractType === 'CDD' && !values.contractEnd.trim()) {
      nextErrors.contractEnd = 'Veuillez indiquer la date de fin du CDD.';
    }
    if (values.pinCode.trim() && values.pinCode.trim().length < 4) {
      nextErrors.pinCode = 'Le code PIN / mot de passe doit contenir au moins 4 caractères.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return null;

    const effectiveWhatsapp = values.whatsappSameAsPhone
      ? cleanPhone
      : values.whatsapp.trim() || cleanPhone;
    const baseFields = {
      name: cleanName,
      photo: values.photo.trim() || undefined,
      cin: cleanCin.toUpperCase(),
      birthDate: values.birthDate.trim() || undefined,
      type: values.type,
      phone: cleanPhone,
      phone2: values.phone2.trim() || undefined,
      whatsapp: effectiveWhatsapp,
      email: cleanEmail || undefined,
      address: values.address.trim() || undefined,
      city: values.city.trim() || undefined,
      emergencyContactName: values.emergencyContactName.trim() || undefined,
      emergencyContactPhone: values.emergencyContactPhone.trim() || undefined,
      contractType: values.contractType,
      startDate: cleanStart,
      contractEnd: values.contractType === 'CDD' ? values.contractEnd.trim() : values.contractEnd.trim() || undefined,
      trialPeriod: values.trialPeriod.trim() || undefined,
      status: values.status,
      presentToday: values.status === 'Présent',
      daysWorked: Math.max(0, Math.floor(Number(values.daysWorked) || 0)),
      leaveDaysLeft: Math.max(0, Math.floor(Number(values.leaveDaysLeft) || 0)),
      salaryMode: values.salaryMode,
      baseRate: Math.round(parsedRate),
      paymentMode: values.paymentMode,
      bankName: values.bankName.trim() || undefined,
      rib: values.rib.trim() || undefined,
      advancesAllowed: values.advancesAllowed,
      deplacement: Math.max(0, Math.round(Number(values.deplacement) || 0)),
      primes: Math.max(0, Math.round(Number(values.primes) || 0)),
      cnss: values.cnss,
      cnssNumber: values.cnss ? values.cnssNumber.trim() || undefined : undefined,
      mutuelle: values.mutuelle,
      retraite: values.retraite,
      documents: values.documents,
      pinCode: values.pinCode.trim() || undefined,
      accessRole: values.accessRole,
      accessPermissions: {
        caisse: values.canSeeCaisse,
        stock: values.canSeeStock,
        clients: values.canSeeClients,
      },
      notes: values.notes.trim() || undefined,
    };

    if (mode === 'edit' && initialWorker) {
      return {
        ...initialWorker,
        ...baseFields,
      };
    }

    return {
      id: `w-${Date.now()}`,
      ...baseFields,
      advances: 0,
      salaryPaid: true, // New employee starts with 0 unpaid balance until work/payroll logged
      leaveDaysTaken: 0,
      advanceHistory: [],
      payrollHistory: [],
      attendanceLog: [{ date: todayDate(), status: values.status }],
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const built = validateAndBuildWorker();
    if (!built) return;
    if (mode === 'edit') {
      setPendingWorker(built);
      setConfirmEditOpen(true);
      return;
    }
    onSave(built);
  };

  const hasErrors = Object.keys(errors).length > 0;
  const docSlots: Array<{ kind: WorkerDocument['kind']; label: string; accept: string; highlight?: boolean }> = [
    { kind: 'CIN', label: 'CIN (photo / PDF)', accept: 'image/*,.pdf' },
    { kind: 'Contrat', label: 'Contrat (PDF)', accept: '.pdf,image/*' },
    {
      kind: 'Permis',
      label: 'Permis de conduire',
      accept: 'image/*,.pdf',
      highlight: values.type === 'Chauffeur',
    },
    { kind: 'Autre', label: 'Autres documents', accept: 'image/*,.pdf,.doc,.docx' },
  ];

  return (
    <>
      <ModalPortal
        onClose={requestClose}
        ariaLabel={mode === 'edit' ? `Modifier ${initialWorker?.name || 'employé'}` : 'Nouvel employé'}
        zIndexClass="z-[100]"
        overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-3xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[12px] bg-[#FF7A00]/12 flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-[#FF7A00]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#0F2A4A] dark:text-white truncate">
                  {mode === 'edit' ? `Modifier : ${initialWorker?.name}` : 'Nouvel employé'}
                </h2>
                <p className="text-[11px] sm:text-xs text-[#64748B] dark:text-slate-300 truncate">
                  Les champs marqués <span className="text-red-500 font-bold">*</span> sont obligatoires
                </p>
              </div>
            </div>
            <ModalCloseButton onClick={requestClose} label="Fermer" />
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {hasErrors && (
              <div className="rounded-[12px] bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-400/40 px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-red-700 dark:text-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Veuillez corriger les champs obligatoires en rouge avant d&apos;enregistrer.</span>
              </div>
            )}

            {/* 1. PERSONNEL */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <User className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Personnel</h3>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="w-14 h-14 rounded-[14px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-lg overflow-hidden shrink-0 border border-[#D5DCE6]">
                  {values.photo ? (
                    <img src={values.photo} alt={values.name || 'Employé'} className="w-full h-full object-cover" />
                  ) : (
                    <span>{getWorkerInitials(values.name)}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-2 rounded-[10px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white text-xs font-semibold hover:bg-[#F2F4F7] inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#FF7A00]" />
                    Photo
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  {values.photo && (
                    <button
                      type="button"
                      onClick={() => setField('photo', '')}
                      className="px-3 py-2 rounded-[10px] text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Retirer
                    </button>
                  )}
                </div>
                {errors.photo && <p className="text-xs font-semibold text-red-600 w-full">{errors.photo}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Nom Complet <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={values.name}
                    onChange={(e) => setField('name', e.target.value)}
                    placeholder="Ex: Rachid Idrissi"
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.name ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.name && <p className="text-xs font-semibold text-red-600">{errors.name}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    CIN <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={values.cin}
                    onChange={(e) => setField('cin', e.target.value.toUpperCase())}
                    placeholder="Ex: EE458921"
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] uppercase ${
                      errors.cin ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.cin && <p className="text-xs font-semibold text-red-600">{errors.cin}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Date Naissance
                  </label>
                  <input
                    type="date"
                    value={values.birthDate}
                    onChange={(e) => setField('birthDate', e.target.value)}
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Téléphone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={values.phone}
                    onChange={(e) => {
                      const val = e.target.value;
                      setValues((prev) => ({
                        ...prev,
                        phone: val,
                        whatsapp: prev.whatsappSameAsPhone ? val : prev.whatsapp,
                      }));
                      if (errors.phone) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.phone;
                          return next;
                        });
                      }
                    }}
                    placeholder="Ex: 06 70 11 54 90"
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.phone ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.phone && <p className="text-xs font-semibold text-red-600">{errors.phone}</p>}
                  <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={values.whatsappSameAsPhone}
                      onChange={(e) =>
                        setValues((prev) => ({
                          ...prev,
                          whatsappSameAsPhone: e.target.checked,
                          whatsapp: e.target.checked ? prev.phone : prev.whatsapp,
                        }))
                      }
                      className="accent-emerald-600 rounded cursor-pointer"
                    />
                    <MessageCircle className="w-3.5 h-3.5" />
                    Même numéro WhatsApp
                  </label>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    2ème Téléphone
                  </label>
                  <input
                    type="tel"
                    value={values.phone2}
                    onChange={(e) => setField('phone2', e.target.value)}
                    placeholder="Ex: 06 00 00 00 00"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                {!values.whatsappSameAsPhone && (
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={values.whatsapp}
                      onChange={(e) => setField('whatsapp', e.target.value)}
                      placeholder="Ex: 06 70 11 54 90"
                      className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Email
                  </label>
                  <input
                    type="email"
                    value={values.email}
                    onChange={(e) => setField('email', e.target.value)}
                    placeholder="employe@belhajsud.ma"
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.email ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.email && <p className="text-xs font-semibold text-red-600">{errors.email}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Ville
                  </label>
                  <input
                    value={values.city}
                    onChange={(e) => setField('city', e.target.value)}
                    placeholder="Ex: Marrakech"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Adresse complète
                  </label>
                  <input
                    value={values.address}
                    onChange={(e) => setField('address', e.target.value)}
                    placeholder="Quartier, rue, numéro..."
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Contact d&apos;urgence — Nom
                  </label>
                  <input
                    value={values.emergencyContactName}
                    onChange={(e) => setField('emergencyContactName', e.target.value)}
                    placeholder="Ex: Mohamed Idrissi (Père)"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Contact d&apos;urgence — Téléphone
                  </label>
                  <input
                    type="tel"
                    value={values.emergencyContactPhone}
                    onChange={(e) => setField('emergencyContactPhone', e.target.value)}
                    placeholder="Ex: 06 61 00 00 00"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>
              </div>
            </section>

            {/* 2. PROFESSIONNEL */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <Briefcase className="w-4 h-4 text-[#0F2A4A] dark:text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Professionnel</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">Poste</label>
                  <select
                    value={values.type}
                    onChange={(e) => {
                      const nextType = e.target.value as WorkerType;
                      setValues((prev) => ({
                        ...prev,
                        type: nextType,
                        accessRole: mapWorkerTypeToRole(nextType),
                      }));
                    }}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {WORKER_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Type Contrat
                  </label>
                  <select
                    value={values.contractType}
                    onChange={(e) => setField('contractType', e.target.value as WorkerContractType)}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {CONTRACT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">Statut</label>
                  <select
                    value={values.status}
                    onChange={(e) => setField('status', e.target.value as WorkerStatus)}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Date Début <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={values.startDate}
                    onChange={(e) => setField('startDate', e.target.value)}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.startDate ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.startDate && <p className="text-xs font-semibold text-red-600">{errors.startDate}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Date Fin CDD {values.contractType === 'CDD' && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type="date"
                    value={values.contractEnd}
                    onChange={(e) => setField('contractEnd', e.target.value)}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.contractEnd ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.contractEnd && (
                    <p className="text-xs font-semibold text-red-600">{errors.contractEnd}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Période d&apos;essai
                  </label>
                  <input
                    value={values.trialPeriod}
                    onChange={(e) => setField('trialPeriod', e.target.value)}
                    placeholder="Ex: 3 mois"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Jours travaillés (mois)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={values.daysWorked}
                    onChange={(e) => setField('daysWorked', e.target.value)}
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Congés restants (jours)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={values.leaveDaysLeft}
                    onChange={(e) => setField('leaveDaysLeft', e.target.value)}
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
              </div>
            </section>

            {/* 3. SALAIRE & PAIE */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <Wallet className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Salaire &amp; Paie</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Type de rémunération
                  </label>
                  <select
                    value={values.salaryMode}
                    onChange={(e) => setField('salaryMode', e.target.value as 'Mensuel' | 'Journalier')}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    <option value="Mensuel">Mensuel</option>
                    <option value="Journalier">Journalier</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Salaire Brut {values.salaryMode} (DH) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={values.baseRate}
                    onChange={(e) => setField('baseRate', e.target.value)}
                    placeholder={values.salaryMode === 'Mensuel' ? 'Ex: 4000' : 'Ex: 150'}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums ${
                      errors.baseRate ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.baseRate && <p className="text-xs font-semibold text-red-600">{errors.baseRate}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Mode Paiement Salaire
                  </label>
                  <select
                    value={values.paymentMode}
                    onChange={(e) => setField('paymentMode', e.target.value as WorkerPaymentMode)}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {PAYMENT_MODES.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Prime de déplacement (DH)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={values.deplacement}
                    onChange={(e) => setField('deplacement', e.target.value)}
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Primes (DH)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={values.primes}
                    onChange={(e) => setField('primes', e.target.value)}
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Avances autorisées
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setField('advancesAllowed', true)}
                      className={`py-2.5 rounded-[10px] text-xs font-bold cursor-pointer border ${
                        values.advancesAllowed
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white border-[#D5DCE6] dark:border-white/20'
                      }`}
                    >
                      Oui
                    </button>
                    <button
                      type="button"
                      onClick={() => setField('advancesAllowed', false)}
                      className={`py-2.5 rounded-[10px] text-xs font-bold cursor-pointer border ${
                        !values.advancesAllowed
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white border-[#D5DCE6] dark:border-white/20'
                      }`}
                    >
                      Non
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Banque
                  </label>
                  <input
                    value={values.bankName}
                    onChange={(e) => setField('bankName', e.target.value)}
                    placeholder="Ex: Attijariwafa / CIH"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">RIB</label>
                  <input
                    value={values.rib}
                    onChange={(e) => setField('rib', e.target.value)}
                    placeholder="24 chiffres RIB"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
              </div>

              {/* CNSS / Mutuelle / Retraite */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#E2E8F0] dark:border-white/10">
                <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-[#163063] border border-[#D5DCE6] dark:border-white/20 cursor-pointer text-xs font-bold text-[#0F2A4A] dark:text-white">
                  <input
                    type="checkbox"
                    checked={values.cnss}
                    onChange={(e) => setField('cnss', e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  CNSS
                </label>

                {values.cnss && (
                  <input
                    value={values.cnssNumber}
                    onChange={(e) => setField('cnssNumber', e.target.value)}
                    placeholder="N° CNSS"
                    className="mx-input px-3 py-2 text-xs rounded-[12px] tabular-nums"
                  />
                )}

                <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-[#163063] border border-[#D5DCE6] dark:border-white/20 cursor-pointer text-xs font-bold text-[#0F2A4A] dark:text-white">
                  <input
                    type="checkbox"
                    checked={values.mutuelle}
                    onChange={(e) => setField('mutuelle', e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  Mutuelle
                </label>

                <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-[#163063] border border-[#D5DCE6] dark:border-white/20 cursor-pointer text-xs font-bold text-[#0F2A4A] dark:text-white">
                  <input
                    type="checkbox"
                    checked={values.retraite}
                    onChange={(e) => setField('retraite', e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  Retraite
                </label>
              </div>
            </section>

            {/* 4. DOCUMENTS */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <FileText className="w-4 h-4 text-[#0F2A4A] dark:text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Documents</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {docSlots.map((slot) => {
                  const existing = values.documents.filter((d) => d.kind === slot.kind);
                  return (
                    <div
                      key={slot.kind}
                      className={`rounded-[12px] border p-3 bg-white dark:bg-[#163063] space-y-2 ${
                        slot.highlight
                          ? 'border-[#FF7A00]/60 ring-1 ring-[#FF7A00]/20'
                          : 'border-[#DCE3EC] dark:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                          {slot.label}
                          {slot.highlight && (
                            <span className="ms-1.5 text-[10px] font-bold text-[#FF7A00]">
                              (Chauffeur)
                            </span>
                          )}
                        </span>
                        <label className="px-2.5 py-1.5 rounded-[8px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" /> Ajouter
                          <input
                            type="file"
                            accept={slot.accept}
                            onChange={handleDocUpload(slot.kind)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {existing.length > 0 ? (
                        <div className="space-y-1">
                          {existing.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex items-center justify-between gap-2 bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[8px] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="truncate font-medium text-[#0F2A4A] dark:text-white">
                                {doc.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeDoc(doc.id)}
                                className="text-red-600 hover:text-red-700 shrink-0 cursor-pointer"
                                aria-label="Supprimer document"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#94A3B8]">Aucun fichier joint</p>
                      )}
                    </div>
                  );
                })}
              </div>
              {errors.documents && <p className="text-xs font-semibold text-red-600">{errors.documents}</p>}
            </section>

            {/* 5. ACCÈS */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Accès &amp; Droits</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Code PIN / Mot de passe
                  </label>
                  <input
                    type="password"
                    value={values.pinCode}
                    onChange={(e) => setField('pinCode', e.target.value)}
                    placeholder="Ex: 1234"
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.pinCode ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.pinCode && <p className="text-xs font-semibold text-red-600">{errors.pinCode}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Rôle système
                  </label>
                  <select
                    value={values.accessRole}
                    onChange={(e) => setField('accessRole', e.target.value as UserRole)}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    <option value="worker">Ouvrier / Gardien</option>
                    <option value="driver">Chauffeur</option>
                    <option value="warehouse">Magasinier</option>
                    <option value="commercial">Vendeur / Commercial</option>
                    <option value="secretary">Employé / Secrétaire</option>
                    <option value="owner">Gérant / Propriétaire</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-[#163063] border border-[#D5DCE6] dark:border-white/20 cursor-pointer text-xs font-bold text-[#0F2A4A] dark:text-white">
                  <input
                    type="checkbox"
                    checked={values.canSeeCaisse}
                    onChange={(e) => setField('canSeeCaisse', e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  Peut voir Caisse
                </label>
                <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-[#163063] border border-[#D5DCE6] dark:border-white/20 cursor-pointer text-xs font-bold text-[#0F2A4A] dark:text-white">
                  <input
                    type="checkbox"
                    checked={values.canSeeStock}
                    onChange={(e) => setField('canSeeStock', e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  Peut voir Stock
                </label>
                <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] bg-white dark:bg-[#163063] border border-[#D5DCE6] dark:border-white/20 cursor-pointer text-xs font-bold text-[#0F2A4A] dark:text-white">
                  <input
                    type="checkbox"
                    checked={values.canSeeClients}
                    onChange={(e) => setField('canSeeClients', e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  Peut voir Clients
                </label>
              </div>
            </section>

            {/* 6. NOTES */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <FileText className="w-4 h-4 text-[#0F2A4A] dark:text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Notes</h3>
              </div>
              <textarea
                rows={3}
                value={values.notes}
                onChange={(e) => setField('notes', e.target.value)}
                placeholder="Note interne sur l'employé, horaires, points forts..."
                className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] resize-y"
              />
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="sticky bottom-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-t border-[#E8ECF1] dark:border-white/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={requestClose}
              className="px-5 py-2.5 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_rgba(255,122,0,0.28)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {mode === 'edit' ? 'Sauvegarder' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </ModalPortal>

      <DiscardConfirmDialog
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
      />

      {/* Mandatory Save Confirmation on Modifier */}
      {confirmEditOpen && pendingWorker && (
        <ModalPortal
          onClose={() => {
            setConfirmEditOpen(false);
            setPendingWorker(null);
          }}
          role="alertdialog"
          ariaLabel={`Confirmer les modifications pour ${pendingWorker.name}`}
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#FF7A00]/15 flex items-center justify-center shrink-0">
                  <Save className="w-5 h-5 text-[#FF7A00]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                    Enregistrer les modifications pour {pendingWorker.name} ?
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">
                    La fiche employé sera mise à jour immédiatement.
                  </p>
                </div>
              </div>
              <ModalCloseButton
                onClick={() => {
                  setConfirmEditOpen(false);
                  setPendingWorker(null);
                }}
                label="Non"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmEditOpen(false);
                  setPendingWorker(null);
                }}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalWorker = pendingWorker;
                  setConfirmEditOpen(false);
                  setPendingWorker(null);
                  onSave(finalWorker);
                }}
                className="px-5 py-2 rounded-[10px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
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
