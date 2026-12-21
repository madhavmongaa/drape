import { useMemo, useRef, useState } from 'react';
import { Plus, Search, Shirt, Upload, X } from 'lucide-react';
import { CATEGORIES, SILHOUETTES } from '../../../server/schemas';
import {
  filterGarments,
  getAvailableColorFamilies,
  hasActiveFilters,
  type ArchiveFilters,
} from '../../lib/archiveFilter';
import type { UploadProgress } from '../../lib/processUpload';
import type { Category, Garment, Silhouette } from '../../types';
import { GarmentTile } from '../ArchivePanel/GarmentTile';
import { Button } from '../ui';
import styles from './WardrobeView.module.css';

interface WardrobeViewProps {
  garments: Garment[];
  initialized: boolean;
  filters: ArchiveFilters;
  uploadProgress: UploadProgress | null;
  aiTaggingEnabled: boolean;
  onToggleAiTagging: (enabled: boolean) => void;
  onFiltersChange: (next: ArchiveFilters) => void;
  onClearFilters: () => void;
  onOpenDetail: (garment: Garment) => void;
  onAddToBoard: (garment: Garment) => void;
  onStylePiece: (garment: Garment) => void;
  onOpenStylist: () => void;
  onUploadFiles: (files: File[]) => void;
  onLoadSample: () => void;
}

const CATEGORY_OPTIONS: Array<Category | 'All'> = ['All', ...CATEGORIES];

export function WardrobeView({
  garments,
  initialized,
  filters,
  uploadProgress,
  aiTaggingEnabled,
  onToggleAiTagging,
  onFiltersChange,
  onClearFilters,
  onOpenDetail,
  onAddToBoard,
  onStylePiece,
  onOpenStylist,
  onUploadFiles,
  onLoadSample,
}: WardrobeViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const dragDepthRef = useRef(0);

  const availableColors = useMemo(() => getAvailableColorFamilies(garments), [garments]);
  const filtered = useMemo(() => filterGarments(garments, filters), [garments, filters]);
  const active = hasActiveFilters(filters);

  const triggerPicker = () => fileInputRef.current?.click();

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      multiple
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
      className={styles.hiddenInput}
      aria-label="Upload garment photos"
      data-testid="wardrobe-upload-input"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length > 0) onUploadFiles(files);
      }}
    />
  );

  const dropHandlers = {
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDraggingOver(true);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
    },
    onDragLeave: () => {
      if (dragDepthRef.current > 0) dragDepthRef.current -= 1;
      if (dragDepthRef.current === 0) setDraggingOver(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setDraggingOver(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) onUploadFiles(files);
    },
  };

  if (!initialized) {
    return (
      <main className={styles.emptyWrap} aria-label="Wardrobe">
        <p className={styles.subtext}>Loading wardrobe…</p>
      </main>
    );
  }

  if (garments.length === 0) {
    return (
      <main
        className={`${styles.emptyWrap} ${draggingOver ? styles.dragActive : ''}`}
        aria-label="Wardrobe"
        data-testid="wardrobe-onboarding"
        {...dropHandlers}
      >
        {fileInput}
        <div className={styles.emptyCard}>
          <h1 className={styles.heroTitle}>Put your clothes in</h1>
          <p className={styles.subtext}>
            Add photos of your jackets, tops, bottoms, and shoes. They stay saved on this device so
            you never have to scan them again.
          </p>

          {uploadProgress ? (
            <p className={styles.progressText} role="status" aria-live="polite">
              Adding {uploadProgress.current} of {uploadProgress.total}…
            </p>
          ) : null}

          <div className={styles.emptyPrimaryRow}>
            <Button variant="primary" className={styles.heroAddBtn} onClick={triggerPicker}>
              <Upload size={18} strokeWidth={1.5} aria-hidden="true" />
              <span>Add clothes</span>
            </Button>
          </div>
          <p className={styles.count}>
            Drop photos anywhere, paste with Cmd/Ctrl+V, or pick files
          </p>

          <label className={styles.aiToggle}>
            <input
              type="checkbox"
              checked={aiTaggingEnabled}
              onChange={(e) => onToggleAiTagging(e.target.checked)}
            />
            <span>Auto-tag uploaded clothes with Gemini</span>
          </label>

          <div className={styles.sampleRow}>
            <button
              type="button"
              disabled={loadingSample}
              className={styles.sampleLink}
              onClick={() => {
                setLoadingSample(true);
                onLoadSample();
              }}
            >
              {loadingSample ? 'Loading sample pieces…' : 'Or load 12 sample pieces to explore'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      className={`${styles.wardrobePage} ${draggingOver ? styles.dragActive : ''}`}
      aria-label="Wardrobe"
      data-testid="wardrobe-view"
      {...dropHandlers}
    >
      {fileInput}

      <div className={styles.topSection}>
        <div className={styles.headerRow}>
          <div>
            <h1 className={styles.pageTitle}>Your wardrobe</h1>
            <span className={styles.count} data-testid="wardrobe-count">
              {active ? `${filtered.length} of ${garments.length} pieces` : `${garments.length} ${garments.length === 1 ? 'piece' : 'pieces'}`}
            </span>
          </div>

          <div className={styles.desktopCtas}>
            <Button onClick={triggerPicker}>
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Add clothes</span>
            </Button>
            <Button variant="primary" onClick={onOpenStylist}>
              <Shirt size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Style an outfit</span>
            </Button>
          </div>
        </div>

        <div className={styles.filterBar}>
          <div className={styles.searchWrap}>
            <Search size={16} strokeWidth={1.5} className={styles.searchIcon} aria-hidden="true" />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
              placeholder="Search"
              aria-label="Search wardrobe"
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
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      category: selected && cat !== 'All' ? 'All' : cat,
                    })
                  }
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

            {active ? (
              <button type="button" className={styles.clearBtn} onClick={onClearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className={styles.gridScroll}>
        {uploadProgress ? (
          <p className={styles.progressText} role="status" aria-live="polite">
            Adding {uploadProgress.current} of {uploadProgress.total}…
          </p>
        ) : null}

        {filtered.length === 0 ? (
          <div className={styles.noMatchBox}>
            <p className={styles.subtext}>No garments match these filters</p>
            <Button onClick={onClearFilters}>Clear filters</Button>
          </div>
        ) : (
          <div className={styles.masonryGrid}>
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

      <div className={styles.mobileStickyBar}>
        <Button className={styles.mobileBtn} onClick={triggerPicker}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Add clothes</span>
        </Button>
        <Button variant="primary" className={styles.mobileBtn} onClick={onOpenStylist}>
          <Shirt size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Style outfit</span>
        </Button>
      </div>
    </main>
  );
}
