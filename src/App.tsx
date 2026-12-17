import { useEffect, useState } from 'react';
import { TopBar, type AppMode, type AppTheme } from './components/TopBar/TopBar';
import { formatINR } from './lib/money';
import { useStudio } from './store/useStudio';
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

export function App() {
  const [mode, setMode] = useState<AppMode>('studio');
  const [theme, setTheme] = useState<AppTheme>(readInitialTheme);

  const init = useStudio((s) => s.init);
  const initialized = useStudio((s) => s.initialized);
  const storageBlocked = useStudio((s) => s.storageBlocked);
  const garments = useStudio((s) => s.garments);
  const looks = useStudio((s) => s.looks);
  const activeLookId = useStudio((s) => s.activeLookId);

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

  const toggleTheme = () => setTheme((prev) => (prev === 'paper' ? 'darkroom' : 'paper'));

  const activeLook = looks.find((l) => l.id === activeLookId) ?? looks[0] ?? null;
  const activeTotal = activeLook
    ? activeLook.nodes.reduce((sum, node) => {
        if (node.type !== 'garment') return sum;
        const g = garments.find((item) => item.id === node.garmentId);
        return sum + (g?.price ?? 0);
      }, 0)
    : 0;

  return (
    <div className={styles.shell}>
      <TopBar mode={mode} onModeChange={setMode} theme={theme} onToggleTheme={toggleTheme} />

      {storageBlocked ? (
        <div
          role="status"
          style={{
            padding: 'var(--space-2) var(--space-4)',
            borderBottom: '1px solid var(--rule)',
            background: 'var(--bg-sunk)',
            fontSize: '12px',
            color: 'var(--ink-2)',
          }}
        >
          Browser storage is blocked. Changes stay in memory for this session.
        </div>
      ) : null}

      {mode === 'studio' ? (
        <main className={styles.studio}>
          <aside className={styles.archive} aria-label="Archive">
            <h1 className={styles.sectionTitle}>Archive</h1>
            <p className="mono" style={{ fontSize: '12px', color: 'var(--ink-2)' }} data-testid="archive-count">
              {initialized ? `${garments.length} garments` : 'Loading…'}
            </p>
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
    </div>
  );
}

export default App;
