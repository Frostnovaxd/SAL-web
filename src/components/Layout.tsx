import { Link, NavLink, Outlet } from 'react-router';
import { salConfig, type SalConfig } from '../config';
import { useTheme } from '../hooks/useTheme';
import { getCheckpointUrl } from '../utils/tlog';
import styles from './Layout.module.css';

interface LayoutProps {
  config?: SalConfig;
}

export function Layout({ config = salConfig }: LayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const hasGateway = Boolean(config.gatewayUrl);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brandGroup}>
            <Link to="/" className={styles.brand}>
              <span className={styles.logoMark} aria-hidden="true">
                SAL
              </span>
              <span className={styles.brandText}>
                <span className={styles.brandTitle}>Software Authenticity Ledger</span>
                <span className={styles.brandOrigin}>{config.origin}</span>
              </span>
            </Link>
          </div>

          <nav className={styles.nav} aria-label="Primary">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
            >
              Explorer
            </NavLink>
            <NavLink
              to="/graph"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
            >
              Graph
            </NavLink>
            <NavLink
              to="/folksonomy"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
            >
              Folksonomy
            </NavLink>
            <NavLink
              to="/connect"
              className={({ isActive }) => `${styles.navLink} ${isActive ? styles.active : ''}`}
            >
              Connect &amp; CLI
            </NavLink>
            {hasGateway && (
              <a
                href={config.gatewayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.gatewayLink}
              >
                Submit via Web ↗
              </a>
            )}
            <button
              type="button"
              className={styles.themeToggle}
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
              <span className={styles.themeLabel}>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerMeta}>
            <span>
              <strong>SAL-web</strong> — Read-only transparency log explorer (Apache-2.0)
            </span>
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
            <span className="mono">{config.origin}</span>
          </div>
          <div className={styles.footerLinks}>
            <a href={getCheckpointUrl(config.logUrl)} target="_blank" rel="noopener noreferrer">
              Checkpoint ↗
            </a>
            <a href="/.well-known/sal-config.json" target="_blank" rel="noopener noreferrer">
              sal-config.json
            </a>
            <Link to="/connect">MCP &amp; CLI</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
