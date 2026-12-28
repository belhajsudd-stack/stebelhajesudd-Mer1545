import React, { useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  CreditCard,
  FileText,
  Package,
  Plus,
  Star,
  StickyNote,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import {
  PartnerDocument,
  PartnerKind,
  PartnerPaymentTerms,
  SupplierProductItem,
} from '../types';
import { todayDate } from './Brand';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from './ModalPortal';
import { UnifiedPartnerRecord } from '../utils/partnerUtils';

interface PartnerFormModalProps {
  defaultKind: PartnerKind;
  initialPartner?: UnifiedPartnerRecord | null;
  onClose: () => void;
  onSave: (partner: UnifiedPartnerRecord, isEdit: boolean) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-sm text-[#0F2A4A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/40';
const labelCls = 'block text-xs font-semibold text-[#475569] dark:text-slate-200 mb-1';

export const PartnerFormModal: React.FC<PartnerFormModalProps> = ({
  defaultKind,
  initialPartner,
  onClose,
  onSave,
}) => {
  const isEdit = Boolean(initialPartner);

  const [kind, setKind] = useState<PartnerKind>(initialPartner?.kind || defaultKind);
  const [name, setName] = useState(initialPartner?.name || '');
  const [contactName, setContactName] = useState(initialPartner?.contactName || '');
  const [phone, setPhone] = useState(initialPartner?.phone || '');
  const [phone2, setPhone2] = useState(initialPartner?.phone2 || '');
  const [sameWhatsApp, setSameWhatsApp] = useState(
    initialPartner ? !initialPartner.whatsapp || initialPartner.whatsapp === initialPartner.phone : true
  );
  const [whatsapp, setWhatsapp] = useState(initialPartner?.whatsapp || initialPartner?.phone || '');
  const [email, setEmail] = useState(initialPartner?.email || '');
  const [city, setCity] = useState(initialPartner?.city || '');
  const [address, setAddress] = useState(initialPartner?.address || '');

  // Professionnel
  const [ice, setIce] = useState(initialPartner?.ice || '');
  const [rc, setRc] = useState(initialPartner?.rc || '');
  const [patente, setPatente] = useState(initialPartner?.patente || '');
  const [ifNumber, setIfNumber] = useState(initialPartner?.ifNumber || '');
  const [bankName, setBankName] = useState(initialPartner?.bankName || '');
  const [rib, setRib] = useState(initialPartner?.rib || '');
  const [paymentTerms, setPaymentTerms] = useState<PartnerPaymentTerms>(
    initialPartner?.paymentTerms || (defaultKind === 'supplier' ? 'Comptant' : '30j')
  );

  // Commercial Fournisseur
  const [products, setProducts] = useState<SupplierProductItem[]>(
    initialPartner?.products && initialPartner.products.length > 0
      ? initialPartner.products
      : [{ name: '', unitPrice: 0, moq: 10 }]
  );
  const [deliveryDelayDays, setDeliveryDelayDays] = useState<string>(
    initialPartner?.deliveryDelayDays != null ? String(initialPartner.deliveryDelayDays) : ''
  );
  const [supplierDiscountPct, setSupplierDiscountPct] = useState<string>(
    initialPartner?.supplierDiscountPct != null ? String(initialPartner.supplierDiscountPct) : ''
  );
  const [deliveryFee, setDeliveryFee] = useState<string>(
    initialPartner?.deliveryFee != null ? String(initialPartner.deliveryFee) : ''
  );
  const [rating, setRating] = useState<number>(initialPartner?.rating || 4);

  // Commercial Distributeur
  const [specialDiscountPct, setSpecialDiscountPct] = useState<string>(
    initialPartner?.specialDiscountPct != null ? String(initialPartner.specialDiscountPct) : ''
  );
  const [qtyMonthly, setQtyMonthly] = useState<string>(
    initialPartner?.qtyMonthly != null ? String(initialPartner.qtyMonthly) : ''
  );
  const [salesMonthly, setSalesMonthly] = useState<string>(
    initialPartner?.salesMonthly != null ? String(initialPartner.salesMonthly) : ''
  );
  const [territory, setTerritory] = useState(initialPartner?.territory || initialPartner?.city || '');
  const [contractEnd, setContractEnd] = useState(initialPartner?.contractEnd || '');
  const [monthlyTarget, setMonthlyTarget] = useState<string>(
    initialPartner?.monthlyTarget != null ? String(initialPartner.monthlyTarget) : ''
  );

  // Dettes
  const [amountWeOwe, setAmountWeOwe] = useState<string>(
    initialPartner?.amountWeOwe != null ? String(initialPartner.amountWeOwe) : '0'
  );
  const [dueDate, setDueDate] = useState(initialPartner?.dueDate || '');

  // Documents & Notes
  const [documents, setDocuments] = useState<PartnerDocument[]>(initialPartner?.documents || []);
  const [docKind, setDocKind] = useState<PartnerDocument['kind']>('Contrat');
  const [notes, setNotes] = useState(initialPartner?.notes || '');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [showDiscard, setShowDiscard] = useState(false);
  const [pendingSavePayload, setPendingSavePayload] = useState<UnifiedPartnerRecord | null>(null);

  const markDirty = () => {
    if (!dirty) setDirty(true);
  };

  const requestClose = () => {
    if (dirty) {
      setShowDiscard(true);
    } else {
      onClose();
    }
  };

  const addProductRow = () => {
    markDirty();
    setProducts((prev) => [...prev, { name: '', unitPrice: 0, moq: 1 }]);
  };

  const updateProductRow = (idx: number, patch: Partial<SupplierProductItem>) => {
    markDirty();
    setProducts((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeProductRow = (idx: number) => {
    markDirty();
    setProducts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      markDirty();
      setDocuments((prev) => [
        {
          id: `doc-${Date.now()}`,
          kind: docKind,
          name: file.name,
          dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
          uploadedAt: todayDate(),
        },
        ...prev,
      ]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const removeDoc = (id: string) => {
    markDirty();
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const buildPayload = (): UnifiedPartnerRecord => {
    const cleanedProducts = products
      .filter((p) => p.name.trim().length > 0)
      .map((p) => ({
        name: p.name.trim(),
        unitPrice: Math.max(0, Number(p.unitPrice) || 0),
        moq: Math.max(1, Number(p.moq) || 1),
      }));

    return {
      id: initialPartner?.id || `${kind === 'supplier' ? 'sup' : 'dist'}-${Date.now()}`,
      kind,
      name: name.trim(),
      contactName: contactName.trim() || undefined,
      phone: phone.trim(),
      phone2: phone2.trim() || undefined,
      whatsapp: (sameWhatsApp ? phone.trim() : whatsapp.trim()) || undefined,
      email: email.trim() || undefined,
      city: city.trim() || 'Maroc',
      address: address.trim() || undefined,
      ice: ice.trim() || undefined,
      rc: rc.trim() || undefined,
      patente: patente.trim() || undefined,
      ifNumber: ifNumber.trim() || undefined,
      bankName: bankName.trim() || undefined,
      rib: rib.trim() || undefined,
      paymentTerms,
      products: cleanedProducts,
      deliveryDelayDays: deliveryDelayDays !== '' ? Math.max(0, Number(deliveryDelayDays) || 0) : undefined,
      supplierDiscountPct:
        supplierDiscountPct !== '' ? Math.max(0, Math.min(100, Number(supplierDiscountPct) || 0)) : undefined,
      deliveryFee: deliveryFee !== '' ? Math.max(0, Number(deliveryFee) || 0) : undefined,
      specialDiscountPct: Math.max(0, Math.min(100, Number(specialDiscountPct) || 0)),
      qtyMonthly: Math.max(0, Number(qtyMonthly) || 0),
      salesMonthly: Math.max(0, Number(salesMonthly) || 0),
      territory: territory.trim() || undefined,
      contractEnd: contractEnd.trim(),
      monthlyTarget: monthlyTarget !== '' ? Math.max(0, Number(monthlyTarget) || 0) : undefined,
      amountWeOwe: Math.max(0, Number(amountWeOwe) || 0),
      dueDate: dueDate.trim() || undefined,
      rating: Math.max(1, Math.min(5, rating || 4)),
      reliabilityPct: initialPartner?.reliabilityPct,
      lastOrderDate: initialPartner?.lastOrderDate || todayDate(),
      documents,
      notes: notes.trim() || undefined,
      paymentHistory: initialPartner?.paymentHistory || [],
      orderHistory: initialPartner?.orderHistory || [],
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { name?: string; phone?: string } = {};
    if (!name.trim()) nextErrors.name = 'Le nom de la société est obligatoire.';
    if (!phone.trim()) nextErrors.phone = 'Le numéro de téléphone est obligatoire.';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    const payload = buildPayload();
    if (isEdit) {
      setPendingSavePayload(payload);
    } else {
      onSave(payload, false);
    }
  };

  const titleText = isEdit
    ? `Modifier ${initialPartner?.name}`
    : kind === 'supplier'
    ? 'Nouveau Fournisseur'
    : 'Nouveau Distributeur';

  return (
    <>
      <ModalPortal
        onClose={requestClose}
        ariaLabel={titleText}
        zIndexClass="z-[106]"
        overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      >
        <form
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-3xl max-h-[calc(100dvh-20px)] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[12px] bg-[#0F2A4A] text-white flex items-center justify-center shrink-0">
                {kind === 'supplier' ? (
                  <Building2 className="w-5 h-5" />
                ) : (
                  <Truck className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#0F2A4A] dark:text-white truncate">
                  {titleText}
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-300">
                  Les champs marqués * sont obligatoires
                </p>
              </div>
            </div>
            <ModalCloseButton onClick={requestClose} label="Fermer" />
          </div>

          {/* Scrollable Form Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
            {/* 1. INFORMATIONS */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#FF7A00]" />
                Informations générales
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelCls}>
                    Nom Société <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      markDirty();
                      setName(e.target.value);
                      if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                    }}
                    placeholder="Ex: PetroCasa Supply / Distrib Maghreb"
                    className={`${inputCls} ${errors.name ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                  />
                  {errors.name && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 mt-1">
                      {errors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Type</label>
                  <select
                    value={kind}
                    disabled={isEdit}
                    onChange={(e) => {
                      markDirty();
                      setKind(e.target.value as PartnerKind);
                    }}
                    className={`${inputCls} disabled:opacity-65`}
                  >
                    <option value="supplier">Fournisseur</option>
                    <option value="distributor">Distributeur</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Responsable / Contact</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => {
                      markDirty();
                      setContactName(e.target.value);
                    }}
                    placeholder="Nom du contact principal"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    Téléphone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      markDirty();
                      setPhone(e.target.value);
                      if (sameWhatsApp) setWhatsapp(e.target.value);
                      if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
                    }}
                    placeholder="05 / 06 XX XX XX XX"
                    className={`${inputCls} ${errors.phone ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                  />
                  {errors.phone && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 mt-1">
                      {errors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>2ème Téléphone</label>
                  <input
                    type="tel"
                    value={phone2}
                    onChange={(e) => {
                      markDirty();
                      setPhone2(e.target.value);
                    }}
                    placeholder="Optionnel"
                    className={inputCls}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-[#475569] dark:text-slate-200">
                      WhatsApp
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sameWhatsApp}
                        onChange={(e) => {
                          markDirty();
                          setSameWhatsApp(e.target.checked);
                          if (e.target.checked) setWhatsapp(phone);
                        }}
                        className="accent-[#FF7A00]"
                      />
                      Même numéro
                    </label>
                  </div>
                  <input
                    type="tel"
                    disabled={sameWhatsApp}
                    value={sameWhatsApp ? phone : whatsapp}
                    onChange={(e) => {
                      markDirty();
                      setWhatsapp(e.target.value);
                    }}
                    placeholder="Numéro WhatsApp"
                    className={`${inputCls} disabled:opacity-65`}
                  />
                </div>

                <div>
                  <label className={labelCls}>Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      markDirty();
                      setEmail(e.target.value);
                    }}
                    placeholder="contact@societe.ma"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Ville</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => {
                      markDirty();
                      setCity(e.target.value);
                    }}
                    placeholder="Casablanca, Marrakech, Agadir..."
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Adresse complète</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => {
                      markDirty();
                      setAddress(e.target.value);
                    }}
                    placeholder="Quartier, rue, zone industrielle..."
                    className={inputCls}
                  />
                </div>
              </div>
            </section>

            {/* 2. PROFESSIONNEL */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#FF7A00]" />
                Informations professionnelles & bancaires
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>ICE</label>
                  <input
                    type="text"
                    value={ice}
                    onChange={(e) => {
                      markDirty();
                      setIce(e.target.value);
                    }}
                    placeholder="001XXXXXXXXXXXX"
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelCls}>RC</label>
                  <input
                    type="text"
                    value={rc}
                    onChange={(e) => {
                      markDirty();
                      setRc(e.target.value);
                    }}
                    placeholder="N° RC"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Patente</label>
                  <input
                    type="text"
                    value={patente}
                    onChange={(e) => {
                      markDirty();
                      setPatente(e.target.value);
                    }}
                    placeholder="N° Patente"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>IF (Identifiant Fiscal)</label>
                  <input
                    type="text"
                    value={ifNumber}
                    onChange={(e) => {
                      markDirty();
                      setIfNumber(e.target.value);
                    }}
                    placeholder="N° IF"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Banque</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => {
                      markDirty();
                      setBankName(e.target.value);
                    }}
                    placeholder="Attijariwafa, BMCE, CIH..."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Conditions Paiement</label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => {
                      markDirty();
                      setPaymentTerms(e.target.value as PartnerPaymentTerms);
                    }}
                    className={inputCls}
                  >
                    <option value="Comptant">Comptant</option>
                    <option value="30j">30 jours</option>
                    <option value="60j">60 jours</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className={labelCls}>RIB (24 chiffres)</label>
                  <input
                    type="text"
                    value={rib}
                    onChange={(e) => {
                      markDirty();
                      setRib(e.target.value);
                    }}
                    placeholder="Ex: 007 780 0000123456789012 34"
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>
            </section>

            {/* 3A. COMMERCIAL FOURNISSEUR */}
            {kind === 'supplier' ? (
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#FF7A00]" />
                    Commercial Fournisseur & Tarifs
                  </h3>
                  <button
                    type="button"
                    onClick={addProductRow}
                    className="text-xs font-bold text-[#FF7A00] hover:text-[#e06a00] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter produit
                  </button>
                </div>

                <div className="space-y-2">
                  {products.map((prod, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-end bg-white dark:bg-[#163063] rounded-[12px] p-2.5 border border-[#E8ECF1] dark:border-white/10"
                    >
                      <div className="col-span-12 sm:col-span-6">
                        <label className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
                          Produit / Variante
                        </label>
                        <input
                          type="text"
                          value={prod.name}
                          onChange={(e) => updateProductRow(idx, { name: e.target.value })}
                          placeholder="Ex: SAE 40 1L, 10W-40 5L"
                          className={`${inputCls} py-1.5 text-xs`}
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-2">
                        <label className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
                          MOQ
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={prod.moq}
                          onChange={(e) =>
                            updateProductRow(idx, { moq: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className={`${inputCls} py-1.5 text-xs tabular-nums`}
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-3">
                        <label className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
                          Prix / u (DH)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={prod.unitPrice}
                          onChange={(e) =>
                            updateProductRow(idx, {
                              unitPrice: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={`${inputCls} py-1.5 text-xs tabular-nums`}
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeProductRow(idx)}
                          disabled={products.length === 1}
                          className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 disabled:opacity-30 cursor-pointer"
                          title="Supprimer produit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  <div>
                    <label className={labelCls}>Délai Livraison (jours)</label>
                    <input
                      type="number"
                      min={0}
                      value={deliveryDelayDays}
                      onChange={(e) => {
                        markDirty();
                        setDeliveryDelayDays(e.target.value);
                      }}
                      placeholder="Ex: 3"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Remise Fournisseur (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={supplierDiscountPct}
                      onChange={(e) => {
                        markDirty();
                        setSupplierDiscountPct(e.target.value);
                      }}
                      placeholder="Ex: 5"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Frais Livraison (DH)</label>
                    <input
                      type="number"
                      min={0}
                      value={deliveryFee}
                      onChange={(e) => {
                        markDirty();
                        setDeliveryFee(e.target.value);
                      }}
                      placeholder="Ex: 250"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Qualité / Fiabilité</label>
                    <div className="flex items-center gap-1 h-[38px]">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => {
                            markDirty();
                            setRating(star);
                          }}
                          className="p-0.5 cursor-pointer"
                          title={`${star} / 5`}
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= rating
                                ? 'fill-[#FF7A00] text-[#FF7A00]'
                                : 'text-slate-300 dark:text-slate-500'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              /* 3B. COMMERCIAL DISTRIBUTEUR */
              <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#FF7A00]" />
                  Commercial Distributeur
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Remise Spéciale (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={specialDiscountPct}
                      onChange={(e) => {
                        markDirty();
                        setSpecialDiscountPct(e.target.value);
                      }}
                      placeholder="Ex: 12"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Volume / Mois (unités)</label>
                    <input
                      type="number"
                      min={0}
                      value={qtyMonthly}
                      onChange={(e) => {
                        markDirty();
                        setQtyMonthly(e.target.value);
                      }}
                      placeholder="Ex: 400"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>CA Mensuel (DH)</label>
                    <input
                      type="number"
                      min={0}
                      value={salesMonthly}
                      onChange={(e) => {
                        markDirty();
                        setSalesMonthly(e.target.value);
                      }}
                      placeholder="Ex: 60000"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Territoire / Zone</label>
                    <input
                      type="text"
                      value={territory}
                      onChange={(e) => {
                        markDirty();
                        setTerritory(e.target.value);
                      }}
                      placeholder="Ex: Casablanca, Agadir, Fès"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Fin Contrat</label>
                    <input
                      type="date"
                      value={contractEnd}
                      onChange={(e) => {
                        markDirty();
                        setContractEnd(e.target.value);
                      }}
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Objectif Mensuel (DH)</label>
                    <input
                      type="number"
                      min={0}
                      value={monthlyTarget}
                      onChange={(e) => {
                        markDirty();
                        setMonthlyTarget(e.target.value);
                      }}
                      placeholder="Ex: 80000"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Qualité / Fiabilité</label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => {
                          markDirty();
                          setRating(star);
                        }}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= rating
                              ? 'fill-[#FF7A00] text-[#FF7A00]'
                              : 'text-slate-300 dark:text-slate-500'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* 4. DETTES */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#FF7A00]" />
                Dettes & Échéances
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>À payer (DH)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={amountWeOwe}
                    onChange={(e) => {
                      markDirty();
                      setAmountWeOwe(e.target.value);
                    }}
                    placeholder="Ex: 8500"
                    className={`${inputCls} tabular-nums font-bold`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Prochaine échéance</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => {
                      markDirty();
                      setDueDate(e.target.value);
                    }}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>
            </section>

            {/* 5. DOCUMENTS */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#FF7A00]" />
                Documents (Contrat, Catalogue prix, Attestations)
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={docKind}
                  onChange={(e) => setDocKind(e.target.value as PartnerDocument['kind'])}
                  className="px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-xs font-semibold text-[#0F2A4A] dark:text-white"
                >
                  <option value="Contrat">Contrat</option>
                  <option value="Catalogue">Catalogue prix</option>
                  <option value="Attestation">Attestation</option>
                  <option value="Autre">Autre</option>
                </select>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-[12px] bg-[#0F2A4A] hover:bg-[#1a3e6b] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importer un fichier
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </div>
              {documents.length > 0 && (
                <div className="space-y-1.5">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 bg-white dark:bg-[#163063] rounded-[10px] px-3 py-2 border border-[#E8ECF1] dark:border-white/10 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#FF7A00] me-2">[{doc.kind}]</span>
                        <span className="font-medium text-[#0F2A4A] dark:text-white truncate">
                          {doc.name}
                        </span>
                        <span className="text-[10px] text-[#64748B] ms-2 tabular-nums">
                          {doc.uploadedAt}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDoc(doc.id)}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 6. NOTES */}
            <section className="rounded-[16px] border border-[#E8ECF1] dark:border-white/10 bg-[#F8FAFD] dark:bg-[#0F2349]/60 p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-[#FF7A00]" />
                Notes internes
              </h3>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => {
                  markDirty();
                  setNotes(e.target.value);
                }}
                placeholder="Ex: Bon fournisseur, délai respecté, remise sur volume..."
                className={inputCls}
              />
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="sticky bottom-0 z-10 shrink-0 px-5 py-3.5 bg-white dark:bg-[#163063] border-t border-[#EEF1F5] dark:border-white/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={requestClose}
              className="px-4 py-2.5 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#e56d00] text-white text-xs font-bold cursor-pointer"
            >
              Sauvegarder
            </button>
          </div>
        </form>
      </ModalPortal>

      {/* Edit confirmation modal */}
      {pendingSavePayload && (
        <ModalPortal
          onClose={() => setPendingSavePayload(null)}
          role="alertdialog"
          ariaLabel="Confirmer les modifications"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                Confirmer la modification
              </h3>
              <ModalCloseButton onClick={() => setPendingSavePayload(null)} label="Fermer" />
            </div>
            <div className="p-5 text-sm text-[#0F2A4A] dark:text-slate-100 leading-relaxed">
              Enregistrer les modifications pour <strong>{pendingSavePayload.name}</strong> ?
            </div>
            <div className="px-5 py-3.5 border-t border-[#EEF1F5] dark:border-white/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingSavePayload(null)}
                className="px-4 py-2 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = pendingSavePayload;
                  setPendingSavePayload(null);
                  onSave(p, true);
                }}
                className="px-5 py-2 rounded-[12px] bg-[#FF7A00] hover:bg-[#e56d00] text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      <DiscardConfirmDialog
        open={showDiscard}
        onCancel={() => setShowDiscard(false)}
        onConfirm={() => {
          setShowDiscard(false);
          onClose();
        }}
      />
    </>
  );
};
