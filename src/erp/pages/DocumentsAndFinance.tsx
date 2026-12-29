import React, { useState } from 'react';
import {
  ArrowRight,
  Printer,
  Plus,
  AlertTriangle,
  RotateCcw,
  Calculator,
  FileSignature,
  CheckCircle2,
  Eye,
  Edit3,
  Trash2,
  Paperclip,
  Upload,
  FileText,
  Download,
} from 'lucide-react';
import { useApp } from '../store';
import { BusinessDocument, DeliveryStatus, DocType, ExpenseCategory, PaymentMethod, Product } from '../types';
import { formatMAD, todayDate } from '../components/Brand';
import { SignaturePad } from '../components/SignaturePad';
import { isRtlLanguage, translateTerm } from '../i18n';
import { BreakdownRow, FinanceBreakdownModal } from '../components/FinanceBreakdownModal';
import { ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { MISSING_PRICE_MESSAGE, computeDocumentFinancials, parseNumericValue } from '../utils/documentTotals';
import { normSize } from '../utils/variantStock';
import {
  getLastDocNumber,
  getNextDocNumber,
  isDuplicateDocNumber,
  normalizeDocNumberInput,
  peekNextDocNumber,
  recordDocNumber,
} from '../utils/docCounters';
import {
  UNIFIED_PAYMENT_OPTIONS,
  cleanPaymentRef,
  formatPaymentWithRef,
  getPaymentRefConfig,
  normalizePaymentDisplay,
  validatePaymentRef,
} from '../utils/paymentHelpers';

function getSelectableVariants(prod: Product) {
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    return prod.variants.map((v) => {
      const vp = parseNumericValue(v.price);
      const fallback = normSize(v.size) === normSize(prod.size) ? parseNumericValue(prod.salePrice) : 0;
      return {
        id: v.id,
        size: v.size,
        price: Math.max(0, vp > 0 ? vp : fallback),
        stock: Math.max(0, parseNumericValue(v.stock)),
      };
    });
  }
  return [
    {
      id: `${prod.id}-${prod.size}`,
      size: prod.size,
      price: Math.max(0, parseNumericValue(prod.salePrice)),
      stock: Math.max(0, (prod.stockShop || 0) + (prod.stockWarehouse || 0)),
    },
  ];
}

/* ---------------- 10. DOCUMENTS CHAIN ---------------- */
export const DocumentsPage: React.FC = () => {
  const { state, setState, currentUser, canDo, logTaskActivity, triggerBackup, setPrintDoc, showToast, t, language } = useApp();
  const canDeleteDoc = canDo('delete_records');
  const [filter, setFilter] = useState<'ALL' | DocType>('ALL');
  const [signingDocId, setSigningDocId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newDocType, setNewDocType] = useState<DocType>('Devis');
  const [newDocNumber, setNewDocNumber] = useState<string>(() =>
    peekNextDocNumber('Devis', state.documents, state.sales)
  );
  const [newDocError, setNewDocError] = useState<string | null>(null);
  const [newClientId, setNewClientId] = useState(state.clients[0]?.id || '');
  const [newProductId, setNewProductId] = useState(state.products[0]?.id || '');
  const [newVariantId, setNewVariantId] = useState('');
  const [newQty, setNewQty] = useState(2);
  const [newPaymentMode, setNewPaymentMode] = useState<PaymentMethod>('Espèces');
  const [newPaymentRef, setNewPaymentRef] = useState('');
  const [newPaymentRefError, setNewPaymentRefError] = useState<string | null>(null);
  const [detailDoc, setDetailDoc] = useState<BusinessDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<BusinessDocument | null>(null);
  const [editDocError, setEditDocError] = useState<string | null>(null);
  const [editPaymentRefError, setEditPaymentRefError] = useState<string | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<BusinessDocument | null>(null);
  const [confirmEditDoc, setConfirmEditDoc] = useState<BusinessDocument | null>(null);
  const [confirmConvertDoc, setConfirmConvertDoc] = useState<BusinessDocument | null>(null);

  // External document modal state
  const [externalOpen, setExternalOpen] = useState(false);
  const [extType, setExtType] = useState<'Devis' | 'Facture' | 'Bon Livraison'>('Facture');
  const [extNumber, setExtNumber] = useState('');
  const [extDate, setExtDate] = useState(todayDate());
  const [extClient, setExtClient] = useState('');
  const [extTotal, setExtTotal] = useState('');
  const [extFileName, setExtFileName] = useState('');
  const [extFileDataUrl, setExtFileDataUrl] = useState('');
  const [extFileType, setExtFileType] = useState('');
  const [extError, setExtError] = useState('');
  const [previewAttachmentDoc, setPreviewAttachmentDoc] = useState<BusinessDocument | null>(null);

  const chain: DocType[] = ['Devis', 'Bon Commande', 'Facture', 'Bon Sortie', 'Bon Livraison'];
  const creatableTypes: DocType[] = ['Devis', 'Bon Commande', 'Facture', 'Bon Sortie', 'Bon Livraison', 'Avoir'];
  const quickFilters: { id: 'ALL' | DocType; label: string }[] = [
    { id: 'ALL', label: 'Tous' },
    { id: 'Devis', label: 'Devis' },
    { id: 'Facture', label: 'Facture' },
    { id: 'Bon Livraison', label: 'BL' },
    { id: 'Avoir', label: 'Avoir' },
  ];

  const selectedNewProd = state.products.find((p) => p.id === newProductId);
  const selectedNewVariants = selectedNewProd ? getSelectableVariants(selectedNewProd) : [];
  const selectedNewVariant =
    selectedNewVariants.find((v) => v.id === newVariantId) ||
    selectedNewVariants[0] ||
    undefined;
  const selectedNewUnitPrice = selectedNewVariant
    ? Math.max(0, parseNumericValue(selectedNewVariant.price))
    : Math.max(0, parseNumericValue(selectedNewProd?.salePrice));
  const selectedNewSizeLabel = selectedNewVariant?.size || selectedNewProd?.size || '';
  const selectedNewLineTotal = Math.max(1, parseNumericValue(newQty) || 1) * selectedNewUnitPrice;

  const suggestedNextNumber = peekNextDocNumber(newDocType, state.documents, state.sales);
  const lastDocNumber = getLastDocNumber(newDocType, state.documents, state.sales);
  const newPaymentRefCfg = getPaymentRefConfig(newPaymentMode);
  const liveCreateNumberCandidate = normalizeDocNumberInput(
    newDocType,
    newDocNumber.trim() || suggestedNextNumber
  );
  const isCreateDuplicateLive = Boolean(
    newDocNumber.trim() &&
      isDuplicateDocNumber(newDocType, liveCreateNumberCandidate, state.documents, state.sales)
  );

  const createDocument = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenNumber = normalizeDocNumberInput(
      newDocType,
      newDocNumber.trim() || suggestedNextNumber
    );
    if (!chosenNumber) {
      setNewDocError('Veuillez saisir un numéro de document');
      return;
    }
    if (isDuplicateDocNumber(newDocType, chosenNumber, state.documents, state.sales)) {
      setNewDocNumber(chosenNumber);
      setNewDocError('Ce numéro existe déjà !');
      showToast('Ce numéro existe déjà !', 'error');
      return;
    }
    const payErr = validatePaymentRef(newPaymentMode, newPaymentRef);
    if (payErr) {
      setNewPaymentRefError(payErr);
      showToast(payErr, 'error');
      return;
    }
    setNewDocError(null);
    setNewPaymentRefError(null);

    const client = state.clients.find((c) => c.id === newClientId);
    const prod = state.products.find((p) => p.id === newProductId);
    if (!client || !prod) return;
    const qtyVal = Math.max(1, Number(newQty) || 1);
    const unitPrice = selectedNewUnitPrice;
    const sizeLabel = selectedNewSizeLabel || prod.size;
    const sub = Math.round(unitPrice * qtyVal * 100) / 100;
    const created: BusinessDocument = {
      id: `doc-${Date.now()}`,
      number: chosenNumber,
      type: newDocType,
      date: todayDate(),
      partyName: client.name,
      partyType: 'Client',
      city: client.city,
      address: client.address,
      phone: client.phone,
      items: [{ productId: prod.id, name: `${prod.name} (${sizeLabel})`, qty: qtyVal, unitPrice }],
      subtotal: sub,
      deliveryFee: 0,
      tvaRate: 0,
      tvaAmount: 0,
      total: sub,
      payment: newPaymentMode,
      paymentReference: cleanPaymentRef(newPaymentMode, newPaymentRef),
      driverName: newDocType === 'Bon Livraison' ? 'Hassan Amrani' : undefined,
      deliveryStatus: newDocType === 'Bon Livraison' ? 'Sorti' : undefined,
      createdBy: currentUser?.name || 'Owner',
    };
    const nextDocs = [created, ...state.documents];
    recordDocNumber(newDocType, chosenNumber, nextDocs, state.sales);
    setState((prev) => ({ ...prev, documents: [created, ...prev.documents] }));
    setCreating(false);
    setNewPaymentRef('');
    setNewDocNumber(peekNextDocNumber(newDocType, nextDocs, state.sales));
    showToast(
      t(
        `${created.number} (${newDocType}) créé · ${formatMAD(sub)}`,
        `تم إنشاء ${created.number} (${translateTerm(newDocType, language)})`,
        `${created.number} (${translateTerm(newDocType, language)}) created`
      ),
      'success'
    );
  };

  const nextInChain = (type: DocType): DocType | null => {
    const idx = chain.indexOf(type);
    return idx >= 0 && idx < chain.length - 1 ? chain[idx + 1] : null;
  };

  const convertDoc = (doc: BusinessDocument) => {
    const next = nextInChain(doc.type);
    if (!next) return;
    const fin = computeDocumentFinancials(doc, state.products);
    const generatedNumber = getNextDocNumber(next, state.documents, state.sales);
    const created: BusinessDocument = {
      ...doc,
      id: `doc-${Date.now()}`,
      number: generatedNumber,
      type: next,
      sourceDocNumber: doc.number,
      date: todayDate(),
      items: fin.items.map((it) => ({
        productId: it.productId,
        name: it.name,
        qty: it.qty,
        unitPrice: it.unitPrice,
      })),
      subtotal: fin.subtotal,
      deliveryFee: fin.deliveryFee,
      tvaRate: fin.tvaRate,
      tvaAmount: fin.tvaAmount,
      total: fin.total,
      driverName: next === 'Bon Livraison' ? 'Hassan Amrani' : undefined,
      deliveryStatus: next === 'Bon Livraison' ? 'Sorti' : undefined,
      createdBy: currentUser?.name || 'Owner',
    };
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({ ...prev, documents: [created, ...prev.documents] }));
    showToast(
      t(
        `${doc.number} → ${created.number} (${next}) généré sans ressaisie`,
        `تم تحويل ${doc.number} ← ${created.number} (${translateTerm(next, language)}) تلقائيًا`,
        `${doc.number} → ${created.number} (${translateTerm(next, language)}) generated automatically`
      ),
      'success'
    );
  };

  const getDocPaymentStatus = (doc: BusinessDocument): { label: string; isPaid: boolean } => {
    const isPaid = doc.payment !== 'Crédit';
    return {
      isPaid,
      label: isPaid ? t('Payé', 'مدفوع', 'Paid') : t('En attente', 'قيد الانتظار', 'Pending'),
    };
  };

  const openEditDocument = (doc: BusinessDocument) => {
    const fin = computeDocumentFinancials(doc, state.products);
    setEditDocError(null);
    setEditPaymentRefError(null);
    setEditingDoc({
      ...doc,
      payment: normalizePaymentDisplay(doc.payment) as PaymentMethod,
      items: fin.items.map((it) => ({
        productId: it.productId,
        name: it.name,
        qty: it.qty,
        unitPrice: it.unitPrice,
      })),
      subtotal: fin.subtotal,
      deliveryFee: fin.deliveryFee,
      tvaRate: fin.tvaRate,
      tvaAmount: fin.tvaAmount,
      total: fin.total,
    });
  };

  const executeDeleteDoc = (doc: BusinessDocument) => {
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== doc.id),
    }));
    logTaskActivity('Suppression Document', `${currentUser?.name || 'Utilisateur'} a supprimé ${doc.number} (${doc.partyName})`);
    if (detailDoc?.id === doc.id) setDetailDoc(null);
    showToast(`Document ${doc.number} supprimé`, 'info');
  };

  const executeEditDoc = (updated: BusinessDocument) => {
    const fin = computeDocumentFinancials(updated, state.products);
    const normalizedNum = normalizeDocNumberInput(updated.type, updated.number) || updated.number;
    const normalized: BusinessDocument = {
      ...updated,
      number: normalizedNum,
      items: fin.items.map((it) => ({
        productId: it.productId,
        name: it.name,
        qty: it.qty,
        unitPrice: it.unitPrice,
      })),
      subtotal: fin.subtotal,
      deliveryFee: fin.deliveryFee,
      tvaRate: fin.tvaRate,
      tvaAmount: fin.tvaAmount,
      total: fin.total,
      paymentReference: cleanPaymentRef(updated.payment, updated.paymentReference),
    };
    const nextDocs = state.documents.map((d) => (d.id === normalized.id ? normalized : d));
    recordDocNumber(normalized.type, normalized.number, nextDocs, state.sales);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) => (d.id === normalized.id ? normalized : d)),
      sales:
        normalized.type === 'Facture'
          ? prev.sales.map((s) =>
              s.invoiceNumber ===
              (prev.documents.find((d) => d.id === normalized.id)?.number || normalized.number)
                ? {
                    ...s,
                    invoiceNumber: normalized.number,
                    payment: normalized.payment,
                    paymentReference: normalized.paymentReference,
                  }
                : s
            )
          : prev.sales,
    }));
    logTaskActivity('Modification Document', `${currentUser?.name || 'Utilisateur'} a modifié ${normalized.number} (${normalized.partyName})`);
    if (detailDoc?.id === normalized.id) setDetailDoc(normalized);
    setEditingDoc(null);
    setEditDocError(null);
    setEditPaymentRefError(null);
    showToast(`Document ${normalized.number} mis à jour`, 'success');
  };

  const resetExternalForm = () => {
    setExtType('Facture');
    setExtNumber('');
    setExtDate(todayDate());
    setExtClient('');
    setExtTotal('');
    setExtFileName('');
    setExtFileDataUrl('');
    setExtFileType('');
    setExtError('');
  };

  const handleExtFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setExtError('Fichier trop volumineux (max 2 Mo pour préserver le stockage local).');
      return;
    }
    setExtError('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setExtFileName(file.name);
      setExtFileDataUrl(result);
      setExtFileType(file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/*'));
    };
    reader.readAsDataURL(file);
  };

  const handleAddExternalDocument = (e: React.FormEvent) => {
    e.preventDefault();
    const num = normalizeDocNumberInput(extType, extNumber.trim());
    const clientName = extClient.trim();
    const totalVal = Math.max(0, Math.round((parseNumericValue(extTotal) || 0) * 100) / 100);
    if (!num) {
      setExtError('Veuillez saisir le numéro manuel du document (ex: FAC-2026-0200).');
      return;
    }
    if (isDuplicateDocNumber(extType, num, state.documents, state.sales)) {
      setExtError('Ce numéro existe déjà !');
      return;
    }
    if (!clientName) {
      setExtError('Veuillez saisir le nom du client.');
      return;
    }
    const matched = state.clients.find(
      (c) => c.name.trim().toLowerCase() === clientName.toLowerCase()
    );
    const created: BusinessDocument = {
      id: `doc-ext-${Date.now()}`,
      number: num,
      type: extType,
      date: extDate || todayDate(),
      partyName: clientName,
      partyType: 'Client',
      city: matched?.city || '',
      address: matched?.address || '',
      phone: matched?.phone || '',
      items: [],
      subtotal: totalVal,
      deliveryFee: 0,
      tvaRate: 0,
      tvaAmount: 0,
      total: totalVal,
      payment: 'Espèces',
      createdBy: currentUser?.name || 'Owner',
      isExternal: true,
      externalAttachmentName: extFileName || undefined,
      externalAttachmentDataUrl: extFileDataUrl || undefined,
      externalAttachmentType: extFileType || undefined,
    };
    const nextDocs = [created, ...state.documents];
    recordDocNumber(extType, num, nextDocs, state.sales);
    setState((prev) => ({ ...prev, documents: [created, ...prev.documents] }));
    logTaskActivity(
      'Document Externe',
      `${currentUser?.name || 'Utilisateur'} a ajouté le document externe ${created.number} (${clientName})`
    );
    setExternalOpen(false);
    resetExternalForm();
    showToast(`Document externe ${created.number} ajouté`, 'success');
  };

  const docs = state.documents.filter((d) => filter === 'ALL' || d.type === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Documents & Facturation', 'الوثائق والفواتير', 'Documents & Invoicing')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {t(
              'Devis → Bon Commande → Facture → Bon Sortie → Bon Livraison (infos société auto)',
              'عرض سعر ← طلب شراء ← فاتورة ← إذن صرف ← إذن تسليم (بيانات الشركة تلقائيًا)',
              'Quote → Purchase Order → Invoice → Dispatch Note → Delivery Note (auto company details)'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              resetExternalForm();
              setExternalOpen(true);
            }}
            className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#FF7A00]" /> Ajouter Document Externe
          </button>
          <button
            onClick={() => {
              const nextOpen = !creating;
              if (nextOpen) {
                setNewDocNumber(peekNextDocNumber(newDocType, state.documents, state.sales));
                setNewDocError(null);
                setNewPaymentRefError(null);
              }
              setCreating(nextOpen);
            }}
            className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> {t('Nouveau document', 'وثيقة جديدة', 'New Document')}
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={createDocument} className="mx-card p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Type</span>
              <select
                value={newDocType}
                onChange={(e) => {
                  const nextType = e.target.value as DocType;
                  setNewDocType(nextType);
                  setNewDocNumber(peekNextDocNumber(nextType, state.documents, state.sales));
                  setNewDocError(null);
                }}
                className="mx-input w-full px-3 py-2"
              >
                {creatableTypes.map((dt) => <option key={dt} value={dt}>{translateTerm(dt, language)}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">
                {newDocType === 'Facture' ? 'N° Facture' : 'Numéro du document'}
              </span>
              <input
                type="text"
                value={newDocNumber}
                onChange={(e) => {
                  setNewDocNumber(e.target.value);
                  setNewDocError(null);
                }}
                onBlur={() => {
                  if (newDocNumber.trim()) {
                    setNewDocNumber(normalizeDocNumberInput(newDocType, newDocNumber));
                  }
                }}
                placeholder={suggestedNextNumber}
                className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                  isCreateDuplicateLive || newDocError ? 'border-red-500 ring-1 ring-red-400' : ''
                }`}
              />
              <span className="block text-[10px] text-[#64748B] dark:text-slate-300 tabular-nums">
                Dernière : {lastDocNumber || 'Aucune'}
              </span>
              {(isCreateDuplicateLive || newDocError) && (
                <span className="block text-[10px] font-bold text-red-600">
                  {newDocError || 'Ce numéro existe déjà !'}
                </span>
              )}
            </label>
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Client</span>
              <select value={newClientId} onChange={(e) => setNewClientId(e.target.value)} className="mx-input w-full px-3 py-2">
                {state.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Produit</span>
              <select
                value={newProductId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setNewProductId(nextId);
                  const prod = state.products.find((p) => p.id === nextId);
                  const vs = prod ? getSelectableVariants(prod) : [];
                  setNewVariantId(vs[0]?.id || '');
                }}
                className="mx-input w-full px-3 py-2"
              >
                {state.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Variante / Taille</span>
              <select
                value={selectedNewVariant?.id || ''}
                onChange={(e) => setNewVariantId(e.target.value)}
                className="mx-input w-full px-3 py-2"
              >
                {selectedNewVariants.length > 0 ? (
                  selectedNewVariants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.size} — {formatMAD(v.price)} (Stock {v.stock})
                    </option>
                  ))
                ) : (
                  <option value="">
                    {selectedNewProd ? `${selectedNewProd.size} — ${formatMAD(selectedNewProd.salePrice)}` : '—'}
                  </option>
                )}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Quantité</span>
              <input
                type="number"
                min={1}
                value={newQty}
                onChange={(e) => setNewQty(Math.max(1, Number(e.target.value) || 1))}
                className="mx-input w-full px-3 py-2 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-[#0F2A4A] dark:text-white">Mode de paiement</span>
              <select
                value={normalizePaymentDisplay(newPaymentMode)}
                onChange={(e) => {
                  const val = e.target.value as PaymentMethod;
                  setNewPaymentMode(val);
                  setNewPaymentRefError(null);
                  if (val === 'Espèces') {
                    setNewPaymentRef('');
                  }
                }}
                className="mx-input w-full px-3 py-2"
              >
                {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
            {newPaymentRefCfg.show && (
              <label className="space-y-1">
                <span className="font-bold text-[#0F2A4A] dark:text-white">
                  {newPaymentRefCfg.label}{' '}
                  {newPaymentRefCfg.required && <span className="text-red-600">*</span>}
                </span>
                <input
                  type="text"
                  value={newPaymentRef}
                  onChange={(e) => {
                    setNewPaymentRef(e.target.value);
                    setNewPaymentRefError(null);
                  }}
                  placeholder={newPaymentRefCfg.placeholder}
                  className={`mx-input w-full px-3 py-2 tabular-nums ${
                    newPaymentRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                />
                {newPaymentRefError && (
                  <span className="block text-[10px] font-bold text-red-600">
                    {newPaymentRefError}
                  </span>
                )}
              </label>
            )}
            <button
              type="submit"
              disabled={isCreateDuplicateLive}
              className="mx-btn-primary px-4 py-2 font-semibold h-[38px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('Créer', 'إنشاء', 'Create')}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8ECF1] dark:border-white/10 text-[11px]">
            <span className="text-[#64748B] dark:text-slate-300">
              Prix unitaire variante : <strong className={selectedNewUnitPrice <= 0 ? 'text-red-600' : 'text-[#0F2A4A] dark:text-white'}>{formatMAD(selectedNewUnitPrice)}</strong>
            </span>
            <span className="font-bold text-sm text-[#FF7A00] tabular-nums">
              Total calculé : {formatMAD(selectedNewLineTotal)}
            </span>
          </div>
          {selectedNewProd && selectedNewUnitPrice <= 0 && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
              {MISSING_PRICE_MESSAGE}
            </div>
          )}
        </form>
      )}

      {/* Top filter bar: Tous / Devis / Facture / BL / Avoir */}
      <div className="mx-card p-3 flex flex-wrap items-center gap-2 text-xs">
        {quickFilters.map((qf) => (
          <button
            key={qf.id}
            type="button"
            onClick={() => setFilter(qf.id)}
            className={`px-3.5 py-2 rounded-full font-semibold whitespace-nowrap cursor-pointer ${
              filter === qf.id ? 'mx-btn-primary' : 'bg-[#F2F6FC] text-[#0F2A4A]'
            }`}
          >
            {qf.label}
          </button>
        ))}
        <span className="ms-auto text-[11px] font-semibold text-[#64748B]">
          {docs.length} document{docs.length > 1 ? 's' : ''}
        </span>
      </div>

      {/* Pipeline visual */}
      <div className="mx-card p-4 flex items-center gap-2 overflow-x-auto text-xs">
        {chain.map((step, i) => (
          <React.Fragment key={step}>
            <button
              onClick={() => setFilter(filter === step ? 'ALL' : step)}
              className={`px-3.5 py-2 rounded-full font-semibold whitespace-nowrap ${ filter === step ? 'mx-btn-primary' : 'bg-[#F2F6FC] text-[#000000]' }`}
            >
              {translateTerm(step, language)}
            </button>
            {i < chain.length - 1 && <ArrowRight className={`w-4 h-4 text-[#1A3A7A] shrink-0 ${isRtlLanguage(language) ? 'rotate-180' : ''}`} />}
          </React.Fragment>
        ))}
        <button onClick={() => setFilter('ALL')} className="ms-auto text-[#1A3A7A] font-semibold whitespace-nowrap px-2">
          {t('Voir tout', 'عرض الكل', 'View All')}
        </button>
      </div>

      {/* Documents Summary Table: Type / Numéro / Date / Client / Total */}
      <div className="mx-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse">
            <thead>
              <tr className="bg-[#F8FAFD] border-b border-[#E2EAF4] text-[#5A6B7A] uppercase">
                <th className="px-4 py-3 text-start font-semibold">Type</th>
                <th className="px-4 py-3 text-start font-semibold">Numéro</th>
                <th className="px-4 py-3 text-start font-semibold">Date</th>
                <th className="px-4 py-3 text-start font-semibold">Client</th>
                <th className="px-4 py-3 text-start font-semibold">Paiement</th>
                <th className="px-4 py-3 text-end font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F7]">
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[#64748B]">
                    Aucun document trouvé.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const rowFin = computeDocumentFinancials(doc, state.products);
                  return (
                    <tr
                      key={`tbl-${doc.id}`}
                      onClick={() => setDetailDoc(doc)}
                      className="hover:bg-[#F2F6FC]/70 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-semibold text-[#0F2A4A]">
                            {doc.type === 'Bon Livraison' ? 'BL' : translateTerm(doc.type, language)}
                          </span>
                          {doc.isExternal && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              Externe
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-[#0F2A4A] tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span>{doc.number}</span>
                          {doc.externalAttachmentDataUrl && (
                            <Paperclip className="w-3.5 h-3.5 text-[#1A3A7A]" />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[#5A6B7A] tabular-nums whitespace-nowrap">{doc.date}</td>
                      <td className="px-4 py-2.5 text-[#0F2A4A]">{doc.partyName}</td>
                      <td className="px-4 py-2.5 text-[#0F2A4A] tabular-nums whitespace-nowrap">
                        {formatPaymentWithRef(doc.payment, doc.paymentReference, 'list')}
                      </td>
                      <td className="px-4 py-2.5 text-end font-bold text-[#0F2A4A] tabular-nums whitespace-nowrap">
                        {formatMAD(rowFin.total)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3">
        {docs.map((doc) => {
          const next = nextInChain(doc.type);
          const fin = computeDocumentFinancials(doc, state.products);
          const payStatus = getDocPaymentStatus(doc);
          return (
            <div key={doc.id} className="mx-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#1A3A7A] flex items-center gap-1.5 flex-wrap">
                    <span>
                      {translateTerm(doc.type, language)} · {doc.date}{doc.sourceDocNumber ? ` · ${t('Depuis', 'من', 'From')} ${doc.sourceDocNumber}` : ''}
                    </span>
                    {doc.isExternal && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        Externe
                      </span>
                    )}
                  </div>
                  <div className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white tabular-nums">
                    {doc.number} — {doc.partyName}
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {doc.address}{doc.city ? `, ${doc.city}` : ''} · {t('Paiement', 'الدفع', 'Payment')} : {formatPaymentWithRef(doc.payment, doc.paymentReference, 'list')}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-xl font-bold tabular-nums text-[#000000] dark:text-white">{formatMAD(fin.total)}</div>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        payStatus.isPaid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {payStatus.label}
                    </span>
                    {doc.deliveryStatus && (
                      <span className="text-[11px] font-semibold text-[#1A3A7A]">
                        {translateTerm(doc.deliveryStatus, language)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#334155] border-t border-[#F2F6FC] pt-2">
                {fin.items.map((it, idx) => (
                  <span key={idx}>
                    {it.qty}× {it.name} ({formatMAD(it.lineTotal)}){idx < fin.items.length - 1 ? ' · ' : ''}
                  </span>
                ))}
              </div>

              {signingDocId === doc.id && (
                <div className="pt-2">
                  <SignaturePad
                    existing={doc.signatureDataUrl}
                    onSave={(url) => {
                      setState((prev) => ({
                        ...prev,
                        documents: prev.documents.map((d) => (d.id === doc.id ? { ...d, signatureDataUrl: url, deliveryStatus: 'Livré' } : d)),
                      }));
                      setSigningDocId(null);
                      showToast(t('Signature client enregistrée sur le BL', 'تم حفظ توقيع العميل على إذن التسليم', 'Client signature saved on delivery note'), 'success');
                    }}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailDoc(doc)}
                  className="px-3.5 py-1.5 rounded-[12px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                </button>
                <button onClick={() => setPrintDoc(doc)} className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> {t('Imprimer / PDF', 'طباعة / PDF', 'Print / PDF')}
                </button>
                {doc.externalAttachmentDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewAttachmentDoc(doc)}
                    className="px-3 py-1.5 rounded-[12px] border border-[#1A3A7A]/25 bg-[#F2F6FC] hover:bg-[#E2EBF8] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-[#1A3A7A]" /> Pièce jointe
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditDocument(doc)}
                  className="px-3 py-1.5 rounded-[12px] border border-[#0F2A4A]/30 bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#FF7A00]" /> {t('Modifier', 'تعديل', 'Edit')}
                </button>
                {canDeleteDoc && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDoc(doc)}
                    className="px-3 py-1.5 rounded-[12px] border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {t('Supprimer', 'حذف', 'Delete')}
                  </button>
                )}
                {doc.type === 'Bon Livraison' && (
                  <button onClick={() => setSigningDocId(signingDocId === doc.id ? null : doc.id)} className="mx-btn-outline px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
                    <FileSignature className="w-3.5 h-3.5 text-[#1A3A7A]" /> {doc.signatureDataUrl ? t('Modifier signature', 'تعديل التوقيع', 'Edit Signature') : t('Signer BL', 'توقيع إذن التسليم', 'Sign Delivery Note')}
                  </button>
                )}
                {next && (
                  <button onClick={() => setConfirmConvertDoc(doc)} className="mx-btn-primary px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ms-auto">
                    {t(`Convertir en ${next}`, `تحويل إلى ${translateTerm(next, language)}`, `Convert to ${translateTerm(next, language)}`)}
                    <ArrowRight className={`w-3.5 h-3.5 ${isRtlLanguage(language) ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Document Full Detail Modal */}
      {detailDoc && (() => {
        const payStatus = getDocPaymentStatus(detailDoc);
        const fin = computeDocumentFinancials(detailDoc, state.products);
        const matchedClient = state.clients.find(
          (c) => c.name.trim().toLowerCase() === detailDoc.partyName.trim().toLowerCase()
        );
        return (
          <ModalPortal
            onClose={() => setDetailDoc(null)}
            ariaLabel={`Détails document ${detailDoc.number}`}
            zIndexClass="z-[100]"
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-card w-full max-w-2xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 text-[#0F2A4A] dark:bg-white/15 dark:text-white text-[11px] font-bold">
                      {translateTerm(detailDoc.type, language)}
                    </span>
                    {detailDoc.isExternal && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold">
                        Externe
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                        payStatus.isPaid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {payStatus.label}
                    </span>
                    {detailDoc.deliveryStatus && (
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-bold">
                        {translateTerm(detailDoc.deliveryStatus, language)}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                    {detailDoc.number}
                  </h3>
                  <div className="text-[11px] text-[#64748B]">
                    Date : <strong>{detailDoc.date}</strong>
                    {detailDoc.sourceDocNumber ? ` · Depuis : ${detailDoc.sourceDocNumber}` : ''}
                    {detailDoc.createdBy ? ` · Créé par : ${detailDoc.createdBy}` : ''}
                  </div>
                </div>
                <ModalCloseButton onClick={() => setDetailDoc(null)} label="Fermer" />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                {/* Client Complet */}
                <div className="rounded-xl border border-[#E8ECF1] bg-[#F8FAFD] p-3.5 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-[#64748B]">
                    Client complet ({detailDoc.partyType})
                  </div>
                  <div className="text-sm font-bold text-[#0F2A4A]">{detailDoc.partyName}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#334155]">
                    <div>Téléphone : <strong className="text-[#0F2A4A]">{detailDoc.phone || matchedClient?.phone || '—'}</strong></div>
                    <div>Email : <strong className="text-[#0F2A4A]">{matchedClient?.email || '—'}</strong></div>
                    <div>Ville : <strong className="text-[#0F2A4A]">{detailDoc.city || matchedClient?.city || '—'}</strong></div>
                    <div>Adresse : <strong className="text-[#0F2A4A]">{detailDoc.address || matchedClient?.address || '—'}</strong></div>
                  </div>
                </div>

                {/* Liste complète des produits */}
                {fin.hasMissingPrices && (
                  <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                    {MISSING_PRICE_MESSAGE}
                  </div>
                )}
                <div className="rounded-xl border border-[#E8ECF1] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#0F2A4A]/[0.05] border-b border-[#E8ECF1] font-bold text-[#0F2A4A]">
                    Liste des produits ({fin.items.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#E8ECF1] text-[#64748B] bg-white">
                          <th className="px-3 py-2 text-start font-bold">Produit & Taille</th>
                          <th className="px-3 py-2 text-end font-bold">Qté</th>
                          <th className="px-3 py-2 text-end font-bold">Prix unit.</th>
                          <th className="px-3 py-2 text-end font-bold">Total ligne</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F6]">
                        {fin.items.map((it, idx) => (
                          <tr key={idx} className="bg-white">
                            <td className="px-3 py-2.5 font-semibold text-[#0F2A4A]">{it.name}</td>
                            <td className="px-3 py-2.5 text-end tabular-nums font-bold">{it.qty}</td>
                            <td className="px-3 py-2.5 text-end tabular-nums">{formatMAD(it.unitPrice)}</td>
                            <td className="px-3 py-2.5 text-end tabular-nums font-bold text-[#FF7A00]">
                              {formatMAD(it.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Totaux & Paiement */}
                <div className="rounded-xl border border-[#E8ECF1] bg-[#F8FAFD] p-3.5 space-y-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Sous-total</span>
                    <span className="font-semibold text-[#0F2A4A]">{formatMAD(fin.subtotal)}</span>
                  </div>
                  {fin.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Livraison</span>
                      <span className="font-semibold text-[#0F2A4A]">{formatMAD(fin.deliveryFee)}</span>
                    </div>
                  )}
                  {fin.tvaAmount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">TVA ({fin.tvaRate}%)</span>
                      <span className="font-semibold text-[#0F2A4A]">{formatMAD(fin.tvaAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#E2EAF4] text-sm font-bold text-[#0F2A4A]">
                    <span>Total général</span>
                    <span className="text-[#FF7A00]">{formatMAD(fin.total)}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-xs">
                    <span className="text-[#64748B]">Mode de paiement</span>
                    <span className="font-semibold text-[#0F2A4A] tabular-nums">{formatPaymentWithRef(detailDoc.payment, detailDoc.paymentReference, 'list')}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#64748B]">Statut</span>
                    <span className={`font-bold ${payStatus.isPaid ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {payStatus.label}
                    </span>
                  </div>
                </div>

                {detailDoc.notes && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-[#0F2A4A]">
                    <div className="font-bold text-amber-800 mb-0.5">Notes</div>
                    <p className="whitespace-pre-wrap">{detailDoc.notes}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8ECF1]">
                  <button
                    type="button"
                    onClick={() => setPrintDoc(detailDoc)}
                    className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Imprimer / PDF
                  </button>
                  {detailDoc.externalAttachmentDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewAttachmentDoc(detailDoc)}
                      className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#1A3A7A]" /> Voir PDF / Photo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditDocument(detailDoc)}
                    className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#FF7A00]" /> Modifier
                  </button>
                  {canDeleteDoc && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDoc(detailDoc)}
                      className="ms-auto px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer
                    </button>
                  )}
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Edit Document Modal */}
      {editingDoc && (() => {
        const editFin = computeDocumentFinancials(editingDoc, state.products);
        return (
          <ModalPortal
            onClose={() => setEditingDoc(null)}
            ariaLabel={`Modifier ${editingDoc.number}`}
            zIndexClass="z-[110]"
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                const normNum = normalizeDocNumberInput(editingDoc.type, editingDoc.number);
                if (!normNum) {
                  setEditDocError('Veuillez saisir un numéro de document');
                  return;
                }
                if (
                  isDuplicateDocNumber(
                    editingDoc.type,
                    normNum,
                    state.documents,
                    state.sales,
                    editingDoc.id
                  )
                ) {
                  setEditingDoc({ ...editingDoc, number: normNum });
                  setEditDocError('Ce numéro existe déjà !');
                  return;
                }
                const payErr = validatePaymentRef(editingDoc.payment, editingDoc.paymentReference);
                if (payErr) {
                  setEditPaymentRefError(payErr);
                  return;
                }
                setEditDocError(null);
                setEditPaymentRefError(null);
                setConfirmEditDoc({
                  ...editingDoc,
                  number: normNum,
                  subtotal: editFin.subtotal,
                  tvaAmount: editFin.tvaAmount,
                  total: editFin.total,
                });
              }}
              className="mx-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-[#E8ECF1] flex items-center justify-between gap-2 shrink-0">
                <h3 className="text-base font-bold text-[#0F2A4A]">
                  Modifier {editingDoc.number}
                </h3>
                <ModalCloseButton onClick={() => setEditingDoc(null)} label="Annuler" />
              </div>
              <div className="p-5 space-y-3 overflow-y-auto flex-1 min-h-0">
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">
                    {editingDoc.type === 'Facture' ? 'N° Facture' : 'Numéro du document'}
                  </span>
                  <input
                    value={editingDoc.number}
                    onChange={(e) => {
                      setEditingDoc({ ...editingDoc, number: e.target.value });
                      setEditDocError(null);
                    }}
                    onBlur={() => {
                      if (editingDoc.number.trim()) {
                        setEditingDoc({
                          ...editingDoc,
                          number: normalizeDocNumberInput(editingDoc.type, editingDoc.number),
                        });
                      }
                    }}
                    className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                      editDocError ? 'border-red-500 ring-1 ring-red-400' : ''
                    }`}
                  />
                  <span className="block text-[10px] text-[#64748B] tabular-nums">
                    Dernière : {getLastDocNumber(editingDoc.type, state.documents, state.sales) || 'Aucune'}
                  </span>
                  {editDocError && (
                    <span className="block text-[10px] font-bold text-red-600">{editDocError}</span>
                  )}
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Client</span>
                  <input
                    value={editingDoc.partyName}
                    onChange={(e) => setEditingDoc({ ...editingDoc, partyName: e.target.value })}
                    className="mx-input w-full px-3 py-2"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">Téléphone</span>
                    <input
                      value={editingDoc.phone}
                      onChange={(e) => setEditingDoc({ ...editingDoc, phone: e.target.value })}
                      className="mx-input w-full px-3 py-2"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">Ville</span>
                    <input
                      value={editingDoc.city}
                      onChange={(e) => setEditingDoc({ ...editingDoc, city: e.target.value })}
                      className="mx-input w-full px-3 py-2"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Adresse</span>
                  <input
                    value={editingDoc.address}
                    onChange={(e) => setEditingDoc({ ...editingDoc, address: e.target.value })}
                    className="mx-input w-full px-3 py-2"
                  />
                </label>

                {/* Editable items with live total */}
                <div className="rounded-xl border border-[#E2EAF4] bg-[#F8FAFD] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0F2A4A]">Produits & Prix</span>
                    <span className="font-bold text-[#FF7A00] tabular-nums">
                      Total : {formatMAD(editFin.total)}
                    </span>
                  </div>
                  {editFin.hasMissingPrices && (
                    <div className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700">
                      {MISSING_PRICE_MESSAGE}
                    </div>
                  )}
                  {editingDoc.items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        value={it.name}
                        onChange={(e) => {
                          const nextItems = editingDoc.items.map((row, i) =>
                            i === idx ? { ...row, name: e.target.value } : row
                          );
                          setEditingDoc({ ...editingDoc, items: nextItems });
                        }}
                        className="mx-input col-span-6 px-2 py-1.5 text-[11px]"
                        placeholder="Produit & Taille"
                      />
                      <input
                        type="number"
                        min={1}
                        value={it.qty}
                        onChange={(e) => {
                          const nextItems = editingDoc.items.map((row, i) =>
                            i === idx ? { ...row, qty: Math.max(1, Number(e.target.value) || 1) } : row
                          );
                          setEditingDoc({ ...editingDoc, items: nextItems });
                        }}
                        className="mx-input col-span-2 px-2 py-1.5 text-end tabular-nums text-[11px]"
                        title="Quantité"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={it.unitPrice}
                        onChange={(e) => {
                          const nextItems = editingDoc.items.map((row, i) =>
                            i === idx ? { ...row, unitPrice: Math.max(0, Number(e.target.value) || 0) } : row
                          );
                          setEditingDoc({ ...editingDoc, items: nextItems });
                        }}
                        className="mx-input col-span-4 px-2 py-1.5 text-end tabular-nums text-[11px]"
                        title="Prix unitaire DH"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">Mode de paiement</span>
                    <select
                      value={normalizePaymentDisplay(editingDoc.payment)}
                      onChange={(e) => {
                        const nextPay = e.target.value as PaymentMethod;
                        setEditPaymentRefError(null);
                        setEditingDoc({
                          ...editingDoc,
                          payment: nextPay,
                          paymentReference:
                            nextPay === 'Espèces' ? undefined : editingDoc.paymentReference || '',
                        });
                      }}
                      className="mx-input w-full px-3 py-2"
                    >
                      {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {!UNIFIED_PAYMENT_OPTIONS.includes(
                        normalizePaymentDisplay(editingDoc.payment) as (typeof UNIFIED_PAYMENT_OPTIONS)[number]
                      ) && (
                        <option value={editingDoc.payment}>{editingDoc.payment}</option>
                      )}
                    </select>
                  </label>
                  {(() => {
                    const editRefCfg = getPaymentRefConfig(editingDoc.payment);
                    if (!editRefCfg.show) return null;
                    return (
                      <label className="block space-y-1">
                        <span className="font-bold text-[#0F2A4A]">
                          {editRefCfg.label}{' '}
                          {editRefCfg.required && <span className="text-red-600">*</span>}
                        </span>
                        <input
                          type="text"
                          value={editingDoc.paymentReference || ''}
                          onChange={(e) => {
                            setEditPaymentRefError(null);
                            setEditingDoc({ ...editingDoc, paymentReference: e.target.value });
                          }}
                          placeholder={editRefCfg.placeholder}
                          className={`mx-input w-full px-3 py-2 tabular-nums ${
                            editPaymentRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                          }`}
                        />
                        {editPaymentRefError && (
                          <span className="block text-[10px] font-bold text-red-600">
                            {editPaymentRefError}
                          </span>
                        )}
                      </label>
                    );
                  })()}
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">Statut Livraison</span>
                    <select
                      value={editingDoc.deliveryStatus || ''}
                      onChange={(e) =>
                        setEditingDoc({
                          ...editingDoc,
                          deliveryStatus: (e.target.value || undefined) as DeliveryStatus | undefined,
                        })
                      }
                      className="mx-input w-full px-3 py-2"
                    >
                      <option value="">— Aucun —</option>
                      <option value="Sorti">Sorti</option>
                      <option value="En Route">En Route</option>
                      <option value="Arrivé">Arrivé</option>
                      <option value="Livré">Livré</option>
                    </select>
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Notes</span>
                  <textarea
                    rows={2}
                    value={editingDoc.notes || ''}
                    onChange={(e) => setEditingDoc({ ...editingDoc, notes: e.target.value })}
                    className="mx-input w-full px-3 py-2"
                  />
                </label>
              </div>
              <div className="px-5 py-3.5 border-t border-[#E8ECF1] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-[#0F2A4A] font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button type="submit" className="mx-btn-primary px-4 py-2 font-bold">
                  Sauvegarder
                </button>
              </div>
            </form>
          </ModalPortal>
        );
      })()}

      {/* Mandatory Confirmation Modals for Documents */}
      <ConfirmActionModal
        open={Boolean(confirmDeleteDoc)}
        variant="danger"
        title="Supprimer le document ?"
        message={`Es-tu sûr de vouloir supprimer le document ${confirmDeleteDoc?.number || ''} (${confirmDeleteDoc?.partyName || ''}) ?`}
        details={confirmDeleteDoc ? `Montant : ${formatMAD(computeDocumentFinancials(confirmDeleteDoc, state.products).total)} · Date : ${confirmDeleteDoc.date}` : undefined}
        cancelLabel="Annuler"
        confirmLabel="Oui, Supprimer"
        onCancel={() => setConfirmDeleteDoc(null)}
        onConfirm={() => {
          if (confirmDeleteDoc) executeDeleteDoc(confirmDeleteDoc);
          setConfirmDeleteDoc(null);
        }}
      />

      <ConfirmActionModal
        open={Boolean(confirmEditDoc)}
        variant="primary"
        title="Modifier le document ?"
        message={`Es-tu sûr de vouloir modifier le document ${confirmEditDoc?.number || ''} (${confirmEditDoc?.partyName || ''}) ?`}
        details="Si tu cliques Annuler, aucune modification ne sera enregistrée."
        cancelLabel="Annuler"
        confirmLabel="Oui, Modifier"
        onCancel={() => setConfirmEditDoc(null)}
        onConfirm={() => {
          if (confirmEditDoc) executeEditDoc(confirmEditDoc);
          setConfirmEditDoc(null);
        }}
      />

      <ConfirmActionModal
        open={Boolean(confirmConvertDoc)}
        variant="primary"
        title="Convertir le document ?"
        message={`Es-tu sûr de vouloir convertir le document ${confirmConvertDoc?.number || ''} (${confirmConvertDoc?.partyName || ''}) en ${confirmConvertDoc ? nextInChain(confirmConvertDoc.type) || '' : ''} ?`}
        cancelLabel="Annuler"
        confirmLabel="Oui, Convertir"
        onCancel={() => setConfirmConvertDoc(null)}
        onConfirm={() => {
          if (confirmConvertDoc) convertDoc(confirmConvertDoc);
          setConfirmConvertDoc(null);
        }}
      />
      {/* Add External Document Modal */}
      {externalOpen && (
        <ModalPortal
          onClose={() => setExternalOpen(false)}
          ariaLabel="Ajouter Document Externe"
          zIndexClass="z-[115]"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddExternalDocument}
            className="mx-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E8ECF1] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#FF7A00]" />
                <h3 className="text-base font-bold text-[#0F2A4A]">Ajouter Document Externe</h3>
              </div>
              <ModalCloseButton onClick={() => setExternalOpen(false)} label="Fermer" />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3.5">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                Ce document sera marqué <strong>Externe</strong>. La numérotation automatique suit toujours le plus grand numéro existant.
              </div>

              {extError && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                  {extError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Type</span>
                  <select
                    value={extType}
                    onChange={(e) => setExtType(e.target.value as 'Devis' | 'Facture' | 'Bon Livraison')}
                    className="mx-input w-full px-3 py-2"
                  >
                    <option value="Devis">Devis</option>
                    <option value="Facture">Facture</option>
                    <option value="Bon Livraison">BL</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Numéro manuel</span>
                  <input
                    type="text"
                    required
                    value={extNumber}
                    onChange={(e) => setExtNumber(e.target.value)}
                    placeholder="ex: FAC-2026-0200 ou 200"
                    className="mx-input w-full px-3 py-2 tabular-nums"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Date</span>
                  <input
                    type="date"
                    required
                    value={extDate}
                    onChange={(e) => setExtDate(e.target.value)}
                    className="mx-input w-full px-3 py-2 tabular-nums"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-[#0F2A4A]">Total (DH)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={extTotal}
                    onChange={(e) => setExtTotal(e.target.value)}
                    placeholder="0.00"
                    className="mx-input w-full px-3 py-2 tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Client</span>
                <input
                  type="text"
                  required
                  list="ext-clients-datalist"
                  value={extClient}
                  onChange={(e) => setExtClient(e.target.value)}
                  placeholder="Nom du client"
                  className="mx-input w-full px-3 py-2"
                />
                <datalist id="ext-clients-datalist">
                  {state.clients.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </label>

              <div className="space-y-1.5">
                <span className="font-bold text-[#0F2A4A] block">Joindre PDF / Photo</span>
                <label className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl border-2 border-dashed border-[#C7D6EA] bg-[#F8FAFD] hover:bg-[#F2F6FC] text-[#0F2A4A] font-semibold cursor-pointer transition-colors">
                  <Paperclip className="w-4 h-4 text-[#FF7A00]" />
                  <span>{extFileName ? extFileName : 'Joindre PDF / Photo (max 2 Mo)'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleExtFileChange}
                    className="sr-only"
                  />
                </label>
                {extFileName && (
                  <div className="flex items-center justify-between text-[11px] text-[#5A6B7A]">
                    <span className="inline-flex items-center gap-1 truncate">
                      <FileText className="w-3.5 h-3.5 text-[#1A3A7A]" /> {extFileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setExtFileName('');
                        setExtFileDataUrl('');
                        setExtFileType('');
                      }}
                      className="text-red-600 font-semibold cursor-pointer hover:underline"
                    >
                      Retirer
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#E8ECF1] bg-[#F8FAFD] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setExternalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#0F2A4A] font-semibold cursor-pointer hover:bg-[#F2F6FC]"
              >
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold cursor-pointer">
                Enregistrer
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* External Attachment Preview Modal */}
      {previewAttachmentDoc && previewAttachmentDoc.externalAttachmentDataUrl && (
        <ModalPortal
          onClose={() => setPreviewAttachmentDoc(null)}
          ariaLabel={`Pièce jointe ${previewAttachmentDoc.number}`}
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[#E8ECF1] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="font-bold text-sm text-[#0F2A4A] truncate">
                  {previewAttachmentDoc.number} — {previewAttachmentDoc.externalAttachmentName || 'Pièce jointe'}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewAttachmentDoc.externalAttachmentDataUrl}
                  download={previewAttachmentDoc.externalAttachmentName || `${previewAttachmentDoc.number}`}
                  className="mx-btn-outline px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Télécharger
                </a>
                <ModalCloseButton onClick={() => setPreviewAttachmentDoc(null)} label="Fermer" />
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-4 bg-[#F2F6FC] flex items-center justify-center">
              {(previewAttachmentDoc.externalAttachmentType || '').startsWith('image/') ||
              previewAttachmentDoc.externalAttachmentDataUrl.startsWith('data:image/') ? (
                <img
                  src={previewAttachmentDoc.externalAttachmentDataUrl}
                  alt={previewAttachmentDoc.externalAttachmentName || previewAttachmentDoc.number}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-xs bg-white"
                />
              ) : (
                <iframe
                  title={previewAttachmentDoc.externalAttachmentName || previewAttachmentDoc.number}
                  src={previewAttachmentDoc.externalAttachmentDataUrl}
                  className="w-full h-[70vh] rounded-lg border border-[#D6E2F0] bg-white"
                />
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

/* ---------------- 11. CAISSE ---------------- */
export const CaissePage: React.FC = () => {
  const { state, setState, currentUser, showToast, t, language } = useApp();
  const today = todayDate();
  const cashIn = state.sales.filter((s) => s.payment === 'Cash' || s.payment === 'Espèces').reduce((a, b) => a + b.total, 0);
  const virementIn = state.sales.filter((s) => s.payment === 'Virement').reduce((a, b) => a + b.total, 0);
  const creditIn = state.sales.filter((s) => s.payment === 'Crédit').reduce((a, b) => a + b.total, 0);
  const expensesOut = state.expenses.filter((e) => e.payment === 'Cash').reduce((a, b) => a + b.amount, 0);
  const expectedCash = Math.max(0, cashIn - expensesOut);

  const [actualCash, setActualCash] = useState<string>(String(expectedCash));
  const [note, setNote] = useState('');
  const [caisseBreakdown, setCaisseBreakdown] = useState<{
    title: string;
    totalAmount: number;
    totalPrefix?: string;
    rows: BreakdownRow[];
  } | null>(null);

  const actualNum = Number(actualCash || 0);
  const diff = actualNum - expectedCash;
  const status = diff === 0 ? 'Exact' : diff < 0 ? 'Manquant' : 'Surplus';

  const closeCaisse = (e: React.FormEvent) => {
    e.preventDefault();
    setState((prev) => ({
      ...prev,
      caisseHistory: [
        {
          id: `ca-${Date.now()}`,
          date: today,
          cashIn,
          virementIn,
          creditIn,
          expensesOut,
          expectedCash,
          actualCash: actualNum,
          difference: diff,
          status,
          closedBy: currentUser?.name || 'Owner',
          note,
        },
        ...prev.caisseHistory,
      ],
    }));
    showToast(
      t(
        `Caisse clôturée : ${status} (${diff >= 0 ? '+' : ''}${diff} DH)`,
        `تم إغلاق الصندوق: ${translateTerm(status, language)} (${diff >= 0 ? '+' : ''}${diff} درهم)`,
        `Register closed: ${translateTerm(status, language)} (${diff >= 0 ? '+' : ''}${diff} MAD)`
      ),
      status === 'Manquant' ? 'error' : 'success'
    );
    setNote('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Caisse Journalière', 'الصندوق اليومي', 'Daily Cash Register')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Cash, virement, crédit, dépenses et clôture avec écart automatique',
            'نقدًا، تحويل بنكي، آجل، مصاريف وإغلاق الصندوق مع حساب الفارق تلقائيًا',
            'Cash, bank transfer, credit, expenses and closing with automatic variance'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Cash entré', 'النقد الداخل', 'Cash In'),
              totalAmount: cashIn,
              rows: state.sales
                .filter((s) => s.payment === 'Cash' || s.payment === 'Espèces')
                .map((s) => ({
                  id: s.id,
                  title: `${s.invoiceNumber} — ${s.clientName}`,
                  subtitle: `${s.date}`,
                  amount: s.total,
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Cash entré', 'النقد الداخل', 'Cash In')}</div>
          <div className="text-xl font-bold tabular-nums text-[#000000] mt-1 break-words">{formatMAD(cashIn)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Virement', 'تحويل بنكي', 'Bank Transfer'),
              totalAmount: virementIn,
              rows: state.sales
                .filter((s) => s.payment === 'Virement')
                .map((s) => ({
                  id: s.id,
                  title: `${s.invoiceNumber} — ${s.clientName}`,
                  subtitle: `${s.date}`,
                  amount: s.total,
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Virement', 'تحويل بنكي', 'Bank Transfer')}</div>
          <div className="text-xl font-bold tabular-nums text-[#1A3A7A] mt-1 break-words">{formatMAD(virementIn)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Crédit', 'آجل', 'Credit'),
              totalAmount: creditIn,
              rows: state.sales
                .filter((s) => s.payment === 'Crédit')
                .map((s) => ({
                  id: s.id,
                  title: `${s.invoiceNumber} — ${s.clientName}`,
                  subtitle: `${s.date}`,
                  amount: s.total,
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Crédit', 'آجل', 'Credit')}</div>
          <div className="text-xl font-bold tabular-nums text-[#1A3A7A] mt-1 break-words">{formatMAD(creditIn)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
        <button
          type="button"
          onClick={() =>
            setCaisseBreakdown({
              title: t('Dépenses Cash', 'مصاريف نقدية', 'Cash Expenses'),
              totalAmount: expensesOut,
              totalPrefix: '−',
              rows: state.expenses
                .filter((e) => e.payment === 'Cash')
                .map((e) => ({
                  id: e.id,
                  title: translateTerm(e.category, language),
                  subtitle: translateTerm(e.description, language),
                  meta: e.date,
                  amount: e.amount,
                  amountPrefix: '−',
                  amountClass: 'text-[#FF7A00]',
                })),
            })
          }
          className="text-start mx-card p-4 min-w-0 hover:border-[#FF7A00] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Dépenses Cash', 'مصاريف نقدية', 'Cash Expenses')}</div>
          <div className="text-xl font-bold tabular-nums text-[#FF7A00] mt-1 break-words">−{formatMAD(expensesOut)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{t('Voir détail →', 'التفاصيل ←', 'Details →')}</div>
        </button>
      </div>
      <FinanceBreakdownModal
        open={caisseBreakdown !== null}
        title={caisseBreakdown?.title || ''}
        totalAmount={caisseBreakdown?.totalAmount || 0}
        totalPrefix={caisseBreakdown?.totalPrefix}
        rows={caisseBreakdown?.rows || []}
        onClose={() => setCaisseBreakdown(null)}
      />

      <form onSubmit={closeCaisse} className="mx-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-[16px] font-semibold text-[#0F2A4A] dark:text-white">
          <Calculator className="w-5 h-5 text-[#1A3A7A] shrink-0" /> {t('Fermer la caisse du jour', 'إغلاق صندوق اليوم', 'Close Today’s Register')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="p-3.5 rounded-2xl bg-[#F8FAFD] border border-[#E2EAF4] min-w-0">
            <div className="text-xs text-[#64748B]">{t('Attendu dans la caisse', 'المبلغ المتوقع في الصندوق', 'Expected in Register')}</div>
            <div className="text-[20px] sm:text-[24px] font-bold tabular-nums text-[#000000] break-words">{formatMAD(expectedCash)}</div>
          </div>
          <label className="space-y-1 text-xs min-w-0">
            <span className="font-semibold text-[#000000]">{t('Montant réel compté (DH)', 'المبلغ الفعلي المعدود (درهم)', 'Actual Counted Amount (MAD)')}</span>
            <input type="number" value={actualCash} onChange={(e) => setActualCash(e.target.value)} className="mx-input w-full px-3 py-2.5 text-lg font-bold tabular-nums" />
          </label>
          <div className={`p-3.5 rounded-2xl border min-w-0 ${diff === 0 ? 'bg-[#F2F6FC] border-[#D6E2F0] text-[#000000]' : diff < 0 ? 'bg-[#F2F6FC] border-[#C7D6EA] text-[#1A3A7A]' : 'bg-[#FFF4E8] border-[#D6E2F0] text-[#1A3A7A]'}`}>
            <div className="text-xs font-medium">{translateTerm(status, language)}</div>
            <div className="text-[20px] sm:text-[24px] font-bold tabular-nums break-words">{diff > 0 ? '+' : ''}{formatMAD(diff)}</div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Remarque de clôture...', 'ملاحظة الإغلاق...', 'Closing note...')} className="mx-input flex-1 px-3 py-2 text-xs" />
          <button type="submit" className="mx-btn-primary px-6 py-2.5 text-xs font-semibold w-full sm:w-auto">{t('Clôturer la caisse', 'إغلاق الصندوق', 'Close Register')}</button>
        </div>
      </form>

      <div className="mx-card p-4 sm:p-5 min-w-0">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">{t('Historique des clôtures', 'سجل الإغلاقات', 'Closing History')}</h2>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.caisseHistory.map((c) => (
            <div key={c.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{c.date}</div>
                  <div className="text-[#64748B]">{c.closedBy}</div>
                </div>
                <span className="font-semibold text-[#1A3A7A] dark:text-white shrink-0">{translateTerm(c.status, language)}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10 tabular-nums">
                <div className="min-w-0">
                  <div className="text-[#64748B] text-[11px]">{t('Attendu', 'المتوقع', 'Expected')}</div>
                  <div className="font-medium break-words">{formatMAD(c.expectedCash)}</div>
                </div>
                <div className="min-w-0">
                  <div className="text-[#64748B] text-[11px]">{t('Trouvé', 'الموجود', 'Counted')}</div>
                  <div className="font-bold break-words">{formatMAD(c.actualCash)}</div>
                </div>
                <div className="min-w-0 text-end">
                  <div className="text-[#64748B] text-[11px]">{t('Écart', 'الفارق', 'Variance')}</div>
                  <div className={`font-bold break-words ${c.difference < 0 ? 'text-[#FF7A00]' : 'text-[#000000] dark:text-white'}`}>{c.difference > 0 ? '+' : ''}{formatMAD(c.difference)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2 px-2 text-end">{t('Attendu', 'المتوقع', 'Expected')}</th>
                <th className="py-2 px-2 text-end">{t('Trouvé', 'الموجود', 'Counted')}</th>
                <th className="py-2 px-2 text-end">{t('Écart', 'الفارق', 'Variance')}</th>
                <th className="py-2 px-2 text-start">{t('État', 'الحالة', 'Status')}</th>
                <th className="py-2 ps-2 text-start">{t('Par', 'بواسطة', 'By')}</th>
              </tr>
            </thead>
            <tbody>
              {state.caisseHistory.map((c) => (
                <tr key={c.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 tabular-nums">{c.date}</td>
                  <td className="py-2.5 px-2 text-end tabular-nums">{formatMAD(c.expectedCash)}</td>
                  <td className="py-2.5 px-2 text-end tabular-nums font-bold">{formatMAD(c.actualCash)}</td>
                  <td className={`py-2.5 px-2 text-end tabular-nums font-bold ${c.difference < 0 ? 'text-[#FF7A00]' : 'text-[#000000]'}`}>{c.difference > 0 ? '+' : ''}{formatMAD(c.difference)}</td>
                  <td className="py-2.5 px-2 font-semibold">{translateTerm(c.status, language)}</td>
                  <td className="py-2.5 ps-2 text-[#64748B]">{c.closedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 12. RETURNS (Bon de Retour) ---------------- */
export const ReturnsPage: React.FC = () => {
  const { state, setState, currentUser, showToast, t, language } = useApp();
  const [clientId, setClientId] = useState(state.clients[0]?.id || '');
  const [productId, setProductId] = useState(state.products[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [condition, setCondition] = useState<'Bon état' | 'Endommagé'>('Bon état');
  const [refundMethod, setRefundMethod] = useState<'Cash' | 'Déduit dette' | 'Échange'>('Déduit dette');
  const [reason, setReason] = useState(translateTerm('Erreur taille', language));

  const submitReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const c = state.clients.find((x) => x.id === clientId);
    const p = state.products.find((x) => x.id === productId);
    if (!c || !p) return;
    const total = p.salePrice * qty;
    setState((prev) => ({
      ...prev,
      returns: [
        {
          id: `ret-${Date.now()}`,
          number: `BR-2026-${String(20 + prev.returns.length).padStart(3, '0')}`,
          date: todayDate(),
          clientId: c.id,
          clientName: c.name,
          productId: p.id,
          productName: `${p.name} (${p.size})`,
          qty,
          unitPrice: p.salePrice,
          totalAmount: total,
          condition,
          reason,
          refundMethod,
          processedBy: currentUser?.name || 'Owner',
        },
        ...prev.returns,
      ],
      products: prev.products.map((prod) =>
        prod.id === p.id
          ? {
              ...prod,
              stockShop: condition === 'Bon état' ? prod.stockShop + qty : prod.stockShop,
              stockDamaged: condition === 'Endommagé' ? prod.stockDamaged + qty : prod.stockDamaged,
            }
          : prod
      ),
      clients: prev.clients.map((cl) =>
        cl.id === c.id && refundMethod === 'Déduit dette' ? { ...cl, debt: Math.max(0, cl.debt - total) } : cl
      ),
    }));
    showToast(
      condition === 'Bon état'
        ? t('Bon de retour créé (retourné en stock)', 'تم إنشاء إذن الإرجاع (أُعيد إلى المخزون)', 'Return note created (returned to stock)')
        : t('Bon de retour créé (placé en stock endommagé)', 'تم إنشاء إذن الإرجاع (وُضع في المخزون التالف)', 'Return note created (moved to damaged stock)'),
      'success'
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Retours (Bon de Retour)', 'المرتجعات (إذن إرجاع)', 'Returns (Return Note)')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Bon état → stock normal · Endommagé → stock abîmé · Cash / Déduit dette / Échange',
            'حالة جيدة ← المخزون العادي · تالف ← المخزون التالف · نقدًا / خصم من الدين / استبدال',
            'Good condition → normal stock · Damaged → damaged stock · Cash / Deducted from Debt / Exchange'
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={submitReturn} className="mx-card p-5 space-y-3 text-xs h-fit">
          <label className="block space-y-1"><span className="font-semibold text-[#000000]">{t('Client', 'العميل', 'Client')}</span>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="mx-input w-full px-3 py-2">
              {state.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1"><span className="font-semibold text-[#000000]">{t('Produit', 'المنتج', 'Product')}</span>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="mx-input w-full px-3 py-2">
              {state.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.size})</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('Quantité', 'الكمية', 'Quantity')}</span>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mx-input w-full px-3 py-2 tabular-nums" />
            </label>
            <label className="space-y-1"><span className="font-semibold text-[#000000]">{t('État', 'الحالة', 'Condition')}</span>
              <select value={condition} onChange={(e) => setCondition(e.target.value as 'Bon état' | 'Endommagé')} className="mx-input w-full px-3 py-2">
                <option value="Bon état">{translateTerm('Bon état', language)}</option>
                <option value="Endommagé">{translateTerm('Endommagé', language)}</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1"><span className="font-semibold text-[#000000]">{t('Remboursement', 'طريقة التعويض', 'Refund Method')}</span>
            <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as 'Cash' | 'Déduit dette' | 'Échange')} className="mx-input w-full px-3 py-2">
              <option value="Déduit dette">{translateTerm('Déduit dette', language)}</option>
              <option value="Cash">{translateTerm('Cash', language)}</option>
              <option value="Échange">{translateTerm('Échange', language)}</option>
            </select>
          </label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Motif du retour', 'سبب الإرجاع', 'Return reason')} className="mx-input w-full px-3 py-2" />
          <button type="submit" className="mx-btn-primary w-full py-2.5 font-semibold inline-flex items-center justify-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> {t('Créer Bon de Retour', 'إنشاء إذن إرجاع', 'Create Return Note')}
          </button>
        </form>

        <div className="mx-card p-4 sm:p-5 lg:col-span-2 min-w-0">
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {state.returns.map((r) => (
              <div key={r.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{r.number}</span>
                  <span className="font-bold tabular-nums shrink-0">{formatMAD(r.totalAmount)}</span>
                </div>
                <div className="font-medium text-[#0F2A4A] dark:text-white break-words">{r.clientName}</div>
                <div className="text-[#64748B] break-words">{r.qty}× {r.productName}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2EAF4] dark:border-white/10">
                  <span className={`font-semibold ${r.condition === 'Endommagé' ? 'text-[#FF7A00]' : 'text-[#1A3A7A]'}`}>{translateTerm(r.condition, language)}</span>
                  <span className="text-[#64748B]">{translateTerm(r.refundMethod, language)}</span>
                </div>
              </div>
            ))}
          </div>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2EAF4] text-[#777777]">
                  <th className="py-2 pe-2 text-start">{t('N°', 'الرقم', 'No.')}</th>
                  <th className="py-2 px-2 text-start">{t('Client', 'العميل', 'Client')}</th>
                  <th className="py-2 px-2 text-start">{t('Produit', 'المنتج', 'Product')}</th>
                  <th className="py-2 px-2 text-start">{t('État', 'الحالة', 'Condition')}</th>
                  <th className="py-2 px-2 text-start">{t('Règlement', 'التسوية', 'Settlement')}</th>
                  <th className="py-2 ps-2 text-end">{t('Montant', 'المبلغ', 'Amount')}</th>
                </tr>
              </thead>
              <tbody>
                {state.returns.map((r) => (
                  <tr key={r.id} className="border-b border-[#F2F6FC] last:border-0">
                    <td className="py-2.5 pe-2 font-semibold text-[#000000] tabular-nums">{r.number}</td>
                    <td className="py-2.5 px-2">{r.clientName}</td>
                    <td className="py-2.5 px-2">{r.qty}× {r.productName}</td>
                    <td className={`py-2.5 px-2 font-semibold ${r.condition === 'Endommagé' ? 'text-[#FF7A00]' : 'text-[#1A3A7A]'}`}>{translateTerm(r.condition, language)}</td>
                    <td className="py-2.5 px-2">{translateTerm(r.refundMethod, language)}</td>
                    <td className="py-2.5 ps-2 text-end tabular-nums font-bold">{formatMAD(r.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 13. EXPENSES ---------------- */
export const ExpensesPage: React.FC = () => {
  const { state, setState, currentUser, showToast, t, language } = useApp();
  const [cat, setCat] = useState<ExpenseCategory>('Carburant');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(200);
  const [payment, setPayment] = useState<'Cash' | 'Virement'>('Cash');
  const [expenseModal, setExpenseModal] = useState<'sales' | 'expenses' | 'net' | null>(null);

  const totalSales = state.sales.reduce((a, b) => a + b.total, 0);
  const totalExpenses = state.expenses.reduce((a, b) => a + b.amount, 0);
  const net = totalSales - totalExpenses;

  const expenseByCategory = Array.from(
    state.expenses.reduce((acc, ex) => {
      acc.set(ex.category, (acc.get(ex.category) || 0) + ex.amount);
      return acc;
    }, new Map<ExpenseCategory, number>())
  ).sort((a, b) => b[1] - a[1]);

  const addExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!desc.trim() || amount <= 0) return;
    setState((prev) => ({
      ...prev,
      expenses: [{ id: `ex-${Date.now()}`, date: todayDate(), category: cat, description: desc.trim(), amount, payment, by: currentUser?.name || 'Owner' }, ...prev.expenses],
    }));
    setDesc('');
    showToast(t('Dépense enregistrée', 'تم تسجيل المصروف', 'Expense saved'), 'success');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Dépenses', 'المصاريف', 'Expenses')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Marchandise, loyer, livraison, publicité, voiture (carburant, vidange, réparation)',
            'بضاعة، إيجار، توصيل، إعلانات، سيارة (وقود، تغيير الزيت، إصلاح)',
            'Merchandise, rent, delivery, advertising, vehicle (fuel, oil change, repair)'
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button type="button" onClick={() => setExpenseModal('sales')} className="text-start mx-card p-4 hover:border-[#FF7A00] transition cursor-pointer">
          <div className="text-xs text-[#64748B]">{t('Ventes totales', 'إجمالي المبيعات', 'Total Sales')}</div>
          <div className="text-xl font-bold tabular-nums text-[#000000]">{formatMAD(totalSales)}</div>
          <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{state.sales.length} {t('facture(s) · Détail →', 'فاتورة · التفاصيل ←', 'invoice(s) · Details →')}</div>
        </button>
        <button type="button" onClick={() => setExpenseModal('expenses')} className="text-start mx-card p-4 hover:border-[#FF7A00] transition cursor-pointer">
          <div className="text-xs text-[#64748B]">{t('Total dépenses', 'إجمالي المصاريف', 'Total Expenses')}</div>
          <div className="text-xl font-bold tabular-nums text-[#FF7A00]">−{formatMAD(totalExpenses)}</div>
          <div className="text-[11px] font-semibold text-[#FF7A00]/80 mt-0.5">{expenseByCategory.length} {t('catégorie(s) · Détail →', 'فئات · التفاصيل ←', 'category(ies) · Details →')}</div>
        </button>
        <button type="button" onClick={() => setExpenseModal('net')} className="text-start mx-card p-4 bg-[#FF7A00] text-white border-[#FF7A00] hover:brightness-95 transition cursor-pointer">
          <div className="text-xs text-[#F2F6FC]">{t('Net (Ventes − Dépenses)', 'الصافي (المبيعات − المصاريف)', 'Net (Sales − Expenses)')}</div>
          <div className="text-xl font-bold tabular-nums">{formatMAD(net)}</div>
          <div className="text-[11px] font-semibold text-white/90 mt-0.5">{t('Voir le calcul →', 'عرض الحساب ←', 'View calculation →')}</div>
        </button>
      </div>
      <FinanceBreakdownModal
        open={expenseModal === 'sales'}
        title={t('Ventes totales', 'إجمالي المبيعات', 'Total Sales')}
        totalAmount={totalSales}
        rows={state.sales.map((s) => ({
          id: s.id,
          title: `${s.invoiceNumber} — ${s.clientName}`,
          subtitle: `${s.date} · ${translateTerm(s.payment, language)}`,
          amount: s.total,
        }))}
        onClose={() => setExpenseModal(null)}
      />
      <FinanceBreakdownModal
        open={expenseModal === 'expenses'}
        title={t('Total dépenses par catégorie', 'إجمالي المصاريف حسب الفئة', 'Total Expenses by Category')}
        totalAmount={totalExpenses}
        totalPrefix="−"
        rows={expenseByCategory.map(([category, sum]) => ({
          id: category,
          title: translateTerm(category, language),
          subtitle: `${state.expenses.filter((e) => e.category === category).length} ${t('écriture(s)', 'عملية', 'entry(ies)')}`,
          amount: sum,
          amountPrefix: '−',
          amountClass: 'text-[#FF7A00]',
        }))}
        onClose={() => setExpenseModal(null)}
      />
      <FinanceBreakdownModal
        open={expenseModal === 'net'}
        title={t('Net (Ventes − Dépenses)', 'الصافي (المبيعات − المصاريف)', 'Net (Sales − Expenses)')}
        totalAmount={net}
        rows={[
          {
            id: 'sum-sales',
            title: t('Ventes totales', 'إجمالي المبيعات', 'Total Sales'),
            subtitle: `${state.sales.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
            amount: totalSales,
            amountPrefix: '+',
            amountClass: 'text-emerald-700',
          },
          {
            id: 'sum-exp',
            title: t('Total dépenses', 'إجمالي المصاريف', 'Total Expenses'),
            subtitle: `${state.expenses.length} ${t('écriture(s)', 'عملية', 'entry(ies)')}`,
            amount: totalExpenses,
            amountPrefix: '−',
            amountClass: 'text-[#FF7A00]',
          },
        ]}
        onClose={() => setExpenseModal(null)}
      />

      <form onSubmit={addExpense} className="mx-card p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 text-xs">
        <select value={cat} onChange={(e) => setCat(e.target.value as ExpenseCategory)} className="mx-input w-full sm:w-auto px-3 py-2">
          {(['Marchandise', 'Loyer', 'Livraison', 'Publicité', 'Carburant', 'Vidange', 'Réparation'] as ExpenseCategory[]).map((c) => (
            <option key={c} value={c}>{translateTerm(c, language)}</option>
          ))}
        </select>
        <input required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('Description de la dépense...', 'وصف المصروف...', 'Expense description...')} className="mx-input w-full sm:flex-1 sm:min-w-[180px] px-3 py-2" />
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="mx-input flex-1 sm:flex-none sm:w-28 px-3 py-2 tabular-nums" />
          <select value={payment} onChange={(e) => setPayment(e.target.value as 'Cash' | 'Virement')} className="mx-input flex-1 sm:flex-none px-3 py-2">
            <option value="Cash">{translateTerm('Cash', language)}</option>
            <option value="Virement">{translateTerm('Virement', language)}</option>
          </select>
        </div>
        <button type="submit" className="mx-btn-primary w-full sm:w-auto px-5 py-2 font-semibold inline-flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" /> {t('Ajouter', 'إضافة', 'Add')}
        </button>
      </form>

      <div className="mx-card p-4 sm:p-5 min-w-0">
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.expenses.map((ex) => (
            <div key={ex.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{translateTerm(ex.category, language)}</div>
                  <div className="text-[#64748B] tabular-nums">{ex.date} · {translateTerm(ex.payment, language)}</div>
                </div>
                <span className="font-bold text-[#FF7A00] tabular-nums shrink-0">−{formatMAD(ex.amount)}</span>
              </div>
              <div className="text-[#334155] dark:text-slate-200 break-words pt-1 border-t border-[#E2EAF4] dark:border-white/10">
                {translateTerm(ex.description, language)}
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2 px-2 text-start">{t('Catégorie', 'الفئة', 'Category')}</th>
                <th className="py-2 px-2 text-start">{t('Description', 'الوصف', 'Description')}</th>
                <th className="py-2 px-2 text-start">{t('Mode', 'طريقة الدفع', 'Method')}</th>
                <th className="py-2 ps-2 text-end">{t('Montant', 'المبلغ', 'Amount')}</th>
              </tr>
            </thead>
            <tbody>
              {state.expenses.map((ex) => (
                <tr key={ex.id} className="border-b border-[#F2F6FC] last:border-0">
                  <td className="py-2.5 pe-2 tabular-nums text-[#64748B]">{ex.date}</td>
                  <td className="py-2.5 px-2 font-semibold text-[#000000]">{translateTerm(ex.category, language)}</td>
                  <td className="py-2.5 px-2">{translateTerm(ex.description, language)}</td>
                  <td className="py-2.5 px-2">{translateTerm(ex.payment, language)}</td>
                  <td className="py-2.5 ps-2 text-end tabular-nums font-bold text-[#FF7A00]">−{formatMAD(ex.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 14. DEBTS + CREDIT LIMIT PLAFOND ---------------- */
export const DebtsPage: React.FC = () => {
  const { state, setState, isOwner, showToast, setActivePage, setFocusTarget, t } = useApp();
  const [simClientId, setSimClientId] = useState(state.clients[0]?.id || '');
  const [simOrderAmount, setSimOrderAmount] = useState(1000);
  const [payAmount, setPayAmount] = useState(500);
  const [debtModal, setDebtModal] = useState<'receivable' | 'payable' | null>(null);

  const simClient = state.clients.find((c) => c.id === simClientId);
  const projected = (simClient?.debt || 0) + simOrderAmount;
  const blocked = simClient ? projected > simClient.creditLimit : false;
  const nearLimit = simClient ? !blocked && simClient.creditLimit > 0 && projected >= simClient.creditLimit * 0.8 : false;

  const totalWeAreOwed = state.clients.reduce((a, c) => a + c.debt, 0);
  const totalWeOwe = state.suppliers.reduce((a, s) => a + s.amountWeOwe, 0);

  const payClientDebt = (id: string, amt: number) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, debt: Math.max(0, c.debt - amt) } : c)),
    }));
    showToast(
      t(
        `Paiement partiel de ${formatMAD(amt)} enregistré`,
        `تم تسجيل دفعة جزئية بقيمة ${formatMAD(amt)}`,
        `Partial payment of ${formatMAD(amt)} recorded`
      ),
      'success'
    );
  };

  const updateLimit = (id: string, nextLimit: number) => {
    if (!isOwner) return;
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, creditLimit: Math.max(0, nextLimit) } : c)),
    }));
    showToast(
      t(
        `Plafond crédit mis à jour : ${formatMAD(nextLimit)}`,
        `تم تحديث سقف الائتمان: ${formatMAD(nextLimit)}`,
        `Credit limit updated: ${formatMAD(nextLimit)}`
      ),
      'success'
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Dettes & Plafond Crédit', 'الديون وسقف الائتمان', 'Debts & Credit Limit')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          {t(
            'Alerte à 80% · Blocage automatique au-delà du plafond (seul le propriétaire modifie le plafond)',
            'تنبيه عند 80% · حظر تلقائي عند تجاوز السقف (المالك فقط يعدّل السقف)',
            '80% alert · Automatic block above limit (only the owner can modify the limit)'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setDebtModal('receivable')}
          className="text-start mx-card p-5 hover:border-[#1A3A7A] hover:shadow-[0_10px_24px_-10px_rgba(26,58,122,0.22)] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Clients qui nous doivent', 'مستحقاتنا لدى العملاء', 'Receivable from Clients')}</div>
          <div className="text-[24px] font-bold tabular-nums text-[#1A3A7A] mt-1">{formatMAD(totalWeAreOwed)}</div>
          <div className="text-xs font-semibold text-[#1A3A7A]/80 mt-1">
            {state.clients.filter((c) => c.debt > 0).length} {t('client(s) · Voir détail →', 'عميل · التفاصيل ←', 'client(s) · Details →')}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setDebtModal('payable')}
          className="text-start mx-card p-5 hover:border-[#FF7A00] hover:shadow-[0_10px_24px_-10px_rgba(255,122,0,0.22)] transition cursor-pointer"
        >
          <div className="text-xs text-[#64748B]">{t('Fournisseurs que nous devons', 'مستحقات المورّدين علينا', 'Payable to Suppliers')}</div>
          <div className="text-[24px] font-bold tabular-nums text-[#000000] mt-1">{formatMAD(totalWeOwe)}</div>
          <div className="text-xs font-semibold text-[#FF7A00] mt-1">
            {state.suppliers.filter((s) => s.amountWeOwe > 0).length} {t('fournisseur(s) · Voir détail →', 'مورّد · التفاصيل ←', 'supplier(s) · Details →')}
          </div>
        </button>
      </div>
      <FinanceBreakdownModal
        open={debtModal === 'receivable'}
        title={t('Total à recevoir — Clients', 'إجمالي المستحقات لدى العملاء', 'Total Receivable — Clients')}
        subtitle={t('Cliquez sur un client pour ouvrir sa fiche.', 'اضغط على عميل لفتح ملفه.', 'Click a client to open their profile.')}
        totalLabel={t('TOTAL À RECEVOIR', 'إجمالي المستحقات', 'TOTAL RECEIVABLE')}
        totalAmount={totalWeAreOwed}
        rows={state.clients
          .filter((c) => c.debt > 0)
          .sort((a, b) => b.debt - a.debt)
          .map((c) => {
            const pct = c.creditLimit > 0 ? Math.round((c.debt / c.creditLimit) * 100) : 100;
            return {
              id: c.id,
              title: c.name,
              subtitle: `${c.city} · ${t('Plafond', 'السقف', 'Limit')}: ${formatMAD(c.creditLimit)}`,
              meta: `${t('Depuis', 'منذ', 'Since')}: ${c.debtSince || '—'}`,
              badge: `${pct}%`,
              badgeClass:
                pct >= 100
                  ? 'bg-red-100 text-red-700'
                  : pct >= 80
                    ? 'bg-orange-100 text-[#C2410C]'
                    : 'bg-emerald-50 text-emerald-700',
              amount: c.debt,
              amountClass: 'text-[#1A3A7A]',
              onClick: () => {
                setFocusTarget({ page: 'clients', id: c.id });
                setActivePage('clients');
              },
            };
          })}
        emptyMessage={t('Aucun client ne doit d’argent.', 'لا توجد ديون على العملاء.', 'No clients currently owe money.')}
        footerActionLabel={t('Ouvrir Clients', 'فتح العملاء', 'Open Clients')}
        onFooterAction={() => setActivePage('clients')}
        onClose={() => setDebtModal(null)}
      />
      <FinanceBreakdownModal
        open={debtModal === 'payable'}
        title={t('Total à payer — Fournisseurs', 'إجمالي المستحقات للمورّدين', 'Total Payable — Suppliers')}
        subtitle={t('Cliquez sur un fournisseur pour ouvrir sa fiche.', 'اضغط على مورّد لفتح ملفه.', 'Click a supplier to open their profile.')}
        totalLabel={t('TOTAL À PAYER', 'إجمالي المستحق دفعه', 'TOTAL PAYABLE')}
        totalAmount={totalWeOwe}
        rows={state.suppliers
          .filter((s) => s.amountWeOwe > 0)
          .sort((a, b) => b.amountWeOwe - a.amountWeOwe)
          .map((s) => ({
            id: s.id,
            title: s.name,
            subtitle: `${s.city} · ${s.phone}`,
            meta: `${t('Dernière commande', 'آخر طلب', 'Last order')}: ${s.lastOrderDate || '—'}`,
            amount: s.amountWeOwe,
            amountClass: 'text-[#FF7A00]',
            onClick: () => {
              setFocusTarget({ page: 'suppliers', id: s.id });
              setActivePage('suppliers');
            },
          }))}
        emptyMessage={t('Aucune dette fournisseur en cours.', 'لا توجد ديون للمورّدين.', 'No outstanding supplier balances.')}
        footerActionLabel={t('Ouvrir Fournisseurs', 'فتح المورّدين', 'Open Suppliers')}
        onFooterAction={() => setActivePage('suppliers')}
        onClose={() => setDebtModal(null)}
      />

      {/* Interactive Plafond Guard Simulator */}
      <div className="mx-card p-5 space-y-3">
        <div className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white">
          {t('Testeur de blocage plafond', 'مختبر حظر سقف الائتمان', 'Credit Limit Block Simulator')}
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 text-xs sm:items-center">
          <select value={simClientId} onChange={(e) => setSimClientId(e.target.value)} className="mx-input w-full sm:w-auto sm:max-w-full px-3 py-2">
            {state.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({t('dette', 'الدين', 'debt')} {c.debt} / {t('plafond', 'السقف', 'limit')} {c.creditLimit})
              </option>
            ))}
          </select>
          <input type="number" value={simOrderAmount} onChange={(e) => setSimOrderAmount(Number(e.target.value))} className="mx-input w-full sm:w-32 px-3 py-2 tabular-nums" />
          <span className="text-[#777777] tabular-nums break-words">{t('Total projeté', 'المجموع المتوقع', 'Projected Total')} : <strong>{formatMAD(projected)}</strong></span>
        </div>
        {blocked ? (
          <div className="p-3.5 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold break-words">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {t(
                `BLOQUÉ : Client dépasse le plafond (${formatMAD(projected)} > ${formatMAD(simClient?.creditLimit || 0)}). Il doit payer l’ancien d’abord.`,
                `محظور: العميل تجاوز السقف (${formatMAD(projected)} > ${formatMAD(simClient?.creditLimit || 0)}). يجب تسديد الرصيد السابق أولًا.`,
                `BLOCKED: Client exceeds credit limit (${formatMAD(projected)} > ${formatMAD(simClient?.creditLimit || 0)}). Must settle previous balance first.`
              )}
            </span>
            {isOwner && simClient && (
              <button onClick={() => updateLimit(simClient.id, projected + 1000)} className="px-3 py-1.5 rounded-full bg-[#FF7A00] text-white font-semibold shrink-0">
                {t('Augmenter plafond', 'رفع السقف', 'Increase Limit')}
              </button>
            )}
          </div>
        ) : nearLimit ? (
          <div className="p-3.5 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] font-semibold break-words">
            {t(
              `Alerte 80% : Client presque au plafond (${formatMAD((simClient?.creditLimit || 0) - projected)} restants).`,
              `تنبيه 80%: العميل قريب من السقف (المتبقي ${formatMAD((simClient?.creditLimit || 0) - projected)}).`,
              `80% Alert: Client near credit limit (${formatMAD((simClient?.creditLimit || 0) - projected)} remaining).`
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#000000] font-semibold inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {t('Autorisé dans le plafond crédit.', 'مسموح ضمن سقف الائتمان.', 'Allowed within credit limit.')}
          </div>
        )}
      </div>

      {/* Clients Debt — Cards on mobile, Table on desktop */}
      <div className="mx-card p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{t('Détail par client', 'التفاصيل حسب العميل', 'Breakdown by Client')}</h2>
          <div className="flex items-center gap-2 text-xs">
            <span>{t('Montant encaissé', 'المبلغ المحصّل', 'Payment Amount')} :</span>
            <input type="number" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="mx-input w-24 px-2.5 py-1 tabular-nums" />
          </div>
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {state.clients.map((c) => {
            const pct = c.creditLimit > 0 ? Math.min(100, Math.round((c.debt / c.creditLimit) * 100)) : c.debt > 0 ? 100 : 0;
            return (
              <div key={c.id} className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F2A4A] dark:text-white break-words">{c.name}</div>
                    <div className="text-[#64748B] tabular-nums">{t('Depuis', 'منذ', 'Since')}: {c.debtSince || '—'}</div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="font-bold text-[#1A3A7A] dark:text-white tabular-nums">{formatMAD(c.debt)}</div>
                    <div className="text-[10px] text-[#64748B] tabular-nums">{pct}%</div>
                  </div>
                </div>
                <div className="h-2 bg-[#E8EEF8] rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-[#FF7A00]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2EAF4] dark:border-white/10">
                  <div className="flex items-center gap-1.5 text-[#64748B]">
                    <span>{t('Plafond', 'السقف', 'Limit')}:</span>
                    {isOwner ? (
                      <input
                        type="number"
                        value={c.creditLimit}
                        onChange={(e) => updateLimit(c.id, Number(e.target.value))}
                        className="mx-input w-24 px-2 py-1 text-end tabular-nums"
                      />
                    ) : (
                      <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">{formatMAD(c.creditLimit)}</span>
                    )}
                  </div>
                  <button disabled={c.debt === 0} onClick={() => payClientDebt(c.id, payAmount)} className="mx-btn-outline px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40 shrink-0">
                    {t('Encaisser', 'تحصيل', 'Collect')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                <th className="py-2 pe-2 text-start">{t('Client', 'العميل', 'Client')}</th>
                <th className="py-2 px-2 text-start">{t('Depuis', 'منذ', 'Since')}</th>
                <th className="py-2 px-2 text-end">{t('Dette', 'الدين', 'Debt')}</th>
                <th className="py-2 px-2 text-end">{t('Plafond', 'السقف', 'Limit')}</th>
                <th className="py-2 px-2 text-start">{t('Utilisation', 'الاستخدام', 'Usage')}</th>
                <th className="py-2 ps-2 text-end">{t('Actions', 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {state.clients.map((c) => {
                const pct = c.creditLimit > 0 ? Math.min(100, Math.round((c.debt / c.creditLimit) * 100)) : c.debt > 0 ? 100 : 0;
                return (
                  <tr key={c.id} className="border-b border-[#F2F6FC] last:border-0">
                    <td className="py-3 pe-2 font-semibold text-[#000000] dark:text-white">{c.name}</td>
                    <td className="py-3 px-2 tabular-nums text-[#64748B]">{c.debtSince || '—'}</td>
                    <td className="py-3 px-2 text-end tabular-nums font-bold text-[#1A3A7A]">{formatMAD(c.debt)}</td>
                    <td className="py-3 px-2 text-end tabular-nums">
                      {isOwner ? (
                        <input
                          type="number"
                          value={c.creditLimit}
                          onChange={(e) => updateLimit(c.id, Number(e.target.value))}
                          className="mx-input w-24 px-2 py-1 text-end tabular-nums"
                        />
                      ) : (
                        formatMAD(c.creditLimit)
                      )}
                    </td>
                    <td className="py-3 px-2 w-32">
                      <div className="h-2 bg-[#E8EEF8] rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-[#FF7A00]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] tabular-nums text-[#64748B] mt-0.5">{pct}%</div>
                    </td>
                    <td className="py-3 ps-2 text-end">
                      <button disabled={c.debt === 0} onClick={() => payClientDebt(c.id, payAmount)} className="mx-btn-outline px-3 py-1 text-[11px] font-semibold disabled:opacity-40">
                        {t('Encaisser', 'تحصيل', 'Collect')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
