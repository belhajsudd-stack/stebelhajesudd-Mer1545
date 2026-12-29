import React, { useMemo, useRef, useState } from 'react';
import { Building2, CheckCircle2, Eye, Lock, RotateCcw, Save, Upload } from 'lucide-react';
import { useApp } from '../store';
import { BusinessDocument } from '../types';
import {
  DEFAULT_COMPANY_INFO,
  EffectiveCompanyInfo,
  OFFICIAL_LETTERHEAD_URL,
  formatOfficialFooterThreeLines,
  getCompanyInfo,
} from '../utils/companyInfo';
import { OfficialFooterText } from '../components/OfficialFooterText';
import { OFFICIAL_LOGO_URL, todayDate } from '../components/Brand';
import { OfficialDocumentSheet } from '../components/OfficialDocumentSheet';
import { ConfirmActionModal } from '../components/ConfirmActionModal';

export const CompanyPage: React.FC = () => {
  const { state, setState, isOwner, addSecurityLog, triggerBackup, showToast, t, language } = useApp();

  const initialInfo = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const [draft, setDraft] = useState<EffectiveCompanyInfo>(initialInfo);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmLetterheadOpen, setConfirmLetterheadOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(initialInfo);

  const handleField = <K extends keyof EffectiveCompanyInfo>(key: K, value: EffectiveCompanyInfo[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Veuillez choisir un fichier image (PNG, JPG, WEBP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const executeSaveCompany = () => {
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        name: draft.name.trim() || DEFAULT_COMPANY_INFO.name,
        subtitle: draft.subtitle.trim() || DEFAULT_COMPANY_INFO.subtitle,
        address: draft.address.trim() || DEFAULT_COMPANY_INFO.address,
        phone: draft.phone.trim() || DEFAULT_COMPANY_INFO.phone,
        mobilePhone: draft.mobilePhone.trim() || DEFAULT_COMPANY_INFO.mobilePhone,
        email: draft.email.trim() || DEFAULT_COMPANY_INFO.email,
        ice: draft.ice.trim() || DEFAULT_COMPANY_INFO.ice,
        rc: draft.rc.trim() || DEFAULT_COMPANY_INFO.rc,
        ifNumber: draft.ifNumber.trim() || DEFAULT_COMPANY_INFO.ifNumber,
        patente: draft.patente.trim() || DEFAULT_COMPANY_INFO.patente,
        rib: draft.rib.trim() || DEFAULT_COMPANY_INFO.rib,
        bankName: draft.bankName.trim() || DEFAULT_COMPANY_INFO.bankName,
        logoDataUrl: draft.logoUrl === OFFICIAL_LOGO_URL ? '' : draft.logoUrl,
        useOfficialLetterhead: draft.useOfficialLetterhead,
        officialLetterheadUrl: draft.officialLetterheadUrl || OFFICIAL_LETTERHEAD_URL,
      },
    }));
    addSecurityLog(
      'Infos Entreprise modifiées',
      `${draft.name.trim() || DEFAULT_COMPANY_INFO.name} · ICE ${draft.ice.trim()}`
    );
    showToast("Informations de l'entreprise enregistrées et appliquées à tous les documents.", 'success');
  };

  const executeUseOfficialLetterhead = () => {
    triggerBackup('Cloud Auto', 'Avant modification');
    const updatedInfo: EffectiveCompanyInfo = {
      ...draft,
      name: DEFAULT_COMPANY_INFO.name,
      subtitle: DEFAULT_COMPANY_INFO.subtitle,
      address: DEFAULT_COMPANY_INFO.address,
      phone: DEFAULT_COMPANY_INFO.phone,
      mobilePhone: DEFAULT_COMPANY_INFO.mobilePhone,
      email: DEFAULT_COMPANY_INFO.email,
      ice: DEFAULT_COMPANY_INFO.ice,
      rc: DEFAULT_COMPANY_INFO.rc,
      ifNumber: DEFAULT_COMPANY_INFO.ifNumber,
      patente: DEFAULT_COMPANY_INFO.patente,
      rib: DEFAULT_COMPANY_INFO.rib,
      bankName: DEFAULT_COMPANY_INFO.bankName,
      useOfficialLetterhead: true,
      officialLetterheadUrl: OFFICIAL_LETTERHEAD_URL,
    };
    setDraft(updatedInfo);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        name: updatedInfo.name,
        subtitle: updatedInfo.subtitle,
        address: updatedInfo.address,
        phone: updatedInfo.phone,
        mobilePhone: updatedInfo.mobilePhone,
        email: updatedInfo.email,
        ice: updatedInfo.ice,
        rc: updatedInfo.rc,
        ifNumber: updatedInfo.ifNumber,
        patente: updatedInfo.patente,
        rib: updatedInfo.rib,
        bankName: updatedInfo.bankName,
        useOfficialLetterhead: true,
        officialLetterheadUrl: OFFICIAL_LETTERHEAD_URL,
      },
    }));
    addSecurityLog(
      'Entête officiel activé',
      'Modèle officiel STE BELHAJ SUD NEGOCES appliqué à tous les documents'
    );
    showToast(
      'Entête officiel STE BELHAJ SUD activé pour toutes vos Factures, Devis, BL, BC et PDF.',
      'success'
    );
  };

  const previewDoc: BusinessDocument = useMemo(
    () => ({
      id: 'preview-doc',
      number: 'FAC 0000307 / 2026',
      type: 'Facture',
      date: todayDate(),
      partyName: state.clients[0]?.name || 'Garage Atlas Marrakech',
      partyType: 'Client',
      city: state.clients[0]?.city || 'Agadir',
      address: state.clients[0]?.address || 'Zone Industrielle',
      phone: state.clients[0]?.phone || '06 61 44 77 10',
      items: [
        { productId: 'prev-1', name: 'MOTORXIA 10W-40 (5L)', qty: 4, unitPrice: 250 },
        { productId: 'prev-2', name: 'MOTORXIA 10W-40 (1L)', qty: 6, unitPrice: 140 },
      ],
      subtotal: 1840,
      deliveryFee: 0,
      tvaRate: 20,
      tvaAmount: 368,
      total: 2208,
      payment: 'Virement',
      createdBy: 'Gérant',
    }),
    [state.clients]
  );

  if (!isOwner) {
    return (
      <div className="mx-card p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-[#FF7A00] mx-auto" />
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white">
          {t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only')}
        </h2>
        <p className="text-xs text-[#64748B]">
          {t('Seul le Propriétaire peut modifier les informations de l’entreprise.', 'المالك فقط يمكنه تعديل بيانات الشركة.', 'Only the Owner can edit company details.')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-[#FF7A00]" />
            <span>Mon Entreprise</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300">
            Ces informations et ce logo s'appliquent automatiquement à l'entête, au filigrane et au pied de page de tous vos documents (Facture, Devis, BL, BC et PDF).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmLetterheadOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[#004785] hover:bg-[#003566] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-[#F5C542]" /> Utiliser cet Entête
          </button>
          <button
            type="button"
            onClick={() => setConfirmSaveOpen(true)}
            className="mx-btn-primary px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" /> Enregistrer
          </button>
        </div>
      </div>

      {/* Official Letterhead Banner */}
      <div className="mx-card p-4 border-2 border-[#D4A017]/50 bg-gradient-to-r from-[#004785]/[0.05] via-white to-[#F5C542]/[0.12] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={OFFICIAL_LETTERHEAD_URL}
            alt="Aperçu entête officiel"
            className="w-12 h-16 rounded-lg border border-[#D4A017]/50 object-cover bg-white shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#004785] flex flex-wrap items-center gap-2">
              <span>Modèle officiel STE BELHAJ SUD · N E G O C E S</span>
              {draft.useOfficialLetterhead && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  Actif sur tous les documents ✓
                </span>
              )}
            </div>
            <p className="text-xs text-[#475569]">
              Logo officiel, vagues dorées, grand filigrane au centre et pied de page légal exact (Facture, Devis, BL, BC et PDF).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmLetterheadOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#004785] hover:bg-[#003566] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#F5C542]" /> Utiliser cet Entête
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmSaveOpen(true);
          }}
          className="xl:col-span-6 mx-card p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E8ECF1] dark:border-white/10">
            <h2 className="text-base font-bold text-[#0F2A4A] dark:text-white">
              Pied de Page Facture - Infos à modifier
            </h2>
            {isDirty && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FF7A00]/15 text-[#C2410C] text-[11px] font-bold">
                Modifications non enregistrées
              </span>
            )}
          </div>

          {/* Logo upload + preview */}
          <div className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-4 flex flex-wrap items-center gap-4">
            <div className="w-24 h-24 rounded-xl bg-white border border-[#D6E2F0] flex items-center justify-center p-2 shrink-0 overflow-hidden">
              <img
                src={draft.logoUrl}
                alt={draft.name}
                className="mx-logo-img max-w-full max-h-full object-contain"
              />
            </div>
            <div className="flex-1 min-w-[180px] space-y-2">
              <div className="font-bold text-[#0F2A4A] dark:text-white">Logo officiel</div>
              <p className="text-[11px] text-[#64748B] dark:text-slate-300">
                Affiché en haut à gauche et en filigrane clair au centre de chaque document.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FF7A00]" /> Choisir Logo
                </button>
                {draft.logoUrl !== OFFICIAL_LOGO_URL && (
                  <button
                    type="button"
                    onClick={() => handleField('logoUrl', OFFICIAL_LOGO_URL)}
                    className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-[#475569] hover:bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Logo par défaut
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Nom société</span>
              <input
                value={draft.name}
                onChange={(e) => handleField('name', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.name}
                className="mx-input w-full px-3 py-2 font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Sous-titre</span>
              <input
                value={draft.subtitle}
                onChange={(e) => handleField('subtitle', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.subtitle}
                className="mx-input w-full px-3 py-2"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Adresse</span>
              <input
                value={draft.address}
                onChange={(e) => handleField('address', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.address}
                className="mx-input w-full px-3 py-2"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Tél fixe</span>
              <input
                value={draft.phone}
                onChange={(e) => handleField('phone', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.phone}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Tél portable</span>
              <input
                value={draft.mobilePhone}
                onChange={(e) => handleField('mobilePhone', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.mobilePhone}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Email</span>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => handleField('email', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.email}
                className="mx-input w-full px-3 py-2"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">ICE</span>
              <input
                value={draft.ice}
                onChange={(e) => handleField('ice', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.ice}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">RC</span>
              <input
                value={draft.rc}
                onChange={(e) => handleField('rc', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.rc}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">IF</span>
              <input
                value={draft.ifNumber}
                onChange={(e) => handleField('ifNumber', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.ifNumber}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Patente</span>
              <input
                value={draft.patente}
                onChange={(e) => handleField('patente', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.patente}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-[#0F2A4A] dark:text-white">RIB</span>
              <input
                value={draft.rib}
                onChange={(e) => handleField('rib', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.rib}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Banque</span>
              <input
                value={draft.bankName}
                onChange={(e) => handleField('bankName', e.target.value)}
                placeholder={DEFAULT_COMPANY_INFO.bankName}
                className="mx-input w-full px-3 py-2"
              />
            </label>
          </div>

          {/* Live Footer Preview directly at the bottom of the form (exact 3 lines, #0B3D91, 11px) */}
          <div className="rounded-xl border border-[#D4A017]/60 overflow-hidden bg-white">
            <div className="px-3 py-1.5 bg-[#0F2A4A]/[0.04] border-b border-[#E8ECF1] text-[11px] font-bold text-[#0F2A4A] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[#FF7A00]" />
              <span>Aperçu en direct du pied de page (Facture / Devis / BL / BC)</span>
            </div>
            <div className="px-2 py-3 text-center text-[#0B3D91] font-normal bg-gradient-to-b from-[#fcd79e] via-[#ffdda4] to-[#ffe49e] text-[11px] leading-[1.35] overflow-x-auto">
              <OfficialFooterText info={draft} />
            </div>
            <div className="p-2.5 border-t border-[#E8ECF1] bg-[#F8FAFD]">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#0F2A4A]">
                  Texte exact du pied de page (3 lignes)
                </span>
                <textarea
                  readOnly
                  rows={3}
                  value={formatOfficialFooterThreeLines(draft).join('\n')}
                  className="mx-input w-full px-3 py-2 text-[11px] text-[#0B3D91] leading-[1.4] resize-none"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E8ECF1] dark:border-white/10">
            {isDirty && (
              <button
                type="button"
                onClick={() => setDraft(initialInfo)}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-[#0F2A4A] dark:text-white font-semibold cursor-pointer"
              >
                Annuler
              </button>
            )}
            <button
              type="submit"
              className="mx-btn-primary px-5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Enregistrer
            </button>
          </div>
        </form>

        {/* Live Official Letterhead Preview */}
        <div className="xl:col-span-6 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A] dark:text-white">
            <Eye className="w-4 h-4 text-[#FF7A00]" />
            <span>Aperçu en direct de l'entête officiel</span>
          </div>
          <OfficialDocumentSheet
            doc={previewDoc}
            company={draft}
            products={state.products}
            matchedClient={state.clients[0]}
            language={language}
            copyLabel="Exemplaire Client"
            compactPreview
            t={t}
          />
        </div>
      </div>

      <ConfirmActionModal
        open={confirmSaveOpen}
        variant="primary"
        title="Modifier les informations de l'entreprise ?"
        message="Es-tu sûr de vouloir modifier les informations de l'entreprise ?"
        details={`${draft.name} · ${draft.address} · ICE : ${draft.ice}`}
        cancelLabel="Annuler"
        confirmLabel="Oui, Enregistrer"
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => {
          executeSaveCompany();
          setConfirmSaveOpen(false);
        }}
      />

      <ConfirmActionModal
        open={confirmLetterheadOpen}
        variant="primary"
        title="Utiliser cet entête officiel ?"
        message="Es-tu sûr de vouloir appliquer exactement l'entête officiel STE BELHAJ SUD · NEGOCES à toutes vos Factures, Devis, BL, BC et PDF ?"
        details="Vos produits, clients, ventes, documents et stock existants ne seront pas modifiés."
        cancelLabel="Annuler"
        confirmLabel="Oui, Utiliser cet Entête"
        onCancel={() => setConfirmLetterheadOpen(false)}
        onConfirm={() => {
          executeUseOfficialLetterhead();
          setConfirmLetterheadOpen(false);
        }}
      />
    </div>
  );
};
