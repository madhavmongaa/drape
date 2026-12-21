import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArchivePanel } from './components/ArchivePanel/ArchivePanel';
import { BoardCanvas } from './components/BoardCanvas/BoardCanvas';
import { GarmentDetail } from './components/GarmentDetail/GarmentDetail';
import { Inspector } from './components/Inspector/Inspector';
import { LookTabs } from './components/LookTabs/LookTabs';
import { TopBar, type AppMode, type AppTheme } from './components/TopBar/TopBar';
import { WardrobeView } from './components/WardrobeView/WardrobeView';
import { Button, Sheet, Toast } from './components/ui';

const loadLookbookViewer = () => import('./components/LookbookViewer/LookbookViewer');
const loadExportSheet = () => import('./components/ExportSheet/ExportSheet');
const loadShareDialog = () => import('./components/ShareDialog/ShareDialog');
const loadStylistModal = () => import('./components/StylistModal/StylistModal');

const LookbookViewer = lazy(() => loadLookbookViewer().then((m) => ({ default: m.LookbookViewer })));
const ExportSheet = lazy(() => loadExportSheet().then((m) => ({ default: m.ExportSheet })));
const ShareDialog = lazy(() => loadShareDialog().then((m) => ({ default: m.ShareDialog })));
const StylistModal = lazy(() => loadStylistModal().then((m) => ({ default: m.StylistModal })));
import { mergeAiTags } from './lib/aiClient';
import { DEFAULT_ARCHIVE_FILTERS, type ArchiveFilters } from './lib/archiveFilter';
import { processUploadBatch, type UploadProgress } from './lib/processUpload';
import { parseShareHash } from './lib/shareLink';
import { useStudio } from './store/useStudio';
import type { Garment, Look } from './types';
import styles from './App.module.css';

function readInitialMode(): AppMode {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'lookbook' || window.location.hash.startsWith('#s=')) {
      return 'lookbook';
    }
    if (params.get('view') === 'studio') {
      return 'studio';
    }
  } catch {
    // Ignore URL errors
  }
  return 'wardrobe';
}

function readInitialTheme(): AppTheme {
  try {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'darkroom' || attr === 'paper') return attr;
  } catch {
    // Ignore DOM read errors
  }
  return 'paper';
}

function readAiTaggingEnabled(): boolean {
  try {
    return localStorage.getItem('drape-ai-tagging') !== 'false';
  } catch {
    return true;
  }
}
interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function App() {
  const [mode, setMode] = useState<AppMode>(readInitialMode);
  const [theme, setTheme] = useState<AppTheme>(readInitialTheme);
  const [filters, setFilters] = useState<ArchiveFilters>(DEFAULT_ARCHIVE_FILTERS);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [mobileArchiveOpen, setMobileArchiveOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [sharedData, setSharedData] = useState<{
    looks: Look[];
    garments: Garment[];
  } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [aiTaggingEnabled, setAiTaggingEnabled] = useState<boolean>(readAiTaggingEnabled);
  const [stylistState, setStylistState] = useState<{ open: boolean; anchorId: string | null }>({
    open: false,
    anchorId: null,
  });
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const init = useStudio((s) => s.init);
  const loadSampleWardrobe = useStudio((s) => s.loadSampleWardrobe);
  const initialized = useStudio((s) => s.initialized);
  const storageBlocked = useStudio((s) => s.storageBlocked);
  const garments = useStudio((s) => s.garments);
  const looks = useStudio((s) => s.looks);
  const activeLookId = useStudio((s) => s.activeLookId);
  const past = useStudio((s) => s.past);
  const future = useStudio((s) => s.future);

  const setActiveLookId = useStudio((s) => s.setActiveLookId);
  const upsertGarment = useStudio((s) => s.upsertGarment);
  const deleteGarmentWithUndo = useStudio((s) => s.deleteGarmentWithUndo);
  const restoreDeletedGarment = useStudio((s) => s.restoreDeletedGarment);
  const addGarmentToActiveLook = useStudio((s) => s.addGarmentToActiveLook);
  const updateNode = useStudio((s) => s.updateNode);
  const deleteNodes = useStudio((s) => s.deleteNodes);
  const duplicateNodes = useStudio((s) => s.duplicateNodes);
  const reorderNode = useStudio((s) => s.reorderNode);
  const setLookFormat = useStudio((s) => s.setLookFormat);
  const setLookBackground = useStudio((s) => s.setLookBackground);
  const arrangeLook = useStudio((s) => s.arrangeLook);
  const addTextSticker = useStudio((s) => s.addTextSticker);
  const addPaletteStrip = useStudio((s) => s.addPaletteStrip);
  const placeOutfitOnBoard = useStudio((s) => s.placeOutfitOnBoard);
  const importArchiveAndLooks = useStudio((s) => s.importArchiveAndLooks);
  const createLook = useStudio((s) => s.createLook);
  const renameLook = useStudio((s) => s.renameLook);
  const duplicateLook = useStudio((s) => s.duplicateLook);
  const reorderLook = useStudio((s) => s.reorderLook);
  const deleteLook = useStudio((s) => s.deleteLook);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const flush = useStudio((s) => s.flush);

  useEffect(() => {
    void init();
  }, [init]);

  // Prefetch secondary views once initialized and browser is idle so they work offline
  useEffect(() => {
    if (!initialized) return;
    const prefetch = () => {
      void loadLookbookViewer();
      void loadExportSheet();
      void loadShareDialog();
      void loadStylistModal();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(prefetch, 1200);
    return () => clearTimeout(timer);
  }, [initialized]);

  // Decode read-only shared link (#s=...) once starter garments are initialized and on hashchange
  useEffect(() => {
    if (!initialized) return;
    const starterGarments = garments.filter((g) => g.id.startsWith('starter-'));

    const loadFromHash = () => {
      if (!window.location.hash.startsWith('#s=')) return;
      setMode('lookbook');
      void parseShareHash(window.location.hash, starterGarments).then((res) => {
        if ('error' in res) {
          setShareError(res.error);
          setSharedData(null);
        } else {
          setShareError(null);
          setSharedData(res);
        }
      });
    };

    loadFromHash();
    window.addEventListener('hashchange', loadFromHash);
    return () => window.removeEventListener('hashchange', loadFromHash);
  }, [initialized, garments]);

  const handleModeChange = (nextMode: AppMode) => {
    setMode(nextMode);
    try {
      const url = new URL(window.location.href);
      if (nextMode === 'lookbook') {
        url.searchParams.set('view', 'lookbook');
      } else if (nextMode === 'studio') {
        url.searchParams.set('view', 'studio');
        url.hash = '';
        setSharedData(null);
        setShareError(null);
      } else {
        url.searchParams.delete('view');
        url.hash = '';
        setSharedData(null);
        setShareError(null);
      }
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history errors
    }
  };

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

  const activeLook = looks.find((l) => l.id === activeLookId) ?? looks[0] ?? null;

  // Clear stale node selection when look or nodes change
  useEffect(() => {
    if (!activeLook) {
      setSelectedNodeIds([]);
      return;
    }
    const valid = new Set(activeLook.nodes.map((n) => n.id));
    setSelectedNodeIds((prev) => prev.filter((id) => valid.has(id)));
  }, [activeLook]);

  const showToast = (next: ToastState, durationMs = 6000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(next);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const handleToggleAiTagging = (enabled: boolean) => {
    setAiTaggingEnabled(enabled);
    try {
      localStorage.setItem('drape-ai-tagging', String(enabled));
    } catch {
      // Storage unavailable
    }
  };

  const handleUploadFiles = (files: File[]) => {
    if (aiTaggingEnabled) {
      try {
        if (!localStorage.getItem('drape-ai-notice-seen')) {
          localStorage.setItem('drape-ai-notice-seen', '1');
          showToast({
            message: 'Photos are sent to Google Gemini for tagging. You can turn this off.',
          });
        }
      } catch {
        // Storage unavailable
      }
    }

    void processUploadBatch(files, {
      aiTaggingEnabled,
      onProgress: setUploadProgress,
      onGarmentReady: upsertGarment,
      onAiTagsReady: (garmentId, aiTags) => {
        const latest = useStudio.getState().garments.find((g) => g.id === garmentId);
        if (latest) {
          upsertGarment(mergeAiTags(latest, aiTags));
        }
      },
      onNotice: (message) => showToast({ message }),
    }).then(() => flush());
  };

  const uploadRef = useRef<(files: File[]) => void>(() => {});
  uploadRef.current = handleUploadFiles;

  // Global paste and file drop for image files in Wardrobe and Studio
  useEffect(() => {
    if (mode === 'lookbook') return;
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
        uploadRef.current(files);
      }
    };
    const onWindowDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    };
    const onWindowDrop = (e: DragEvent) => {
      if (e.defaultPrevented) return;
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length > 0) {
        e.preventDefault();
        uploadRef.current(files);
      }
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('drop', onWindowDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [mode]);

  // Board keyboard shortcuts
  useEffect(() => {
    if (mode !== 'studio' || !activeLook) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }

      const meta = e.metaKey || e.ctrlKey;

      if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (meta && e.key.toLowerCase() === 'd' && selectedNodeIds.length > 0) {
        e.preventDefault();
        const created = duplicateNodes(activeLook.id, selectedNodeIds);
        if (created.length > 0) setSelectedNodeIds(created);
        return;
      }

      if (e.key === 'Escape' && selectedNodeIds.length > 0) {
        e.preventDefault();
        setSelectedNodeIds([]);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeIds.length > 0) {
        e.preventDefault();
        deleteNodes(activeLook.id, selectedNodeIds);
        setSelectedNodeIds([]);
        return;
      }

      if (selectedNodeIds.length === 1) {
        const nodeId = selectedNodeIds[0];
        const node = activeLook.nodes.find((n) => n.id === nodeId);
        if (!node) return;

        if (e.key === '[') {
          e.preventDefault();
          reorderNode(activeLook.id, nodeId, 'backward');
          return;
        }
        if (e.key === ']') {
          e.preventDefault();
          reorderNode(activeLook.id, nodeId, 'forward');
          return;
        }

        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          updateNode(activeLook.id, nodeId, { x: node.x - step });
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          updateNode(activeLook.id, nodeId, { x: node.x + step });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          updateNode(activeLook.id, nodeId, { y: node.y - step });
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          updateNode(activeLook.id, nodeId, { y: node.y + step });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, activeLook, selectedNodeIds, undo, redo, duplicateNodes, deleteNodes, reorderNode, updateNode]);

  const toggleTheme = () => setTheme((prev) => (prev === 'paper' ? 'darkroom' : 'paper'));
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
    const last = updatedLook.nodes[updatedLook.nodes.length - 1];
    if (last) setSelectedNodeIds([last.id]);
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
    setSelectedGarmentId(null);
    setStylistState({ open: true, anchorId: garment.id });
  };

  const handleDeleteLook = (lookId: string) => {
    const target = looks.find((l) => l.id === lookId);
    if (!target || looks.length <= 1) return;
    deleteLook(lookId);
    showToast({
      message: `Deleted "${target.name}".`,
      actionLabel: 'Undo',
      onAction: () => {
        undo();
        setToast(null);
      },
    });
  };

  return (
    <div className={styles.shell}>
      <TopBar
        mode={mode}
        onModeChange={handleModeChange}
        theme={theme}
        onToggleTheme={toggleTheme}
        canShare={initialized && !sharedData}
        onShare={() => setShareOpen(true)}
        canExport={Boolean(activeLook) && !sharedData}
        onExport={() => setExportOpen(true)}
      />

      {storageBlocked ? (
        <div role="status" className={styles.storageBanner}>
          Browser storage is blocked. Changes stay in memory for this session.
        </div>
      ) : null}

      {mode === 'wardrobe' ? (
        <WardrobeView
          garments={garments}
          initialized={initialized}
          filters={filters}
          uploadProgress={uploadProgress}
          aiTaggingEnabled={aiTaggingEnabled}
          onToggleAiTagging={handleToggleAiTagging}
          onFiltersChange={setFilters}
          onClearFilters={() => setFilters(DEFAULT_ARCHIVE_FILTERS)}
          onOpenDetail={(g) => setSelectedGarmentId(g.id)}
          onAddToBoard={(g) => {
            handleAddToBoard(g);
            handleModeChange('studio');
          }}
          onStylePiece={handleStylePiece}
          onOpenStylist={() => setStylistState({ open: true, anchorId: null })}
          onUploadFiles={handleUploadFiles}
          onLoadSample={() => void loadSampleWardrobe()}
        />
      ) : mode === 'studio' ? (
        <main className={styles.studio}>
          <aside className={styles.archive} aria-label="Archive">
            <ArchivePanel
              garments={garments}
              initialized={initialized}
              filters={filters}
              uploadProgress={uploadProgress}
              aiTaggingEnabled={aiTaggingEnabled}
              onToggleAiTagging={handleToggleAiTagging}
              onFiltersChange={setFilters}
              onClearFilters={() => setFilters(DEFAULT_ARCHIVE_FILTERS)}
              onOpenDetail={(g) => setSelectedGarmentId(g.id)}
              onAddToBoard={handleAddToBoard}
              onStylePiece={handleStylePiece}
              onUploadFiles={handleUploadFiles}
            />
          </aside>

          <section className={styles.boardArea} aria-label="Board">
            {activeLook ? (
              <>
                <BoardCanvas
                  look={activeLook}
                  garments={garments}
                  selectedIds={selectedNodeIds}
                  snapEnabled={snapEnabled}
                  canUndo={past.length > 0}
                  canRedo={future.length > 0}
                  onSelectIds={setSelectedNodeIds}
                  onToggleSnap={() => setSnapEnabled((v) => !v)}
                  onFormatChange={(fmt) => setLookFormat(activeLook.id, fmt)}
                  onBackgroundChange={(bg) => setLookBackground(activeLook.id, bg)}
                  onArrange={(tpl) => arrangeLook(activeLook.id, tpl)}
                  onAddText={(role) => {
                    const id = addTextSticker(activeLook.id, role);
                    if (id) setSelectedNodeIds([id]);
                  }}
                  onAddPalette={() => {
                    const id = addPaletteStrip(activeLook.id);
                    if (id) setSelectedNodeIds([id]);
                  }}
                  onOpenStylist={() => setStylistState({ open: true, anchorId: null })}
                  onUndo={undo}
                  onRedo={redo}
                  onUpdateNode={(nodeId, patch) => updateNode(activeLook.id, nodeId, patch)}
                  onDropGarment={(garmentId, x, y) => {
                    const updated = addGarmentToActiveLook(garmentId, { x, y });
                    const last = updated?.nodes[updated.nodes.length - 1];
                    if (last) setSelectedNodeIds([last.id]);
                  }}
                />
                <LookTabs
                  looks={looks}
                  activeLookId={activeLook.id}
                  onSelectLook={setActiveLookId}
                  onCreateLook={() => createLook()}
                  onRenameLook={renameLook}
                  onDuplicateLook={(id) => duplicateLook(id)}
                  onReorderLook={reorderLook}
                  onDeleteLook={handleDeleteLook}
                />
              </>
            ) : (
              <div className={styles.boardPlaceholder}>
                <h1 className={styles.sectionTitle}>
                  {garments.length === 0 ? 'Add clothes first' : 'Start a look'}
                </h1>
                <p className={styles.caption}>
                  {garments.length === 0
                    ? 'Upload your clothes in Wardrobe, then style an outfit or arrange them here.'
                    : 'Let the Stylist build an outfit from your wardrobe, or start a blank board.'}
                </p>
                {garments.length === 0 ? (
                  <Button variant="primary" onClick={() => handleModeChange('wardrobe')}>
                    Go to Wardrobe
                  </Button>
                ) : (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Button variant="primary" onClick={() => setStylistState({ open: true, anchorId: null })}>
                      Style an outfit
                    </Button>
                    <Button onClick={() => createLook()}>New blank board</Button>
                  </div>
                )}
              </div>
            )}

            <div className={styles.mobileBar}>
              <Button onClick={() => setMobileArchiveOpen(true)}>Wardrobe ({garments.length})</Button>
              <Button onClick={() => setStylistState({ open: true, anchorId: null })}>Style</Button>
              <Button onClick={() => setMobileInspectorOpen(true)}>Layers</Button>
            </div>
          </section>

          <aside className={styles.inspector} aria-label="Inspector">
            {activeLook ? (
              <Inspector
                look={activeLook}
                garments={garments}
                selectedIds={selectedNodeIds}
                onSelectIds={setSelectedNodeIds}
                onUpdateNode={(nodeId, patch) => updateNode(activeLook.id, nodeId, patch)}
                onReorderNode={(nodeId, action) => reorderNode(activeLook.id, nodeId, action)}
                onDuplicateNodes={(ids) => {
                  const created = duplicateNodes(activeLook.id, ids);
                  if (created.length > 0) setSelectedNodeIds(created);
                }}
                onDeleteNodes={(ids) => {
                  deleteNodes(activeLook.id, ids);
                  setSelectedNodeIds([]);
                }}
              />
            ) : null}
          </aside>
        </main>
      ) : (
        <Suspense fallback={null}>
          <LookbookViewer
            looks={sharedData ? sharedData.looks : looks}
            garments={sharedData ? sharedData.garments : garments}
            isShared={Boolean(sharedData)}
            shareError={shareError}
            onBackToStudio={() => handleModeChange('studio')}
            onCopyToStudio={
              sharedData
                ? () => {
                    const newGarments = sharedData.garments.filter((g) => !g.id.startsWith('starter-'));
                    const newLooks = sharedData.looks.map((l, idx) => ({
                      ...structuredClone(l),
                      id: crypto.randomUUID(),
                      order: looks.length + idx,
                    }));
                    importArchiveAndLooks(newGarments, newLooks);
                    handleModeChange('studio');
                    showToast({ message: 'Copied shared lookbook to your Studio.' });
                  }
                : undefined
            }
            onNotice={(message) => showToast({ message })}
          />
        </Suspense>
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
            aiTaggingEnabled={aiTaggingEnabled}
            onToggleAiTagging={handleToggleAiTagging}
            onFiltersChange={setFilters}
            onClearFilters={() => setFilters(DEFAULT_ARCHIVE_FILTERS)}
            onOpenDetail={(g) => {
              setMobileArchiveOpen(false);
              setSelectedGarmentId(g.id);
            }}
            onAddToBoard={(g) => {
              handleAddToBoard(g);
              setMobileArchiveOpen(false);
            }}
            onStylePiece={handleStylePiece}
            onUploadFiles={handleUploadFiles}
            hideHeading
          />
        </div>
      </Sheet>

      <Sheet
        open={mobileInspectorOpen}
        onClose={() => setMobileInspectorOpen(false)}
        title="Inspector"
      >
        {activeLook ? (
          <div className={styles.mobileSheetBody}>
            <Inspector
              look={activeLook}
              garments={garments}
              selectedIds={selectedNodeIds}
              onSelectIds={setSelectedNodeIds}
              onUpdateNode={(nodeId, patch) => updateNode(activeLook.id, nodeId, patch)}
              onReorderNode={(nodeId, action) => reorderNode(activeLook.id, nodeId, action)}
              onDuplicateNodes={(ids) => {
                const created = duplicateNodes(activeLook.id, ids);
                if (created.length > 0) setSelectedNodeIds(created);
              }}
              onDeleteNodes={(ids) => {
                deleteNodes(activeLook.id, ids);
                setSelectedNodeIds([]);
              }}
            />
          </div>
        ) : null}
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

      <Suspense fallback={null}>
        <ShareDialog
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          garments={garments}
          looks={looks}
          onImport={importArchiveAndLooks}
          onNotice={(message) => showToast({ message })}
        />

        <ExportSheet
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          activeLook={activeLook}
          looks={looks}
          garments={garments}
          onNotice={(message) => showToast({ message })}
        />

        <StylistModal
          open={stylistState.open}
          initialAnchorId={stylistState.anchorId}
          garments={garments}
          onClose={() => setStylistState({ open: false, anchorId: null })}
          onPlaceOnBoard={(outfit, anchorId) => {
            const placed = placeOutfitOnBoard({
              title: outfit.title,
              pieces: outfit.pieces,
              reason: outfit.reason,
              anchorId,
            });
            handleModeChange('studio');
            showToast({
              message: `Outfit placed on ${placed.name}.`,
              actionLabel: 'Undo',
              onAction: () => {
                undo();
                setToast(null);
              },
            });
          }}
        />
      </Suspense>

      <Toast
        message={toast?.message ?? null}
        actionLabel={toast?.actionLabel}
        onAction={toast?.onAction}
      />
    </div>
  );
}

export default App;
