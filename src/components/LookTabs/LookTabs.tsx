import { useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Look } from '../../types';
import { IconButton } from '../ui';
import styles from './LookTabs.module.css';

interface LookTabsProps {
  looks: Look[];
  activeLookId: string;
  onSelectLook: (id: string) => void;
  onCreateLook: () => void;
  onRenameLook: (id: string, name: string) => void;
  onDuplicateLook: (id: string) => void;
  onReorderLook: (id: string, delta: -1 | 1) => void;
  onDeleteLook: (id: string) => void;
}

export function LookTabs({
  looks,
  activeLookId,
  onSelectLook,
  onCreateLook,
  onRenameLook,
  onDuplicateLook,
  onReorderLook,
  onDeleteLook,
}: LookTabsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const sorted = [...looks].sort((a, b) => a.order - b.order);
  const activeIdx = sorted.findIndex((l) => l.id === activeLookId);

  const commitRename = () => {
    if (editingId && draftName.trim()) {
      onRenameLook(editingId, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className={styles.bar} data-testid="look-tabs">
      <div className={styles.tabs} role="tablist" aria-label="Looks">
        {sorted.map((look) => {
          const active = look.id === activeLookId;
          if (editingId === look.id) {
            return (
              <input
                key={look.id}
                type="text"
                autoFocus
                aria-label="Look name"
                className={styles.renameInput}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setEditingId(null);
                }}
              />
            );
          }

          return (
            <button
              key={look.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`${styles.tab} ${active ? styles.tabActive : ''}`}
              onClick={() => onSelectLook(look.id)}
              onDoubleClick={() => {
                setEditingId(look.id);
                setDraftName(look.name);
              }}
            >
              {look.name}
            </button>
          );
        })}

        <IconButton label="New look" onClick={onCreateLook}>
          <Plus size={16} strokeWidth={1.5} />
        </IconButton>
      </div>

      <div className={styles.actions}>
        <IconButton
          label="Rename look"
          onClick={() => {
            const cur = sorted[activeIdx];
            if (!cur) return;
            setEditingId(cur.id);
            setDraftName(cur.name);
          }}
        >
          <Pencil size={14} strokeWidth={1.5} />
        </IconButton>
        <IconButton label="Duplicate look" onClick={() => onDuplicateLook(activeLookId)}>
          <Copy size={14} strokeWidth={1.5} />
        </IconButton>
        <IconButton
          label="Move look left"
          disabled={activeIdx <= 0}
          onClick={() => onReorderLook(activeLookId, -1)}
        >
          <ChevronLeft size={14} strokeWidth={1.5} />
        </IconButton>
        <IconButton
          label="Move look right"
          disabled={activeIdx === -1 || activeIdx >= sorted.length - 1}
          onClick={() => onReorderLook(activeLookId, 1)}
        >
          <ChevronRight size={14} strokeWidth={1.5} />
        </IconButton>
        <IconButton
          label="Delete look"
          disabled={sorted.length <= 1}
          onClick={() => onDeleteLook(activeLookId)}
        >
          <Trash2 size={14} strokeWidth={1.5} />
        </IconButton>
      </div>
    </div>
  );
}
