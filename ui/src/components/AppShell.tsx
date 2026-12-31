import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './icons';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Left menu, top to bottom. Check My Understanding sits at the bottom, outside the groups. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Project',
    items: [
      { to: '/', label: 'Overview', icon: 'dashboard', end: true },
      { to: '/api', label: 'API reference', icon: 'api' },
    ],
  },
  {
    id: 'kb',
    label: 'Knowledge Base',
    items: [
      { to: '/kb/glossary', label: 'Term glossary', icon: 'glossary' },
      { to: '/kb/about', label: 'About this Project', icon: 'about' },
      { to: '/kb/tools', label: 'Tools & Frameworks', icon: 'tools' },
      { to: '/kb/code', label: 'Code explainer', icon: 'code' },
    ],
  },
];

export const LEARN_ITEM: NavItem = { to: '/learn', label: 'Check My Understanding', icon: 'learn' };

export function AppShell() {
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" id="primary-nav" aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="agents" size={20} />
          </span>
          <div>
            <strong>Approval Workflows</strong>
            <span className="brand-sub">ch20 · approval gates</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.id}>
              <p className="nav-label" id={`nav-${group.id}`}>{group.label}</p>
              <ul aria-labelledby={`nav-${group.id}`}>
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`} onClick={() => setNavOpen(false)}>
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="nav-footer">
          <hr className="nav-divider" />
          <NavLink to={LEARN_ITEM.to} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`} onClick={() => setNavOpen(false)}>
            <Icon name={LEARN_ITEM.icon} />
            <span>{LEARN_ITEM.label}</span>
          </NavLink>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-icon nav-toggle" aria-expanded={navOpen} aria-controls="primary-nav" onClick={() => setNavOpen((v) => !v)} aria-label="Toggle navigation">
            <Icon name="menu" />
          </button>
          <div className="topbar-meta">
            <span className="chip"><span className="chip-label">API</span> port 19020</span>
            <span className="chip chip-muted">Synthetic data only</span>
          </div>
          <div className="topbar-user">
            <a className="btn btn-sm" href="/docs" target="_blank" rel="noreferrer">
              <Icon name="external" size={16} /> Swagger
            </a>
          </div>
        </header>
        <main id="main" className="content" key={location.pathname.split('/')[1] ?? 'root'} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
