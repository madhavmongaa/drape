import { useEffect, useState } from 'react';
import { TopBar, type AppMode, type AppTheme } from './components/TopBar/TopBar';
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

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('drape-theme', theme);
    } catch {
      // Storage unavailable
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'paper' ? 'darkroom' : 'paper'));

  return (
    <div className={styles.shell}>
      <TopBar mode={mode} onModeChange={setMode} theme={theme} onToggleTheme={toggleTheme} />

      {mode === 'studio' ? (
        <main className={styles.studio}>
          <aside className={styles.archive} aria-label="Archive">
            <h1 className={styles.sectionTitle}>Archive</h1>
            <p className={styles.caption}>Garments and filters land here in Phase 1–2.</p>
          </aside>

          <section className={styles.boardArea} aria-label="Board">
            <div className={styles.boardPlaceholder}>
              <span className="display" style={{ fontSize: '40px' }}>
                LOOK 01
              </span>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--ink-2)' }}>
                1080 × 1350 · ₹0
              </span>
            </div>
          </section>

          <aside className={styles.inspector} aria-label="Inspector">
            <h2 className={styles.sectionTitle}>Inspector</h2>
            <p className={styles.caption}>Layer and piece controls land here in Phase 4.</p>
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
