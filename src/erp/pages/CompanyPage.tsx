import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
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
import { PrintLayout, PrintLayoutSheet } from '../components/PrintLayout';

type CompanyFieldKey =
  | 'name'
  | 'subtitle'
  | 'address'
  | 'mobilePhone'
  | 'phone'
  | 'email'
  | 'rc'
  | 'patente'
  | 'ifNumber'
  | 'ice'
  | 'rib'
  | 'bankName';

interface CompanyRowDef {
  key: CompanyFieldKey;
  label: string;
  arLabel: string;
  displayValue: string;
  numeric?: boolean;
}

export const CompanyPage: React.FC = () => {
  const { state, setState, isOwner, addSecurityLog, triggerBackup, showToast, t, language } = useApp();

  const initialInfo = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const [draft, setDraft] = useState<EffectiveCompanyInfo>(initialInfo);
  const [editingEnabled, setEditingEnabled] = useState(false);
  const [focusedField, setFocusedField] = useState<CompanyFieldKey | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmLetterheadOpen, setConfirmLetterheadOpen] = useState(false);
  const [confirmClearField, setConfirmClearField] = useState<CompanyRowDef | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSingleRow, setPrintSingleRow] = useState<CompanyRowDef | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(initialInfo);

  const handleField = <K extends keyof EffectiveCompanyInfo>(key: K, value: EffectiveCompanyInfo[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast(t('Veuillez choisir un fichier image (PNG, JPG, WEBP).', 'يرجى اختيار ملف صورة (PNG, JPG, WEBP).', 'Please choose an image file (PNG, JPG, WEBP).'), 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const nextUrl = reader.result;
        setDraft((prev) => ({ ...prev, logoUrl: nextUrl }));
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            logoDataUrl: nextUrl,
          },
        }));
        addSecurityLog('Logo entreprise modifié', file.name);
        showToast(t('Logo mis à jour sur tous les documents.', 'تم تحديث الشعار على جميع الوثائق.', 'Logo updated on all documents.'), 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const executeSaveCompany = (overrideDraft?: EffectiveCompanyInfo) => {
    const target = overrideDraft || draft;
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        name: target.name.trim() || DEFAULT_COMPANY_INFO.name,
        subtitle: target.subtitle.trim() || DEFAULT_COMPANY_INFO.subtitle,
        address: target.address.trim() || DEFAULT_COMPANY_INFO.address,
        phone: target.phone.trim() || DEFAULT_COMPANY_INFO.phone,
        mobilePhone: target.mobilePhone.trim() || DEFAULT_COMPANY_INFO.mobilePhone,
        email: target.email.trim() || DEFAULT_COMPANY_INFO.email,
        ice: target.ice.trim() || DEFAULT_COMPANY_INFO.ice,
        rc: target.rc.trim() || DEFAULT_COMPANY_INFO.rc,
        ifNumber: target.ifNumber.trim() || DEFAULT_COMPANY_INFO.ifNumber,
        patente: target.patente.trim() || DEFAULT_COMPANY_INFO.patente,
        rib: target.rib.trim() || DEFAULT_COMPANY_INFO.rib,
        bankName: target.bankName.trim() || DEFAULT_COMPANY_INFO.bankName,
        logoDataUrl: target.logoUrl === OFFICIAL_LOGO_URL ? '' : target.logoUrl,
        useOfficialLetterhead: target.useOfficialLetterhead,
        officialLetterheadUrl: target.officialLetterheadUrl || OFFICIAL_LETTERHEAD_URL,
      },
    }));
    addSecurityLog(
      'Infos Entreprise modifiées',
      `${target.name.trim() || DEFAULT_COMPANY_INFO.name} · ICE ${target.ice.trim()}`
    );
    showToast(
      t(
        "Informations de l'entreprise enregistrées et appliquées à tous les documents.",
        'تم حفظ بيانات الشركة وتطبيقها تلقائيًا على جميع الوثائق والمطبوعات.',
        'Company details saved and applied to all documents.'
      ),
      'success'
    );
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
      t(
        'Entête officiel STE BELHAJ SUD activé pour toutes vos impressions.',
        'تم تفعيل الترويسة الرسمية لـ STE BELHAJ SUD لجميع المطبوعات.',
        'Official STE BELHAJ SUD letterhead enabled for all prints.'
      ),
      'success'
    );
  };

  const rows: CompanyRowDef[] = [
    { key: 'name', label: 'Nom société', arLabel: 'اسم الشركة', displayValue: draft.name },
    { key: 'subtitle', label: 'Activité / Mention', arLabel: 'النشاط / التسمية', displayValue: draft.subtitle },
    { key: 'address', label: 'Adresse complète', arLabel: 'العنوان الكامل', displayValue: draft.address },
    { key: 'mobilePhone', label: 'Tél portable', arLabel: 'الهاتف المحمول', displayValue: draft.mobilePhone, numeric: true },
    { key: 'phone', label: 'Tél fixe', arLabel: 'الهاتف الثابت', displayValue: draft.phone, numeric: true },
    { key: 'email', label: 'Email', arLabel: 'البريد الإلكتروني', displayValue: draft.email },
    { key: 'rc', label: 'R.C', arLabel: 'السجل التجاري R.C', displayValue: draft.rc, numeric: true },
    { key: 'patente', label: 'Patent', arLabel: 'الضريبة المهنية Patent', displayValue: draft.patente, numeric: true },
    { key: 'ifNumber', label: 'I.F', arLabel: 'المعرف الضريبي I.F', displayValue: draft.ifNumber, numeric: true },
    { key: 'ice', label: 'ICE', arLabel: 'المعرف الموحد ICE', displayValue: draft.ice, numeric: true },
    { key: 'rib', label: 'RIB', arLabel: 'رقم الحساب البنكي RIB', displayValue: draft.rib, numeric: true },
    { key: 'bankName', label: 'Banque / Agence', arLabel: 'البنك / الوكالة', displayValue: draft.bankName },
  ];

  const handleEditRow = (key: CompanyFieldKey) => {
    setEditingEnabled(true);
    setFocusedField(key);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const el = formRef.current?.querySelector(`[data-field="${key}"]`) as HTMLInputElement | null;
      el?.focus();
    }, 60);
  };

  const handleResetField = (row: CompanyRowDef) => {
    const updated = { ...draft, [row.key]: DEFAULT_COMPANY_INFO[row.key] };
    setDraft(updated);
    executeSaveCompany(updated);
    setConfirmClearField(null);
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
      tvaRate: state.settings.tvaRate || 20,
      tvaAmount: Math.round(1840 * ((state.settings.tvaRate || 20) / 100) * 100) / 100,
      total: 1840 + Math.round(1840 * ((state.settings.tvaRate || 20) / 100) * 100) / 100,
      payment: 'Virement',
      createdBy: 'Gérant',
    }),
    [state.clients, state.settings.tvaRate]
  );

  const printableRows = printSingleRow ? [printSingleRow] : rows;

  if (!isOwner) {
    return (
      <div className="mx-card p-8 text-center space-y-2 bg-white border border-[#E2EAF4]">
        <Lock className="w-8 h-8 text-[#FF7A00] mx-auto" />
        <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
          {t('Accès refusé - Propriétaire seul', 'تم رفض الوصول - المالك فقط', 'Access denied - Owner only')}
        </h2>
        <p className="text-[13px] text-[#000000] dark:text-slate-300 leading-[1.5]">
          {t(
            'Seul le Propriétaire peut modifier les informations de l’entreprise.',
            'المالك فقط يمكنه تعديل بيانات الشركة.',
            'Only the Owner can edit company details.'
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[13px] leading-[1.5] text-[#000000]">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#FF7A00] shrink-0" />
            <span>{t('Mon Entreprise', 'شركتي', 'My Company')}</span>
          </h1>
          <p className="text-[13px] text-[#5A6B7A] dark:text-slate-300">
            {t(
              "Ces infos apparaissent automatiquement dans l'entête et le pied de page de toutes les impressions.",
              'تظهر هذه المعلومات تلقائيًا في ترويسة وتذييل جميع المطبوعات والوثائق.',
              'These details appear automatically in the header and footer of all printed documents.'
            )}
          </p>
        </div>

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
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4 text-[#FF7A00]" />
            <span>{t('Changer logo', 'تغيير الشعار', 'Change Logo')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintSingleRow(null);
              setPrintOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4 text-[#0F2A4A]" />
            <span>{t('Imprimer fiche entreprise', 'طباعة بطاقة الشركة', 'Print Company Sheet')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingEnabled(true);
              window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            }}
            className="mx-btn-primary px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Modifier les infos', 'تعديل المعلومات', 'Edit Details')}</span>
          </button>
        </div>
      </div>

      {/* Company Identity Card */}
      <div className="mx-card p-5 bg-white border border-[#E2EAF4] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-20 h-20 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] flex items-center justify-center p-2 shrink-0 overflow-hidden">
            <img
              src={draft.logoUrl}
              alt={draft.name}
              className="mx-logo-img max-w-full max-h-full object-contain"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5]">
                {draft.name} {draft.subtitle}
              </h2>
              {draft.useOfficialLetterhead && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#F2F6FC] text-[#0F2A4A] border border-[#D6E2F0] text-[11px] font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#FF7A00]" />
                  {t('Actif sur toutes les impressions', 'مفعّل على جميع المطبوعات', 'Active on all prints')}
                </span>
              )}
            </div>
            <div className="text-[13px] text-[#000000] dark:text-slate-200">{draft.address}</div>
            <div className="text-[13px] text-[#5A6B7A] tabular-nums">
              {draft.mobilePhone} / {draft.phone} · {draft.email}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmLetterheadOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-[#0F2A4A] hover:bg-[#1A3A7A] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 text-[#FF7A00]" />
            <span>{t('Appliquer entête officiel', 'تطبيق الترويسة الرسمية', 'Apply Official Header')}</span>
          </button>
          {draft.logoUrl !== OFFICIAL_LOGO_URL && (
            <button
              type="button"
              onClick={() => handleField('logoUrl', OFFICIAL_LOGO_URL)}
              className="px-3 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('Logo par défaut', 'الشعار الافتراضي', 'Default Logo')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Complete Company Info Table */}
      <div className="mx-card overflow-hidden bg-white border border-[#E2EAF4]">
        <div className="px-5 py-3.5 border-b border-[#E2EAF4] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
            {t('Informations officielles de la société', 'المعلومات الرسمية للشركة', 'Official Company Information')}
          </h2>
          <button
            type="button"
            onClick={() => {
              setPrintSingleRow(null);
              setPrintOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('Imprimer tout', 'طباعة الكل', 'Print All')}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                <th className="py-2.5 px-4 text-start font-semibold">{t('Rubrique', 'البيان', 'Field')}</th>
                <th className="py-2.5 px-4 text-start font-semibold">{t('Valeur officielle', 'القيمة الرسمية', 'Official Value')}</th>
                <th className="py-2.5 px-4 text-end font-semibold">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr
                  key={row.key}
                  className={`border-b border-[#E2EAF4] last:border-0 ${
                    idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'
                  }`}
                >
                  <td className="py-2.5 px-4 font-semibold text-[#0F2A4A] whitespace-nowrap">
                    {t(row.label, row.arLabel, row.label)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-[#000000] break-words ${
                      row.numeric ? 'tabular-nums font-medium' : ''
                    }`}
                  >
                    {row.displayValue || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditRow(row.key)}
                        className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span className="hidden sm:inline">{t('Modifier', 'تعديل', 'Edit')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearField(row)}
                        className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#FFF4E8] text-[#FF7A00] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span className="hidden sm:inline">{t('Supprimer', 'حذف', 'Delete')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrintSingleRow(row);
                          setPrintOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span className="hidden sm:inline">{t('Imprimer', 'طباعة', 'Print')}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmSaveOpen(true);
          }}
          className="xl:col-span-6 mx-card p-5 space-y-4 bg-white border border-[#E2EAF4] text-[13px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2EAF4]">
            <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
              {t('Modifier les informations', 'تعديل المعلومات', 'Edit Details')}
            </h2>
            <div className="flex items-center gap-2">
              {isDirty && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FF7A00]/15 text-[#FF7A00] text-[11px] font-bold">
                  {t('Non enregistré', 'غير محفوظ', 'Unsaved')}
                </span>
              )}
              {!editingEnabled && (
                <button
                  type="button"
                  onClick={() => setEditingEnabled(true)}
                  className="px-3 py-1 rounded-lg bg-[#0F2A4A] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('Activer édition', 'تفعيل التعديل', 'Enable Editing')}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: 'name' as const, label: 'Nom société', ar: 'اسم الشركة', span: false },
              { key: 'subtitle' as const, label: 'Sous-titre', ar: 'التسمية', span: false },
              { key: 'address' as const, label: 'Adresse', ar: 'العنوان', span: true },
              { key: 'mobilePhone' as const, label: 'Tél portable', ar: 'الهاتف المحمول', span: false, num: true },
              { key: 'phone' as const, label: 'Tél fixe', ar: 'الهاتف الثابت', span: false, num: true },
              { key: 'email' as const, label: 'Email', ar: 'البريد الإلكتروني', span: true },
              { key: 'rc' as const, label: 'R.C', ar: 'R.C', span: false, num: true },
              { key: 'patente' as const, label: 'Patent', ar: 'Patent', span: false, num: true },
              { key: 'ifNumber' as const, label: 'I.F', ar: 'I.F', span: false, num: true },
              { key: 'ice' as const, label: 'ICE', ar: 'ICE', span: false, num: true },
              { key: 'rib' as const, label: 'RIB', ar: 'RIB', span: true, num: true },
              { key: 'bankName' as const, label: 'Banque', ar: 'البنك', span: true },
            ].map((field) => (
              <label
                key={field.key}
                className={`space-y-1 ${field.span ? 'sm:col-span-2' : ''}`}
              >
                <span className="font-semibold text-[#0F2A4A]">
                  {t(field.label, field.ar, field.label)}
                </span>
                <input
                  data-field={field.key}
                  value={draft[field.key]}
                  readOnly={!editingEnabled && focusedField !== field.key}
                  onFocus={() => setEditingEnabled(true)}
                  onChange={(e) => handleField(field.key, e.target.value)}
                  placeholder={DEFAULT_COMPANY_INFO[field.key]}
                  className={`mx-input w-full px-3 py-2 text-[13px] text-[#000000] ${
                    field.num ? 'tabular-nums' : ''
                  } ${focusedField === field.key ? 'ring-2 ring-[#FF7A00]/40 border-[#FF7A00]' : ''}`}
                />
              </label>
            ))}
          </div>

          {/* Footer Preview (strictly site colors in UI chrome) */}
          <div className="rounded-xl border border-[#D6E2F0] overflow-hidden bg-white">
            <div className="px-3 py-2 bg-[#0F2A4A] text-white text-xs font-semibold flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[#FF7A00]" />
              <span>{t('Aperçu pied de page officiel (3 lignes)', 'معاينة التذييل الرسمي (3 أسطر)', 'Official Footer Preview (3 lines)')}</span>
            </div>
            <div className="px-3 py-3 text-center text-[#0F2A4A] bg-[#F2F6FC] text-[11px] leading-[1.4] overflow-x-auto">
              <OfficialFooterText info={draft} />
            </div>
            <div className="p-2.5 border-t border-[#E2EAF4] bg-white">
              <textarea
                readOnly
                rows={3}
                value={formatOfficialFooterThreeLines(draft).join('\n')}
                className="mx-input w-full px-3 py-2 text-[11px] text-[#0F2A4A] leading-[1.4] resize-none bg-[#F8FAFD]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E2EAF4]">
            {isDirty && (
              <button
                type="button"
                onClick={() => {
                  setDraft(initialInfo);
                  setFocusedField(null);
                }}
                className="px-4 py-2 rounded-xl border border-[#D6E2F0] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold cursor-pointer"
              >
                {t('Annuler', 'إلغاء', 'Cancel')}
              </button>
            )}
            <button
              type="submit"
              className="mx-btn-primary px-5 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{t('Enregistrer', 'حفظ', 'Save')}</span>
            </button>
          </div>
        </form>

        {/* Live Official Letterhead Preview */}
        <div className="xl:col-span-6 space-y-2.5">
          <div className="flex items-center gap-2 text-[14px] font-bold text-[#0F2A4A] dark:text-white">
            <Eye className="w-4 h-4 text-[#FF7A00]" />
            <span>{t("Aperçu en direct de l'entête officiel", 'معاينة مباشرة للترويسة الرسمية', 'Live Official Letterhead Preview')}</span>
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

      {/* Official PrintLayout Modal */}
      <PrintLayout
        isOpen={printOpen}
        onClose={() => {
          setPrintOpen(false);
          setPrintSingleRow(null);
        }}
        title={printSingleRow ? `Fiche Entreprise — ${printSingleRow.label}` : `Fiche Entreprise — ${draft.name} ${draft.subtitle}`}
        pageCountLabel="Page 1 / 1"
      >
        <PrintLayoutSheet
          company={draft}
          pageNumber={1}
          totalPages={1}
          headerLeft={`${draft.name} ${draft.subtitle}`}
          title="FICHE OFFICIELLE DE L'ENTREPRISE"
          subtitle={`${draft.address} · ICE : ${draft.ice}`}
          showSignatures
          leftSignatureLabel="Cachet & Signature · الختم والتوقيع"
          rightSignatureLabel={`Direction ${draft.name} · الإدارة`}
        >
          <div className="space-y-3 text-[12px]">
            <div className="flex items-center gap-4 pb-2 border-b border-[#D6E2F0]">
              <img
                src={draft.logoUrl}
                alt={draft.name}
                className="w-16 h-16 object-contain"
              />
              <div>
                <div className="text-[16px] font-bold text-[#0F2A4A]">
                  {draft.name} {draft.subtitle}
                </div>
                <div className="text-[11px] text-[#000000]">{draft.address}</div>
                <div className="text-[11px] text-[#000000] tabular-nums">
                  {draft.mobilePhone} / {draft.phone} · {draft.email}
                </div>
              </div>
            </div>

            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-[#0F2A4A] text-white">
                  <th className="py-1.5 px-3 text-start border border-[#0F2A4A]">Rubrique</th>
                  <th className="py-1.5 px-3 text-start border border-[#0F2A4A]">Valeur officielle</th>
                </tr>
              </thead>
              <tbody>
                {printableRows.map((row, idx) => (
                  <tr
                    key={row.key}
                    style={{ backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(242, 246, 252, 0.6)' }}
                  >
                    <td className="py-1.5 px-3 font-bold border border-[#CBD5E1] text-[#0F2A4A] w-[35%]">
                      {row.label}
                    </td>
                    <td className="py-1.5 px-3 border border-[#CBD5E1] text-[#000000] tabular-nums">
                      {row.displayValue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PrintLayoutSheet>
      </PrintLayout>

      <ConfirmActionModal
        open={confirmSaveOpen}
        variant="primary"
        title={t("Modifier les informations de l'entreprise ?", 'تعديل معلومات الشركة؟', 'Update company details?')}
        message={t(
          "Ces informations seront appliquées automatiquement à l'entête et au pied de page de toutes les impressions.",
          'سيتم تطبيق هذه المعلومات تلقائيًا على ترويسة وتذييل جميع المطبوعات.',
          'These details will apply automatically to all printed headers and footers.'
        )}
        details={`${draft.name} ${draft.subtitle} · ${draft.address} · ICE : ${draft.ice}`}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Enregistrer', 'نعم، حفظ', 'Yes, Save')}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => {
          executeSaveCompany();
          setConfirmSaveOpen(false);
          setEditingEnabled(false);
          setFocusedField(null);
        }}
      />

      <ConfirmActionModal
        open={confirmLetterheadOpen}
        variant="primary"
        title={t('Appliquer cet entête officiel ?', 'تطبيق الترويسة الرسمية؟', 'Apply official letterhead?')}
        message={t(
          "Voulez-vous appliquer les informations officielles STE BELHAJ SUD NEGOCES à toutes vos impressions ?",
          'هل تريد تطبيق المعلومات الرسمية STE BELHAJ SUD NEGOCES على جميع المطبوعات؟',
          'Apply official STE BELHAJ SUD NEGOCES letterhead to all prints?'
        )}
        details="Vos produits, clients, ventes, documents et stock existants ne seront pas modifiés."
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Appliquer', 'نعم، تطبيق', 'Yes, Apply')}
        onCancel={() => setConfirmLetterheadOpen(false)}
        onConfirm={() => {
          executeUseOfficialLetterhead();
          setConfirmLetterheadOpen(false);
        }}
      />

      <ConfirmActionModal
        open={Boolean(confirmClearField)}
        variant="danger"
        title={t('Réinitialiser ce champ ?', 'إعادة تعيين هذا الحقل؟', 'Reset this field?')}
        message={
          confirmClearField
            ? t(
                `Voulez-vous réinitialiser « ${confirmClearField.label} » à sa valeur officielle par défaut ?`,
                `هل تريد إعادة تعيين « ${confirmClearField.arLabel} » إلى القيمة الرسمية الافتراضية؟`,
                `Reset "${confirmClearField.label}" to its default official value?`
              )
            : ''
        }
        details={confirmClearField ? `${DEFAULT_COMPANY_INFO[confirmClearField.key]}` : undefined}
        cancelLabel={t('Annuler', 'إلغاء', 'Cancel')}
        confirmLabel={t('Oui, Réinitialiser', 'نعم، إعادة التعيين', 'Yes, Reset')}
        onCancel={() => setConfirmClearField(null)}
        onConfirm={() => {
          if (confirmClearField) handleResetField(confirmClearField);
        }}
      />
    </div>
  );
};
