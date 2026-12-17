import { useEffect, useId, useState } from 'react';
import { applyCleanup, type CleanupMode } from '../../lib/cleanup';
import { deleteImage, getImage, putImage } from '../../store/db';
import { getImageUrl, releaseImage } from '../../store/imageCache';
import type { Garment } from '../../types';
import styles from './GarmentDetail.module.css';

interface CleanupSectionProps {
  garment: Garment;
  onUpdate: (next: Garment) => void;
}

const MODES: Array<{ value: CleanupMode; label: string }> = [
  { value: 'original', label: 'Original' },
  { value: 'framed', label: 'Framed' },
  { value: 'cutout', label: 'Cutout' },
];

export function CleanupSection({ garment, onUpdate }: CleanupSectionProps) {
  const sliderId = useId();
  const [tolerance, setTolerance] = useState(28);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [afterUrl, setAfterUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setWarning(null);
    void getImageUrl(garment.originalImageId).then((url) => {
      if (active) setOriginalUrl(url);
    });
    void getImageUrl(garment.imageId).then((url) => {
      if (active) setAfterUrl(url);
    });
    return () => {
      active = false;
    };
  }, [garment.id, garment.originalImageId, garment.imageId]);

  const runCleanup = async (mode: CleanupMode, nextTolerance = tolerance) => {
    setBusy(true);
    setWarning(null);
    try {
      const originalBlob = await getImage(garment.originalImageId);
      if (!originalBlob) {
        setWarning('Original photo is missing.');
        return;
      }

      if (mode === 'original') {
        if (garment.imageId !== garment.originalImageId) {
          const prevImg = garment.imageId;
          const prevThumb = garment.thumbId;
          const origRes = await applyCleanup(originalBlob, 'original', nextTolerance);
          const nextThumbId = `thumb-${garment.id}-${Date.now()}`;
          await putImage(nextThumbId, origRes.thumbBlob);

          onUpdate({
            ...garment,
            imageId: garment.originalImageId,
            thumbId: nextThumbId,
            imageW: origRes.width,
            imageH: origRes.height,
            cleanup: 'original',
          });

          setTimeout(() => {
            releaseImage(prevImg);
            releaseImage(prevThumb);
            void deleteImage(prevImg);
            void deleteImage(prevThumb);
          }, 1000);
        }
        return;
      }

      const result = await applyCleanup(originalBlob, mode, nextTolerance);
      if (!result.ok) {
        setWarning(result.warning ?? 'Needs a plainer background. Kept the original photo.');
        if (garment.cleanup !== 'original') {
          await runCleanup('original', nextTolerance);
        }
        return;
      }

      const stamp = Date.now();
      const nextImgId = `clean-${garment.id}-${stamp}`;
      const nextThumbId = `thumb-${garment.id}-${stamp}`;
      await putImage(nextImgId, result.fullBlob);
      await putImage(nextThumbId, result.thumbBlob);

      const prevImg = garment.imageId;
      const prevThumb = garment.thumbId;

      onUpdate({
        ...garment,
        imageId: nextImgId,
        thumbId: nextThumbId,
        imageW: result.width,
        imageH: result.height,
        cleanup: mode,
      });

      setTimeout(() => {
        if (prevImg !== garment.originalImageId) {
          releaseImage(prevImg);
          void deleteImage(prevImg);
        }
        if (prevThumb !== garment.originalImageId) {
          releaseImage(prevThumb);
          void deleteImage(prevThumb);
        }
      }, 1000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.section} data-testid="cleanup-section">
      <div className={styles.cleanupHeader}>
        <span className={styles.sectionLabel}>Photo cleanup</span>
        {busy ? <span className={styles.sourceText}>Processing…</span> : null}
      </div>

      <div className={styles.occasionRow} role="group" aria-label="Photo cleanup mode">
        {MODES.map(({ value, label }) => {
          const active = garment.cleanup === value;
          return (
            <button
              key={value}
              type="button"
              disabled={busy}
              aria-pressed={active}
              className={`${styles.occBtn} ${active ? styles.occBtnActive : ''}`}
              onClick={() => void runCleanup(value)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {garment.cleanup === 'cutout' ? (
        <div className={styles.sliderRow}>
          <label className={styles.sectionLabel} htmlFor={sliderId}>
            Tolerance ({tolerance})
          </label>
          <input
            id={sliderId}
            type="range"
            min={10}
            max={70}
            step={2}
            value={tolerance}
            disabled={busy}
            onChange={(e) => setTolerance(Number(e.target.value))}
            onMouseUp={() => void runCleanup('cutout', tolerance)}
            onTouchEnd={() => void runCleanup('cutout', tolerance)}
            onKeyUp={() => void runCleanup('cutout', tolerance)}
            className={styles.slider}
          />
        </div>
      ) : null}

      {warning ? (
        <p className={styles.warningText} role="status" data-testid="cleanup-warning">
          {warning}
        </p>
      ) : null}

      {garment.cleanup !== 'original' && originalUrl && afterUrl ? (
        <div className={styles.beforeAfter} data-testid="cleanup-preview">
          <div className={styles.previewPane}>
            <span className={styles.previewLabel}>Before</span>
            <img src={originalUrl} alt={`${garment.name} original`} className={styles.previewImg} />
          </div>
          <div className={styles.previewPane}>
            <span className={styles.previewLabel}>After</span>
            <img src={afterUrl} alt={`${garment.name} cleaned`} className={styles.previewImg} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
