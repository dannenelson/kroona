// Delad ram (design.md §12): sidomeny med logotyp, menyrader, "Senare",
// temaväxlare och inloggad användare. Under 900 px ligger menyn ovanför.
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Icon, Logo, type IconName } from './Icon';
import { useAuth } from './auth';
import { applyThemeChoice, readThemeChoice, type ThemeChoice } from './theme';

const MENU: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Källor och inläsningar', icon: 'document-1', end: true },
  { to: '/kategorier', label: 'Kategorimappning', icon: 'tag' },
  { to: '/kop', label: 'Köp och provision', icon: 'trending-up' },
  { to: '/rapporter', label: 'Rapporter', icon: 'flag' },
];
const LATER: { label: string; icon: IconName }[] = [
  { label: 'Översikt', icon: 'home' },
  { label: 'Matchningskön', icon: 'layers' },
  { label: 'Produkter och lås', icon: 'shopping-bag' },
  { label: 'Organisationer', icon: 'folder' },
];

export function Layout() {
  const { email, signOut } = useAuth();
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Logo /> <span className="portal-word">Portal</span></div>
        <nav aria-label="Huvudmeny">
          <p className="menu-heading">Kroona-admin</p>
          <ul className="menu">
            {MENU.map((m) => (
              <li key={m.to}>
                <NavLink to={m.to} end={m.end} className="menu-row">
                  <Icon name={m.icon} /> {m.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <p className="menu-heading later">Senare</p>
          <ul className="menu">
            {LATER.map((m) => (
              <li key={m.label}>
                <span className="menu-row disabled" aria-disabled="true">
                  <Icon name={m.icon} /> {m.label}
                </span>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar-foot">
          <ThemeSwitch />
          <div className="user">
            <span className="user-email" title={email}>{email}</span>
            <button className="btn ghost small" onClick={signOut}>
              <Icon name="log-out" /> Logga ut
            </button>
          </div>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

function ThemeSwitch() {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);
  const pick = (c: ThemeChoice) => {
    setChoice(c);
    applyThemeChoice(c);
  };
  const options: { value: ThemeChoice; label: string; icon?: IconName }[] = [
    { value: 'light', label: 'Ljust', icon: 'sun' },
    { value: 'dark', label: 'Mörkt', icon: 'moon' },
    { value: 'system', label: 'System' },
  ];
  return (
    <div className="segmented" role="radiogroup" aria-label="Tema">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={choice === o.value}
          className={choice === o.value ? 'seg active' : 'seg'}
          onClick={() => pick(o.value)}
        >
          {o.icon && <Icon name={o.icon} />} {o.label}
        </button>
      ))}
    </div>
  );
}
