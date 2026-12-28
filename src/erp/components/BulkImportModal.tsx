import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Edit3,
  FileText,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { Product, ProductSize, ProductStatus, StockLocation } from '../types';
import { formatMAD, nowTimestamp } from './Brand';
import { ParsedProductDraft } from '../utils/localCatalogParser';
import { ProductFormModal } from './ProductFormModal';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

interface BulkImportModalProps {
  initialDrafts: ParsedProductDraft[];
  fileName: string;
  onClose: () => void;
  onSaved: () => void;
}

const getDraftStock = (p: Partial<Product>): number =>
  (p.stockShop || 0) + (p.stockWarehouse || 0);

const getDraftValue = (p: Partial<Product>): number =>
  getDraftStock(p) * (p.salePrice || p.purchasePrice || 0);

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  initialDrafts,
  fileName,
  onClose,
  onSaved,
}) => {
  const { setState, currentUser, showToast, addSecurityLog } = useApp();
  const [drafts, setDrafts] = useState<ParsedProductDraft[]>(initialDrafts);
  const [search, setSearch] = useState('');
  const [editingDraft, setEditingDraft] = useState<ParsedProductDraft | null>(null);
  const [isAddingManual, setIsAddingManual] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ParsedProductDraft | null>(null);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const filteredDrafts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return drafts;
    return drafts.filter(({ product }) => {
      const hay = [
        product.name,
        product.brand,
        product.viscosityGrades,
        product.size,
        product.specs,
        product.barcode,
        product.sku,
        product.category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [drafts, search]);

  const selectedDrafts = useMemo(() => drafts.filter((d) => d.selected), [drafts]);
  const totalStock = useMemo(
    () => selectedDrafts.reduce((acc, d) => acc + getDraftStock(d.product), 0),
    [selectedDrafts]
  );
  const totalValue = useMemo(
    () => selectedDrafts.reduce((acc, d) => acc + getDraftValue(d.product), 0),
    [selectedDrafts]
  );

  const toggleSelect = (draftId: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.draftId === draftId ? { ...d, selected: !d.selected } : d))
    );
  };

  const selectAll = () => {
    setDrafts((prev) => prev.map((d) => ({ ...d, selected: true })));
  };

  const deselectAll = () => {
    setDrafts((prev) => prev.map((d) => ({ ...d, selected: false })));
  };

  const confirmDeleteSingle = () => {
    if (!deleteTarget) return;
    setDrafts((prev) => prev.filter((d) => d.draftId !== deleteTarget.draftId));
    setDeleteTarget(null);
    showToast('Produit retiré de la liste d’import', 'info');
  };

  const confirmDeleteSelected = () => {
    setDrafts((prev) => prev.filter((d) => !d.selected));
    setConfirmBulkDeleteOpen(false);
    showToast('Produits sélectionnés supprimés de la liste', 'info');
  };

  const handleSaveEditedDraft = (updatedProduct: Partial<Product>) => {
    if (isAddingManual) {
      const newDraft: ParsedProductDraft = {
        draftId: `draft-manual-${Date.now()}`,
        selected: true,
        modified: true,
        sourceLabel: 'Manuel',
        product: updatedProduct,
      };
      setDrafts((prev) => [newDraft, ...prev]);
      setIsAddingManual(false);
      showToast('Produit ajouté à la liste d’import', 'success');
      return;
    }
    if (editingDraft) {
      setDrafts((prev) =>
        prev.map((d) =>
          d.draftId === editingDraft.draftId
            ? { ...d, modified: true, product: { ...d.product, ...updatedProduct } }
            : d
        )
      );
      setEditingDraft(null);
      showToast('Modifications appliquées', 'success');
    }
  };

  const handleFinalSave = () => {
    if (selectedDrafts.length === 0) return;
    const creator = currentUser?.name || 'Youssef';
    const ts = nowTimestamp();
    const newProducts: Product[] = [];
    const newMovements: Array<{
      id: string;
      type: 'IN';
      productId: string;
      productName: string;
      size: string;
      qty: number;
      unitPrice: number;
      totalPrice: number;
      who: string;
      party: string;
      location: StockLocation;
      timestamp: string;
      note: string;
      motif: string;
    }> = [];

    selectedDrafts.forEach((d, idx) => {
      const p = d.product;
      const size = (p.size || '5L') as ProductSize;
      const stockTotal = getDraftStock(p);
      const loc = (p.location || 'Dépôt') as StockLocation;
      const defaultImg =
        size === '200L'
          ? '/assets/catalog/cat7_drum_200l.png'
          : size === '5L'
            ? '/assets/catalog/cat4_10w40.png'
            : size === '4L'
              ? '/assets/catalog/cat4_5w30.png'
              : '/assets/catalog/cat3_sae40_5l.png';

      const productId = `p-${Date.now()}-${idx}`;
      const statusVal: ProductStatus =
        p.productStatus === 'Actif'
          ? 'Affiché'
          : p.productStatus === 'Archivé'
            ? 'Caché'
            : 'Brouillon';

      const created: Product = {
        id: productId,
        sku: p.sku || `MOT-${Date.now().toString().slice(-4)}-${idx + 1}`,
        barcode: p.barcode || '',
        name: p.name || `Produit ${idx + 1}`,
        brand: p.brand,
        category: p.category || 'Huile Moteur',
        subCategory: p.subCategory,
        size,
        unit: p.unit || 'L',
        gradeType: p.gradeType,
        viscosityGrades: p.viscosityGrades,
        availablePacks: p.availablePacks,
        specs: p.specs,
        compatibility: p.compatibility,
        variants: p.variants,
        techSheetUrl: p.techSheetUrl,
        techSheetName: p.techSheetName,
        techSheetMime: p.techSheetMime,
        purchasePrice: Number(p.purchasePrice) || 0,
        salePrice: Number(p.salePrice) || 0,
        tvaRate: p.tvaRate ?? 20,
        promoPrice: p.promoPrice,
        promoStart: p.promoStart,
        promoEnd: p.promoEnd,
        stockShop: p.stockShop || (loc === 'Magasin' ? stockTotal : 0),
        stockWarehouse: p.stockWarehouse || (loc === 'Magasin' ? 0 : stockTotal),
        stockDamaged: 0,
        stockAlertThreshold: p.stockAlertThreshold ?? 5,
        stockMin: p.stockMin ?? 0,
        location: loc,
        supplierName: p.supplierName,
        batchNumber: p.batchNumber,
        expiryDate: p.expiryDate,
        manufactureDate: p.manufactureDate,
        shelfLocation: p.shelfLocation,
        visibleInSales: p.visibleInSales !== false,
        featured: Boolean(p.featured),
        productStatus: p.productStatus || 'Brouillon',
        isNew: true,
        status: statusVal,
        description: p.description || '',
        image: p.image || defaultImg,
        soldThisMonth: 0,
        history: [
          {
            id: `ph-${Date.now()}-${idx}`,
            date: ts,
            by: creator,
            action: `Créé par ${creator}`,
            details: `Import fiche technique (${fileName}) · Stock: ${stockTotal}`,
          },
        ],
      };
      newProducts.push(created);

      if (stockTotal > 0) {
        newMovements.push({
          id: `sm-${Date.now()}-${idx}`,
          type: 'IN',
          productId,
          productName: `${created.name} (${created.size})`,
          size: created.size,
          qty: stockTotal,
          unitPrice: created.purchasePrice || created.salePrice,
          totalPrice: (created.purchasePrice || created.salePrice) * stockTotal,
          who: creator,
          party: created.supplierName || 'Import fiche technique',
          location: loc,
          timestamp: ts,
          note: `Import depuis ${fileName}`,
          motif: 'Inventaire',
        });
      }
    });

    setState((prev) => ({
      ...prev,
      products: [...newProducts, ...prev.products],
      stockMovements: [...newMovements, ...prev.stockMovements],
    }));

    addSecurityLog(
      'Import Catalogue Produits',
      `${newProducts.length} produits importés depuis ${fileName}`
    );
    showToast(`${newProducts.length} produits ajoutés avec succès`, 'success');
    setConfirmSaveOpen(false);
    onSaved();
  };

  return (
    <ModalPortal
      onClose={onClose}
      ariaLabel={`${drafts.length} produits trouvés dans le fichier`}
      zIndexClass="z-[90]"
      overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#163063] rounded-[22px] shadow-2xl border border-[#E2E8F0] w-full max-w-5xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 px-4 sm:px-6 py-4 bg-[#0F2A4A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-xl font-bold text-white leading-tight truncate">
              {drafts.length} produits trouvés dans le fichier
            </h2>
            <p className="text-xs text-white/75 flex items-center gap-1.5 mt-0.5 truncate">
              <FileText className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
              <span className="truncate">{fileName}</span>
            </p>
          </div>
          <ModalCloseButton onClick={onClose} />
        </div>

        {/* Top Controls */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAll}
                className="px-3 py-2 rounded-[10px] bg-white border border-[#D5DCE6] text-[#0F2A4A] text-xs font-bold hover:bg-[#F2F4F7] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-600" /> Tout Sélectionner
              </button>
              <button
                type="button"
                onClick={deselectAll}
                className="px-3 py-2 rounded-[10px] bg-white border border-[#D5DCE6] text-[#0F2A4A] text-xs font-bold hover:bg-[#F2F4F7] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 text-[#64748B]" /> Tout Désélectionner
              </button>
              <button
                type="button"
                disabled={selectedDrafts.length === 0}
                onClick={() => setConfirmBulkDeleteOpen(true)}
                className="px-3 py-2 rounded-[10px] bg-red-50 border border-red-200 text-red-700 text-xs font-bold hover:bg-red-100 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Supprimer Sélectionnés
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsAddingManual(true)}
              className="px-3.5 py-2 rounded-[10px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter Produit Manuellement
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher produit..."
              className="mx-input w-full pl-9 pr-3 py-2 text-sm rounded-[12px]"
            />
          </div>
        </div>

        {/* Vertical Cards List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#F2F4F7]">
          {filteredDrafts.length === 0 ? (
            <div className="bg-white rounded-[16px] border border-[#E2E8F0] p-12 text-center space-y-2">
              <div className="text-sm font-bold text-[#0F2A4A]">Aucun produit dans la liste</div>
              <p className="text-xs text-[#64748B]">
                Cliquez sur « + Ajouter Produit Manuellement » ou modifiez votre recherche.
              </p>
            </div>
          ) : (
            filteredDrafts.map((d, index) => {
              const p = d.product;
              const stockVal = getDraftStock(p);
              const detailsSummary = [
                p.name || 'Sans nom',
                p.brand || '—',
                p.viscosityGrades || '',
                p.size || '5L',
                p.specs ? p.specs.split(',')[0].trim() : '',
                `Code: ${p.barcode || p.sku || '—'}`,
              ]
                .filter(Boolean)
                .join(' - ');

              return (
                <div
                  key={d.draftId}
                  className={`bg-white rounded-[16px] border p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-all ${
                    d.selected
                      ? 'border-[#0F2A4A]/30 shadow-[0_6px_20px_-10px_rgba(15,42,74,0.16)]'
                      : 'border-[#E2E8F0] opacity-70'
                  }`}
                >
                  {/* Left: Transparent Image */}
                  <div className="w-16 h-16 rounded-[12px] border border-[#E2E8F0] flex items-center justify-center overflow-hidden shrink-0 bg-[linear-gradient(45deg,#E2E8F0_25%,transparent_25%),linear-gradient(-45deg,#E2E8F0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#E2E8F0_75%),linear-gradient(-45deg,transparent_75%,#E2E8F0_75%)] bg-[length:12px_12px] bg-[position:0_0,0_6px,6px_-6px,-6px_0px] bg-white">
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={p.name || 'Produit'}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <span className="text-xl font-bold text-[#0F2A4A]/45">
                        {(p.name || 'P').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>

                  {/* Middle: Product Info */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase text-[#0F2A4A] bg-[#0F2A4A]/[0.08] px-2 py-0.5 rounded-full">
                        Produit {index + 1}
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B] bg-[#F2F4F7] px-2 py-0.5 rounded-full">
                        {d.sourceLabel}
                      </span>
                      {d.modified && (
                        <span className="text-[10px] font-bold text-[#FF7A00] bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
                          Modifié
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[#0F2A4A] leading-snug break-words">
                      {detailsSummary}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                      <span>{p.category || 'Huile Moteur'}</span>
                      <span>
                        Stock: <strong className="text-[#0F2A4A] tabular-nums">{stockVal}</strong>
                      </span>
                      <span>
                        Prix Vente:{' '}
                        <strong className="text-[#FF7A00] tabular-nums">
                          {p.salePrice && p.salePrice > 0 ? formatMAD(p.salePrice) : 'Prix à compléter'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Right: 3 Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditingDraft(d)}
                      className="px-3 py-2 rounded-[10px] border border-[#0F2A4A] text-[#0F2A4A] hover:bg-[#0F2A4A]/5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(d)}
                      className="px-3 py-2 rounded-[10px] border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSelect(d.draftId)}
                      className={`px-3 py-2 rounded-[10px] text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                        d.selected
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-[#CBD5E1] text-[#64748B]'
                      }`}
                    >
                      {d.selected ? <Check className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      Sélectionner
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Sticky Bar */}
        <div className="px-5 sm:px-6 py-4 bg-white border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs sm:text-sm font-semibold text-[#0F2A4A] tabular-nums">
            <span className="font-bold text-[#FF7A00]">{selectedDrafts.length}</span> produits sélectionnés
            <span className="mx-2 text-[#CBD5E1]">-</span>
            Total Stock: <strong>{totalStock}</strong>
            <span className="mx-2 text-[#CBD5E1]">-</span>
            Total Valeur: <strong>{formatMAD(totalValue)}</strong>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-[12px] border border-[#CBD5E1] text-[#0F2A4A] text-xs font-bold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={selectedDrafts.length === 0}
              onClick={() => setConfirmSaveOpen(true)}
              className="px-6 py-3 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-sm font-bold shadow-[0_8px_20px_rgba(255,122,0,0.32)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              Sauvegarder ({selectedDrafts.length} produits)
            </button>
          </div>
        </div>
      </div>

      {/* Edit / Add Manual Draft Modal (reuses ProductFormModal without committing to store) */}
      {(editingDraft || isAddingManual) && (
        <ProductFormModal
          initialProduct={editingDraft?.product || { size: '5L', category: 'Huile Moteur', productStatus: 'Brouillon' }}
          draftMode
          onSaveDraft={handleSaveEditedDraft}
          onClose={() => {
            setEditingDraft(null);
            setIsAddingManual(false);
          }}
        />
      )}

      {/* Confirm Single Delete */}
      {deleteTarget && (
        <ModalPortal
          onClose={() => setDeleteTarget(null)}
          role="alertdialog"
          ariaLabel="Supprimer ce produit ?"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] shadow-2xl w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[12px] bg-red-100 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-red-600" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-[#0F2A4A]">Supprimer ce produit ?</h4>
                  <p className="text-xs text-[#64748B] truncate">
                    {deleteTarget.product.name}
                  </p>
                </div>
              </div>
              <ModalCloseButton onClick={() => setDeleteTarget(null)} />
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#CBD5E1] text-xs font-bold text-[#0F2A4A] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmDeleteSingle}
                className="flex-1 py-2.5 rounded-[12px] bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Bulk Delete */}
      {confirmBulkDeleteOpen && (
        <ModalPortal
          onClose={() => setConfirmBulkDeleteOpen(false)}
          role="alertdialog"
          ariaLabel="Supprimer les produits sélectionnés ?"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] shadow-2xl w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-base font-bold text-[#0F2A4A] flex-1 min-w-0">
                Supprimer {selectedDrafts.length} produits sélectionnés ?
              </h4>
              <ModalCloseButton onClick={() => setConfirmBulkDeleteOpen(false)} />
            </div>
            <p className="text-xs text-[#64748B]">
              Ils seront retirés de la liste d’import avant la sauvegarde.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmBulkDeleteOpen(false)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#CBD5E1] text-xs font-bold text-[#0F2A4A] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmDeleteSelected}
                className="flex-1 py-2.5 rounded-[12px] bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Final Save Confirmation Popup */}
      {confirmSaveOpen && (
        <ModalPortal
          onClose={() => setConfirmSaveOpen(false)}
          role="alertdialog"
          ariaLabel="Confirmer Sauvegarde ?"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-[12px] bg-[#FF7A00]/15 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#FF7A00]" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-[#0F2A4A]">Confirmer Sauvegarde ?</h4>
                  <p className="text-xs text-[#64748B]">
                    Vous allez ajouter {selectedDrafts.length} produits :
                  </p>
                </div>
              </div>
              <ModalCloseButton onClick={() => setConfirmSaveOpen(false)} />
            </div>
            <ul className="max-h-48 overflow-y-auto bg-[#F2F4F7] rounded-[12px] p-3 space-y-1.5 text-xs text-[#0F2A4A]">
              {selectedDrafts.map((d, i) => (
                <li key={d.draftId} className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">
                    {i + 1}. {d.product.name}
                  </span>
                  <span className="text-[#64748B] shrink-0">{d.product.size}</span>
                </li>
              ))}
            </ul>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#CBD5E1] text-xs font-bold text-[#0F2A4A] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleFinalSave}
                className="flex-1 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold cursor-pointer"
              >
                Confirmer Sauvegarde
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </ModalPortal>
  );
};
