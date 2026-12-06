import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import { COUNTRIES } from '../data/countries';
import { CountryFlag } from './CountryFlag';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  countryName?: string;
  icon?: React.ReactNode;
  badge?: string;
  keywords?: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  minMenuWidth?: number;
  className?: string;
  emptyText?: string;
  prefixIcon?: React.ReactNode;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search options...',
  searchable,
  disabled = false,
  required = false,
  error,
  ariaLabel,
  size = 'md',
  align = 'left',
  minMenuWidth = 220,
  className = '',
  emptyText = 'No matching options found.',
  prefixIcon,
}: CustomSelectProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const closeTimerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
    openUpward: boolean;
  }>({
    top: 0,
    left: 0,
    width: 240,
    maxHeight: 300,
    openUpward: false,
  });

  const isSearchable = searchable ?? options.length > 7;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.description || ''} ${opt.badge || ''} ${opt.keywords || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  const updateCoords = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = isSearchable ? 330 : Math.min(300, Math.max(120, options.length * 44 + 16));
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUpward = spaceBelow < Math.min(estimatedHeight, 240) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(340, (openUpward ? spaceAbove : spaceBelow) - (isSearchable ? 52 : 12)));

    const vw = window.innerWidth;
    const width = Math.min(Math.max(rect.width, minMenuWidth), vw - 16);
    let left = align === 'right' ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(left, vw - width - 8));

    setCoords({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      left,
      width,
      maxHeight,
      openUpward,
    });
  };

  const openMenu = () => {
    if (disabled) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    updateCoords();
    setQuery('');
    const currentIdx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(currentIdx >= 0 ? currentIdx : Math.max(0, options.findIndex((o) => !o.disabled)));
    setClosing(false);
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    if (!open && !closing) return;
    setOpen(false);
    setClosing(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setClosing(false);
      closeTimerRef.current = null;
    }, 130);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Auto-focus search input on pointer-fine (desktop) devices when menu opens
  useEffect(() => {
    if (open && isSearchable) {
      const finePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;
      if (finePointer) {
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus({ preventScroll: true });
        });
      }
    }
  }, [open, isSearchable]);

  // Reset highlighted index when filtered list shrinks
  useEffect(() => {
    if (!open) return;
    if (filteredOptions.length === 0) {
      setActiveIndex(-1);
      return;
    }
    const selIdx = filteredOptions.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(selIdx >= 0 ? selIdx : Math.max(0, filteredOptions.findIndex((o) => !o.disabled)));
  }, [query, open]);

  // Scroll active option into view smoothly
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const node = optionRefs.current[activeIndex];
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  // Outside click, resize, and scroll tracking
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleWindowResize = () => updateCoords();
    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateCoords();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const moveHighlight = (delta: number) => {
    if (filteredOptions.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < filteredOptions.length; i++) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const selectOption = (opt: SelectOption | undefined) => {
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  const handleKeyNavigation = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveHighlight(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveHighlight(-1);
        break;
      case 'Home': {
        e.preventDefault();
        const firstIdx = filteredOptions.findIndex((o) => !o.disabled);
        if (firstIdx >= 0) setActiveIndex(firstIdx);
        break;
      }
      case 'End': {
        e.preventDefault();
        for (let i = filteredOptions.length - 1; i >= 0; i--) {
          if (!filteredOptions[i].disabled) {
            setActiveIndex(i);
            break;
          }
        }
        break;
      }
      case 'Enter':
        e.preventDefault();
        if (activeIndex >= 0 && filteredOptions[activeIndex]) {
          selectOption(filteredOptions[activeIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        // Quick first-letter jump when search bar is not shown
        if (!isSearchable && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const ch = e.key.toLowerCase();
          const idx = filteredOptions.findIndex(
            (o, i) => i > activeIndex && !o.disabled && o.label.toLowerCase().startsWith(ch)
          );
          const wrapped =
            idx >= 0
              ? idx
              : filteredOptions.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(ch));
          if (wrapped >= 0) setActiveIndex(wrapped);
        }
        break;
    }
  };

  const isMissingRequired = required && !value;
  const heightCls = size === 'sm' ? 'min-h-[38px] px-3 py-1.5 text-xs rounded-lg' : 'min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl';

  const mounted = open || closing;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-required={required}
        aria-invalid={Boolean(error)}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyNavigation}
        className={`w-full flex items-center justify-between gap-2.5 text-left transition-all duration-150 select-none backdrop-blur-md active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed ${heightCls} ${
          error
            ? 'bg-[#050814]/95 border border-rose-500/70 text-white shadow-[0_0_16px_rgba(244,63,94,0.2)]'
            : open
            ? 'bg-[#0A1024]/95 border border-[#00E5FF] text-white ring-2 ring-[#00E5FF]/20 shadow-[0_0_22px_rgba(0,229,255,0.22)]'
            : 'bg-[#050814]/90 border border-[#1E2D52] text-slate-100 hover:border-[#1D6FFF]/85 hover:bg-[#0A1024] hover:shadow-[0_0_16px_rgba(29,111,255,0.18)] focus-visible:outline-none focus-visible:border-[#00E5FF] focus-visible:ring-2 focus-visible:ring-[#00E5FF]/25'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0 flex-1">
          {selectedOption?.countryName ? (
            <CountryFlag country={selectedOption.countryName} className="w-5 h-3.5" />
          ) : selectedOption?.icon ? (
            <span className="text-[#00E5FF] shrink-0">{selectedOption.icon}</span>
          ) : prefixIcon ? (
            <span className="text-[#00E5FF] shrink-0">{prefixIcon}</span>
          ) : null}

          <span className={`truncate ${selectedOption ? 'text-white font-medium' : isMissingRequired ? 'text-slate-400' : 'text-slate-400'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#00E5FF]' : 'text-slate-400'
          }`}
        />
      </button>

      {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            onKeyDown={handleKeyNavigation}
            className={`rounded-xl bg-[#070D21]/95 backdrop-blur-xl border border-[#1D6FFF]/60 shadow-[0_22px_56px_rgba(0,0,0,0.85),0_0_28px_rgba(0,229,255,0.16)] overflow-hidden ${
              closing
                ? 'animate-dropdown-out pointer-events-none'
                : coords.openUpward
                ? 'animate-dropdown-in-up'
                : 'animate-dropdown-in'
            }`}
          >
            {/* Top Subtle Cyan Accent Hairline */}
            <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-[#00E5FF]/70 to-transparent" />

            {isSearchable && (
              <div className="p-2 border-b border-[#1E2D52]/90 bg-[#050814]/85">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-[#00E5FF] absolute left-3 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full pl-8 pr-8 py-2 rounded-lg bg-[#0A1024] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none focus:ring-1 focus:ring-[#00E5FF]/30 text-xs sm:text-sm text-white placeholder:text-slate-500"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus({ preventScroll: true });
                      }}
                      aria-label="Clear search"
                      className="absolute right-2 p-1 rounded text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={{ maxHeight: coords.maxHeight }}
              className="overflow-y-auto p-1.5 space-y-0.5 nextgen-scrollbar"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-400">{emptyText}</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      id={`${listboxId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => {
                        if (!opt.disabled) setActiveIndex(idx);
                      }}
                      onClick={() => selectOption(opt)}
                      className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2.5 text-left transition-all duration-100 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-[#00E5FF]/14 text-[#00E5FF] border border-[#00E5FF]/40 shadow-[0_0_16px_rgba(0,229,255,0.12)]'
                          : isActive
                          ? 'bg-[#1D6FFF]/22 text-white border border-[#1D6FFF]/50'
                          : 'text-slate-200 border border-transparent hover:bg-[#1D6FFF]/18 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 flex-1">
                        {opt.countryName ? (
                          <CountryFlag country={opt.countryName} className="w-5 h-3.5" />
                        ) : opt.icon ? (
                          <span className={`shrink-0 ${isSelected ? 'text-[#00E5FF]' : 'text-slate-400'}`}>
                            {opt.icon}
                          </span>
                        ) : null}

                        <span className="min-w-0 flex-1">
                          <span className="block text-xs sm:text-sm font-medium truncate">
                            {opt.label}
                          </span>
                          {opt.description && (
                            <span className="block text-[11px] text-slate-400 truncate mt-0.5">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>

                      <span className="flex items-center gap-2 shrink-0">
                        {opt.badge && (
                          <span className="text-[11px] font-mono text-slate-400">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-4 h-4 text-[#00E5FF] shrink-0" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export function CountrySelect({
  value,
  onChange,
  includeAllOption = false,
  allLabel = 'All Countries',
  availableCountries,
  placeholder = 'Select your country',
  required = false,
  error,
  ariaLabel = 'Country selection',
  size = 'md',
  className = '',
}: {
  value: string;
  onChange: (val: string) => void;
  includeAllOption?: boolean;
  allLabel?: string;
  availableCountries?: string[];
  placeholder?: string;
  required?: boolean;
  error?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const options = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [];
    if (includeAllOption) {
      list.push({
        value: '',
        label: allLabel,
        icon: <Globe className="w-4 h-4 text-[#00E5FF]" />,
        keywords: 'all global international',
      });
    }

    if (availableCountries && availableCountries.length > 0) {
      for (const name of availableCountries) {
        const meta = COUNTRIES.find((c) => c.name.toLowerCase() === name.toLowerCase());
        list.push({
          value: name,
          label: name,
          countryName: name,
          badge: meta?.code,
          keywords: meta ? `${meta.code} ${meta.region}` : '',
        });
      }
      return list;
    }

    for (const c of COUNTRIES) {
      list.push({
        value: c.name,
        label: c.name,
        countryName: c.name,
        badge: c.code,
        keywords: `${c.code} ${c.region}`,
      });
    }
    return list;
  }, [includeAllOption, allLabel, availableCountries]);

  return (
    <CustomSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={placeholder}
      searchPlaceholder="Search country name or code..."
      searchable
      required={required}
      error={error}
      ariaLabel={ariaLabel}
      size={size}
      className={className}
      emptyText="No matching country found."
    />
  );
}
