import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Route,
  Zap,
  Plus,
  Pencil,
  Trash2,
  Calculator,
  Gift,
  Save,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../store';
import { DeliveryPricingMode, DeliveryZone } from '../types';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  formatCleanNumber,
  getEffectiveDeliveryMode,
  getEffectiveDeliveryZones,
  getHybridExampleText,
  getKmPricingParams,
} from '../utils/deliveryPricing';

interface ZoneDraft {
  id: string;
  city: string;
  defaultDistanceKm: string;
  price: string;
  includedKm: string;
  extraPricePerKm: string;
  eta: string;
  carrier: string;
  available: boolean;
  note: string;
}

const ETA_OPTIONS = ['24h', '48h', '72h'];
const CARRIER_OPTIONS = ['Livreur propre', 'Amana', 'Aramex', 'Autre'];

export const DeliveryPricingSection: React.FC = () => {
  const { state, setState, showToast, t } = useApp();
  const s = state.settings;

  const activeMode: DeliveryPricingMode = getEffectiveDeliveryMode(s);
  const zones = useMemo(() => getEffectiveDeliveryZones(s.deliveryZones), [s.deliveryZones]);
  const kmParams = useMemo(() => getKmPricingParams(s), [s]);

  const [simDistanceStr, setSimDistanceStr] = useState<string>('15');
  const [editingZone, setEditingZone] = useState<ZoneDraft | null>(null);
  const [isNewZone, setIsNewZone] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeliveryZone | null>(null);

  const persistDeliverySettings = (patch: Partial<typeof s>, toastMessage?: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
    if (toastMessage) {
      showToast(toastMessage, 'success');
    }
  };

  const handleSelectMode = (mode: DeliveryPricingMode) => {
    persistDeliverySettings(
      {
        deliveryMode: mode,
        deliveryZones: zones,
        deliveryKmBasePrice: kmParams.basePrice,
        deliveryPricePerKm: kmParams.pricePerKm,
        deliveryMaxDistanceKm: kmParams.maxDistanceKm,
      },
      mode === 'fixed'
        ? t('Mode sélectionné : Par Zone Fixe', 'الوضع المختار: حسب المنطقة الثابتة', 'Selected mode: Fixed Zone')
        : mode === 'km'
          ? t('Mode sélectionné : Par Kilomètre', 'الوضع المختار: حسب الكيلومتر', 'Selected mode: Per Km')
          : t('Mode sélectionné : Hybride - Zone + Km', 'الوضع المختار: هجين - منطقة + كم', 'Selected mode: Hybrid')
    );
  };

  const openAddZone = () => {
    setIsNewZone(true);
    setZoneError(null);
    setEditingZone({
      id: `ag-${Date.now()}`,
      city: '',
      defaultDistanceKm: '',
      price: '',
      includedKm: '0',
      extraPricePerKm: '2',
      eta: '24h',
      carrier: 'Livreur propre',
      available: true,
      note: '',
    });
  };

  const openEditZone = (z: DeliveryZone) => {
    setIsNewZone(false);
    setZoneError(null);
    setEditingZone({
      id: z.id,
      city: z.city,
      defaultDistanceKm: String(z.defaultDistanceKm ?? 0),
      price: String(z.price ?? 0),
      includedKm: String(z.includedKm ?? 0),
      extraPricePerKm: String(z.extraPricePerKm ?? 0),
      eta: ETA_OPTIONS.includes(z.eta) ? z.eta : '24h',
      carrier: z.carrier && CARRIER_OPTIONS.includes(z.carrier) ? z.carrier : 'Livreur propre',
      available: z.available !== false,
      note: z.note || '',
    });
  };

  const handleSaveZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingZone) return;
    const cleanCity = editingZone.city.trim();
    if (!cleanCity) {
      setZoneError(
        t('Veuillez saisir le nom de la ville / zone.', 'يرجى إدخال اسم المدينة / المنطقة.', 'Please enter the city / zone name.')
      );
      return;
    }
    if (editingZone.defaultDistanceKm.trim() === '' || Number(editingZone.defaultDistanceKm) < 0 || !Number.isFinite(Number(editingZone.defaultDistanceKm))) {
      setZoneError(
        t('Veuillez saisir la distance depuis Agadir (Km).', 'يرجى إدخال المسافة من أكادير (كم).', 'Please enter the distance from Agadir (Km).')
      );
      return;
    }

    const defaultDistanceKm = Math.max(0, Number(editingZone.defaultDistanceKm) || 0);
    const price = Math.max(0, Number(editingZone.price) || 0);
    const includedKm = Math.max(0, Number(editingZone.includedKm) || 0);
    const extraPricePerKm = Math.max(0, Number(editingZone.extraPricePerKm) || 0);

    const nextZone: DeliveryZone = {
      id: editingZone.id,
      city: cleanCity,
      price,
      includedKm,
      extraPricePerKm,
      defaultDistanceKm,
      eta: editingZone.eta || '24h',
      carrier: editingZone.carrier || 'Livreur propre',
      available: editingZone.available,
      note: editingZone.note.trim() || undefined,
    };

    const nextZones = isNewZone
      ? [...zones, nextZone]
      : zones.map((z) => (z.id === nextZone.id ? nextZone : z));

    persistDeliverySettings(
      {
        deliveryMode: activeMode,
        deliveryZones: nextZones,
      },
      isNewZone
        ? t(`Ville « ${cleanCity} » ajoutée`, `تمت إضافة المدينة « ${cleanCity} »`, `City "${cleanCity}" added`)
        : t(`Ville « ${cleanCity} » mise à jour`, `تم تحديث المدينة « ${cleanCity} »`, `City "${cleanCity}" updated`)
    );
    setEditingZone(null);
    setZoneError(null);
  };

  const confirmDeleteZone = () => {
    if (!deleteTarget) return;
    const nextZones = zones.filter((z) => z.id !== deleteTarget.id);
    persistDeliverySettings(
      {
        deliveryMode: activeMode,
        deliveryZones: nextZones,
      },
      t(`Ville « ${deleteTarget.city} » supprimée`, `تم حذف المدينة « ${deleteTarget.city} »`, `City "${deleteTarget.city}" deleted`)
    );
    setDeleteTarget(null);
  };

  const simDistance = Math.max(0, Number(simDistanceStr) || 0);
  const simTotal = Math.round((kmParams.basePrice + simDistance * kmParams.pricePerKm) * 100) / 100;
  const simExceedsMax = kmParams.maxDistanceKm > 0 && simDistance > kmParams.maxDistanceKm;

  const modeCards: Array<{
    id: DeliveryPricingMode;
    label: string;
    subtitle: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'fixed',
      label: t('Par Zone Fixe', 'حسب المنطقة الثابتة', 'Fixed Zone'),
      subtitle: t('Un tarif forfaitaire clair par ville / zone', 'سعر ثابت واضح لكل مدينة / منطقة', 'Flat rate per city / zone'),
      icon: MapPin,
    },
    {
      id: 'km',
      label: t('Par Kilomètre', 'حسب الكيلومتر', 'Per Kilometer'),
      subtitle: t('Calcul automatique selon la distance depuis Agadir', 'حساب تلقائي حسب المسافة من أكادير', 'Automatic calculation from Agadir'),
      icon: Route,
    },
    {
      id: 'hybrid',
      label: t('Hybride - Zone + Km', 'هجين - منطقة + كم', 'Hybrid - Zone + Km'),
      subtitle: t('Tarif de base par zone + extra au-delà des Km inclus', 'سعر أساسي للمنطقة + إضافي بعد الكيلومترات المشمولة', 'Base zone rate + extra beyond included Km'),
      icon: Zap,
    },
  ];

  const renderAddCityButton = () => (
    <button
      type="button"
      onClick={openAddZone}
      className="h-9 px-4 rounded-[8px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
    >
      <Plus className="w-4 h-4 shrink-0" />
      <span>{t('Ajouter une ville / zone', 'إضافة مدينة / منطقة', 'Add city / zone')}</span>
    </button>
  );

  const renderRowActions = (z: DeliveryZone) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => openEditZone(z)}
        className="h-8 px-3 rounded-[8px] border border-[#0F2A4A] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
      >
        <Pencil className="w-3.5 h-3.5" />
        <span>{t('Modifier', 'تعديل', 'Edit')}</span>
      </button>
      <button
        type="button"
        onClick={() => setDeleteTarget(z)}
        className="h-8 px-3 rounded-[8px] border border-[#E2EAF4] bg-white hover:bg-[#FFF4E8] text-[#0F2A4A] hover:text-[#FF7A00] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>{t('Supprimer', 'حذف', 'Delete')}</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Main Delivery Pricing Card */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-5">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2EAF4]">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A]">
              {t('Tarifs de livraison', 'أسعار التوصيل', 'Delivery Pricing')}
            </h2>
            <p className="text-[13px] text-[#475569] mt-0.5 leading-[1.5]">
              {t(
                'Centre de départ : Agadir. Choisissez la méthode de calcul appliquée automatiquement dans les ventes.',
                'مركز الانطلاق: أكادير. اختر طريقة الحساب المطبقة تلقائياً في المبيعات.',
                'Hub origin: Agadir. Choose the pricing method automatically applied in Sales.'
              )}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[8px] bg-[#F2F6FC] border border-[#E2EAF4] text-[13px] font-semibold text-[#0F2A4A]">
            <MapPin className="w-4 h-4 text-[#FF7A00] shrink-0" />
            <span>{t('Centre : Agadir', 'المركز: أكادير', 'Hub: Agadir')}</span>
          </div>
        </div>

        {/* 1. Three Equal Mode Selector Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {modeCards.map((m) => {
            const Icon = m.icon;
            const isActive = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMode(m.id)}
                className={`min-h-[82px] w-full rounded-[12px] border p-4 text-start transition-all cursor-pointer flex items-start gap-3 ${
                  isActive
                    ? 'bg-[#FF7A00] border-[#FF7A00] text-white shadow-[0_6px_18px_rgba(255,122,0,0.22)]'
                    : 'bg-white border-[#E2EAF4] text-[#0F2A4A] hover:bg-[#F2F6FC] hover:border-[#0F2A4A]/30'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#F2F6FC] text-[#FF7A00]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[14px] font-bold leading-snug ${isActive ? 'text-white' : 'text-[#0F2A4A]'}`}>
                    {m.label}
                  </span>
                  <span className={`block text-[12px] mt-1 leading-snug ${isActive ? 'text-white/90' : 'text-[#475569]'}`}>
                    {m.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* MODE 1: PAR ZONE FIXE */}
        {activeMode === 'fixed' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[15px] font-bold text-[#0F2A4A]">
                {t('Grille des tarifs fixes par zone (depuis Agadir)', 'جدول الأسعار الثابتة حسب المنطقة (من أكادير)', 'Fixed Rates by Zone (from Agadir)')}
              </h3>
              {renderAddCityButton()}
            </div>

            <div className="overflow-x-auto rounded-[12px] border border-[#E2EAF4]">
              <table className="w-full text-start border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#0F2A4A]">
                    <th className="py-3 px-4 text-start text-[12px] font-bold text-white">
                      {t('Zone', 'المنطقة', 'Zone')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                      {t('Tarif (DH)', 'السعر (درهم)', 'Rate (MAD)')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white w-52">
                      {t('Actions', 'إجراءات', 'Actions')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {zones.map((z, idx) => (
                    <tr
                      key={z.id}
                      className={`border-b border-[#E2EAF4] last:border-0 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F2A4A]">
                          {z.city}
                          {z.available === false && (
                            <span className="ms-2 text-[11px] font-semibold text-[#FF7A00]">
                              ({t('Indisponible', 'غير متاح', 'Unavailable')})
                            </span>
                          )}
                        </div>
                        {z.note && <div className="text-[11px] text-[#5A6B7A] mt-0.5">{z.note}</div>}
                      </td>
                      <td className="py-3 px-4 text-end font-bold text-[#000000] tabular-nums">
                        {formatCleanNumber(z.price)} DH
                      </td>
                      <td className="py-3 px-4">{renderRowActions(z)}</td>
                    </tr>
                  ))}
                  {zones.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 px-4 text-center text-[#475569]">
                        {t('Aucune ville / zone configurée.', 'لا توجد مدن / مناطق مضافة.', 'No cities / zones configured.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODE 2: PAR KILOMÈTRE */}
        {activeMode === 'km' && (
          <div className="space-y-4">
            <div className="rounded-[12px] bg-[#F2F6FC] border border-[#E2EAF4] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F2A4A]">
                <Calculator className="w-4 h-4 text-[#FF7A00] shrink-0" />
                <span>{t('Formule appliquée :', 'الصيغة المطبقة:', 'Formula:')}</span>
              </div>
              <span className="text-[13px] font-bold text-[#0F2A4A] bg-white border border-[#E2EAF4] rounded-[8px] px-3 py-1">
                {t(
                  'Prix de base + (Distance × Prix par Km)',
                  'السعر الأساسي + (المسافة × السعر لكل كم)',
                  'Base price + (Distance × Price per Km)'
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="space-y-1.5">
                <span className="block text-[13px] font-semibold text-[#0F2A4A]">
                  {t('Prix de base (DH)', 'السعر الأساسي (درهم)', 'Base price (MAD)')}
                </span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={kmParams.basePrice}
                  onChange={(e) =>
                    persistDeliverySettings({
                      deliveryMode: 'km',
                      deliveryKmBasePrice: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] font-semibold text-[#000000] tabular-nums"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-[13px] font-semibold text-[#0F2A4A]">
                  {t('Prix par Km (DH / Km)', 'السعر لكل كم (درهم / كم)', 'Price per Km (MAD / Km)')}
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={kmParams.pricePerKm}
                  onChange={(e) =>
                    persistDeliverySettings({
                      deliveryMode: 'km',
                      deliveryPricePerKm: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] font-semibold text-[#000000] tabular-nums"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-[13px] font-semibold text-[#0F2A4A]">
                  {t('Distance max (Km)', 'المسافة القصوى (كم)', 'Max distance (Km)')}
                </span>
                <input
                  type="number"
                  min={0}
                  step="5"
                  value={kmParams.maxDistanceKm}
                  onChange={(e) =>
                    persistDeliverySettings({
                      deliveryMode: 'km',
                      deliveryMaxDistanceKm: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] font-semibold text-[#000000] tabular-nums"
                />
              </label>
            </div>

            {/* Live Simulator */}
            <div className="rounded-[12px] border border-[#E2EAF4] bg-[#F2F6FC] p-4 space-y-3">
              <div className="text-[14px] font-bold text-[#0F2A4A]">
                {t('Simulateur en direct', 'محاكي مباشر', 'Live Simulator')}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <label className="space-y-1.5">
                  <span className="block text-[13px] font-medium text-[#475569]">
                    {t('Distance depuis Agadir (Km)', 'المسافة من أكادير (كم)', 'Distance from Agadir (Km)')}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={simDistanceStr}
                      onChange={(e) => setSimDistanceStr(e.target.value)}
                      placeholder="Ex: 15"
                      className="mx-input w-full h-9 px-3 rounded-[8px] bg-white text-[13px] font-bold text-[#0F2A4A] tabular-nums"
                    />
                    <span className="text-[13px] font-bold text-[#0F2A4A] shrink-0">Km</span>
                  </div>
                </label>

                <div className="rounded-[10px] bg-white border border-[#E2EAF4] p-3.5 flex items-center justify-between gap-3">
                  <div className="text-[13px] text-[#475569] tabular-nums">
                    {formatCleanNumber(kmParams.basePrice)} + ({formatCleanNumber(simDistance)} × {formatCleanNumber(kmParams.pricePerKm)})
                  </div>
                  <div className="text-[18px] font-bold text-[#FF7A00] tabular-nums shrink-0">
                    = {formatCleanNumber(simTotal)} DH
                  </div>
                </div>
              </div>
              {simExceedsMax && (
                <div className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#0F2A4A] bg-white border border-[#FF7A00] rounded-[8px] px-3 py-1.5">
                  <AlertCircle className="w-4 h-4 text-[#FF7A00] shrink-0" />
                  <span>
                    {t(
                      `Attention : ${formatCleanNumber(simDistance)} Km dépasse la distance maximale (${formatCleanNumber(kmParams.maxDistanceKm)} Km).`,
                      `تنبيه: ${formatCleanNumber(simDistance)} كم تتجاوز المسافة القصوى (${formatCleanNumber(kmParams.maxDistanceKm)} كم).`,
                      `Warning: ${formatCleanNumber(simDistance)} Km exceeds max distance (${formatCleanNumber(kmParams.maxDistanceKm)} Km).`
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Reference table "Mes villes / zones" below Simulator */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-bold text-[#0F2A4A]">
                    {t('Mes villes / zones', 'المدن والمناطق الخاصة بي', 'My cities / zones')}
                  </h3>
                  <p className="text-[12px] text-[#475569] mt-0.5">
                    {t(
                      'Référence des distances depuis Agadir et tarif calculé automatiquement.',
                      'مرجع المسافات من أكادير والسعر المحسوب تلقائياً.',
                      'Distance reference from Agadir with auto-calculated tariff.'
                    )}
                  </p>
                </div>
                {renderAddCityButton()}
              </div>

              <div className="overflow-x-auto rounded-[12px] border border-[#E2EAF4]">
                <table className="w-full text-start border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#0F2A4A]">
                      <th className="py-3 px-4 text-start text-[12px] font-bold text-white">
                        {t('Ville', 'المدينة', 'City')}
                      </th>
                      <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                        {t('Distance depuis Agadir (Km)', 'المسافة من أكادير (كم)', 'Distance from Agadir (Km)')}
                      </th>
                      <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                        {t('Tarif calculé auto', 'السعر المحسوب تلقائياً', 'Auto-calculated Rate')}
                      </th>
                      <th className="py-3 px-4 text-center text-[12px] font-bold text-white">
                        {t('Délai', 'المدة', 'ETA')}
                      </th>
                      <th className="py-3 px-4 text-end text-[12px] font-bold text-white w-52">
                        {t('Actions', 'إجراءات', 'Actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {zones.map((z, idx) => {
                      const dist = Math.max(0, Number(z.defaultDistanceKm) || 0);
                      const autoPrice = Math.round((kmParams.basePrice + dist * kmParams.pricePerKm) * 100) / 100;
                      return (
                        <tr
                          key={z.id}
                          className={`border-b border-[#E2EAF4] last:border-0 ${
                            idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#0F2A4A]">
                              {z.city}
                              {z.available === false && (
                                <span className="ms-2 text-[11px] font-semibold text-[#FF7A00]">
                                  ({t('Indisponible', 'غير متاح', 'Unavailable')})
                                </span>
                              )}
                            </div>
                            {(z.carrier || z.note) && (
                              <div className="text-[11px] text-[#5A6B7A] mt-0.5">
                                {[z.carrier, z.note].filter(Boolean).join(' — ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-end text-[#000000] tabular-nums font-medium">
                            {formatCleanNumber(dist)} Km
                          </td>
                          <td className="py-3 px-4 text-end font-bold text-[#FF7A00] tabular-nums">
                            {formatCleanNumber(autoPrice)} DH
                          </td>
                          <td className="py-3 px-4 text-center text-[#475569] whitespace-nowrap">
                            {z.eta || '24h'}
                          </td>
                          <td className="py-3 px-4">{renderRowActions(z)}</td>
                        </tr>
                      );
                    })}
                    {zones.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 px-4 text-center text-[#475569]">
                          {t('Aucune ville / zone configurée.', 'لا توجد مدن / مناطق مضافة.', 'No cities / zones configured.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* MODE 3: HYBRIDE - ZONE + KM */}
        {activeMode === 'hybrid' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-bold text-[#0F2A4A]">
                  {t('Grille Hybride — Zone + Kilomètre (depuis Agadir)', 'الجدول الهجين — منطقة + كيلومتر (من أكادير)', 'Hybrid Grid — Zone + Km (from Agadir)')}
                </h3>
                <p className="text-[12px] text-[#475569] mt-0.5">
                  {t(
                    'Tarif de base appliqué jusqu’aux Km inclus, puis prix extra par Km supplémentaire.',
                    'يتم تطبيق السعر الأساسي حتى الكيلومترات المشمولة، ثم سعر إضافي لكل كيلومتر زائد.',
                    'Base rate applies up to included Km, then extra rate per additional Km.'
                  )}
                </p>
              </div>
              {renderAddCityButton()}
            </div>

            <div className="overflow-x-auto rounded-[12px] border border-[#E2EAF4]">
              <table className="w-full text-start border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#0F2A4A]">
                    <th className="py-3 px-4 text-start text-[12px] font-bold text-white">
                      {t('Zone', 'المنطقة', 'Zone')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                      {t('Tarif de base', 'السعر الأساسي', 'Base Rate')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                      {t('Km inclus', 'كم مشمول', 'Included Km')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                      {t('Prix par Km extra', 'سعر كم إضافي', 'Extra / Km')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white">
                      {t('Exemple calculé', 'مثال محسوب', 'Example')}
                    </th>
                    <th className="py-3 px-4 text-end text-[12px] font-bold text-white w-52">
                      {t('Actions', 'إجراءات', 'Actions')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {zones.map((z, idx) => (
                    <tr
                      key={z.id}
                      className={`border-b border-[#E2EAF4] last:border-0 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F2A4A]">
                          {z.city}
                          {z.available === false && (
                            <span className="ms-2 text-[11px] font-semibold text-[#FF7A00]">
                              ({t('Indisponible', 'غير متاح', 'Unavailable')})
                            </span>
                          )}
                        </div>
                        {z.note && <div className="text-[11px] text-[#5A6B7A] mt-0.5">{z.note}</div>}
                      </td>
                      <td className="py-3 px-4 text-end font-bold text-[#000000] tabular-nums">
                        {formatCleanNumber(z.price)} DH
                      </td>
                      <td className="py-3 px-4 text-end text-[#000000] tabular-nums">
                        {(z.includedKm || 0) > 0 ? `${formatCleanNumber(z.includedKm || 0)} Km` : '0'}
                      </td>
                      <td className="py-3 px-4 text-end text-[#000000] tabular-nums">
                        {(z.extraPricePerKm || 0) > 0 ? `${formatCleanNumber(z.extraPricePerKm || 0)} DH` : '0'}
                      </td>
                      <td className="py-3 px-4 text-end font-semibold text-[#FF7A00] tabular-nums whitespace-nowrap">
                        {getHybridExampleText(z)}
                      </td>
                      <td className="py-3 px-4">{renderRowActions(z)}</td>
                    </tr>
                  ))}
                  {zones.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-[#475569]">
                        {t('Aucune ville / zone configurée.', 'لا توجد مدن / مناطق مضافة.', 'No cities / zones configured.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. Free Delivery Threshold (Always visible for all 3 modes) */}
        <div className="pt-4 border-t border-[#E2EAF4] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-[10px] bg-[#F2F6FC] border border-[#E2EAF4] flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-[#FF7A00]" />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-[#0F2A4A]">
                {t('Livraison gratuite dès', 'توصيل مجاني ابتداءً من', 'Free delivery from')}
              </div>
              <p className="text-[12px] text-[#475569] leading-snug">
                {t(
                  `Si le montant de la commande est ≥ ${formatCleanNumber(s.freeDeliveryThreshold)} DH, la livraison passe automatiquement à 0 DH.`,
                  `إذا كان مبلغ الطلب ≥ ${formatCleanNumber(s.freeDeliveryThreshold)} درهم، يصبح التوصيل مجانياً (0 درهم).`,
                  `If the order subtotal is ≥ ${formatCleanNumber(s.freeDeliveryThreshold)} MAD, delivery is automatically 0 MAD.`
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              step="50"
              value={s.freeDeliveryThreshold}
              onChange={(e) =>
                persistDeliverySettings({
                  freeDeliveryThreshold: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mx-input w-28 h-9 px-3 rounded-[8px] text-end text-[14px] font-bold text-[#0F2A4A] tabular-nums"
            />
            <span className="text-[13px] font-bold text-[#0F2A4A]">DH</span>
          </div>
        </div>
      </div>

      {/* Add / Edit City / Zone Modal (Complete Form) */}
      {editingZone && (
        <ModalPortal
          onClose={() => setEditingZone(null)}
          ariaLabel={
            isNewZone
              ? t('Ajouter une ville / zone', 'إضافة مدينة / منطقة', 'Add city / zone')
              : t('Modifier la ville / zone', 'تعديل المدينة / المنطقة', 'Edit city / zone')
          }
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={handleSaveZone}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E2EAF4] flex items-center justify-between gap-2 bg-white shrink-0">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {isNewZone
                  ? t('Ajouter une ville / zone', 'إضافة مدينة / منطقة', 'Add city / zone')
                  : t('Modifier la ville / zone', 'تعديل المدينة / المنطقة', 'Edit city / zone')}
              </h3>
              <ModalCloseButton onClick={() => setEditingZone(null)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            {/* Scrollable Form Fields */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-[13px]">
              {zoneError && (
                <div className="rounded-[8px] bg-[#FFF4E8] border border-[#FF7A00] px-3 py-2 text-[#0F2A4A] font-semibold">
                  {zoneError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Nom de la ville / zone', 'اسم المدينة / المنطقة', 'City / zone name')}{' '}
                    <span className="text-[#FF7A00]">*</span>
                  </span>
                  <input
                    autoFocus
                    required
                    value={editingZone.city}
                    onChange={(e) => {
                      setEditingZone({ ...editingZone, city: e.target.value });
                      if (zoneError) setZoneError(null);
                    }}
                    placeholder="Ex: Guelmim"
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Distance depuis Agadir (Km)', 'المسافة من أكادير (كم)', 'Distance from Agadir (Km)')}{' '}
                    <span className="text-[#FF7A00]">*</span>
                  </span>
                  <input
                    required
                    type="number"
                    min={0}
                    step="1"
                    value={editingZone.defaultDistanceKm}
                    onChange={(e) => {
                      setEditingZone({ ...editingZone, defaultDistanceKm: e.target.value });
                      if (zoneError) setZoneError(null);
                    }}
                    placeholder="Ex: 200"
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Tarif de base (DH)', 'السعر الأساسي (درهم)', 'Base rate (MAD)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={editingZone.price}
                    onChange={(e) => setEditingZone({ ...editingZone, price: e.target.value })}
                    placeholder="Ex: 150"
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Km inclus dans le tarif de base', 'الكيلومترات المشمولة', 'Km included in base rate')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={editingZone.includedKm}
                    onChange={(e) => setEditingZone({ ...editingZone, includedKm: e.target.value })}
                    placeholder="Ex: 10"
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Prix par Km extra (DH)', 'سعر الكيلومتر الإضافي (درهم)', 'Price per extra Km (MAD)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={editingZone.extraPricePerKm}
                    onChange={(e) => setEditingZone({ ...editingZone, extraPricePerKm: e.target.value })}
                    placeholder="Ex: 2"
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px] tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Délai de livraison estimé', 'مدة التوصيل التقديرية', 'Estimated delivery time')}
                  </span>
                  <select
                    value={editingZone.eta}
                    onChange={(e) => setEditingZone({ ...editingZone, eta: e.target.value })}
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px]"
                  >
                    {ETA_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Transporteur', 'شركة / وسيلة التوصيل', 'Carrier')}
                  </span>
                  <select
                    value={editingZone.carrier}
                    onChange={(e) => setEditingZone({ ...editingZone, carrier: e.target.value })}
                    className="mx-input w-full h-9 px-3 rounded-[8px] text-[13px]"
                  >
                    {CARRIER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1.5 sm:col-span-2">
                  <span className="block font-semibold text-[#0F2A4A]">
                    {t('Livraison disponible ?', 'هل التوصيل متاح؟', 'Delivery available?')}
                  </span>
                  <div className="grid grid-cols-2 gap-2 max-w-[260px]">
                    <button
                      type="button"
                      onClick={() => setEditingZone({ ...editingZone, available: true })}
                      className={`h-9 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
                        editingZone.available
                          ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                          : 'bg-[#F2F6FC] border-[#E2EAF4] text-[#475569]'
                      }`}
                    >
                      {t('Oui', 'نعم', 'Yes')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingZone({ ...editingZone, available: false })}
                      className={`h-9 rounded-[8px] border text-[13px] font-semibold cursor-pointer transition-colors ${
                        !editingZone.available
                          ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                          : 'bg-[#F2F6FC] border-[#E2EAF4] text-[#475569]'
                      }`}
                    >
                      {t('Non', 'لا', 'No')}
                    </button>
                  </div>
                </div>

                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="font-semibold text-[#0F2A4A]">
                    {t('Note', 'ملاحظة', 'Note')}
                  </span>
                  <textarea
                    rows={2}
                    value={editingZone.note}
                    onChange={(e) => setEditingZone({ ...editingZone, note: e.target.value })}
                    placeholder={t('Ex: Livraison seulement Lundi et Jeudi', 'مثال: التوصيل يومي الإثنين والخميس فقط', 'Ex: Delivery only on Monday and Thursday')}
                    className="mx-input w-full px-3 py-2 rounded-[8px] text-[13px] resize-none"
                  />
                </label>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="px-5 py-3.5 border-t border-[#E2EAF4] bg-[#F2F6FC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditingZone(null)}
                className="h-9 px-4 rounded-[8px] border border-[#E2EAF4] bg-white text-[#0F2A4A] text-[13px] font-semibold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-[8px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{t('Enregistrer la ville', 'حفظ المدينة', 'Save city')}</span>
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <ModalPortal
          onClose={() => setDeleteTarget(null)}
          role="alertdialog"
          ariaLabel={t('Supprimer la ville / zone', 'حذف المدينة / المنطقة', 'Delete city / zone')}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-2xl w-full max-w-sm p-5 space-y-4"
          >
            <h3 className="text-[18px] font-bold text-[#0F2A4A]">
              {t('Supprimer cette ville ?', 'حذف هذه المدينة؟', 'Delete this city?')}
            </h3>
            <p className="text-[13px] text-[#475569] leading-[1.5]">
              {t(
                `Voulez-vous vraiment supprimer « ${deleteTarget.city} » ?`,
                `هل تريد بالتأكيد حذف « ${deleteTarget.city} »؟`,
                `Do you really want to delete "${deleteTarget.city}"?`
              )}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-[8px] border border-[#E2EAF4] bg-white text-[#0F2A4A] text-[13px] font-semibold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDeleteZone}
                className="h-9 px-4 rounded-[8px] bg-[#0F2A4A] hover:bg-[#1A3A7A] text-white text-[13px] font-semibold cursor-pointer"
              >
                {t('Supprimer', 'حذف', 'Delete')}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
