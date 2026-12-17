import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import { computeLookAutoPrice } from '../../lib/arrange';
import { exportLookToPng } from '../../lib/exportBoard';
import { formatINR } from '../../lib/money';
import { getLookPaletteSwatches } from '../../lib/nodeProps';
import type { Garment, Look, TextNode } from '../../types';
import { Button, IconButton } from '../ui';
import styles from './LookbookViewer.module.css';

interface LookbookViewerProps {
  looks: Look[];
  garments: Garment[];
  isShared: boolean;
  shareError: string | null;
  onBackToStudio: () => void;
  onCopyToStudio?: () => void;
  onNotice: (message: string) => void;
}

function getTextByRole(look: Look, role: TextNode['role']): string {
  const node = look.nodes.find((n): n is TextNode => n.type === 'text' && n.role === role);
  return node?.text ?? '';
}

export function LookbookViewer({
  looks,
  garments,
  isShared,
  shareError,
  onBackToStudio,
  onCopyToStudio,
  onNotice,
}: LookbookViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [renderedUrls, setRenderedUrls] = useState<Record<string, string>>({});

  const nonEmptyLooks = useMemo(
    () =>
      [...looks]
        .sort((a, b) => a.order - b.order)
        .filter((l) => l.nodes.some((n) => n.type === 'garment')),
    [looks],
  );

  const safeIndex = nonEmptyLooks.length > 0 ? Math.min(index, nonEmptyLooks.length - 1) : 0;
  const activeLook = nonEmptyLooks[safeIndex] ?? null;
  const nextLook = nonEmptyLooks.length > 1 ? nonEmptyLooks[(safeIndex + 1) % nonEmptyLooks.length] : null;

  // Render active look and preload next look in advance
  useEffect(() => {
    if (!activeLook) return;
    let cancelled = false;
    const targets = nextLook && nextLook.id !== activeLook.id ? [activeLook, nextLook] : [activeLook];

    void (async () => {
      for (const target of targets) {
        if (cancelled) return;
        const res = await exportLookToPng(target, garments, 1);
        if (cancelled) return;
        const url = URL.createObjectURL(res.blob);
        setRenderedUrls((prev) => {
          const old = prev[target.id];
          if (old) setTimeout(() => URL.revokeObjectURL(old), 500);
          return { ...prev, [target.id]: url };
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeLook, nextLook, garments]);

  // Keyboard arrow navigation
  useEffect(() => {
    if (nonEmptyLooks.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => (i - 1 + nonEmptyLooks.length) % nonEmptyLooks.length);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIndex((i) => (i + 1) % nonEmptyLooks.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nonEmptyLooks.length]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Fullscreen blocked by browser policy
    }
  };

  if (shareError) {
    return (
      <main className={styles.emptyWrap} aria-label="Lookbook" data-testid="lookbook-error">
        <div className={styles.emptyCard}>
          <h1 className={styles.emptyTitle}>Could not open shared lookbook</h1>
          <p className={styles.emptyBody}>{shareError}</p>
          <Button variant="primary" onClick={onBackToStudio}>
            Open Studio
          </Button>
        </div>
      </main>
    );
  }

  if (!activeLook) {
    return (
      <main className={styles.emptyWrap} aria-label="Lookbook" data-testid="lookbook-empty">
        <div className={styles.emptyCard}>
          <h1 className={styles.emptyTitle}>No finished looks yet</h1>
          <p className={styles.emptyBody}>
            Add garments to a board in Studio, or run the Stylist to build an outfit, then switch back to Lookbook.
          </p>
          <Button variant="primary" onClick={onBackToStudio}>
            Back to Studio
          </Button>
        </div>
      </main>
    );
  }

  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const boardGarments = activeLook.nodes
    .filter((n) => n.type === 'garment')
    .map((n) => garmentMap.get(n.garmentId))
    .filter((g): g is Garment => Boolean(g));
  const { total } = computeLookAutoPrice(activeLook, garments);
  const swatches = getLookPaletteSwatches(activeLook, garments, 5);

  const title = getTextByRole(activeLook, 'title') || activeLook.name;
  const season = getTextByRole(activeLook, 'season');
  const note = getTextByRole(activeLook, 'note');
  const boardSrc = renderedUrls[activeLook.id];

  return (
    <main
      ref={containerRef}
      className={styles.viewer}
      aria-label="Lookbook"
      data-testid="lookbook-viewer"
      onTouchStart={(e) => {
        touchStartX.current = e.changedTouches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || nonEmptyLooks.length <= 1) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        touchStartX.current = null;
        if (dx < -40) {
          setIndex((i) => (i + 1) % nonEmptyLooks.length);
        } else if (dx > 40) {
          setIndex((i) => (i - 1 + nonEmptyLooks.length) % nonEmptyLooks.length);
        }
      }}
    >
      {isShared ? (
        <div className={styles.sharedBanner} data-testid="shared-readonly-banner">
          <span>Shared lookbook (read-only)</span>
          {onCopyToStudio ? (
            <Button variant="primary" onClick={onCopyToStudio}>
              Make a copy in my Studio
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className={styles.split}>
        <section className={styles.stageArea}>
          <div className={styles.boardBox}>
            {boardSrc ? (
              <img
                src={boardSrc}
                alt={`${title} lookbook board`}
                className={styles.boardImg}
                data-testid="lookbook-board-img"
              />
            ) : (
              <div className={styles.loadingBoard}>Rendering look…</div>
            )}
          </div>

          <div className={styles.navBar}>
            <div className={styles.navControls}>
              <IconButton
                label="Previous look"
                disabled={nonEmptyLooks.length <= 1}
                onClick={() => setIndex((i) => (i - 1 + nonEmptyLooks.length) % nonEmptyLooks.length)}
              >
                <ChevronLeft size={18} strokeWidth={1.5} />
              </IconButton>
              <span className={styles.counter} data-testid="lookbook-counter">
                {safeIndex + 1} / {nonEmptyLooks.length}
              </span>
              <IconButton
                label="Next look"
                disabled={nonEmptyLooks.length <= 1}
                onClick={() => setIndex((i) => (i + 1) % nonEmptyLooks.length)}
              >
                <ChevronRight size={18} strokeWidth={1.5} />
              </IconButton>
            </div>

            <IconButton
              label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              onClick={() => void toggleFullscreen()}
            >
              {isFullscreen ? <Minimize2 size={16} strokeWidth={1.5} /> : <Maximize2 size={16} strokeWidth={1.5} />}
            </IconButton>
          </div>
        </section>

        <aside className={styles.details} aria-label="Look details">
          <div className={styles.detailsHeader}>
            <h1 className={styles.lookTitle} data-testid="lookbook-title">
              {title}
            </h1>
            {season ? <p className={styles.season}>{season}</p> : null}
          </div>

          {note ? <p className={styles.note}>{note}</p> : null}

          <div className={styles.garmentList}>
            {boardGarments.map((g, i) => (
              <div key={`${g.id}-${i}`} className={styles.garmentRow}>
                <span className={styles.garmentName}>{g.name}</span>
                <span className={styles.garmentPrice}>
                  {g.price !== null ? formatINR(g.price) : '—'}
                </span>
              </div>
            ))}
            <div className={styles.totalRow}>
              <span>Total</span>
              <span className={styles.garmentPrice}>{formatINR(total)}</span>
            </div>
          </div>

          {swatches.length > 0 ? (
            <div className={styles.paletteSection}>
              <span className={styles.paletteLabel}>Palette (click hex to copy)</span>
              <div className={styles.paletteStrip}>
                {swatches.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={styles.swatchBtn}
                    onClick={() => {
                      void navigator.clipboard?.writeText(hex.toUpperCase());
                      onNotice(`Copied ${hex.toUpperCase()}`);
                    }}
                    aria-label={`Copy ${hex.toUpperCase()}`}
                  >
                    <span className={styles.swatchBlock} style={{ backgroundColor: hex }} />
                    <span className={styles.swatchHex}>{hex.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
