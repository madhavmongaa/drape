import { useEffect, useState } from 'react';
import { formatINR } from '../../lib/money';
import { getImageUrl } from '../../store/imageCache';
import type { Garment } from '../../types';
import styles from './ArchivePanel.module.css';

interface GarmentTileProps {
  garment: Garment;
  onOpenDetail: (garment: Garment) => void;
  onAddToBoard: (garment: Garment) => void;
  onStylePiece: (garment: Garment) => void;
}

export function GarmentTile({
  garment,
  onOpenDetail,
  onAddToBoard,
  onStylePiece,
}: GarmentTileProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    let active = true;
    setLoadState('loading');
    void getImageUrl(garment.thumbId).then((url) => {
      if (!active) return;
      if (url) {
        setSrc(url);
        setLoadState('ready');
      } else {
        setSrc(null);
        setLoadState('missing');
      }
    });
    return () => {
      active = false;
    };
  }, [garment.thumbId]);

  const ratio =
    garment.imageW > 0 && garment.imageH > 0 ? `${garment.imageW} / ${garment.imageH}` : '4 / 5';

  return (
    <article className={styles.tile} data-testid={`garment-tile-${garment.id}`}>
      <div
        className={styles.mediaWrap}
        style={{ aspectRatio: ratio }}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-drape-garment', garment.id);
          e.dataTransfer.effectAllowed = 'copy';
        }}
      >
        <button
          type="button"
          className={styles.tileTrigger}
          onClick={() => onOpenDetail(garment)}
          aria-label={`Open ${garment.name}`}
        >
          {loadState === 'ready' && src ? (
            <img
              src={src}
              alt={garment.name}
              className={styles.thumb}
              loading="lazy"
              decoding="async"
              onError={() => setLoadState('missing')}
            />
          ) : loadState === 'missing' ? (
            <div className={styles.missingWell} data-testid="photo-missing">
              <span>Photo missing</span>
            </div>
          ) : (
            <div className={styles.loadingWell} aria-hidden="true" />
          )}
        </button>

        <div className={styles.hoverActions}>
          <button
            type="button"
            className={styles.actionBtnPrimary}
            onClick={() => onAddToBoard(garment)}
          >
            Add to board
          </button>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => onStylePiece(garment)}
          >
            Style this piece
          </button>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => onOpenDetail(garment)}
          >
            Edit
          </button>
        </div>
      </div>

      <button
        type="button"
        className={styles.metaBtn}
        onClick={() => onOpenDetail(garment)}
      >
        <span className={styles.garmentName}>{garment.name}</span>
        <span className={styles.garmentPrice}>
          {garment.price !== null ? formatINR(garment.price) : '—'}
        </span>
      </button>
    </article>
  );
}
