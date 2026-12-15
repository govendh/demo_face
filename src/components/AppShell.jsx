import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, Package, Receipt, ScrollText, X } from 'lucide-react';
import { APP_CONFIG, NAV_ITEMS } from '../config/appConfig.js';
import { fetchSystemHealth } from '../services/healthService.js';
import './AppShell.css';

const NAV_ICONS = {
  '/products': Package,
  '/billing': Receipt,
  '/bills': ScrollText,
};

function AppShell({ children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [storageMode, setStorageMode] = useState('');
  const location = useLocation();

  useEffect(() => {
    let active = true;
    fetchSystemHealth()
      .then((health) => {
        if (active) {
          setStorageMode(health?.storageMode || '');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const currentNav =
    NAV_ITEMS.find((item) => location.pathname.startsWith(item.path)) ||
    NAV_ITEMS[0];

  function handleCloseMobileNav() {
    setMobileNavOpen(false);
  }

  return (
    <div className="app-shell">
      {mobileNavOpen && (
        <button
          type="button"
          className="mobile-backdrop"
          aria-label="Close navigation menu"
          onClick={handleCloseMobileNav}
        />
      )}

      <aside
        className={`app-sidebar ${mobileNavOpen ? 'app-sidebar-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-brand">
          <Link
            to="/products"
            className="sidebar-brand-title"
            onClick={handleCloseMobileNav}
          >
            {APP_CONFIG.APP_NAME}
          </Link>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.path] || Package;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={handleCloseMobileNav}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                }
              >
                <span className="sidebar-link-inner">
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <span>GST Rate: {APP_CONFIG.DEFAULT_GST_RATE}%</span>
          <span>Low Stock Rule: &lt; {APP_CONFIG.LOW_STOCK_THRESHOLD} units</span>
          {storageMode && (
            <span>
              Storage: {storageMode === 'mongodb' ? 'MongoDB Atlas' : 'Local Persistent Store'}
            </span>
          )}
        </div>
      </aside>

      <div className="app-workspace">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen((prev) => !prev)}
            >
              {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <div className="topbar-breadcrumb">
              <span className="topbar-breadcrumb-parent">Counter Operations</span>
              <span className="topbar-breadcrumb-parent" aria-hidden="true">/</span>
              <span className="topbar-breadcrumb-current">
                {currentNav.label}
              </span>
            </div>
          </div>

          <Link to="/billing" className="btn btn-primary">
            New Bill
          </Link>
        </header>

        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}

export default AppShell;
