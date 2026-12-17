import { useEffect, useId, useState } from 'react';
import { CATEGORIES, OCCASIONS, SILHOUETTES } from '../../../server/schemas';
import { getColorFamily, type ColorFamily } from '../../lib/colorFamily';
import { formatINR } from '../../lib/money';
import { getImageUrl } from '../../store/imageCache';
import type { Category, Garment, Occasion, Silhouette } from '../../types';
import { Button, Dialog, Field, Select, Sheet } from '../ui';
import { CleanupSection } from './CleanupSection';
import styles from './GarmentDetail.module.css';

interface GarmentDetailProps {
  garment: Garment | null;
  onClose: () => void;
  onUpdate: (next: Garment) => void;
  onDelete: (garment: Garment) => void;
  onAddToBoard: (garment: Garment) => void;
  onStylePiece: (garment: Garment) => void;
  onFilterColorFamily: (family: ColorFamily) => void;
}

function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isPhone;
}

function markEdited(editedFields: string[], field: string): string[] {
  return editedFields.includes(field) ? editedFields : [...editedFields, field];
}

export function GarmentDetail({
  garment,
  onClose,
  onUpdate,
  onDelete,
  onAddToBoard,
  onStylePiece,
  onFilterColorFamily,
}: GarmentDetailProps) {
  const isPhone = useIsPhone();
  const noteId = useId();
  const [src, setSrc] = useState<string | null>(null);
  const [photoState, setPhotoState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    if (!garment) {
      setSrc(null);
      return;
    }
    let active = true;
    setPhotoState('loading');
    void getImageUrl(garment.imageId).then((url) => {
      if (!active) return;
      if (url) {
        setSrc(url);
        setPhotoState('ready');
      } else {
        setSrc(null);
        setPhotoState('missing');
      }
    });
    return () => {
      active = false;
    };
  }, [garment?.imageId]);

  const updateField = <K extends keyof Garment>(field: K, value: Garment[K]) => {
    if (!garment) return;
    onUpdate({
      ...garment,
      [field]: value,
      editedFields: markEdited(garment.editedFields, String(field)),
    });
  };

  const toggleOccasion = (occ: Occasion) => {
    if (!garment) return;
    const exists = garment.occasions.includes(occ);
    if (exists && garment.occasions.length === 1) return;
    const next = exists
      ? garment.occasions.filter((item) => item !== occ)
      : [...garment.occasions, occ];
    updateField('occasions', next);
  };

  const content = garment ? (
    <div className={styles.layout} data-testid="garment-detail">
      <div className={styles.photoWell}>
        {photoState === 'ready' && src ? (
          <img
            src={src}
            alt={garment.name}
            className={styles.photo}
            onError={() => setPhotoState('missing')}
          />
        ) : photoState === 'missing' ? (
          <div className={styles.missingWell}>Photo missing</div>
        ) : (
          <div className={styles.missingWell}>Loading…</div>
        )}
      </div>

      <div className={styles.primaryActions}>
        <Button variant="primary" onClick={() => onAddToBoard(garment)}>
          Add to board
        </Button>
        <Button onClick={() => onStylePiece(garment)}>Style this piece</Button>
      </div>

      <CleanupSection garment={garment} onUpdate={onUpdate} />

      {garment.palette.length > 0 ? (
        <div className={styles.section}>
          <span className={styles.sectionLabel}>Palette (click a colour to filter)</span>
          <div className={styles.paletteRow}>
            {garment.palette.map((hex) => {
              const family = getColorFamily(hex);
              return (
                <button
                  key={hex}
                  type="button"
                  className={styles.swatchBtn}
                  onClick={() => {
                    onFilterColorFamily(family);
                    onClose();
                  }}
                  aria-label={`Filter archive by ${family} (${hex})`}
                  title={`Filter by ${family}`}
                >
                  <span className={styles.swatchDot} style={{ backgroundColor: hex }} />
                  <span className={styles.swatchHex}>{hex.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className={styles.formGrid}>
        <Field
          label="Name"
          value={garment.name}
          maxLength={60}
          onChange={(e) => updateField('name', e.target.value)}
        />

        <div className={styles.twoCol}>
          <Select
            label="Category"
            value={garment.category}
            onChange={(e) => updateField('category', e.target.value as Category)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>

          <Select
            label="Silhouette"
            value={garment.silhouette}
            onChange={(e) => updateField('silhouette', e.target.value as Silhouette)}
          >
            {SILHOUETTES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>

        <div className={styles.twoCol}>
          <Field
            label="Fabric"
            value={garment.fabricGuess}
            maxLength={60}
            onChange={(e) => updateField('fabricGuess', e.target.value)}
          />

          <Select
            label="Warmth"
            value={garment.warmth}
            onChange={(e) => updateField('warmth', e.target.value as Garment['warmth'])}
          >
            <option value="light">light</option>
            <option value="mid">mid</option>
            <option value="heavy">heavy</option>
          </Select>
        </div>

        <div className={styles.twoCol}>
          <Field
            label={garment.price !== null ? `Price (${formatINR(garment.price)})` : 'Price (INR)'}
            type="number"
            min={0}
            step={100}
            inputMode="numeric"
            className={styles.monoInput}
            value={garment.price ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              updateField('price', raw === '' ? null : Math.max(0, Math.round(Number(raw))));
            }}
          />

          <Field
            label="Fabric weight (GSM)"
            type="number"
            min={0}
            step={10}
            inputMode="numeric"
            className={styles.monoInput}
            value={garment.gsm ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              updateField('gsm', raw === '' ? null : Math.max(0, Math.round(Number(raw))));
            }}
          />
        </div>

        <div className={styles.section}>
          <span className={styles.sectionLabel}>Occasions</span>
          <div className={styles.occasionRow}>
            {OCCASIONS.map((occ) => {
              const active = garment.occasions.includes(occ);
              return (
                <button
                  key={occ}
                  type="button"
                  aria-pressed={active}
                  className={`${styles.occBtn} ${active ? styles.occBtnActive : ''}`}
                  onClick={() => toggleOccasion(occ)}
                >
                  {occ}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.section}>
          <label className={styles.sectionLabel} htmlFor={noteId}>
            Styling note
          </label>
          <textarea
            id={noteId}
            rows={2}
            maxLength={140}
            className={styles.textarea}
            value={garment.stylingNote}
            onChange={(e) => updateField('stylingNote', e.target.value)}
          />
        </div>
      </div>

      <div className={styles.footerRow}>
        <span className={styles.sourceText} data-testid="garment-tag-source">
          {garment.tagSource === 'starter'
            ? 'Starter archive'
            : garment.tagSource === 'gemini'
              ? 'Tagged by Gemini'
              : 'Tagged on this device · Check tags'}
        </span>
        <Button
          variant="danger"
          onClick={() => {
            onDelete(garment);
            onClose();
          }}
        >
          Delete
        </Button>
      </div>
    </div>
  ) : null;

  if (isPhone) {
    return (
      <Sheet open={garment !== null} onClose={onClose} title={garment?.name ?? 'Garment'}>
        {content}
      </Sheet>
    );
  }

  return (
    <Dialog open={garment !== null} onClose={onClose} title={garment?.name ?? 'Garment'}>
      {content}
    </Dialog>
  );
}
