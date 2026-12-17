import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Magnet, Redo2, Sparkles, Undo2 } from 'lucide-react';
import { getTemplateAvailability, TEMPLATE_META } from '../../lib/arrange';
import type { Format, TemplateId, TextRole } from '../../lib/layouts';
import type { Look } from '../../types';
import { IconButton } from '../ui';
import styles from './BoardCanvas.module.css';

interface BoardToolbarProps {
  format: Format;
  background: Look['background'];
  activeTemplate: TemplateId | null;
  pieceCount: number;
  snapEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onFormatChange: (format: Format) => void;
  onBackgroundChange: (bg: Look['background']) => void;
  onArrange: (templateId: TemplateId) => void;
  onAddText: (role: TextRole) => void;
  onAddPalette: () => void;
  onOpenStylist: () => void;
  onToggleSnap: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

function TemplateIcon({ id }: { id: TemplateId }) {
  return (
    <svg width="24" height="30" viewBox="0 0 24 30" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="23" height="29" stroke="currentColor" strokeOpacity="0.35" />
      {id === 'hero' ? (
        <>
          <rect x="2" y="5" width="13" height="19" fill="currentColor" fillOpacity="0.75" />
          <rect x="16.5" y="5" width="5.5" height="9" fill="currentColor" fillOpacity="0.45" />
          <rect x="16.5" y="15" width="5.5" height="9" fill="currentColor" fillOpacity="0.45" />
        </>
      ) : id === 'stack' ? (
        <>
          <rect x="2" y="2" width="12" height="7.5" fill="currentColor" fillOpacity="0.75" />
          <rect x="2" y="11" width="12" height="7.5" fill="currentColor" fillOpacity="0.55" />
          <rect x="2" y="20" width="12" height="7.5" fill="currentColor" fillOpacity="0.45" />
        </>
      ) : id === 'split' ? (
        <>
          <rect x="1" y="1" width="10.5" height="11.5" fill="currentColor" fillOpacity="0.75" />
          <rect x="12.5" y="1" width="10.5" height="11.5" fill="currentColor" fillOpacity="0.55" />
          <rect x="1" y="13.5" width="10.5" height="11.5" fill="currentColor" fillOpacity="0.55" />
          <rect x="12.5" y="13.5" width="10.5" height="11.5" fill="currentColor" fillOpacity="0.75" />
        </>
      ) : (
        <>
          <rect x="2" y="5" width="11" height="13" fill="currentColor" fillOpacity="0.75" />
          <rect x="12" y="3" width="9" height="10" fill="currentColor" fillOpacity="0.55" />
          <rect x="13" y="14" width="9" height="9" fill="currentColor" fillOpacity="0.45" />
          <rect x="3" y="17" width="9" height="7" fill="currentColor" fillOpacity="0.6" />
        </>
      )}
    </svg>
  );
}

const TEXT_ROLES: Array<{ role: TextRole; label: string }> = [
  { role: 'title', label: 'Title' },
  { role: 'season', label: 'Season' },
  { role: 'note', label: 'Stylist note' },
  { role: 'credit', label: 'Brand credit' },
  { role: 'price', label: 'Price' },
];

export function BoardToolbar({
  format,
  background,
  activeTemplate,
  pieceCount,
  snapEnabled,
  canUndo,
  canRedo,
  onFormatChange,
  onBackgroundChange,
  onArrange,
  onAddText,
  onAddPalette,
  onOpenStylist,
  onToggleSnap,
  onUndo,
  onRedo,
}: BoardToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'arrange' | 'text' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  return (
    <div className={styles.toolbar} ref={barRef}>
      <div className={styles.group}>
        <div className={styles.group} role="group" aria-label="Board format">
          {(['4:5', '16:9'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              aria-pressed={format === fmt}
              className={`${styles.toolBtn} ${format === fmt ? styles.toolBtnActive : ''}`}
              onClick={() => onFormatChange(fmt)}
            >
              {fmt}
            </button>
          ))}
        </div>

        <div className={styles.menuAnchor}>
          <button
            type="button"
            aria-expanded={openMenu === 'arrange'}
            className={styles.toolBtn}
            onClick={() => setOpenMenu((m) => (m === 'arrange' ? null : 'arrange'))}
          >
            <span>Arrange</span>
            <ChevronDown size={13} strokeWidth={1.5} aria-hidden="true" />
          </button>

          {openMenu === 'arrange' ? (
            <div className={styles.dropdown} role="menu" aria-label="Arrange templates">
              {TEMPLATE_META.map(({ id, label }) => {
                const { enabled, reason } = getTemplateAvailability(id, pieceCount);
                const selected = activeTemplate === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitem"
                    disabled={!enabled}
                    className={`${styles.menuItem} ${selected ? styles.menuItemActive : ''}`}
                    onClick={() => {
                      onArrange(id);
                      setOpenMenu(null);
                    }}
                  >
                    <TemplateIcon id={id} />
                    <span className={styles.menuText}>
                      <span>{label}</span>
                      {reason ? <span className={styles.menuReason}>{reason}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className={styles.menuAnchor}>
          <button
            type="button"
            aria-expanded={openMenu === 'text'}
            className={styles.toolBtn}
            onClick={() => setOpenMenu((m) => (m === 'text' ? null : 'text'))}
          >
            <span>Text</span>
            <ChevronDown size={13} strokeWidth={1.5} aria-hidden="true" />
          </button>

          {openMenu === 'text' ? (
            <div className={styles.dropdown} role="menu" aria-label="Add board elements">
              {TEXT_ROLES.map(({ role, label }) => (
                <button
                  key={role}
                  type="button"
                  role="menuitem"
                  className={styles.menuItemSimple}
                  onClick={() => {
                    onAddText(role);
                    setOpenMenu(null);
                  }}
                >
                  {label}
                </button>
              ))}
              <div className={styles.menuDivider} />
              <button
                type="button"
                role="menuitem"
                className={styles.menuItemSimple}
                onClick={() => {
                  onAddPalette();
                  setOpenMenu(null);
                }}
              >
                Palette strip
              </button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          className={styles.toolBtn}
          onClick={onOpenStylist}
          title="Open outfit stylist"
        >
          <Sparkles size={13} strokeWidth={1.5} aria-hidden="true" />
          <span>Style</span>
        </button>

        <button
          type="button"
          aria-label="Toggle board background"
          className={styles.toolBtn}
          onClick={() => onBackgroundChange(background === 'paper' ? 'dark' : 'paper')}
        >
          {background === 'paper' ? 'Paper board' : 'Dark board'}
        </button>
      </div>

      <div className={styles.group}>
        <button
          type="button"
          aria-pressed={snapEnabled}
          className={`${styles.toolBtn} ${snapEnabled ? styles.toolBtnActive : ''}`}
          onClick={onToggleSnap}
          title="Toggle snap guides"
        >
          <Magnet size={14} strokeWidth={1.5} aria-hidden="true" />
          <span>Snap</span>
        </button>

        <IconButton label="Undo" disabled={!canUndo} onClick={onUndo}>
          <Undo2 size={16} strokeWidth={1.5} />
        </IconButton>
        <IconButton label="Redo" disabled={!canRedo} onClick={onRedo}>
          <Redo2 size={16} strokeWidth={1.5} />
        </IconButton>
      </div>
    </div>
  );
}
