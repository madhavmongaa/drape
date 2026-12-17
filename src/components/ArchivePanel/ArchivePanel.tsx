import { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { CATEGORIES, SILHOUETTES } from '../../../server/schemas';
import {
  filterGarments,
  getAvailableColorFamilies,
  hasActiveFilters,
  type ArchiveFilters,
} from '../../lib/archiveFilter';
import type { Category, Garment, Silhouette } from '../../types';
import { GarmentTile } from './GarmentTile';
import styles from './ArchivePanel.module.css';

interface ArchivePanelProps {
  garments: Garment[];
  initialized: boolean;
  filters: ArchiveFilters;
  onFiltersChange: (next: ArchiveFilters) => void;
  onClearFilters: () => void;
  onOpenDetail: (garment: Garment) => void;
  onAddToBoard: (garment: Garment) => void;
  onStylePiece: (garment: Garment) => void;
  hideHeading?: boolean;
}

const CATEGORY_OPTIONS: Array<Category | 'All'> = ['All', ...CATEGORIES];

export function ArchivePanel({
  garments,
  initialized,
  filters,
  onFiltersChange,
  onClearFilters,
  onOpenDetail,
  onAddToBoard,
  onStylePiece,
  hideHeading = false,
}: ArchivePanelProps) {
  const availableColors = useMemo(() => getAvailableColorFamilies(garments), [garments]);
  const filtered = useMemo(() => filterGarments(garments, filters), [garments, filters]);
  const active = hasActiveFilters(filters);

  const countText = !initialized
    ? 'Loading…'
    : active
      ? `${filtered.length} of ${garments.length} garments`
      : `${garments.length} ${garments.length === 1 ? 'garment' : 'garments'}`;

  return (
    <div className={styles.panel}>
      <div className={styles.controls}>
        {!hideHeading ? (
          <div className={styles.headerRow}>
            <h1 className={styles.heading}>Archive</h1>
            <span className={styles.count} data-testid="archive-count">
              {countText}
            </span>
          </div>
        ) : (
          <div className={styles.headerRow}>
            <span className={styles.count} data-testid="archive-count">
              {countText}
            </span>
          </div>
        )}

        <div className={styles.searchWrap}>
          <Search size={16} strokeWidth={1.5} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
            placeholder="Search name, fabric, occasion"
            aria-label="Search archive"
            className={styles.searchInput}
          />
          {filters.query ? (
            <button
              type="button"
              className={styles.clearSearchBtn}
              aria-label="Clear search"
              onClick={() => onFiltersChange({ ...filters, query: '' })}
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          ) : null}
        </div>

        <div className={styles.categoryRow} role="tablist" aria-label="Filter by category">
          {CATEGORY_OPTIONS.map((cat) => {
            const selected = filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`${styles.catBtn} ${selected ? styles.catBtnActive : ''}`}
                onClick={() => onFiltersChange({ ...filters, category: cat })}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className={styles.subFilters}>
          <select
            aria-label="Filter by silhouette"
            className={styles.silhouetteSelect}
            value={filters.silhouette}
            onChange={(e) =>
              onFiltersChange({ ...filters, silhouette: e.target.value as Silhouette | 'All' })
            }
          >
            <option value="All">All silhouettes</option>
            {SILHOUETTES.map((sil) => (
              <option key={sil} value={sil}>
                {sil}
              </option>
            ))}
          </select>

          {active ? (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={onClearFilters}
            >
              Clear filters
            </button>
          ) : null}
        </div>

        {availableColors.length > 0 ? (
          <div className={styles.colorRow} role="group" aria-label="Filter by colour family">
            {availableColors.map(({ family, swatchHex }) => {
              const selected = filters.colorFamily === family;
              return (
                <button
                  key={family}
                  type="button"
                  className={`${styles.colorDot} ${selected ? styles.colorDotActive : ''}`}
                  style={{ backgroundColor: swatchHex }}
                  aria-label={`Filter by ${family}`}
                  aria-pressed={selected}
                  title={family}
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      colorFamily: selected ? null : family,
                    })
                  }
                />
              );
            })}
          </div>
        ) : null}
      </div>

      <div className={styles.scrollArea}>
        {!initialized ? null : garments.length === 0 ? (
          <div className={styles.emptyState} data-testid="archive-empty-wardrobe">
            <p className={styles.emptyTitle}>No garments in the archive.</p>
            <p className={styles.emptyBody}>
              Deleted pieces can be restored with Undo, or upload new photos in Phase 3.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyState} data-testid="archive-empty-results">
            <p className={styles.emptyTitle}>No garments match these filters.</p>
            <p className={styles.emptyBody}>
              Try clearing one of the category, silhouette, colour, or search filters.
            </p>
            <button type="button" className={styles.emptyClearBtn} onClick={onClearFilters}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className={styles.masonry} data-testid="archive-grid">
            {filtered.map((garment) => (
              <GarmentTile
                key={garment.id}
                garment={garment}
                onOpenDetail={onOpenDetail}
                onAddToBoard={onAddToBoard}
                onStylePiece={onStylePiece}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
