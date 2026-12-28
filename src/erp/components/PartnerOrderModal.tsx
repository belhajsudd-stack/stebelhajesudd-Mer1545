import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Package,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { formatMAD } from './Brand';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from './ModalPortal';
import { UnifiedPartnerRecord } from '../utils/partnerUtils';

interface OrderDraftLine {
  id: string;
  selected: boolean;
  name: string;
  moq: number;
  unitPrice: number;
  qty: number;
  isCustom?: boolean;
}

interface PartnerOrderModalProps {
  partner: UnifiedPartnerRecord;
  initialProductName?: string;
  onClose: () => void;
  onConfirmOrder: (payload: {
    partner: UnifiedPartnerRecord;
    items: { name: string; qty: number; unitPrice: number }[];
    deliveryFee: number;
    note: string;
  }) => void;
}

export const PartnerOrderModal: React.FC<PartnerOrderModalProps> = ({
  partner,
  initialProductName,
  onClose,
  onConfirmOrder,
}) => {
  const initialLines = useMemo<OrderDraftLine[]>(() => {
    if (partner.products && partner.products.length > 0) {
      return partner.products.map((p, idx) => ({
        id: `line-${idx}-${p.name}`,
        selected: initialProductName ? p.name === initialProductName : true,
        name: p.name,
        moq: Math.max(1, Number(p.moq) || 1),
        unitPrice: Math.max(0, Number(p.unitPrice) || 0),
        qty: Math.max(1, Number(p.moq) || 1),
      }));
    }
    return [
      {
        id: 'line-custom-0',
        selected: true,
        name: '',
        moq: 1,
        unitPrice: 0,
        qty: 1,
        isCustom: true,
      },
    ];
  }, [partner.products, initialProductName]);

  const [lines, setLines] = useState<OrderDraftLine[]>(initialLines);
  const [deliveryFee, setDeliveryFee] = useState<number>(Number(partner.deliveryFee) || 0);
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);
  const [dirty, setDirty] = useState(false);

  const selectedValidLines = lines.filter(
    (l) => l.selected && l.name.trim().length > 0 && Number(l.qty) > 0
  );
  const subtotal = selectedValidLines.reduce(
    (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0),
    0
  );
  const total = subtotal + Math.max(0, Number(deliveryFee) || 0);

  const requestClose = () => {
    if (dirty) {
      setShowDiscard(true);
    } else {
      onClose();
    }
  };

  const updateLine = (id: string, patch: Partial<OrderDraftLine>) => {
    setDirty(true);
    setErrorMsg(null);
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const addCustomLine = () => {
    setDirty(true);
    setLines((prev) => [
      ...prev,
      {
        id: `line-custom-${Date.now()}`,
        selected: true,
        name: '',
        moq: 1,
        unitPrice: 0,
        qty: 1,
        isCustom: true,
      },
    ]);
  };

  const removeLine = (id: string) => {
    setDirty(true);
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedValidLines.length === 0) {
      setErrorMsg('Sélectionnez au moins un produit avec une quantité supérieure à 0.');
      return;
    }
    setErrorMsg(null);
    setShowConfirm(true);
  };

  const handleFinalConfirm = () => {
    setShowConfirm(false);
    onConfirmOrder({
      partner,
      items: selectedValidLines.map((l) => ({
        name: l.name.trim(),
        qty: Number(l.qty) || 1,
        unitPrice: Math.max(0, Number(l.unitPrice) || 0),
      })),
      deliveryFee: Math.max(0, Number(deliveryFee) || 0),
      note: note.trim(),
    });
  };

  return (
    <>
      <ModalPortal
        onClose={requestClose}
        ariaLabel={`Commander chez ${partner.name}`}
        zIndexClass="z-[108]"
        overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      >
        <form
          onSubmit={handleReviewSubmit}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-2xl max-h-[calc(100dvh-20px)] flex flex-col overflow-hidden"
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[12px] bg-[#FF7A00]/15 text-[#FF7A00] flex items-center justify-center shrink-0">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#0F2A4A] dark:text-white truncate">
                  Nouvelle Commande — {partner.name}
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-300 truncate">
                  {partner.city} · Produits & tarifs pré-remplis
                </p>
              </div>
            </div>
            <ModalCloseButton onClick={requestClose} label="Fermer" />
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {errorMsg && (
              <div className="rounded-[12px] bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-400/40 px-3.5 py-2.5 text-xs font-bold text-red-700 dark:text-red-200">
                {errorMsg}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2A4A] dark:text-white flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-[#FF7A00]" />
                  Produits à commander
                </h3>
                <button
                  type="button"
                  onClick={addCustomLine}
                  className="text-xs font-bold text-[#FF7A00] hover:text-[#e06a00] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter un produit
                </button>
              </div>

              {lines.map((line) => (
                <div
                  key={line.id}
                  className={`rounded-[14px] border p-3 transition-all ${
                    line.selected
                      ? 'border-[#0F2A4A]/25 dark:border-[#FF7A00]/40 bg-[#F8FAFD] dark:bg-[#0F2349]'
                      : 'border-[#E8ECF1] dark:border-white/10 bg-white dark:bg-white/5 opacity-70'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={line.selected}
                      onChange={(e) => updateLine(line.id, { selected: e.target.checked })}
                      className="mt-1 w-4 h-4 accent-[#FF7A00] cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        {line.isCustom ? (
                          <input
                            type="text"
                            placeholder="Nom du produit / variante (ex: 10W-40 5L)"
                            value={line.name}
                            onChange={(e) => updateLine(line.id, { name: e.target.value })}
                            className="flex-1 px-2.5 py-1.5 rounded-[10px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#163063] text-xs font-semibold text-[#0F2A4A] dark:text-white"
                          />
                        ) : (
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#0F2A4A] dark:text-white">
                              {line.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-slate-300 tabular-nums">
                              MOQ conseillé : {line.moq} · Tarif : {formatMAD(line.unitPrice)}/u
                            </div>
                          </div>
                        )}
                        {line.isCustom && lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLine(line.id)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                            title="Retirer ligne"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <label className="block">
                          <span className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
                            Quantité
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={line.qty}
                            onChange={(e) =>
                              updateLine(line.id, { qty: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="mt-0.5 w-full px-2.5 py-1.5 rounded-[10px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white font-bold tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300">
                            Prix unitaire (DH)
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.unitPrice}
                            onChange={(e) =>
                              updateLine(line.id, {
                                unitPrice: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="mt-0.5 w-full px-2.5 py-1.5 rounded-[10px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#163063] text-[#0F2A4A] dark:text-white font-bold tabular-nums"
                          />
                        </label>
                        <div className="flex flex-col justify-end text-end">
                          <span className="text-[10px] text-[#64748B] dark:text-slate-300">Sous-total</span>
                          <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums py-1.5">
                            {formatMAD((Number(line.qty) || 0) * (Number(line.unitPrice) || 0))}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EEF1F5] dark:border-white/10">
              <label className="block text-xs">
                <span className="font-semibold text-[#475569] dark:text-slate-200">
                  Frais de livraison (DH)
                </span>
                <input
                  type="number"
                  min={0}
                  value={deliveryFee}
                  onChange={(e) => {
                    setDirty(true);
                    setDeliveryFee(Math.max(0, Number(e.target.value) || 0));
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-[#0F2A4A] dark:text-white font-bold tabular-nums"
                />
              </label>
              <label className="block text-xs">
                <span className="font-semibold text-[#475569] dark:text-slate-200">
                  Note / Instruction de livraison
                </span>
                <input
                  type="text"
                  placeholder="Ex: Livraison urgente avant vendredi"
                  value={note}
                  onChange={(e) => {
                    setDirty(true);
                    setNote(e.target.value);
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#DCE5F2] dark:border-white/15 bg-white dark:bg-[#0F2349] text-[#0F2A4A] dark:text-white"
                />
              </label>
            </div>

            <div className="rounded-[14px] bg-[#0F2A4A] text-white p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-white/75">
                  {selectedValidLines.length} ligne(s) sélectionnée(s)
                </div>
                <div className="text-xs text-white/90">
                  Sous-total {formatMAD(subtotal)} + Livraison {formatMAD(deliveryFee)}
                </div>
              </div>
              <div className="text-end">
                <div className="text-[10px] uppercase tracking-wider text-white/70">Total TTC</div>
                <div className="text-lg sm:text-xl font-extrabold tabular-nums text-[#FF9B3D]">
                  {formatMAD(total)}
                </div>
              </div>
            </div>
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
              className="px-5 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#e56d00] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Commander ({formatMAD(total)})
            </button>
          </div>
        </form>
      </ModalPortal>

      {showConfirm && (
        <ModalPortal
          onClose={() => setShowConfirm(false)}
          role="alertdialog"
          ariaLabel="Confirmer commande"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#DCE5F2] dark:border-white/10 w-full max-w-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#EEF1F5] dark:border-white/10 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white">
                Confirmer commande
              </h3>
              <ModalCloseButton onClick={() => setShowConfirm(false)} label="Fermer" />
            </div>
            <div className="p-5 space-y-3 text-sm text-[#0F2A4A] dark:text-slate-100">
              <p className="font-medium leading-relaxed">
                Confirmer commande pour <strong>{partner.name}</strong> ? Total :{' '}
                <strong className="text-[#FF7A00] tabular-nums">{formatMAD(total)}</strong>
              </p>
              <div className="text-xs text-[#64748B] dark:text-slate-300 bg-[#F8FAFD] dark:bg-[#0F2349] rounded-[12px] p-3 space-y-1">
                {selectedValidLines.map((l) => (
                  <div key={l.id} className="flex justify-between gap-2 tabular-nums">
                    <span className="truncate">
                      {l.qty}× {l.name}
                    </span>
                    <span className="font-semibold shrink-0">
                      {formatMAD(l.qty * l.unitPrice)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#EEF1F5] dark:border-white/10 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="px-4 py-2 rounded-[12px] bg-[#E8ECF1] hover:bg-[#DCE3EC] text-[#334155] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={handleFinalConfirm}
                className="px-5 py-2 rounded-[12px] bg-[#FF7A00] hover:bg-[#e56d00] text-white text-xs font-bold cursor-pointer"
              >
                Oui, confirmer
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
