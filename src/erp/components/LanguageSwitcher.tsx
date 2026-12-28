import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';
import { useApp } from '../store';
import { LANGUAGE_OPTIONS } from '../i18n';
import { Language } from '../types';

export const LanguageSwitcher: React.FC<{
  compact?: boolean;
  align?: 'left' | 'right' | 'auto';
}> = ({ compact = false, align = 'left' }) => {
  const { language, setLanguage, t } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const current = LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGE_OPTIONS;
    return LANGUAGE_OPTIONS.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.short.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q) ||
        opt.searchName.toLowerCase().includes(q)
    );
  }, [query]);

  const handleSelect = (code: Language) => {
    setLanguage(code);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={ref} dir="ltr" className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('Langue', 'اللغة', 'Language')}
        className={`rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/25 text-[#0F2A4A] font-semibold inline-flex items-center gap-0.5 sm:gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
          compact ? 'h-8 px-1.5 text-[11px]' : 'h-8 px-1.5 text-[11px] sm:h-10 sm:px-3 sm:text-[13px]'
        }`}
      >
        <span className="text-sm leading-none" aria-hidden="true">
          {current.flag}
        </span>
        <span>{current.short}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute top-full mt-2 w-64 max-w-[calc(100vw-24px)] rounded-xl bg-[#FFFFFF] border border-[#E2E8F0] shadow-[0_12px_32px_rgba(15,42,74,0.16)] overflow-hidden z-[70] ${
            align === 'right'
              ? 'right-0'
              : align === 'auto'
              ? 'right-0 lg:right-auto lg:left-0'
              : 'left-0'
          }`}
        >
          <div className="p-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Rechercher une langue...', 'ابحث عن لغة...', 'Search language...')}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] text-xs text-[#0F2A4A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF7A00] focus:ring-2 focus:ring-[#FF7A00]/15"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[#64748B]">
                {t('Aucune langue trouvée', 'لم يتم العثور على أي لغة', 'No language found')}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const active = opt.code === language;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => handleSelect(opt.code)}
                    className={`w-full px-3 py-2 text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FFF4E8] text-[#FF7A00] font-semibold'
                        : 'text-[#0F2A4A] hover:bg-[#F2F6FC] font-medium'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {opt.flag}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-[#64748B] font-normal">{opt.short}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#FF7A00]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
