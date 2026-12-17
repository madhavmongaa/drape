import { Moon, Share2, Sun, Download } from 'lucide-react';
import { Button, IconButton, Tabs, type TabOption } from '../ui';
import styles from './TopBar.module.css';

export type AppMode = 'studio' | 'lookbook';
export type AppTheme = 'paper' | 'darkroom';

interface TopBarProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  theme: AppTheme;
  onToggleTheme: () => void;
}

const MODE_TABS: TabOption<AppMode>[] = [
  { value: 'studio', label: 'Studio' },
  { value: 'lookbook', label: 'Lookbook' },
];

export function TopBar({ mode, onModeChange, theme, onToggleTheme }: TopBarProps) {
  const isDarkroom = theme === 'darkroom';

  return (
    <header className={styles.topbar}>
      <div className={styles.left}>
        <span className={styles.wordmark}>DRAPE</span>
        <Tabs options={MODE_TABS} value={mode} onChange={onModeChange} ariaLabel="App mode" />
      </div>

      <div className={styles.right}>
        <IconButton
          label={isDarkroom ? 'Switch to Paper theme' : 'Switch to Darkroom theme'}
          onClick={onToggleTheme}
        >
          {isDarkroom ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
        </IconButton>

        <Button variant="ghost" disabled aria-label="Share lookbook" title="Share (available once looks exist)">
          <Share2 size={16} strokeWidth={1.5} />
          <span className={styles.themeLabel}>Share</span>
        </Button>

        <Button variant="primary" disabled aria-label="Export PNG" title="Export (available once looks exist)">
          <Download size={16} strokeWidth={1.5} />
          <span className={styles.themeLabel}>Export</span>
        </Button>
      </div>
    </header>
  );
}
