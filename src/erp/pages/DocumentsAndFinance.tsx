import React, { useEffect, useRef, useState } from 'react';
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
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { BusinessDocument, DeliveryStatus, DocType, ExpenseCategory, PaymentMethod, Product, ReturnItemLine, ReturnRecord } from '../types';
import { formatMAD, todayDate } from '../components/Brand';
import { SignaturePad } from '../components/SignaturePad';
import { isRtlLanguage, translateTerm } from '../i18n';
import { BreakdownRow, FinanceBreakdownModal } from '../components/FinanceBreakdownModal';
import { ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { QUICK_ADD_QUERY } from '../components/GlobalQuickAddButton';
import { NewDocumentForm } from '../components/NewDocumentForm';
import { ReturnNoteForm } from '../components/ReturnNoteForm';
import {
  ReturnDocumentSheet,
  getReturnItemsForPrint,
  paginateReturnItems,
} from '../components/ReturnDocumentSheet';
import { DailyCaisseView } from '../components/DailyCaisseView';
import { ExpensesView } from '../components/ExpensesView';
import { DebtsView } from '../components/DebtsView';
import { getCompanyInfo } from '../utils/companyInfo';
import { OfficialDocumentSheet, paginateDocumentItems } from '../components/OfficialDocumentSheet';
import { PrintLayout } from '../components/PrintLayout';
import { MISSING_PRICE_MESSAGE, computeDocumentFinancials, parseNumericValue } from '../utils/documentTotals';
import { normSize } from '../utils/variantStock';
import { GlobalSelectionBar, SelectCheckbox, getSelectionGestureProps } from '../components/GlobalSelectionBar';
import { exportRowsToCsv, moveItemsToGlobalTrash } from '../utils/globalTrash';
import {
  extractDocSequence,
  extractDocYear,
  formatAnyDocNumberDisplay,
  formatDocNumberDisplay,
  formatSeqNumber,
  getDocYearFromDate,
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
  const { state, setState, currentUser, canDo, logTaskActivity, triggerBackup, setPrintDoc, showToast, focusTarget, clearFocusTarget, t, language } = useApp();
  const canDeleteDoc = canDo('delete_records');
  const [filter, setFilter] = useState<'ALL' | DocType>('ALL');
  const [signingDocId, setSigningDocId] = useState<string | null>(null);
  const [printAllOpen, setPrintAllOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newDocType, setNewDocType] = useState<DocType>('Devis');
  const [detailDoc, setDetailDoc] = useState<BusinessDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<BusinessDocument | null>(null);
  const [editDocError, setEditDocError] = useState<string | null>(null);
  const [editPaymentRefError, setEditPaymentRefError] = useState<string | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<BusinessDocument | null>(null);
  const [confirmEditDoc, setConfirmEditDoc] = useState<BusinessDocument | null>(null);
  const [confirmConvertDoc, setConfirmConvertDoc] = useState<BusinessDocument | null>(null);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedDocIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.documents.map((d) => d.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.documents]);

  const toggleDocSelection = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedDocObjs = state.documents.filter((d) => selectedDocIds.includes(d.id));

  const handleBulkDeleteDocs = () => {
    if (!canDeleteDoc || selectedDocObjs.length === 0) return;
    const ids = new Set(selectedDocIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedDocObjs.map((d) => ({
        id: d.id,
        nom: `${d.type} ${formatDocNumberDisplay(d.type, d.number, d.date)} — ${d.partyName}`,
        type: 'Document',
        page: 'Documents',
        data: d,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => !ids.has(d.id)),
    }));
    logTaskActivity(
      'Suppression Documents (Corbeille)',
      `${currentUser?.name || 'Utilisateur'} a déplacé ${selectedDocObjs.length} document(s) vers la Corbeille`
    );
    setSelectedDocIds([]);
    showToast(
      t(
        `✅ ${selectedDocObjs.length} document(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedDocObjs.length} وثيقة و مشاو لـ Corbeille`,
        `✅ ${selectedDocObjs.length} document(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportDocs = () => {
    if (selectedDocObjs.length === 0) return;
    exportRowsToCsv(
      'documents-belhaj-sud',
      ['ID', 'Type', 'Numéro', 'Date', 'Client', 'Paiement', 'Total (DH)'],
      selectedDocObjs.map((d) => [
        d.id,
        d.type,
        formatDocNumberDisplay(d.type, d.number, d.date),
        d.date,
        d.partyName,
        d.payment || '',
        computeDocumentFinancials(d, state.products).total,
      ])
    );
    showToast(
      t(
        `📤 ${selectedDocObjs.length} document(s) exporté(s) en CSV`,
        `📤 تم تصدير ${selectedDocObjs.length} وثيقة فـ Excel/CSV`,
        `📤 ${selectedDocObjs.length} document(s) exported to CSV`
      ),
      'success'
    );
  };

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
  const quickFilters: { id: 'ALL' | DocType; label: string }[] = [
    { id: 'ALL', label: 'Tous' },
    { id: 'Devis', label: 'Devis' },
    { id: 'Facture', label: 'Facture' },
    { id: 'Bon Livraison', label: 'BL' },
    { id: 'Avoir', label: 'Avoir' },
  ];

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'documents' || focusTarget.query !== QUICK_ADD_QUERY) return;
    clearFocusTarget();
    setCreating(true);
  }, [focusTarget, clearFocusTarget]);

  const handleCreatedDocument = (created: BusinessDocument, numYear: number) => {
    const nextDocs = [created, ...state.documents];
    recordDocNumber(created.type, created.number, nextDocs, state.sales, numYear);
    setNewDocType(created.type);
    setState((prev) => ({ ...prev, documents: [created, ...prev.documents] }));
    setCreating(false);
    showToast(
      t(
        `${created.number} (${created.type}) créé · ${formatMAD(created.total)}`,
        `تم إنشاء ${created.number} (${translateTerm(created.type, language)})`,
        `${created.number} (${translateTerm(created.type, language)}) created`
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
    const convertDate = todayDate();
    const convertYear = getDocYearFromDate(convertDate);
    const generatedNumber = getNextDocNumber(next, state.documents, state.sales, convertYear);
    const sourceDisplay = formatDocNumberDisplay(doc.type, doc.number, doc.date);
    const created: BusinessDocument = {
      ...doc,
      id: `doc-${Date.now()}`,
      number: generatedNumber,
      type: next,
      sourceDocNumber: sourceDisplay,
      date: convertDate,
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
        `${sourceDisplay} → ${created.number} (${next}) généré sans ressaisie`,
        `تم تحويل ${sourceDisplay} ← ${created.number} (${translateTerm(next, language)}) تلقائيًا`,
        `${sourceDisplay} → ${created.number} (${translateTerm(next, language)}) generated automatically`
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
      number: formatDocNumberDisplay(doc.type, doc.number, doc.date),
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
    const displayNum = formatDocNumberDisplay(doc.type, doc.number, doc.date);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== doc.id),
    }));
    logTaskActivity('Suppression Document', `${currentUser?.name || 'Utilisateur'} a supprimé ${displayNum} (${doc.partyName})`);
    if (detailDoc?.id === doc.id) setDetailDoc(null);
    showToast(`Document ${displayNum} supprimé`, 'info');
  };

  const executeEditDoc = (updated: BusinessDocument) => {
    const fin = computeDocumentFinancials(updated, state.products);
    const editYear = getDocYearFromDate(updated.date);
    const normalizedNum =
      normalizeDocNumberInput(updated.type, updated.number, editYear) || updated.number;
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
    const oldDoc = state.documents.find((d) => d.id === normalized.id);
    const oldDisplay = oldDoc ? formatDocNumberDisplay(oldDoc.type, oldDoc.number, oldDoc.date) : '';
    const nextDocs = state.documents.map((d) => (d.id === normalized.id ? normalized : d));
    recordDocNumber(normalized.type, normalized.number, nextDocs, state.sales, normalized.date);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) => (d.id === normalized.id ? normalized : d)),
      sales:
        normalized.type === 'Facture'
          ? prev.sales.map((s) =>
              oldDoc &&
              (s.invoiceNumber === oldDoc.number ||
                formatDocNumberDisplay('Facture', s.invoiceNumber, s.date) === oldDisplay)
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
    const extDocDate = extDate || todayDate();
    const extYear = getDocYearFromDate(extDocDate);
    const num = normalizeDocNumberInput(extType, extNumber.trim(), extYear);
    const clientName = extClient.trim();
    const totalVal = Math.max(0, Math.round((parseNumericValue(extTotal) || 0) * 100) / 100);
    if (!num) {
      setExtError('Veuillez saisir le numéro manuel du document (ex: FAC 0000200 / 2026).');
      return;
    }
    if (isDuplicateDocNumber(extType, num, state.documents, state.sales, undefined, undefined, extYear)) {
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
    recordDocNumber(extType, num, nextDocs, state.sales, extDocDate);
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
            disabled={docs.length === 0}
            onClick={() => setPrintAllOpen(true)}
            className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4 text-[#0F2A4A]" /> {t('Imprimer tout', 'طباعة الكل', 'Print all')}
          </button>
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
            onClick={() => setCreating((prev) => !prev)}
            className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {t('Nouveau document', 'وثيقة جديدة', 'New Document')}
          </button>
        </div>
      </div>

      {creating && (
        <NewDocumentForm
          initialType={newDocType}
          documents={state.documents}
          sales={state.sales}
          clients={state.clients}
          products={state.products}
          offers={state.offers}
          defaultTvaRate={state.settings.tvaRate}
          createdByName={currentUser?.name || 'Owner'}
          onCancel={() => setCreating(false)}
          onPreview={(draftDoc) => setPrintDoc(draftDoc)}
          onCreate={handleCreatedDocument}
          onQuickCreateClient={(client) => {
            setState((prev) => ({ ...prev, clients: [client, ...prev.clients] }));
            showToast(`Client ${client.name} ajouté`, 'success');
          }}
          onNotify={showToast}
        />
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
                {selectedDocIds.length > 0 && (
                  <th className="px-3 py-3 w-10 text-center">
                    <SelectCheckbox
                      checked={docs.length > 0 && docs.every((d) => selectedDocIds.includes(d.id))}
                      onToggle={() => {
                        const allSel = docs.length > 0 && docs.every((d) => selectedDocIds.includes(d.id));
                        setSelectedDocIds(allSel ? [] : docs.map((d) => d.id));
                      }}
                      label={t('Tout sélectionner', 'تحديد الكل', 'Select all')}
                    />
                  </th>
                )}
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
                  <td colSpan={7} className="px-4 py-6 text-center text-[#64748B]">
                    Aucun document trouvé.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const rowFin = computeDocumentFinancials(doc, state.products);
                  const isDocChecked = selectedDocIds.includes(doc.id);
                  return (
                    <tr
                      key={`tbl-${doc.id}`}
                      {...getSelectionGestureProps({
                        onToggle: () => toggleDocSelection(doc.id),
                        hasSelection: selectedDocIds.length > 0,
                      })}
                      onClick={() => setDetailDoc(doc)}
                      className={`hover:bg-[#F2F6FC]/70 cursor-pointer transition-colors ${isDocChecked ? 'bg-[#FFF4E8]/70' : ''}`}
                    >
                      {selectedDocIds.length > 0 && (
                        <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                          <SelectCheckbox
                            checked={isDocChecked}
                            onToggle={() => toggleDocSelection(doc.id)}
                            label={`Sélectionner ${doc.number}`}
                          />
                        </td>
                      )}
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
                          <span>{formatDocNumberDisplay(doc.type, doc.number, doc.date)}</span>
                          {doc.externalAttachmentDataUrl && (
                            <Paperclip className="w-3.5 h-3.5 text-[#1A3A7A]" />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[#5A6B7A] tabular-nums whitespace-nowrap">{doc.date}</td>
                      <td className="px-4 py-2.5 text-[#0F2A4A]">{doc.partyName}</td>
                      <td className="px-4 py-2.5 text-[#0F2A4A] tabular-nums whitespace-nowrap">
                        {doc.type === 'Facture' && doc.payment
                          ? formatPaymentWithRef(doc.payment, doc.paymentReference, 'list')
                          : '-'}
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
                      {translateTerm(doc.type, language)} · {doc.date}{doc.sourceDocNumber ? ` · ${t('Depuis', 'من', 'From')} ${formatAnyDocNumberDisplay(doc.sourceDocNumber, doc.date)}` : ''}
                    </span>
                    {doc.isExternal && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        Externe
                      </span>
                    )}
                  </div>
                  <div className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white tabular-nums">
                    {formatDocNumberDisplay(doc.type, doc.number, doc.date)} — {doc.partyName}
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {doc.address}{doc.city ? `, ${doc.city}` : ''}
                    {doc.type === 'Facture' && doc.payment
                      ? ` · ${t('Paiement', 'الدفع', 'Payment')} : ${formatPaymentWithRef(doc.payment, doc.paymentReference, 'list')}`
                      : ''}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-xl font-bold tabular-nums text-[#000000] dark:text-white">{formatMAD(fin.total)}</div>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    {doc.type === 'Facture' && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          payStatus.isPaid
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {payStatus.label}
                      </span>
                    )}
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
            ariaLabel={`Détails document ${formatDocNumberDisplay(detailDoc.type, detailDoc.number, detailDoc.date)}`}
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
                    {detailDoc.type === 'Facture' && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                          payStatus.isPaid
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {payStatus.label}
                      </span>
                    )}
                    {detailDoc.deliveryStatus && (
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-bold">
                        {translateTerm(detailDoc.deliveryStatus, language)}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                    {formatDocNumberDisplay(detailDoc.type, detailDoc.number, detailDoc.date)}
                  </h3>
                  <div className="text-[11px] text-[#64748B]">
                    Date : <strong>{detailDoc.date}</strong>
                    {detailDoc.sourceDocNumber ? ` · Depuis : ${formatAnyDocNumberDisplay(detailDoc.sourceDocNumber, detailDoc.date)}` : ''}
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
                  {detailDoc.type === 'Facture' && (
                    <>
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
                    </>
                  )}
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
                    onClick={() => {
                      const docToPrint = detailDoc;
                      setDetailDoc(null);
                      setPrintDoc(docToPrint);
                      window.setTimeout(() => {
                        window.print();
                      }, 300);
                    }}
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
            ariaLabel={`Modifier ${formatDocNumberDisplay(editingDoc.type, editingDoc.number, editingDoc.date)}`}
            zIndexClass="z-[110]"
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                const editYear = getDocYearFromDate(editingDoc.date);
                const normNum = normalizeDocNumberInput(editingDoc.type, editingDoc.number, editYear);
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
                    editingDoc.id,
                    undefined,
                    editYear
                  )
                ) {
                  setEditingDoc({ ...editingDoc, number: normNum });
                  setEditDocError('Ce numéro existe déjà !');
                  return;
                }
                if (editingDoc.type === 'Facture') {
                  const payErr = validatePaymentRef(editingDoc.payment, editingDoc.paymentReference);
                  if (payErr) {
                    setEditPaymentRefError(payErr);
                    return;
                  }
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
                  Modifier {formatDocNumberDisplay(editingDoc.type, editingDoc.number, editingDoc.date)}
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
                          number: normalizeDocNumberInput(
                            editingDoc.type,
                            editingDoc.number,
                            getDocYearFromDate(editingDoc.date)
                          ),
                        });
                      }
                    }}
                    className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                      editDocError ? 'border-red-500 ring-1 ring-red-400' : ''
                    }`}
                  />
                  <span className="block text-[10px] text-[#64748B] tabular-nums">
                    Dernière : {getLastDocNumber(editingDoc.type, state.documents, state.sales, getDocYearFromDate(editingDoc.date)) || 'Aucune'}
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
                  {editingDoc.type === 'Facture' && (
                    <>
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
                    </>
                  )}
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
        message={`Es-tu sûr de vouloir supprimer le document ${confirmDeleteDoc ? formatDocNumberDisplay(confirmDeleteDoc.type, confirmDeleteDoc.number, confirmDeleteDoc.date) : ''} (${confirmDeleteDoc?.partyName || ''}) ?`}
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
        message={`Es-tu sûr de vouloir modifier le document ${confirmEditDoc ? formatDocNumberDisplay(confirmEditDoc.type, confirmEditDoc.number, confirmEditDoc.date) : ''} (${confirmEditDoc?.partyName || ''}) ?`}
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
        message={`Es-tu sûr de vouloir convertir le document ${confirmConvertDoc ? formatDocNumberDisplay(confirmConvertDoc.type, confirmConvertDoc.number, confirmConvertDoc.date) : ''} (${confirmConvertDoc?.partyName || ''}) en ${confirmConvertDoc ? nextInChain(confirmConvertDoc.type) || '' : ''} ?`}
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
                    onBlur={() => {
                      if (extNumber.trim()) {
                        setExtNumber(
                          normalizeDocNumberInput(extType, extNumber, getDocYearFromDate(extDate || todayDate()))
                        );
                      }
                    }}
                    placeholder={`ex: ${formatSeqNumber(extType, 200, getDocYearFromDate(extDate || todayDate()))} ou 200`}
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

      {/* Unified PrintLayout for printing all filtered Factures/Devis/Documents */}
      <PrintLayout
        isOpen={printAllOpen}
        onClose={() => setPrintAllOpen(false)}
        title={`Documents (${filter === 'ALL' ? 'Tous' : filter})`}
        pageCountLabel={`${docs.length} document${docs.length > 1 ? 's' : ''}`}
        printButtonLabel={t('Imprimer / PDF', 'طباعة / PDF', 'Print / PDF')}
      >
        {docs.flatMap((doc) => {
          const company = getCompanyInfo(state.settings);
          const fin = computeDocumentFinancials(doc, state.products);
          const pages = paginateDocumentItems(fin.items, fin.hasMissingPrices);
          const matchedClient = state.clients.find(
            (c) => c.name.trim().toLowerCase() === doc.partyName.trim().toLowerCase()
          );
          let startIdx = 0;
          return pages.map((pageItems, pIdx) => {
            const itemStartIndex = startIdx;
            startIdx += pageItems.length;
            return (
              <OfficialDocumentSheet
                key={`all-${doc.id}-p${pIdx + 1}`}
                doc={doc}
                company={company}
                products={state.products}
                matchedClient={matchedClient}
                language={language}
                tvaRateOverride={doc.tvaRate}
                pageNumber={pIdx + 1}
                totalPages={pages.length}
                itemsOverride={pageItems}
                itemStartIndex={itemStartIndex}
                t={t}
              />
            );
          });
        })}
      </PrintLayout>

      <GlobalSelectionBar
        items={selectedDocObjs.map((d) => ({
          id: d.id,
          nom: `${d.type} ${formatDocNumberDisplay(d.type, d.number, d.date)} — ${d.partyName}`,
        }))}
        pageLabel="Documents"
        typeLabel="Document"
        canDelete={canDeleteDoc}
        onDeleteConfirm={handleBulkDeleteDocs}
        onExport={handleBulkExportDocs}
        onClear={() => setSelectedDocIds([])}
      />
    </div>
  );
};

/* ---------------- 11. CAISSE ---------------- */
export const CaissePage: React.FC = () => <DailyCaisseView />;

/* ---------------- 12. RETURNS (Bon de Retour) ---------------- */
export const ReturnsPage: React.FC = () => {
  const { state, setState, currentUser, isOwner, showToast, t, language } = useApp();
  const [showForm, setShowForm] = useState(true);
  const [printingReturn, setPrintingReturn] = useState<ReturnRecord | null>(null);
  const [selectedReturnIds, setSelectedReturnIds] = useState<string[]>([]);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedReturnIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.returns.map((r) => r.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.returns]);

  const toggleReturnSelection = (id: string) =>
    setSelectedReturnIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedReturnObjs = state.returns.filter((r) => selectedReturnIds.includes(r.id));

  const handleBulkDeleteReturns = () => {
    if (!isOwner || selectedReturnObjs.length === 0) return;
    const ids = new Set(selectedReturnIds);
    moveItemsToGlobalTrash(
      selectedReturnObjs.map((r) => ({
        id: r.id,
        nom: `${formatDocNumberDisplay('Bon Retour', r.number, r.date)} — ${r.clientName}`,
        type: 'Retour',
        page: 'Bons de Retour',
        data: r,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({ ...prev, returns: prev.returns.filter((r) => !ids.has(r.id)) }));
    setSelectedReturnIds([]);
    showToast(
      t(
        `✅ ${selectedReturnObjs.length} retour(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedReturnObjs.length} مرجوع و مشاو لـ Corbeille`,
        `✅ ${selectedReturnObjs.length} return(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportReturns = () => {
    if (selectedReturnObjs.length === 0) return;
    exportRowsToCsv(
      'retours-belhaj-sud',
      ['ID', 'Numéro', 'Date', 'Type', 'Client / Fournisseur', 'Motif', 'Montant (DH)'],
      selectedReturnObjs.map((r) => [
        r.id,
        formatDocNumberDisplay('Bon Retour', r.number, r.date),
        r.date,
        r.returnType || 'Client',
        r.clientName,
        r.reason || '',
        r.totalAmount,
      ])
    );
    showToast(`📤 ${selectedReturnObjs.length} retour(s) exporté(s)`, 'success');
  };

  useEffect(() => {
    if (!printingReturn) {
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
        setPrintingReturn(null);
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
      timerId = window.setTimeout(triggerPrint, 600);
    } else {
      timerId = window.setTimeout(triggerPrint, 250);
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
  }, [printingReturn]);

  const handleSaveReturn = (record: ReturnRecord, lines: ReturnItemLine[]) => {
    const isSupplier = record.returnType === 'Fournisseur';
    setState((prev) => {
      const updatedProducts = prev.products.map((prod) => {
        const matchedLines = lines.filter((l) => l.productId === prod.id);
        if (matchedLines.length === 0) return prod;
        let nextShop = prod.stockShop || 0;
        let nextDamaged = prod.stockDamaged || 0;
        for (const l of matchedLines) {
          const isGood = l.condition === 'Bon état';
          if (isSupplier) {
            if (isGood) {
              nextShop = Math.max(0, nextShop - l.qty);
            } else {
              nextDamaged = Math.max(0, nextDamaged - l.qty);
            }
          } else if (isGood) {
            nextShop += l.qty;
          } else {
            nextDamaged += l.qty;
          }
        }
        return {
          ...prod,
          stockShop: nextShop,
          stockDamaged: nextDamaged,
        };
      });

      const updatedClients = prev.clients.map((cl) =>
        !isSupplier &&
        record.clientId &&
        cl.id === record.clientId &&
        record.decision === 'Avoir'
          ? { ...cl, debt: Math.max(0, cl.debt - record.totalAmount) }
          : cl
      );

      return {
        ...prev,
        returns: [record, ...prev.returns],
        products: updatedProducts,
        clients: updatedClients,
      };
    });

    showToast(`Bon de retour ${record.number} enregistré`, 'success');
    setShowForm(false);
  };

  const handlePrintAndClose = (record: ReturnRecord) => {
    setShowForm(false);
    setPrintingReturn(record);
  };

  const company = getCompanyInfo(state.settings);

  const getDecisionBadge = (r: ReturnRecord) => {
    const label =
      r.decision ||
      (r.refundMethod === 'Cash'
        ? 'Remboursement'
        : r.refundMethod === 'Échange'
          ? 'Échange'
          : 'Avoir');
    return label;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.35] text-start">
            {t('Retours (Bon de Retour)', 'المرتجعات (إذن إرجاع)', 'Returns (Return Note)')}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B]">
            Retours Clients &amp; Fournisseurs · Impression A4 officielle STE BELHAJ SUD
          </p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mx-btn-primary h-11 px-5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Nouveau Bon de Retour
          </button>
        )}
      </div>

      {showForm && (
        <ReturnNoteForm
          returns={state.returns}
          clients={state.clients}
          suppliers={state.suppliers}
          products={state.products}
          documents={state.documents}
          processedByName={currentUser?.name || 'Owner'}
          onCancel={() => setShowForm(false)}
          onSave={handleSaveReturn}
          onPrintAndClose={handlePrintAndClose}
          onNotify={(msg, type) => showToast(msg, type)}
        />
      )}

      {/* Historique des Bons de Retour */}
      <div className="mx-card p-4 sm:p-6 min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F2A4A] dark:text-white">
            Historique des retours ({state.returns.length})
          </h2>
        </div>

        {state.returns.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] py-10 text-center text-sm text-[#64748B]">
            Aucun bon de retour enregistré pour le moment.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {state.returns.map((r) => (
                <div
                  key={r.id}
                  {...getSelectionGestureProps({
                    onToggle: () => toggleReturnSelection(r.id),
                    hasSelection: selectedReturnIds.length > 0,
                  })}
                  className={`rounded-2xl border p-4 space-y-2 text-xs ${selectedReturnIds.includes(r.id) ? 'border-[#FF7A00] ring-2 ring-[#FF7A00]/30 bg-[#FFF4E8]/40' : 'border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {selectedReturnIds.length > 0 && (
                        <SelectCheckbox
                          checked={selectedReturnIds.includes(r.id)}
                          onToggle={() => toggleReturnSelection(r.id)}
                          label={`Sélectionner ${r.number}`}
                        />
                      )}
                      <div>
                        <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums block">
                          {formatDocNumberDisplay('Bon Retour', r.number, r.date)}
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {r.date} · {r.returnType === 'Fournisseur' ? 'Fournisseur' : 'Client'}
                        </span>
                      </div>
                    </div>
                    <span className="font-extrabold text-[#000000] dark:text-white tabular-nums shrink-0 text-sm">
                      {formatMAD(r.totalAmount)}
                    </span>
                  </div>
                  <div className="font-semibold text-[#0F2A4A] dark:text-white break-words">
                    {r.clientName}
                  </div>
                  <div className="text-[#475569] break-words">
                    {r.items && r.items.length > 0
                      ? r.items.map((it) => `${it.qty}× ${it.productName}`).join(', ')
                      : `${r.qty}× ${r.productName}`}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4]">
                    <span className="text-[#64748B]">{r.reason || '—'}</span>
                    <span className="font-bold text-[#0F2A4A]">{getDecisionBadge(r)}</span>
                  </div>
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handlePrintAndClose(r)}
                      className="mx-btn-outline px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Imprimer
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2EAF4] text-[#64748B] uppercase tracking-wide">
                    {selectedReturnIds.length > 0 && (
                      <th className="py-2.5 pe-2 w-9 text-center">
                        <SelectCheckbox
                          checked={state.returns.length > 0 && state.returns.every((r) => selectedReturnIds.includes(r.id))}
                          onToggle={() => {
                            const allSel = state.returns.length > 0 && state.returns.every((r) => selectedReturnIds.includes(r.id));
                            setSelectedReturnIds(allSel ? [] : state.returns.map((r) => r.id));
                          }}
                          label="Tout sélectionner"
                        />
                      </th>
                    )}
                    <th className="py-2.5 pe-3 text-start">N° Retour</th>
                    <th className="py-2.5 px-2 text-start">Date</th>
                    <th className="py-2.5 px-2 text-start">Type</th>
                    <th className="py-2.5 px-2 text-start">Client / Fournisseur</th>
                    <th className="py-2.5 px-2 text-start">Produits</th>
                    <th className="py-2.5 px-2 text-start">Motif</th>
                    <th className="py-2.5 px-2 text-start">Décision</th>
                    <th className="py-2.5 px-2 text-end">Montant</th>
                    <th className="py-2.5 ps-2 text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.returns.map((r) => (
                    <tr
                      key={r.id}
                      {...getSelectionGestureProps({
                        onToggle: () => toggleReturnSelection(r.id),
                        hasSelection: selectedReturnIds.length > 0,
                      })}
                      className={`border-b border-[#F2F6FC] last:border-0 hover:bg-[#F8FAFD]/70 ${selectedReturnIds.includes(r.id) ? 'bg-[#FFF4E8]/70' : ''}`}
                    >
                      {selectedReturnIds.length > 0 && (
                        <td className="py-3 pe-2 text-center">
                          <SelectCheckbox
                            checked={selectedReturnIds.includes(r.id)}
                            onToggle={() => toggleReturnSelection(r.id)}
                            label={`Sélectionner ${r.number}`}
                          />
                        </td>
                      )}
                      <td className="py-3 pe-3 font-bold text-[#0F2A4A] dark:text-white tabular-nums whitespace-nowrap">
                        {formatDocNumberDisplay('Bon Retour', r.number, r.date)}
                      </td>
                      <td className="py-3 px-2 tabular-nums whitespace-nowrap text-[#475569]">
                        {r.date}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            r.returnType === 'Fournisseur'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-blue-50 text-blue-800 border border-blue-200'
                          }`}
                        >
                          {r.returnType === 'Fournisseur' ? 'Fournisseur' : 'Client'}
                        </span>
                      </td>
                      <td className="py-3 px-2 font-semibold text-[#0F2A4A] dark:text-white">
                        {r.clientName}
                      </td>
                      <td className="py-3 px-2 text-[#475569] max-w-[240px] truncate">
                        {r.items && r.items.length > 0
                          ? r.items.map((it) => `${it.qty}× ${it.productName}`).join(', ')
                          : `${r.qty}× ${r.productName}`}
                      </td>
                      <td className="py-3 px-2 text-[#475569]">{r.reason || '—'}</td>
                      <td className="py-3 px-2 font-semibold text-[#0F2A4A]">
                        {getDecisionBadge(r)}
                      </td>
                      <td className="py-3 px-2 text-end tabular-nums font-bold text-[#000000] dark:text-white whitespace-nowrap">
                        {formatMAD(r.totalAmount)}
                      </td>
                      <td className="py-3 ps-2 text-end whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handlePrintAndClose(r)}
                          className="mx-btn-outline px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> Imprimer
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Fullscreen Clean A4 Print Portal for Bon de Retour */}
      {printingReturn && (() => {
        const allItems = getReturnItemsForPrint(printingReturn);
        const pages = paginateReturnItems(allItems);
        let runningStart = 0;
        return (
          <ModalPortal
            onClose={() => setPrintingReturn(null)}
            zIndexClass="z-[120]"
            ariaLabel={`Bon de Retour ${formatDocNumberDisplay('Bon Retour', printingReturn.number, printingReturn.date)}`}
            overlayClassName="mx-print-portal bg-white flex flex-col items-center overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
          >
            <div
              ref={printAreaRef}
              onClick={(e) => e.stopPropagation()}
              className="w-full py-4 px-2 space-y-6 flex flex-col items-center bg-white print:p-0 print:space-y-0"
            >
              {pages.map((pageItems, pageIdx) => {
                const startIdx = runningStart;
                runningStart += pageItems.length;
                return (
                  <ReturnDocumentSheet
                    key={`${printingReturn.id}-p${pageIdx + 1}`}
                    record={printingReturn}
                    company={company}
                    pageNumber={pageIdx + 1}
                    totalPages={pages.length}
                    itemsOverride={pageItems}
                    itemStartIndex={startIdx}
                  />
                );
              })}
            </div>
          </ModalPortal>
        );
      })()}

      <GlobalSelectionBar
        items={selectedReturnObjs.map((r) => ({
          id: r.id,
          nom: `${formatDocNumberDisplay('Bon Retour', r.number, r.date)} — ${r.clientName}`,
        }))}
        pageLabel="Bons de Retour"
        typeLabel="Retour"
        canDelete={isOwner}
        onDeleteConfirm={handleBulkDeleteReturns}
        onExport={handleBulkExportReturns}
        onClear={() => setSelectedReturnIds([])}
      />
    </div>
  );
};

/* ---------------- 13. EXPENSES ---------------- */
export const ExpensesPage: React.FC = () => <ExpensesView />;

/* ---------------- 14. DEBTS + CREDIT LIMIT PLAFOND ---------------- */
export const DebtsPage: React.FC = () => <DebtsView />;
