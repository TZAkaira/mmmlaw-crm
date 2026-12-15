import React from 'react';
import { Search } from 'lucide-react';
import { copy } from '@/shared/copy';

export interface ListFilterChip {
  value: string;
  label: string;
  count?: number;
}

interface ListPageHeaderProps {
  /** Optional page title rendered above the controls row. */
  title?: string;
  subtitle?: string;
  /** Primary filter chips rendered at the start of the controls row. */
  filters?: ListFilterChip[];
  activeFilter?: string;
  onFilterChange?: (value: string) => void;
  /** Controlled search value. Omit `onSearchChange` to hide the search box. */
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Extra controls (e.g. an "Add" button) rendered at the end of the row. */
  actions?: React.ReactNode;
  /** Secondary row rendered below the primary controls (e.g. status sub-filters). */
  secondary?: React.ReactNode;
  className?: string;
}

/**
 * Shared list-screen header. Renders filter chips (start) and search + actions
 * (end) on a single, RTL-aware line so there is no empty band at the top of the
 * page. Presentational only — each screen keeps its own state and data logic.
 */
export const ListPageHeader: React.FC<ListPageHeaderProps> = ({
  title,
  subtitle,
  filters,
  activeFilter,
  onFilterChange,
  search,
  onSearchChange,
  searchPlaceholder,
  actions,
  secondary,
  className,
}) => {
  const isRTL = copy.direction === 'rtl';
  const hasSearch = typeof onSearchChange === 'function';
  const hasFilters = Array.isArray(filters) && filters.length > 0;

  return (
    <div className={`space-y-4 ${className ?? ''}`}>
      {(title || subtitle) && (
        <div className="flex items-start justify-between gap-3">
          <div>
            {title && <h1 className="text-2xl font-bold text-[#1C1C1C]">{title}</h1>}
            {subtitle && <p className="text-[#6F6F6F] text-sm mt-1">{subtitle}</p>}
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {hasFilters ? (
          <div className="flex flex-wrap gap-2">
            {filters!.map((item) => {
              const isActive = item.value === activeFilter;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onFilterChange?.(item.value)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#0F3B2E] text-white'
                      : 'bg-white text-[#6F6F6F] border border-[#DDD6CC] hover:border-[#C6A85E]/50'
                  }`}
                >
                  {item.label}
                  {typeof item.count === 'number' && (
                    <span className="ms-1 opacity-70">({item.count})</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-3">
          {hasSearch && (
            <div className="relative">
              <Search
                className={`absolute ${isRTL ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#6F6F6F]`}
              />
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={search ?? ''}
                onChange={(event) => onSearchChange?.(event.target.value)}
                className={`w-64 md:w-72 h-12 ${isRTL ? 'pr-10 pl-4' : 'pl-10 pr-4'} bg-white rounded-xl border border-[#DDD6CC] focus:outline-none focus:ring-1 focus:ring-[#C6A85E] text-sm`}
              />
            </div>
          )}
          {actions}
        </div>
      </div>

      {secondary}
    </div>
  );
};

export default ListPageHeader;
