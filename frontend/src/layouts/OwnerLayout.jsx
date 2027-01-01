import { LogOut, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Logo } from '../components/brand.jsx';
import { QrCounter } from '../components/QrCounter.jsx';
import { userAuth } from '../context/AuthContext.jsx';

const HOME = '/dashboard';
const Count = ({ value, className = 'bg-tint text-strong' }) => (value > 0 ? <span className={`rounded-full px-1.5 text-center text-xs leading-5 font-bold ${className}`}>{value > 99 ? '99+' : value}</span> : null);

/** The owner dashboard: a light side menu on wide screens, a tab bar on phones.
    `groups`: [heading, [[path, label, icon, count]]]. `tabs`: [path, short label, icon, count]. */
export function OwnerLayout({ groups, tabs }) {
  const { account, logout } = userAuth.useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', close); document.body.style.overflow = ''; };
  }, [open]);
  const signOut = async () => { await logout(); navigate('/', { replace: true }); };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_1fr]">
      <a href="#content" className="sr-only z-50 rounded bg-accent px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <header className="flex items-center justify-between px-4 pt-4 lg:hidden"><Logo to={HOME} /></header>

      <aside className={`${open ? 'flex' : 'hidden'} fixed inset-0 bottom-16 z-40 flex-col overflow-y-auto bg-white px-4 py-5 lg:sticky lg:top-0 lg:bottom-auto lg:flex lg:h-dvh`}>
        <div className="px-3 pb-3"><Logo to={HOME} /></div>
        <nav aria-label="Main" className="grow">
          {groups.map(([heading, items]) => (
            <div key={heading ?? 'home'} className="mt-3">
              {heading && <p className="px-3 pb-1 text-sm text-muted">{heading}</p>}
              {items.map(([to, text, Icon, count]) => (
                <NavLink key={to} to={to} end={to === HOME} className={({ isActive }) => `group flex min-h-11 items-center gap-3 rounded-2xl px-3 font-medium transition-colors lg:min-h-10 ${isActive ? 'bg-accent text-on-accent' : 'text-ink hover:bg-paper'}`}>
                  <Icon className="size-5 shrink-0 text-muted group-aria-[current=page]:text-on-accent" strokeWidth={1.9} /><span className="grow">{text}</span><Count value={count} />
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-paper p-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-display text-lg font-bold text-on-accent">{account.full_name.charAt(0).toUpperCase()}</span>
          <p className="min-w-0 grow truncate font-semibold text-navy">{account.full_name}</p>
          <button type="button" onClick={signOut} aria-label="Log out" title="Log out" className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-white hover:text-navy"><LogOut className="size-5" strokeWidth={1.9} /></button>
        </div>
      </aside>

      <main id="content" className="mx-auto w-full max-w-6xl min-w-0 px-4 pt-7 pb-36 sm:px-6 has-data-full:max-w-none lg:px-10 lg:pt-11 lg:pb-11 lg:has-[+section]:pb-56"><Outlet /></main>
      <QrCounter />

      <nav aria-label="Shortcuts" data-tabbar className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-line bg-white lg:hidden">
        {tabs.map(([to, text, Icon, count]) => (
          <NavLink key={to} to={to} end={to === HOME} onClick={() => setOpen(false)} className={({ isActive }) => `group relative flex flex-col items-center justify-center gap-0.5 text-xs font-medium ${isActive && !open ? 'text-navy' : 'text-muted'}`}>
            {({ isActive }) => <><span className={`grid h-7 w-12 place-items-center rounded-full ${isActive && !open ? 'bg-accent text-on-accent' : ''}`}><Icon className="size-5" strokeWidth={1.9} /></span>{text}<Count value={count} className="bg-strong !text-white ring-2 ring-white absolute top-1 left-[calc(50%+0.5rem)]" /></>}
          </NavLink>
        ))}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`flex flex-col items-center justify-center gap-0.5 text-xs font-medium ${open ? 'text-navy' : 'text-muted'}`}>
          <span className={`grid h-7 w-12 place-items-center rounded-full ${open ? 'bg-accent text-on-accent' : ''}`}>{open ? <X className="size-5" /> : <Menu className="size-5" />}</span>{open ? 'Close' : 'Menu'}
        </button>
      </nav>
    </div>
  );
}
