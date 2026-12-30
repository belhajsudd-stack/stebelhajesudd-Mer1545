import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  FileText,
  ImagePlus,
  MessageCircle,
  Save,
  Star,
  User,
} from 'lucide-react';
import { Client, ClientPaymentPreference, ClientType } from '../types';
import { todayDate } from './Brand';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from './ModalPortal';
import { getClientInitials } from '../utils/clientUtils';
import { estimateDistanceFromAgadir, getEffectiveDeliveryZones } from '../utils/deliveryPricing';
import { useApp } from '../store';

const CLIENT_TYPES: ClientType[] = [
  'Garage',
  'Distributeur',
  'Entreprise',
  'Particulier',
  'Atelier',
];

const PAYMENT_PREFERENCES: ClientPaymentPreference[] = [
  'Espèces',
  'Chèque',
  'Virement',
  'Crédit',
];

export interface ClientFormValues {
  name: string;
  type: ClientType;
  contactName: string;
  phone: string;
  whatsappSameAsPhone: boolean;
  whatsapp: string;
  phone2: string;
  email: string;
  city: string;
  district: string;
  address: string;
  distanceFromAgadirKm: string;
  photo: string;
  ice: string;
  rc: string;
  patente: string;
  ifNumber: string;
  cnssNumber: string;
  creditLimit: string;
  paymentDelayDays: string;
  preferredPayment: ClientPaymentPreference;
  discountPct: string;
  loyaltyPoints: string;
  rating: number;
  notes: string;
}

const buildInitialValues = (client?: Client | null): ClientFormValues => {
  if (!client) {
    return {
      name: '',
      type: 'Garage',
      contactName: '',
      phone: '',
      whatsappSameAsPhone: true,
      whatsapp: '',
      phone2: '',
      email: '',
      city: 'Agadir Centre',
      district: '',
      address: '',
      distanceFromAgadirKm: '5',
      photo: '',
      ice: '',
      rc: '',
      patente: '',
      ifNumber: '',
      cnssNumber: '',
      creditLimit: '5000',
      paymentDelayDays: '30',
      preferredPayment: 'Espèces',
      discountPct: '0',
      loyaltyPoints: '0',
      rating: 5,
      notes: '',
    };
  }
  const wa = client.whatsapp || '';
  const waSame = !wa || wa.trim() === client.phone.trim();
  return {
    name: client.name || '',
    type: client.type || 'Garage',
    contactName: client.contactName || '',
    phone: client.phone || '',
    whatsappSameAsPhone: waSame,
    whatsapp: wa || client.phone || '',
    phone2: client.phone2 || '',
    email: client.email || '',
    city: client.city || '',
    district: client.district || '',
    address: client.address || '',
    distanceFromAgadirKm:
      client.distanceFromAgadirKm !== undefined && Number.isFinite(client.distanceFromAgadirKm)
        ? String(client.distanceFromAgadirKm)
        : String(estimateDistanceFromAgadir(undefined, client.city || '')),
    photo: client.photo || '',
    ice: client.ice || '',
    rc: client.rc || '',
    patente: client.patente || '',
    ifNumber: client.ifNumber || '',
    cnssNumber: client.cnssNumber || '',
    creditLimit: String(client.creditLimit ?? 0),
    paymentDelayDays: String(client.paymentDelayDays ?? 30),
    preferredPayment: client.preferredPayment || 'Espèces',
    discountPct: String(client.discountPct ?? 0),
    loyaltyPoints: String(client.loyaltyPoints ?? 0),
    rating: client.rating || 5,
    notes: client.notes || '',
  };
};

interface ClientFormModalProps {
  mode: 'create' | 'edit';
  initialClient?: Client | null;
  defaultCommercialId: string;
  onClose: () => void;
  onSave: (client: Client) => void;
}

export const ClientFormModal: React.FC<ClientFormModalProps> = ({
  mode,
  initialClient,
  defaultCommercialId,
  onClose,
  onSave,
}) => {
  const { state } = useApp();
  const effectiveZones = useMemo(
    () => getEffectiveDeliveryZones(state.settings.deliveryZones),
    [state.settings.deliveryZones]
  );
  const initialValues = useMemo(() => buildInitialValues(initialClient), [initialClient]);
  const [values, setValues] = useState<ClientFormValues>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);
  const [pendingClient, setPendingClient] = useState<Client | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(initialValues),
    [values, initialValues]
  );

  const setField = <K extends keyof ClientFormValues>(key: K, val: ClientFormValues[K]) => {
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

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, photo: 'Image trop lourde (max 2 Mo).' }));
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

  const validateAndBuildClient = (): Client | null => {
    const nextErrors: Record<string, string> = {};
    const cleanName = values.name.trim();
    const cleanPhone = values.phone.trim();
    const cleanEmail = values.email.trim();

    if (!cleanName) {
      nextErrors.name = 'Le nom du client / garage est obligatoire.';
    }
    if (!cleanPhone) {
      nextErrors.phone = 'Le numéro de téléphone est obligatoire.';
    } else if (cleanPhone.replace(/\D/g, '').length < 8) {
      nextErrors.phone = 'Veuillez saisir un numéro de téléphone valide (au moins 8 chiffres).';
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextErrors.email = 'Adresse email invalide.';
    }

    const parsedLimit = values.creditLimit.trim() === '' ? 0 : Number(values.creditLimit);
    if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
      nextErrors.creditLimit = 'Le plafond doit être supérieur ou égal à 0.';
    }
    const parsedDelay = values.paymentDelayDays.trim() === '' ? 0 : Number(values.paymentDelayDays);
    if (!Number.isFinite(parsedDelay) || parsedDelay < 0) {
      nextErrors.paymentDelayDays = 'Le délai doit être supérieur ou égal à 0 jour.';
    }
    const parsedDiscount = values.discountPct.trim() === '' ? 0 : Number(values.discountPct);
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > 100) {
      nextErrors.discountPct = 'La remise doit être comprise entre 0 et 100%.';
    }
    const parsedPoints = values.loyaltyPoints.trim() === '' ? 0 : Number(values.loyaltyPoints);
    if (!Number.isFinite(parsedPoints) || parsedPoints < 0) {
      nextErrors.loyaltyPoints = 'Les points doivent être supérieurs ou égaux à 0.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return null;

    const effectiveWhatsapp = values.whatsappSameAsPhone
      ? cleanPhone
      : values.whatsapp.trim() || cleanPhone;

    if (mode === 'edit' && initialClient) {
      return {
        ...initialClient,
        name: cleanName,
        type: values.type,
        contactName: values.contactName.trim() || undefined,
        phone: cleanPhone,
        whatsapp: effectiveWhatsapp,
        phone2: values.phone2.trim() || undefined,
        email: cleanEmail || undefined,
        city: values.city.trim(),
        district: values.district.trim() || undefined,
        address: values.address.trim(),
        distanceFromAgadirKm:
          values.distanceFromAgadirKm.trim() === ''
            ? undefined
            : Math.max(0, Number(values.distanceFromAgadirKm) || 0),
        photo: values.photo.trim() || undefined,
        ice: values.ice.trim() || undefined,
        rc: values.rc.trim() || undefined,
        patente: values.patente.trim() || undefined,
        ifNumber: values.ifNumber.trim() || undefined,
        cnssNumber: values.cnssNumber.trim() || undefined,
        creditLimit: Math.round(parsedLimit),
        paymentDelayDays: Math.floor(parsedDelay),
        preferredPayment: values.preferredPayment,
        discountPct: Math.round(parsedDiscount * 100) / 100,
        loyaltyPoints: Math.floor(parsedPoints),
        rating: Math.min(5, Math.max(1, values.rating || 5)),
        notes: values.notes.trim(),
      };
    }

    return {
      id: `c-${Date.now()}`,
      name: cleanName,
      type: values.type,
      contactName: values.contactName.trim() || undefined,
      phone: cleanPhone,
      whatsapp: effectiveWhatsapp,
      phone2: values.phone2.trim() || undefined,
      email: cleanEmail || undefined,
      city: values.city.trim(),
      district: values.district.trim() || undefined,
      address: values.address.trim(),
      distanceFromAgadirKm:
        values.distanceFromAgadirKm.trim() === ''
          ? undefined
          : Math.max(0, Number(values.distanceFromAgadirKm) || 0),
      photo: values.photo.trim() || undefined,
      ice: values.ice.trim() || undefined,
      rc: values.rc.trim() || undefined,
      patente: values.patente.trim() || undefined,
      ifNumber: values.ifNumber.trim() || undefined,
      cnssNumber: values.cnssNumber.trim() || undefined,
      creditLimit: Math.round(parsedLimit),
      paymentDelayDays: Math.floor(parsedDelay),
      preferredPayment: values.preferredPayment,
      discountPct: Math.round(parsedDiscount * 100) / 100,
      debt: 0,
      purchasesCount: 0,
      totalSpent: 0,
      loyaltyPoints: Math.floor(parsedPoints),
      rating: Math.min(5, Math.max(1, values.rating || 5)),
      notes: values.notes.trim(),
      commercialId: defaultCommercialId || 'u-owner',
      lastPurchase: todayDate(),
      history: [],
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const built = validateAndBuildClient();
    if (!built) return;
    if (mode === 'edit') {
      setPendingClient(built);
      setConfirmEditOpen(true);
      return;
    }
    onSave(built);
  };

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <>
      <ModalPortal
        onClose={requestClose}
        ariaLabel={mode === 'edit' ? `Modifier ${initialClient?.name || 'client'}` : 'Nouveau client'}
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
                  {mode === 'edit' ? `Modifier : ${initialClient?.name}` : 'Nouveau client'}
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

            {/* SECTION 1: INFORMATIONS */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <User className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Informations</h3>
              </div>

              {/* Photo / Logo picker */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-14 h-14 rounded-[14px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-lg overflow-hidden shrink-0 border border-[#D5DCE6]">
                  {values.photo ? (
                    <img
                      src={values.photo}
                      alt={values.name || 'Logo client'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{getClientInitials(values.name)}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-2 rounded-[10px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white text-xs font-semibold hover:bg-[#F2F4F7] inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[#FF7A00]" />
                    Photo / Logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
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
                    Nom Client / Garage <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={values.name}
                    onChange={(e) => setField('name', e.target.value)}
                    placeholder="Ex: Garage Atlas Marrakech"
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] ${
                      errors.name ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.name && <p className="text-xs font-semibold text-red-600">{errors.name}</p>}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Type
                  </label>
                  <select
                    value={values.type}
                    onChange={(e) => setField('type', e.target.value as ClientType)}
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {CLIENT_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Responsable / Contact
                  </label>
                  <input
                    value={values.contactName}
                    onChange={(e) => setField('contactName', e.target.value)}
                    placeholder="Ex: Ahmed Benjelloun"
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
                    placeholder="Ex: 06 61 44 77 10"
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
                    placeholder="Ex: 05 24 33 12 00"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>

                {!values.whatsappSameAsPhone && (
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Numéro WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={values.whatsapp}
                      onChange={(e) => setField('whatsapp', e.target.value)}
                      placeholder="Ex: 06 61 44 77 10"
                      className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                    />
                  </div>
                )}

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Email
                  </label>
                  <input
                    type="email"
                    value={values.email}
                    onChange={(e) => setField('email', e.target.value)}
                    placeholder="Ex: contact@garage-atlas.ma"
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
                    list="delivery-zones-city-list"
                    value={values.city}
                    onChange={(e) => {
                      const nextCity = e.target.value;
                      const matched = effectiveZones.find(
                        (z) => z.city.toLowerCase() === nextCity.trim().toLowerCase()
                      );
                      const autoKm = matched
                        ? Math.max(0, Number(matched.defaultDistanceKm) || 0)
                        : estimateDistanceFromAgadir(effectiveZones, nextCity);
                      setValues((prev) => ({
                        ...prev,
                        city: nextCity,
                        distanceFromAgadirKm: matched || autoKm > 0 ? String(autoKm) : prev.distanceFromAgadirKm,
                      }));
                    }}
                    placeholder="Ex: Agadir Centre, Inezgane, Guelmim..."
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                  <datalist id="delivery-zones-city-list">
                    {effectiveZones.map((z) => (
                      <option key={z.id} value={z.city} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Distance (Km) depuis Agadir
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={values.distanceFromAgadirKm}
                    onChange={(e) => setField('distanceFromAgadirKm', e.target.value)}
                    placeholder="Ex: 15"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Quartier
                  </label>
                  <input
                    value={values.district}
                    onChange={(e) => setField('district', e.target.value)}
                    placeholder="Ex: Talborjt, Dakhla, Zone Industrielle..."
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
                    placeholder="Ex: Avenue Hassan II, Immeuble B, Lot 19"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px]"
                  />
                </div>
              </div>
            </section>

            {/* SECTION 2: PROFESSIONNEL */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <Building2 className="w-4 h-4 text-[#0F2A4A] dark:text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Professionnel</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">ICE</label>
                  <input
                    value={values.ice}
                    onChange={(e) => setField('ice', e.target.value)}
                    placeholder="001234567000089"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">RC</label>
                  <input
                    value={values.rc}
                    onChange={(e) => setField('rc', e.target.value)}
                    placeholder="Ex: 45892"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Patente
                  </label>
                  <input
                    value={values.patente}
                    onChange={(e) => setField('patente', e.target.value)}
                    placeholder="Ex: 45129876"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">IF</label>
                  <input
                    value={values.ifNumber}
                    onChange={(e) => setField('ifNumber', e.target.value)}
                    placeholder="Identifiant Fiscal"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    N° CNSS
                  </label>
                  <input
                    value={values.cnssNumber}
                    onChange={(e) => setField('cnssNumber', e.target.value)}
                    placeholder="Numéro CNSS"
                    className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums"
                  />
                </div>
              </div>
            </section>

            {/* SECTION 3: COMMERCIAL */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <CreditCard className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Commercial</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Plafond Crédit / Dette Max (DH)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="100"
                    value={values.creditLimit}
                    onChange={(e) => setField('creditLimit', e.target.value)}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums ${
                      errors.creditLimit ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.creditLimit && (
                    <p className="text-xs font-semibold text-red-600">{errors.creditLimit}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Délai Paiement (jours)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={values.paymentDelayDays}
                    onChange={(e) => setField('paymentDelayDays', e.target.value)}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums ${
                      errors.paymentDelayDays ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.paymentDelayDays && (
                    <p className="text-xs font-semibold text-red-600">{errors.paymentDelayDays}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Mode Paiement préféré
                  </label>
                  <select
                    value={values.preferredPayment}
                    onChange={(e) =>
                      setField('preferredPayment', e.target.value as ClientPaymentPreference)
                    }
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  >
                    {PAYMENT_PREFERENCES.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Remise % (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={values.discountPct}
                    onChange={(e) => setField('discountPct', e.target.value)}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums ${
                      errors.discountPct ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.discountPct && (
                    <p className="text-xs font-semibold text-red-600">{errors.discountPct}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    {mode === 'create' ? 'Points Fidélité de départ' : 'Points Fidélité'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={values.loyaltyPoints}
                    onChange={(e) => setField('loyaltyPoints', e.target.value)}
                    className={`mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] tabular-nums ${
                      errors.loyaltyPoints ? '!border-red-500 ring-2 ring-red-100' : ''
                    }`}
                  />
                  {errors.loyaltyPoints && (
                    <p className="text-xs font-semibold text-red-600">{errors.loyaltyPoints}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                    Note / Évaluation
                  </label>
                  <div className="flex items-center gap-1 h-[42px] px-3 rounded-[12px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-[#163063]">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setField('rating', star)}
                        aria-label={`${star} étoiles`}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= values.rating
                              ? 'text-[#FF7A00] fill-[#FF7A00]'
                              : 'text-slate-300 dark:text-slate-500'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 4: NOTES */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] dark:border-white/10 pb-2.5">
                <FileText className="w-4 h-4 text-[#0F2A4A] dark:text-[#FF7A00] shrink-0" />
                <h3 className="text-sm font-bold text-[#0F2A4A] dark:text-white">Notes</h3>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white">
                  Note interne
                </label>
                <textarea
                  rows={3}
                  value={values.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                  placeholder='Ex: "Bon client fidèle", "Attention plafond presque atteint", "Cash uniquement"'
                  className="mx-input w-full px-3.5 py-2.5 text-sm rounded-[12px] resize-y"
                />
              </div>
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

      {/* Unsaved changes confirm */}
      <DiscardConfirmDialog
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
      />

      {/* Mandatory Save Confirmation when modifying an existing client */}
      {confirmEditOpen && pendingClient && (
        <ModalPortal
          onClose={() => {
            setConfirmEditOpen(false);
            setPendingClient(null);
          }}
          role="alertdialog"
          ariaLabel={`Confirmer les modifications pour ${pendingClient.name}`}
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
                    Modifier le client ?
                  </h3>
                  <p className="text-xs text-[#0F2A4A] dark:text-slate-100 mt-1.5 font-medium">
                    Es-tu sûr de vouloir modifier le client <strong>{pendingClient.name}</strong> ?
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-300 mt-1">
                    Si tu cliques Annuler, aucune modification ne sera enregistrée.
                  </p>
                </div>
              </div>
              <ModalCloseButton
                onClick={() => {
                  setConfirmEditOpen(false);
                  setPendingClient(null);
                }}
                label="Annuler"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmEditOpen(false);
                  setPendingClient(null);
                }}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalClient = pendingClient;
                  setConfirmEditOpen(false);
                  setPendingClient(null);
                  onSave(finalClient);
                }}
                className="px-5 py-2 rounded-[10px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
              >
                Oui, Modifier
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
