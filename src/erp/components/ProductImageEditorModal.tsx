import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Move,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  autoTrimTransparent,
  removeImageBackgroundSafe,
  renderAdjustedImage,
} from '../utils/imageBgTools';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

interface ProductImageEditorModalProps {
  originalUrl: string;
  currentUrl: string;
  sizeLabel: string;
  productName: string;
  productPrice?: number;
  onApply: (nextUrl: string, originalUrl: string) => void;
  onClose: () => void;
}

export const ProductImageEditorModal: React.FC<ProductImageEditorModalProps> = ({
  originalUrl,
  currentUrl,
  sizeLabel,
  productName,
  productPrice = 0,
  onApply,
  onClose,
}) => {
  const [cutUrl, setCutUrl] = useState<string>(currentUrl || originalUrl);
  const [cutReliable, setCutReliable] = useState<boolean>(true);
  const [cutLoading, setCutLoading] = useState<boolean>(false);
  const [tolerance, setTolerance] = useState<number>(28);
  const [previewBg, setPreviewBg] = useState<'checker' | 'white' | 'card'>('checker');

  // Manual Adjust state
  const [mode, setMode] = useState<'compare' | 'adjust'>('compare');
  const [adjustSource, setAdjustSource] = useState<'original' | 'cut'>('original');
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [savingAdjust, setSavingAdjust] = useState<boolean>(false);

  const draggingRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  const runAutoCut = async (tol: number) => {
    setCutLoading(true);
    try {
      const res = await removeImageBackgroundSafe(originalUrl, tol);
      setCutReliable(res.reliable);
      if (res.reliable) {
        const trimmed = await autoTrimTransparent(res.dataUrl);
        setCutUrl(trimmed);
      } else {
        setCutUrl(originalUrl);
      }
    } catch {
      setCutReliable(false);
      setCutUrl(originalUrl);
    } finally {
      setCutLoading(false);
    }
  };

  useEffect(() => {
    runAutoCut(tolerance);
    // Run once on initial open; user can re-run via slider button
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bgClass =
    previewBg === 'white'
      ? 'bg-white'
      : previewBg === 'card'
        ? 'bg-[#F7F8FA]'
        : 'bg-[linear-gradient(45deg,#E2E8F0_25%,transparent_25%),linear-gradient(-45deg,#E2E8F0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#E2E8F0_75%),linear-gradient(-45deg,transparent_75%,#E2E8F0_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: offsetX,
      baseY: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = (e.clientX - draggingRef.current.startX) * 2;
    const dy = (e.clientY - draggingRef.current.startY) * 2;
    setOffsetX(Math.max(-260, Math.min(260, Math.round(draggingRef.current.baseX + dx))));
    setOffsetY(Math.max(-260, Math.min(260, Math.round(draggingRef.current.baseY + dy))));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleSaveManual = async () => {
    setSavingAdjust(true);
    try {
      const src = adjustSource === 'cut' && cutReliable ? cutUrl : originalUrl;
      const rendered = await renderAdjustedImage(src, {
        offsetX,
        offsetY,
        zoom,
        rotationDeg,
        outputSize: 640,
      });
      onApply(rendered, originalUrl);
    } finally {
      setSavingAdjust(false);
    }
  };

  const renderPreviewFrame = (url: string, label: string, badgeCls: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeCls}`}>
          {label}
        </span>
      </div>
      {previewBg === 'card' ? (
        <div className="bg-white rounded-[16px] border border-[#E8ECF1] overflow-hidden shadow-sm">
          <div className="h-[220px] bg-[#F7F8FA] p-4 flex items-center justify-center">
            <img
              src={url}
              alt={label}
              className="max-h-full max-w-full w-auto h-auto object-contain"
            />
          </div>
          <div className="p-3 border-t border-[#F2F4F7]">
            <div className="text-xs font-bold text-[#0F2A4A] truncate">
              {productName || 'Produit'} ({sizeLabel})
            </div>
            <div className="text-sm font-bold text-[#FF7A00] mt-0.5">
              {productPrice > 0 ? `${productPrice} DH` : 'Prix à définir'}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`h-[260px] rounded-[16px] border border-[#D5DCE6] p-4 flex items-center justify-center overflow-hidden ${bgClass}`}
        >
          <img
            src={url}
            alt={label}
            className="max-h-full max-w-full w-auto h-auto object-contain"
          />
        </div>
      )}
    </div>
  );

  return (
    <ModalPortal
      onClose={onClose}
      ariaLabel="Éditeur d’image produit"
      zIndexClass="z-[120]"
      overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[22px] shadow-2xl w-full max-w-3xl max-h-[calc(100dvh-16px)] sm:max-h-[92vh] flex flex-col overflow-hidden border border-[#E2E8F0]"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 px-4 sm:px-6 py-4 bg-[#0F2A4A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm sm:text-base font-bold text-white leading-tight truncate">
              {mode === 'compare'
                ? 'Vérifier l’image — Proportions 100% préservées'
                : 'Ajuster Manuellement — Zone de sécurité'}
            </h3>
            <p className="text-xs text-white/75 mt-0.5 truncate">
              Format: {sizeLabel} · Aucune déformation ni étirement
            </p>
          </div>
          <ModalCloseButton onClick={onClose} />
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8FAFC]">
          {/* Preview Background Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-white border border-[#DCE3EC] p-1 rounded-[12px] text-xs font-semibold">
              {(
                [
                  { id: 'checker', label: 'Transparent' },
                  { id: 'white', label: 'Blanc' },
                  { id: 'card', label: 'Carte' },
                ] as const
              ).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setPreviewBg(bg.id)}
                  className={`px-3 py-1.5 rounded-[8px] cursor-pointer transition-colors ${
                    previewBg === bg.id ? 'bg-[#0F2A4A] text-white' : 'text-[#0F2A4A] hover:bg-[#F2F4F7]'
                  }`}
                >
                  {bg.label}
                </button>
              ))}
            </div>

            {mode === 'compare' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#64748B]">Douceur fond:</span>
                <input
                  type="range"
                  min={14}
                  max={60}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="w-24 accent-[#FF7A00]"
                />
                <button
                  type="button"
                  disabled={cutLoading}
                  onClick={() => runAutoCut(tolerance)}
                  className="px-3 py-1.5 rounded-[9px] bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  {cutLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  Recalculer
                </button>
              </div>
            )}
          </div>

          {!cutReliable && mode === 'compare' && !cutLoading && (
            <div className="rounded-[12px] bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-amber-800">
              <AlertTriangle className="w-4 h-4 text-[#FF7A00] shrink-0" />
              <span>
                Le détourage automatique risquait d’abîmer le bidon : l’image originale est conservée sans déformation.
              </span>
            </div>
          )}

          {mode === 'compare' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {renderPreviewFrame(originalUrl, 'Originale', 'bg-[#0F2A4A]/10 text-[#0F2A4A]')}
              <div className="relative">
                {cutLoading && (
                  <div className="absolute inset-0 z-10 mt-6 rounded-[16px] bg-white/80 flex flex-col items-center justify-center gap-2 text-xs font-bold text-[#0F2A4A]">
                    <Loader2 className="w-6 h-6 animate-spin text-[#FF7A00]" />
                    Suppression douce du fond...
                  </div>
                )}
                {renderPreviewFrame(
                  cutUrl,
                  cutReliable ? 'Découpée (sans fond)' : 'Découpe annulée (originale)',
                  cutReliable
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-5 items-start">
              {/* Interactive Safe-Zone Frame */}
              <div className="space-y-2">
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`relative aspect-square max-h-[340px] mx-auto rounded-[18px] border-2 border-[#0F2A4A]/30 overflow-hidden cursor-grab active:cursor-grabbing select-none flex items-center justify-center ${bgClass}`}
                >
                  {/* Safe Zone Guide */}
                  <div className="pointer-events-none absolute inset-[8%] border-2 border-dashed border-[#FF7A00]/65 rounded-[12px] z-10" />
                  <img
                    src={adjustSource === 'cut' && cutReliable ? cutUrl : originalUrl}
                    alt="Ajustement"
                    draggable={false}
                    className="max-w-[88%] max-h-[88%] w-auto h-auto object-contain pointer-events-none"
                    style={{
                      transform: `translate(${offsetX / 2}px, ${offsetY / 2}px) scale(${zoom}) rotate(${rotationDeg}deg)`,
                    }}
                  />
                </div>
                <p className="text-center text-[11px] text-[#64748B] flex items-center justify-center gap-1">
                  <Move className="w-3.5 h-3.5" /> Glissez l’image pour la centrer dans la zone orange.
                </p>
              </div>

              {/* Manual Sliders */}
              <div className="bg-white rounded-[16px] border border-[#E2E8F0] p-4 space-y-4 text-xs">
                <div className="space-y-1.5">
                  <span className="font-bold text-[#0F2A4A] block">Source</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F4F7] rounded-[10px]">
                    <button
                      type="button"
                      onClick={() => setAdjustSource('original')}
                      className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                        adjustSource === 'original' ? 'bg-[#0F2A4A] text-white' : 'text-[#0F2A4A]'
                      }`}
                    >
                      Originale
                    </button>
                    <button
                      type="button"
                      disabled={!cutReliable}
                      onClick={() => setAdjustSource('cut')}
                      className={`py-1.5 rounded-lg font-bold cursor-pointer disabled:opacity-40 ${
                        adjustSource === 'cut' ? 'bg-[#0F2A4A] text-white' : 'text-[#0F2A4A]'
                      }`}
                    >
                      Découpée
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-semibold text-[#0F2A4A]">
                    <span className="inline-flex items-center gap-1"><ZoomIn className="w-3.5 h-3.5" /> Zoom</span>
                    <span className="tabular-nums">{Math.round(zoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.2}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-[#FF7A00]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-semibold text-[#0F2A4A]">
                    <span>Rotation</span>
                    <span className="tabular-nums">{rotationDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={rotationDeg}
                    onChange={(e) => setRotationDeg(Number(e.target.value))}
                    className="w-full accent-[#FF7A00]"
                  />
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setRotationDeg((r) => (r - 90 < -180 ? r + 270 : r - 90))}
                      className="flex-1 py-1.5 rounded-lg bg-[#F2F4F7] text-[#0F2A4A] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> -90°
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotationDeg((r) => (r + 90 > 180 ? r - 270 : r + 90))}
                      className="flex-1 py-1.5 rounded-lg bg-[#F2F4F7] text-[#0F2A4A] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> +90°
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOffsetX(0);
                    setOffsetY(0);
                    setZoom(1);
                    setRotationDeg(0);
                  }}
                  className="w-full py-2 rounded-[10px] border border-[#CBD5E1] text-[#0F2A4A] font-semibold cursor-pointer"
                >
                  Réinitialiser
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Decision Buttons */}
        <div className="px-6 py-4 bg-white border-t border-[#E2E8F0] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          {mode === 'compare' ? (
            <>
              <button
                type="button"
                onClick={() => onApply(originalUrl, originalUrl)}
                className="px-4 py-2.5 rounded-[12px] border border-[#0F2A4A] text-[#0F2A4A] hover:bg-[#0F2A4A]/5 text-xs font-bold cursor-pointer"
              >
                Garder Originale
              </button>
              <button
                type="button"
                disabled={cutLoading}
                onClick={() => onApply(cutReliable ? cutUrl : originalUrl, originalUrl)}
                className="px-4 py-2.5 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Garder Découpée
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdjustSource(cutReliable ? 'cut' : 'original');
                  setMode('adjust');
                }}
                className="px-4 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> Ajuster Manuellement
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setMode('compare')}
                className="px-4 py-2.5 rounded-[12px] border border-[#CBD5E1] text-[#0F2A4A] text-xs font-bold cursor-pointer"
              >
                Retour comparaison
              </button>
              <button
                type="button"
                disabled={savingAdjust}
                onClick={handleSaveManual}
                className="px-5 py-2.5 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingAdjust ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Appliquer l’ajustement
              </button>
            </>
          )}
        </div>
      </div>
    </ModalPortal>
  );
};
