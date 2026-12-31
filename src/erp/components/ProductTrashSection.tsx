import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Trash2, CheckCircle2 } from 'lucide-react';
import { useApp } from '../store';
import {
  AdviceItem,
  BusinessDocument,
  Client,
  Distributor,
  NoteItem,
  NotificationItem,
  Order,
  Product,
  ReturnRecord,
  Sale,
  Supplier,
  Worker,
} from '../types';
import { ProductImage, nowTimestamp } from './Brand';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  TRASH_UPDATED_EVENT,
  TrashedProductItem,
  clearProductTrash,
  loadProductTrash,
  removeTrashItem,
} from '../utils/productTrash';
import {
  GLOBAL_TRASH_EVENT,
  GlobalTrashItem,
  TrashEntityType,
  clearGlobalTrash,
  loadGlobalTrash,
  removeGlobalTrashItem,
} from '../utils/globalTrash';

interface UnifiedTrashEntry {
  key: string;
  source: 'product_legacy' | 'global';
  id: string;
  nom: string;
  type: TrashEntityType;
  page: string;
  dateSuppression: string;
  deletedBy: string;
  subtitle?: string;
  image?: string;
  rawProduct?: Product;
  rawGlobal?: GlobalTrashItem;
}

const FILTER_TYPES: Array<'ALL' | TrashEntityType> = [
  'ALL',
  'Produit',
  'Client',
  'Commande',
  'Vente',
  'Document',
  'Notification',
  'Note',
  'Employé',
  'Fournisseur',
  'Distributeur',
  'Retour',
  'Conseil',
];

export const getTotalUnifiedTrashCount = (): number =>
  loadProductTrash().length + loadGlobalTrash().length;

export const ProductTrashSection: React.FC = () => {
  const { setState, currentUser, logTaskActivity, triggerBackup, showToast, t } = useApp();
  const [productItems, setProductItems] = useState<TrashedProductItem[]>(() => loadProductTrash());
  const [globalItems, setGlobalItems] = useState<GlobalTrashItem[]>(() => loadGlobalTrash());
  const [filterType, setFilterType] = useState<'ALL' | TrashEntityType>('ALL');
  const [confirmPermanent, setConfirmPermanent] = useState<UnifiedTrashEntry | null>(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  useEffect(() => {
    const sync = () => {
      setProductItems(loadProductTrash());
      setGlobalItems(loadGlobalTrash());
    };
    window.addEventListener(TRASH_UPDATED_EVENT, sync);
    window.addEventListener(GLOBAL_TRASH_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TRASH_UPDATED_EVENT, sync);
      window.removeEventListener(GLOBAL_TRASH_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const allEntries = useMemo<UnifiedTrashEntry[]>(() => {
    const legacyProds: UnifiedTrashEntry[] = productItems.map((item) => ({
      key: `prod::${item.id}`,
      source: 'product_legacy',
      id: item.id,
      nom: item.nom,
      type: 'Produit',
      page: 'Produits',
      dateSuppression: item.dateSuppression,
      deletedBy: item.deletedBy,
      subtitle: item.product.size,
      image: item.product.image,
      rawProduct: item.product,
    }));

    const globals: UnifiedTrashEntry[] = globalItems.map((item) => ({
      key: `global::${item.type}::${item.id}`,
      source: 'global',
      id: item.id,
      nom: item.nom,
      type: item.type,
      page: item.page,
      dateSuppression: item.dateSuppression,
      deletedBy: item.deletedBy,
      image: item.type === 'Produit' ? (item.data as Product).image : undefined,
      subtitle:
        item.type === 'Produit'
          ? (item.data as Product).size
          : item.type === 'Client'
            ? (item.data as Client).phone || (item.data as Client).city
            : item.type === 'Commande'
              ? (item.data as Order).city
              : item.type === 'Vente'
                ? `${(item.data as Sale).total} DH`
                : item.type === 'Document'
                  ? (item.data as BusinessDocument).type
                  : undefined,
      rawGlobal: item,
    }));

    return [...globals, ...legacyProds];
  }, [productItems, globalItems]);

  const filteredEntries = useMemo(
    () => (filterType === 'ALL' ? allEntries : allEntries.filter((e) => e.type === filterType)),
    [allEntries, filterType]
  );

  const countByType = (tp: TrashEntityType) =>
    allEntries.filter((e) => e.type === tp).length;

  const handleRestore = (entry: UnifiedTrashEntry) => {
    triggerBackup('Cloud Auto', 'Avant modification');

    if (entry.source === 'product_legacy' && entry.rawProduct) {
      const restoredProduct: Product = {
        ...entry.rawProduct,
        history: [
          {
            id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: nowTimestamp(),
            by: currentUser?.name || t('Système', 'النظام', 'System'),
            action: t('Restauré (Corbeille)', 'تم الاسترجاع (سلة المحذوفات)', 'Restored (Trash)'),
            details: `${t('Supprimé le', 'حذف بتاريخ', 'Deleted on')} ${entry.dateSuppression}`,
          },
          ...(Array.isArray(entry.rawProduct.history) ? entry.rawProduct.history : []),
        ],
      };
      setState((prev) =>
        prev.products.some((p) => p.id === restoredProduct.id)
          ? prev
          : { ...prev, products: [restoredProduct, ...prev.products] }
      );
      setProductItems(removeTrashItem(entry.id));
    } else if (entry.source === 'global' && entry.rawGlobal) {
      const payload = entry.rawGlobal.data;
      setState((prev) => {
        switch (entry.type) {
          case 'Produit': {
            const p = payload as Product;
            return prev.products.some((x) => x.id === p.id)
              ? prev
              : { ...prev, products: [p, ...prev.products] };
          }
          case 'Client': {
            const c = payload as Client;
            return prev.clients.some((x) => x.id === c.id)
              ? prev
              : { ...prev, clients: [c, ...prev.clients] };
          }
          case 'Commande': {
            const o = payload as Order;
            return prev.orders.some((x) => x.id === o.id)
              ? prev
              : { ...prev, orders: [o, ...prev.orders] };
          }
          case 'Vente': {
            const s = payload as Sale;
            return prev.sales.some((x) => x.id === s.id)
              ? prev
              : { ...prev, sales: [s, ...prev.sales] };
          }
          case 'Document': {
            const d = payload as BusinessDocument;
            return prev.documents.some((x) => x.id === d.id)
              ? prev
              : { ...prev, documents: [d, ...prev.documents] };
          }
          case 'Notification': {
            const n = payload as NotificationItem;
            return prev.notifications.some((x) => x.id === n.id)
              ? prev
              : { ...prev, notifications: [n, ...prev.notifications] };
          }
          case 'Note': {
            const nt = payload as NoteItem;
            return prev.notes.some((x) => x.id === nt.id)
              ? prev
              : { ...prev, notes: [nt, ...prev.notes] };
          }
          case 'Employé': {
            const w = payload as Worker;
            return prev.workers.some((x) => x.id === w.id)
              ? prev
              : { ...prev, workers: [w, ...prev.workers] };
          }
          case 'Fournisseur': {
            const sp = payload as Supplier;
            return prev.suppliers.some((x) => x.id === sp.id)
              ? prev
              : { ...prev, suppliers: [sp, ...prev.suppliers] };
          }
          case 'Distributeur': {
            const ds = payload as Distributor;
            return prev.distributors.some((x) => x.id === ds.id)
              ? prev
              : { ...prev, distributors: [ds, ...prev.distributors] };
          }
          case 'Retour': {
            const rt = payload as ReturnRecord;
            return prev.returns.some((x) => x.id === rt.id)
              ? prev
              : { ...prev, returns: [rt, ...prev.returns] };
          }
          case 'Conseil': {
            const ad = payload as AdviceItem;
            const list = prev.adviceItems || [];
            return list.some((x) => x.id === ad.id)
              ? prev
              : { ...prev, adviceItems: [ad, ...list] };
          }
          default:
            return prev;
        }
      });
      setGlobalItems(removeGlobalTrashItem(entry.type, entry.id));
    }

    logTaskActivity(
      `Restauration ${entry.type} (Corbeille)`,
      `${currentUser?.name || 'Utilisateur'} a restauré ${entry.nom} (${entry.page})`
    );
    showToast(
      t(
        `✅ Restauré : ${entry.nom} (page ${entry.page})`,
        `✅ رجع: ${entry.nom} — غادي يبان عاود فصفحة ${entry.page}`,
        `✅ Restored: ${entry.nom} (${entry.page})`
      ),
      'success'
    );
  };

  const handlePermanentDelete = () => {
    if (!confirmPermanent) return;
    const target = confirmPermanent;
    if (target.source === 'product_legacy') {
      setProductItems(removeTrashItem(target.id));
    } else {
      setGlobalItems(removeGlobalTrashItem(target.type, target.id));
    }
    setConfirmPermanent(null);
    logTaskActivity(
      `Suppression Définitive ${target.type}`,
      `${currentUser?.name || 'Utilisateur'} a supprimé définitivement ${target.nom}`
    );
    showToast(
      t(
        `Supprimé définitivement : ${target.nom}`,
        `تمسح نهائيا: ${target.nom}`,
        `Permanently deleted: ${target.nom}`
      ),
      'info'
    );
  };

  const handleEmptyAll = () => {
    const count = allEntries.length;
    clearProductTrash();
    clearGlobalTrash();
    setProductItems([]);
    setGlobalItems([]);
    setConfirmEmptyAll(false);
    logTaskActivity(
      'Corbeille Globale Vidée',
      `${currentUser?.name || 'Utilisateur'} a vidé toute la corbeille (${count} élément(s))`
    );
    showToast(
      t(
        `Corbeille vidée (${count} élément(s) supprimé(s))`,
        `تم تفريغ سلة المحذوفات (${count} عنصر)`,
        `Trash emptied (${count} item(s) deleted)`
      ),
      'info'
    );
  };

  const typeBadgeClass = (type: TrashEntityType) => {
    switch (type) {
      case 'Produit':
        return 'bg-orange-100 text-orange-700';
      case 'Client':
        return 'bg-blue-100 text-blue-700';
      case 'Commande':
        return 'bg-violet-100 text-violet-700';
      case 'Vente':
        return 'bg-emerald-100 text-emerald-700';
      case 'Document':
        return 'bg-cyan-100 text-cyan-700';
      case 'Notification':
        return 'bg-amber-100 text-amber-700';
      case 'Note':
        return 'bg-slate-200 text-slate-700';
      case 'Employé':
        return 'bg-indigo-100 text-indigo-700';
      case 'Fournisseur':
        return 'bg-teal-100 text-teal-700';
      case 'Distributeur':
        return 'bg-pink-100 text-pink-700';
      case 'Retour':
        return 'bg-rose-100 text-rose-700';
      case 'Conseil':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-slate-200 text-slate-700';
    }
  };

  return (
    <div className="mx-card bg-white rounded-3xl border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2EAF4]">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-black text-lg text-[#0F2A4A] flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-red-600 shrink-0" />
              <span>{t('Corbeille globale — Éléments supprimés', 'Corbeille - جميع العناصر المحذوفة', 'Global Trash — Deleted Items')}</span>
            </h3>
            <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full text-xs font-bold tabular-nums">
              {allEntries.length}{' '}
              {t(allEntries.length > 1 ? 'éléments' : 'élément', 'عنصر', allEntries.length > 1 ? 'items' : 'item')}
            </span>
          </div>
          <p className="text-sm text-[#64748B]">
            {t(
              'Tous les éléments supprimés depuis Produits, Clients, Commandes, Ventes, Documents, Notifications et Notes restent ici.',
              'هنا كيبقاو كاع العناصر اللي مسحتي من جميع الصفحات، تقدر ترجعهم ولا تمسحهم نهائيا.',
              'Items deleted across Products, Clients, Orders, Sales, Documents, Notifications and Notes stay here.'
            )}
          </p>
        </div>

        {allEntries.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmEmptyAll(true)}
            className="px-4 py-2 rounded-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('Vider la corbeille', 'مسح كاع Corbeille', 'Empty trash')}</span>
          </button>
        )}
      </div>

      {/* Filter pills by type */}
      {allEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TYPES.map((tp) => {
            const cnt = tp === 'ALL' ? allEntries.length : countByType(tp);
            if (tp !== 'ALL' && cnt === 0) return null;
            return (
              <button
                key={tp}
                type="button"
                onClick={() => setFilterType(tp)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  filterType === tp
                    ? 'bg-[#0F2A4A] text-white'
                    : 'bg-[#F2F6FC] text-[#475569] hover:bg-[#E2EAF4]'
                }`}
              >
                <span>{tp === 'ALL' ? t('Tout', 'الكل', 'All') : tp}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${filterType === tp ? 'bg-white/20 text-white' : 'bg-white text-[#0F2A4A]'}`}>
                  {cnt}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl bg-[#F8FAFD] border border-dashed border-[#CBD5E1] space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <p className="text-sm font-bold text-[#0F2A4A]">
            {t('Corbeille vide ✅', 'Corbeille خاوية ✅', 'Trash is empty ✅')}
          </p>
          <p className="text-xs text-[#64748B]">
            {t(
              'Aucun élément supprimé dans cette catégorie.',
              'ما كاين حتى عنصر محذوف هنا.',
              'No deleted items in this category.'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((item) => (
            <div
              key={item.key}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8FAFD] p-3.5 rounded-2xl border border-[#E2EAF4]"
            >
              <div className="flex items-center gap-3 min-w-0">
                {item.image ? (
                  <div className="w-12 h-12 rounded-xl bg-white border border-[#E2EAF4] p-1 flex items-center justify-center shrink-0">
                    <ProductImage
                      src={item.image}
                      alt={item.nom}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#E2EAF4] flex items-center justify-center shrink-0 text-xs font-black text-[#0F2A4A]">
                    {item.type.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-sm text-[#0F2A4A] truncate">{item.nom}</p>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${typeBadgeClass(item.type)}`}>
                      {item.type} — {item.page}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] truncate mt-0.5">
                    {t('Supprimé le', 'تمسح فـ', 'Deleted on')}: <span className="tabular-nums">{item.dateSuppression}</span>
                    {item.subtitle ? ` · ${item.subtitle}` : ''}
                    {' · '}
                    ID: <span className="tabular-nums font-medium">{item.id}</span>
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {t('Par', 'من طرف', 'By')}: {item.deletedBy}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleRestore(item)}
                  className="bg-[#0F2A44] hover:bg-[#193d66] text-white px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('Restaurer', 'Restaurer / رجّعو', 'Restore')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPermanent(item)}
                  className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('Définitif', 'مسح نهائي', 'Permanent')}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(confirmPermanent)}
        variant="danger"
        title={t(
          '⚠️ Supprimer définitivement ?',
          '⚠️ واش متأكد بغيتي تمسح نهائيا؟',
          '⚠️ Delete permanently?'
        )}
        message={t(
          `Voulez-vous supprimer définitivement "${confirmPermanent?.nom || ''}" ? Cette action est irréversible.`,
          `واش متأكد بغيتي تمسح "${confirmPermanent?.nom || ''}" نهائيا؟ هادي ما كترجعش!`,
          `Permanently delete "${confirmPermanent?.nom || ''}"? This cannot be undone.`
        )}
        cancelLabel={t('Annuler', 'لا، خليّه', 'Cancel')}
        confirmLabel={t('Supprimer définitivement', 'اه، مسحو نهائيا', 'Delete permanently')}
        onCancel={() => setConfirmPermanent(null)}
        onConfirm={handlePermanentDelete}
      />

      <ConfirmActionModal
        open={confirmEmptyAll}
        variant="danger"
        title={t(
          '⚠️ Vider toute la corbeille ?',
          '⚠️ واش متأكد بغيتي تمسح كاع اللي فـ Corbeille نهائيا؟',
          '⚠️ Empty entire trash?'
        )}
        message={t(
          `Les ${allEntries.length} élément(s) de la corbeille seront supprimés définitivement. Cette action est irréversible.`,
          `غادي يتمسحو كاع ${allEntries.length} عنصر نهائيا. هادي ما كترجعش!`,
          `All ${allEntries.length} item(s) in the trash will be permanently deleted. This cannot be undone.`
        )}
        cancelLabel={t('Annuler', 'لا، خليهم', 'Cancel')}
        confirmLabel={t('Oui, vider la corbeille', 'اه، مسح الكل نهائيا', 'Yes, empty trash')}
        onCancel={() => setConfirmEmptyAll(false)}
        onConfirm={handleEmptyAll}
      />
    </div>
  );
};
