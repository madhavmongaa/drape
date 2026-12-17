import { useEffect, useRef, useState } from 'react';
import { ArchivePanel } from './components/ArchivePanel/ArchivePanel';
import { GarmentDetail } from './components/GarmentDetail/GarmentDetail';
import { TopBar, type AppMode, type AppTheme } from './components/TopBar/TopBar';
import { Button, Sheet, Toast } from './components/ui';
import { DEFAULT_ARCHIVE_FILTERS, type ArchiveFilters } from './lib/archiveFilter';
import { formatINR } from './lib/money';
import { processUploadBatch, type UploadProgress } from './lib/processUpload';
import { useStudio } from './store/useStudio';
import type { Garment } from './types';
import styles from './App.module.css';

function readInitialTheme(): AppTheme {
  try {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'darkroom' || attr === 'paper') return attr;
  } catch {
    // Ignore DOM read errors
  }
  return 'paper';
}

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function App() {
  const [mode, setMode] = useState<AppMode>('studio');
  const [theme, setTheme] = useState<AppTheme>(readInitialTheme);
  const [filters, setFilters] = useState<ArchiveFilters>(DEFAULT_ARCHIVE_FILTERS);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string | null>(null);
  const [mobileArchiveOpen, setMobileArchiveOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const init = useStudio((s) => s.init);
  const initialized = useStudio((s) => s.initialized);
  const storageBlocked = useStudio((s) => s.storageBlocked);
  const garments = useStudio((s) => s.garments);
  const looks = useStudio((s) => s.looks);
  const activeLookId = useStudio((s) => s.activeLookId);
  const upsertGarment = useStudio((s) => s.upsertGarment);
  const flush = useStudio((s) => s.flush);
  const deleteGarmentWithUndo = useStudio((s) => s.deleteGarmentWithUndo);
  const restoreDeletedGarment = useStudio((s) => s.restoreDeletedGarment);
  const addGarmentToActiveLook = useStudio((s) => s.addGarmentToActiveLook);
  const undo = useStudio((s) => s.undo);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('drape-theme', theme);
    } catch {
      // Storage unavailable
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (next: ToastState, durationMs = 6000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(next);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const handleUploadFiles = (files: File[]) => {
    void processUploadBatch(files, {
      onProgress: setUploadProgress,
      onGarmentReady: upsertGarment,
      onNotice: (message) => showToast({ message }),
    }).then(() => flush());
  };

  useEffect(() => {
    if (mode !== 'studio') return;
    const onPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const files: File[] = [];
      if (e.clipboardData?.files.length) {
        files.push(...Array.from(e.clipboardData.files));
      } else if (e.clipboardData?.items.length) {
        for (const item of Array.from(e.clipboardData.items)) {
          if (item.kind === 'file') {
            const f = item.getAsFile();
            if (f) files.push(f);
          }
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        handleUploadFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [mode]);

  const toggleTheme = () => setTheme((prev) => (prev === 'paper' ? 'darkroom' : 'paper'));

  const activeLook = looks.find((l) => l.id === activeLookId) ?? looks[0] ?? null;
  const activeTotal = activeLook
    ? activeLook.nodes.reduce((sum, node) => {
        if (node.type !== 'garment') return sum;
        const g = garments.find((item) => item.id === node.garmentId);
        return sum + (g?.price ?? 0);
      }, 0)
    : 0;

  const selectedGarment = garments.find((g) => g.id === selectedGarmentId) ?? null;

  const handleDeleteGarment = (garment: Garment) => {
    const snapshot = deleteGarmentWithUndo(garment.id);
    if (!snapshot) return;

    const lookInfo =
      snapshot.usedInLookNames.length > 0
        ? ` (removed from ${snapshot.usedInLookNames.join(', ')})`
        : '';

    showToast(
      {
        message: `Deleted "${garment.name}"${lookInfo}.`,
        actionLabel: 'Undo',
        onAction: () => {
          restoreDeletedGarment(snapshot);
          setToast(null);
        },
      },
      8000,
    );
  };

  const handleAddToBoard = (garment: Garment) => {
    const updatedLook = addGarmentToActiveLook(garment.id);
    if (!updatedLook) return;
    showToast({
      message: `Added "${garment.name}" to ${updatedLook.name}.`,
      actionLabel: 'Undo',
      onAction: () => {
        undo();
        setToast(null);
      },
    });
  };

  const handleStylePiece = (garment: Garment) => {
    showToast({
      message: `Stylist opens for "${garment.name}" in Phase 7.`,
    });
  };

  return (
    <div className={styles.shell}>
      <TopBar mode={mode} onModeChange={setMode} theme={theme} onToggleTheme={toggleTheme} />

      {storageBlocked ? (
        <div role="status" className={styles.storageBanner}>
          Browser storage is blocked. Changes stay in memory for this session.
        </div>
      ) : null}

      {mode === 'studio' ? (
        <main className={styles.studio}>
          <aside className={styles.archive} aria-label="Archive">
            <ArchivePanel
              garments={garments}
              initialized={initialized}
              filters={filters}
              uploadProgress={uploadProgress}
              onFiltersChange={setFilters}
              onClearFilters={() => setFilters(DEFAULT_ARCHIVE_FILTERS)}
              onOpenDetail={(g) => setSelectedGarmentId(g.id)}
              onAddToBoard={handleAddToBoard}
              onStylePiece={handleStylePiece}
              onUploadFiles={handleUploadFiles}
            />
          </aside>

          <section className={styles.boardArea} aria-label="Board">
            <div className={styles.boardPlaceholder}>
              <span className="display" style={{ fontSize: '40px' }} data-testid="active-look-name">
                {activeLook ? activeLook.name.toUpperCase() : 'LOOK 01'}
              </span>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--ink-2)' }} data-testid="active-look-meta">
                {activeLook
                  ? `${activeLook.format} · ${formatINR(activeTotal)}`
                  : `1080 × 1350 · ${formatINR(0)}`}
              </span>
            </div>

            <div className={styles.mobileBar}>
              <Button onClick={() => setMobileArchiveOpen(true)}>Archive ({garments.length})</Button>
            </div>
          </section>

          <aside className={styles.inspector} aria-label="Inspector">
            <h2 className={styles.sectionTitle}>Inspector</h2>
            <p className={styles.caption}>
              {looks.length} {looks.length === 1 ? 'look' : 'looks'} in store. Layer controls land in Phase 4.
            </p>
          </aside>
        </main>
      ) : (
        <main className={styles.lookbook} aria-label="Lookbook">
          <div className={styles.boardPlaceholder}>
            <h1 className={styles.sectionTitle}>Lookbook</h1>
            <p className={styles.caption}>Presentation slideshow lands in Phase 9.</p>
          </div>
        </main>
      )}

      <Sheet
        open={mobileArchiveOpen}
        onClose={() => setMobileArchiveOpen(false)}
        title="Archive"
      >
        <div className={styles.mobileSheetBody}>
          <ArchivePanel
            garments={garments}
            initialized={initialized}
            filters={filters}
            uploadProgress={uploadProgress}
            onFiltersChange={setFilters}
            onClearFilters={() => setFilters(DEFAULT_ARCHIVE_FILTERS)}
            onOpenDetail={(g) => {
              setMobileArchiveOpen(false);
              setSelectedGarmentId(g.id);
            }}
            onAddToBoard={handleAddToBoard}
            onStylePiece={handleStylePiece}
            onUploadFiles={handleUploadFiles}
            hideHeading
          />
        </div>
      </Sheet>

      <GarmentDetail
        garment={selectedGarment}
        onClose={() => setSelectedGarmentId(null)}
        onUpdate={upsertGarment}
        onDelete={handleDeleteGarment}
        onAddToBoard={handleAddToBoard}
        onStylePiece={handleStylePiece}
        onFilterColorFamily={(family) =>
          setFilters((prev) => ({
            ...prev,
            colorFamily: family,
          }))
        }
      />

      <Toast
        message={toast?.message ?? null}
        actionLabel={toast?.actionLabel}
        onAction={toast?.onAction}
      />
    </div>
  );
}

export default App;
