import { useEffect, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { exportLookToPng, type ExportedLookFile } from '../../lib/exportBoard';
import { SIZE } from '../../lib/layouts';
import type { Garment, Look } from '../../types';
import { Button, Dialog, Sheet } from '../ui';
import styles from './ExportSheet.module.css';

interface ExportSheetProps {
  open: boolean;
  onClose: () => void;
  activeLook: Look | null;
  looks: Look[];
  garments: Garment[];
  onNotice: (message: string) => void;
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportSheet({
  open,
  onClose,
  activeLook,
  looks,
  garments,
  onNotice,
}: ExportSheetProps) {
  const isPhone = useIsPhone();
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [scale, setScale] = useState<1 | 2>(1);
  const [preview, setPreview] = useState<ExportedLookFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !activeLook) {
      setPreview(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let cancelled = false;
    setBusy(true);
    void exportLookToPng(activeLook, garments, scale)
      .then((res) => {
        if (cancelled) return;
        setPreview(res);
        const url = URL.createObjectURL(res.blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeLook, garments, scale]);

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    preview !== null &&
    navigator.canShare({
      files: [new File([preview.blob], preview.filename, { type: 'image/png' })],
    });

  const handleExport = async () => {
    if (!activeLook) return;
    setBusy(true);
    try {
      if (scope === 'current') {
        const res = preview && preview.width === SIZE[activeLook.format].w * scale
          ? preview
          : await exportLookToPng(activeLook, garments, scale);
        triggerDownload(res.blob, res.filename);
        onNotice(`Exported ${res.filename}.`);
      } else {
        const sorted = [...looks].sort((a, b) => a.order - b.order);
        for (let i = 0; i < sorted.length; i++) {
          const res = await exportLookToPng(sorted[i], garments, scale);
          triggerDownload(res.blob, res.filename);
          if (i < sorted.length - 1) {
            await new Promise((r) => setTimeout(r, 250));
          }
        }
        onNotice(`Exported ${sorted.length} PNG files.`);
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!preview || !canShareFiles) return;
    try {
      const file = new File([preview.blob], preview.filename, { type: 'image/png' });
      await navigator.share({ files: [file], title: activeLook?.name ?? 'DRAPE Look' });
    } catch {
      // User cancelled share sheet
    }
  };

  const dims = activeLook ? SIZE[activeLook.format] : SIZE['4:5'];

  const body = activeLook ? (
    <div className={styles.layout} data-testid="export-sheet">
      <div className={styles.previewWell}>
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={`${activeLook.name} export preview`}
            className={styles.previewImg}
          />
        ) : (
          <div className={styles.loadingText}>Rendering preview…</div>
        )}
      </div>

      <div className={styles.metaRow} data-testid="export-meta">
        <span>
          {dims.w * scale} × {dims.h * scale} px
        </span>
        <span>{preview ? formatBytes(preview.blob.size) : '—'}</span>
      </div>

      {preview && preview.missingNames.length > 0 ? (
        <p className={styles.warningText} role="status" data-testid="export-missing-warning">
          Missing photo: {preview.missingNames.join(', ')}. You can still export without it.
        </p>
      ) : null}

      <div className={styles.controlsGrid}>
        <div className={styles.controlGroup}>
          <span className={styles.label}>Looks</span>
          <div className={styles.segRow}>
            <button
              type="button"
              aria-pressed={scope === 'current'}
              className={`${styles.segBtn} ${scope === 'current' ? styles.segBtnActive : ''}`}
              onClick={() => setScope('current')}
            >
              This look
            </button>
            <button
              type="button"
              disabled={looks.length <= 1}
              aria-pressed={scope === 'all'}
              className={`${styles.segBtn} ${scope === 'all' ? styles.segBtnActive : ''}`}
              onClick={() => setScope('all')}
            >
              All looks ({looks.length})
            </button>
          </div>
        </div>

        <div className={styles.controlGroup}>
          <span className={styles.label}>Resolution</span>
          <div className={styles.segRow}>
            <button
              type="button"
              aria-pressed={scale === 1}
              className={`${styles.segBtn} ${scale === 1 ? styles.segBtnActive : ''}`}
              onClick={() => setScale(1)}
            >
              1× ({dims.w}×{dims.h})
            </button>
            <button
              type="button"
              aria-pressed={scale === 2}
              className={`${styles.segBtn} ${scale === 2 ? styles.segBtnActive : ''}`}
              onClick={() => setScale(2)}
            >
              2× ({dims.w * 2}×{dims.h * 2})
            </button>
          </div>
        </div>
      </div>

      <div className={styles.actions}>
        <Button variant="primary" disabled={busy} onClick={() => void handleExport()}>
          <Download size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Export PNG</span>
        </Button>

        {canShareFiles && scope === 'current' ? (
          <Button disabled={busy} onClick={() => void handleShare()}>
            <Share2 size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Share image</span>
          </Button>
        ) : null}
      </div>
    </div>
  ) : null;

  if (isPhone) {
    return (
      <Sheet open={open} onClose={onClose} title="Export PNG">
        {body}
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Export PNG">
      {body}
    </Dialog>
  );
}
