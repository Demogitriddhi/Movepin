import { LogOut, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Logo } from '../components/brand.jsx';

/** Shared shell for the owner and admin dashboards. `items`: [path, label, icon, badge]. */
export function DashboardLayout({ items, home, auth, badge }) {
  const { account, logout } = auth.useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  const signOut = async () => { await logout(); navigate('/', { replace: true }); };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#content" className="sr-only z-50 rounded bg-lime px-4 py-2 font-semibold text-navy focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <div className="on-dark sticky top-0 z-40 bg-navy text-white lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 lg:px-5 lg:pt-6 lg:pb-4">
          <Logo dark to={home} />
          <button className="grid size-11 place-items-center rounded-lg lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <X /> : <Menu />}</button>
        </div>
        <nav aria-label="Main" className={`${open ? 'flex' : 'hidden'} max-h-[calc(100dvh-4.5rem)] flex-col gap-0.5 overflow-y-auto px-3 pb-4 lg:flex lg:max-h-none`}>
          {items.map(([to, text, Icon, count]) => (
            <NavLink key={to} to={to} end={to === home} className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium transition-colors ${isActive ? 'bg-lime text-navy' : 'text-white/80 hover:bg-navy-2 hover:text-white'}`}>
              <Icon className="size-5 shrink-0" strokeWidth={1.9} /><span className="grow">{text}</span>
              {count > 0 && <span className="rounded-full bg-white px-2 text-sm font-semibold text-navy">{count > 99 ? '99+' : count}</span>}
            </NavLink>
          ))}
          <div className="mt-3 border-t border-white/12 pt-3">
            <p className="truncate px-3 font-semibold">{account.full_name}</p>
            {badge && <p className="px-3 text-sm text-mist">{badge}</p>}
            <button onClick={signOut} className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-medium text-white/80 hover:bg-navy-2 hover:text-white"><LogOut className="size-5" strokeWidth={1.9} />Log out</button>
          </div>
        </nav>
      </div>
      <main id="content" className="mx-auto w-full max-w-6xl min-w-0 px-4 py-7 sm:px-6 lg:px-9 lg:py-9"><Outlet /></main>
    </div>
  );
}
