import { Outlet } from 'react-router';
import { Logo } from '../components/brand.jsx';
import { Button } from '../components/ui.jsx';
import { userAuth } from '../context/AuthContext.jsx';
import { useSite } from '../context/SiteContext.jsx';
import { Link } from 'react-router';

export function PublicLayout() {
  const { account } = userAuth.useAuth();
  const site = useSite();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="on-dark bg-navy">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Logo dark />
          <nav className="flex items-center gap-1 sm:gap-2">
            <Link to="/pricing" className="hidden rounded-lg px-3 py-2 font-medium text-white/85 hover:text-white sm:block">Pricing</Link>
            {account ? <Button size="sm" variant="primary" to="/app">Dashboard</Button> : <>
              <Link to="/login" className="rounded-lg px-3 py-2 font-medium text-white/85 hover:text-white">Log in</Link>
              <Button size="sm" variant="primary" to="/register">Register</Button></>}
          </nav>
        </div>
      </header>
      <main className="grow"><Outlet /></main>
      <footer className="on-dark bg-navy text-mist">
        <div className="kerb h-2" />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 sm:px-6">
          <Logo dark />
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            <Link to="/pricing" className="hover:text-white">Pricing</Link>
            {site.support_email && <a className="hover:text-white" href={`mailto:${site.support_email}`}>{site.support_email}</a>}
            {site.support_phone && <a className="hover:text-white" href={`tel:${site.support_phone}`}>{site.support_phone}</a>}
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** Split screen used by login, registration and password pages. */
export function AuthPanel({ title, note, children, wide }) {
  return (
    <div className={`mx-auto w-full px-4 py-10 sm:px-6 sm:py-14 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <h1 className="text-4xl">{title}</h1>
      {note && <p className="mt-2 text-muted">{note}</p>}
      <div className="mt-7 rounded-card border border-line bg-white p-5 sm:p-7">{children}</div>
    </div>
  );
}
