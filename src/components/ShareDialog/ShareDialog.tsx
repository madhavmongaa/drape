import { useEffect, useRef, useState } from 'react';
import { Copy, Download, FolderOpen } from 'lucide-react';
import { exportDrapeFile, importDrapeFile } from '../../lib/drapeFile';
import { createShareUrl } from '../../lib/shareLink';
import type { Garment, Look } from '../../types';
import { Button, Dialog, Sheet } from '../ui';
import styles from './ShareDialog.module.css';

interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  garments: Garment[];
  looks: Look[];
  onImport: (garments: Garment[], looks: Look[]) => void;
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

export function ShareDialog({
  open,
  onClose,
  garments,
  looks,
  onImport,
  onNotice,
}: ShareDialogProps) {
  const isPhone = useIsPhone();
  const fileRef = useRef<HTMLInputElement>(null);
  const [shareInfo, setShareInfo] = useState<{
    url: string;
    length: number;
    tooLong: boolean;
    uploadedPhotoCount: number;
  } | null>(null);
  const [fileSizeText, setFileSizeText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nonEmptyCount = looks.filter((l) => l.nodes.some((n) => n.type === 'garment')).length;

  useEffect(() => {
    if (!open || nonEmptyCount === 0) {
      setShareInfo(null);
      return;
    }
    let cancelled = false;
    setErrorText(null);
    void createShareUrl(looks, garments, window.location.origin, window.location.pathname).then(
      (res) => {
        if (!cancelled) setShareInfo(res);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, looks, garments, nonEmptyCount]);

  const handleCopyLink = async () => {
    if (!shareInfo) return;
    try {
      await navigator.clipboard.writeText(shareInfo.url);
      onNotice('Share link copied.');
    } catch {
      onNotice('Could not access clipboard. Copy the link manually.');
    }
  };

  const handleSaveFile = async () => {
    setBusy(true);
    setErrorText(null);
    try {
      const res = await exportDrapeFile(garments, looks);
      setFileSizeText(formatBytes(res.sizeBytes));
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotice(`Saved ${res.filename} (${formatBytes(res.sizeBytes)}).`);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFile = async (file: File) => {
    setBusy(true);
    setErrorText(null);
    try {
      const result = await importDrapeFile(file, looks.length);
      if ('error' in result) {
        setErrorText(result.error);
        return;
      }
      onImport(result.garments, result.looks);
      onNotice(`Added ${result.garments.length} garments and ${result.looks.length} looks.`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const body = (
    <div className={styles.layout} data-testid="share-dialog">
      <div className={styles.section}>
        <h3 className={styles.heading}>Share lookbook link</h3>
        {nonEmptyCount === 0 ? (
          <p className={styles.caption}>Add garments to at least one look before sharing a link.</p>
        ) : shareInfo ? (
          <>
            {shareInfo.uploadedPhotoCount > 0 ? (
              <p className={styles.warning} data-testid="share-uploaded-warning">
                {shareInfo.uploadedPhotoCount}{' '}
                {shareInfo.uploadedPhotoCount === 1 ? 'uploaded photo' : 'uploaded photos'} can&apos;t
                travel in a link. They will show as colour blocks. Send the .drape.json file or a PNG
                to include them.
              </p>
            ) : null}
            {shareInfo.tooLong ? (
              <p className={styles.warning} data-testid="share-length-warning">
                This link is over 8,000 characters ({shareInfo.length}). Send the .drape.json file
                instead.
              </p>
            ) : null}
            <div className={styles.linkRow}>
              <input
                type="text"
                readOnly
                aria-label="Share link URL"
                className={styles.linkInput}
                value={shareInfo.url}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button variant="primary" onClick={() => void handleCopyLink()}>
                <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>Copy link</span>
              </Button>
            </div>
          </>
        ) : (
          <p className={styles.caption}>Preparing link…</p>
        )}
      </div>

      <div className={styles.section}>
        <h3 className={styles.heading}>Backup &amp; transfer (.drape.json)</h3>
        <p className={styles.caption}>
          Includes your full archive, looks, and uploaded photos. Opening a file adds to your
          existing archive.
        </p>

        {errorText ? (
          <p className={styles.errorText} role="status" data-testid="drape-file-error">
            {errorText}
          </p>
        ) : null}

        <input
          ref={fileRef}
          type="file"
          accept=".drape.json,.json,application/json"
          className={styles.hiddenInput}
          data-testid="drape-file-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void handleOpenFile(f);
          }}
        />

        <div className={styles.actions}>
          <Button disabled={busy} onClick={() => void handleSaveFile()}>
            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Save .drape.json{fileSizeText ? ` (${fileSizeText})` : ''}</span>
          </Button>
          <Button disabled={busy} onClick={() => fileRef.current?.click()}>
            <FolderOpen size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Open .drape.json</span>
          </Button>
        </div>
      </div>
    </div>
  );

  if (isPhone) {
    return (
      <Sheet open={open} onClose={onClose} title="Share & files">
        {body}
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Share & files">
      {body}
    </Dialog>
  );
}
