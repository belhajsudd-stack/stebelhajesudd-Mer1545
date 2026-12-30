import React, { useEffect, useState } from 'react';
import {
  Plus,
  FileText,
  Package,
  UserPlus,
  Truck,
  HardHat,
  Wallet,
  PackagePlus,
  StickyNote,
} from 'lucide-react';
import { useApp } from '../store';
import { PageId } from '../types';

export const QUICK_ADD_QUERY = '__QUICK_ADD__';

interface QuickAddItem {
  id: string;
  page: PageId;
  label: string;
  subtitle?: string;
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  iconColor: string;
}

const QUICK_ADD_ITEMS: QuickAddItem[] = [
  {
    id: 'doc',
    page: 'documents',
    label: 'Nouveau Document',
    subtitle: 'Devis / Facture / BL / Avoir / Bon Commande',
    icon: FileText,
    iconBg: 'bg-orange-50',
    iconColor: 'text-[#F97316]',
  },
  {
    id: 'product',
    page: 'products',
    label: 'Nouveau Produit',
    icon: Package,
    iconBg: 'bg-blue-50',
    iconColor: 'text-[#0F2A4A]',
  },
  {
    id: 'client',
    page: 'clients',
    label: 'Nouveau Client',
    icon: UserPlus,
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-600',
  },
  {
    id: 'supplier',
    page: 'suppliers',
    label: 'Nouveau Fournisseur',
    icon: Truck,
    iconBg: 'bg-indigo-50',
    iconColor: 'text-indigo-600',
  },
  {
    id: 'worker',
    page: 'workers',
    label: 'Nouvel Employé / Ouvrier',
    icon: HardHat,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
  },
  {
    id: 'expense',
    page: 'expenses',
    label: 'Nouvelle Dépense / Charge',
    icon: Wallet,
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
  },
  {
    id: 'stock-in',
    page: 'stock',
    label: 'Nouvelle Entrée Stock',
    icon: PackagePlus,
    iconBg: 'bg-sky-50',
    iconColor: 'text-sky-600',
  },
  {
    id: 'note',
    page: 'notes',
    label: 'Nouvelle Note / Tâche',
    icon: StickyNote,
    iconBg: 'bg-violet-50',
    iconColor: 'text-violet-600',
  },
];

export const GlobalQuickAddButton: React.FC = () => {
  const { activePage, canAccessPage, setActivePage, setFocusTarget, registerBackInterceptor } = useApp();
  const [open, setOpen] = useState(false);

  const visibleItems = QUICK_ADD_ITEMS.filter((item) => canAccessPage(item.page));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    return registerBackInterceptor(() => {
      if (open) {
        setOpen(false);
        return true;
      }
      return false;
    });
  }, [registerBackInterceptor, open]);

  if (
    activePage === 'backup' ||
    activePage === 'printing' ||
    activePage === 'settings' ||
    activePage === 'notifications' ||
    activePage === 'audit' ||
    visibleItems.length === 0
  )
    return null;

  const handleSelect = (item: QuickAddItem) => {
    setOpen(false);
    setActivePage(item.page);
    setFocusTarget({ page: item.page, query: QUICK_ADD_QUERY });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {open && (
        <div
          onClick={() => setOpen(false)}
          aria-hidden="true"
          className="no-print fixed inset-0 z-[45] bg-[#0F172A]/20 backdrop-blur-[1px]"
        />
      )}

      <div className="no-print fixed right-4 sm:right-6 bottom-20 lg:bottom-6 z-[46] flex flex-col items-end gap-3">
        {open && (
          <div
            role="menu"
            aria-label="Que voulez-vous ajouter ?"
            className="w-[300px] sm:w-[320px] max-w-[calc(100vw-32px)] max-h-[calc(100dvh-180px)] overflow-y-auto rounded-2xl bg-white dark:bg-[#163063] border border-[#E5EBF2] dark:border-white/15 shadow-[0_18px_50px_rgba(15,42,74,0.18)] p-2"
          >
            <div className="px-3 pt-2 pb-2.5 border-b border-[#EEF2F6] dark:border-white/10">
              <div className="text-[14px] font-bold text-[#0F2A4A] dark:text-white">
                Que voulez-vous ajouter ?
              </div>
            </div>

            <div className="py-1.5 space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelect(item)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-start hover:bg-[#F8FAFD] dark:hover:bg-white/10 active:bg-[#FFF4E8] transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-9 h-9 rounded-full ${item.iconBg} ${item.iconColor} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[#0F2A4A] dark:text-white leading-snug">
                        {item.label}
                      </span>
                      {item.subtitle && (
                        <span className="block text-[11px] text-[#64748B] dark:text-slate-300 leading-tight truncate">
                          {item.subtitle}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (activePage === 'price-review') {
              setOpen(false);
              setFocusTarget({ page: 'price-review', query: QUICK_ADD_QUERY });
              return;
            }
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          aria-label={
            activePage === 'price-review'
              ? 'Nouvelle révision de prix'
              : open
                ? 'Fermer le menu d’ajout rapide'
                : 'Ajout rapide'
          }
          title={activePage === 'price-review' ? 'Nouvelle Révision' : 'Ajout rapide'}
          className="w-[60px] h-[60px] rounded-full bg-[#F97316] text-white shadow-[0_10px_28px_rgba(249,115,22,0.42)] hover:brightness-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
        >
          <Plus
            className={`w-7 h-7 stroke-[2.5] transition-transform duration-200 ${
              open ? 'rotate-45' : ''
            }`}
          />
        </button>
      </div>
    </>
  );
};
