import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { api } from '../lib/api.js';
import { PageLoader } from '../components/feedback.jsx';

/** Owners and admins are separate accounts, so each gets its own provider and guard. */
function createAuth({ kind, base, loginPath, homePath }) {
  const Context = createContext(null);
  const useAuth = () => useContext(Context);

  function Provider({ children }) {
    const [account, setAccount] = useState(undefined); // undefined = still checking
    useEffect(() => {
      api.get(`${base}/me`).then((r) => setAccount(r[kind])).catch(() => setAccount(null));
      const ended = (e) => { if (e.detail === kind) setAccount(null); };
      window.addEventListener('session-ended', ended);
      return () => window.removeEventListener('session-ended', ended);
    }, []);
    const value = useMemo(() => ({
      account,
      setAccount,
      login: async (body) => setAccount((await api.post(`${base}/login`, body))[kind]),
      logout: async () => { await api.post(`${base}/logout`).catch(() => {}); setAccount(null); },
      can: (p) => Boolean(account?.permissions?.some((x) => x === '*' || x === p)),
    }), [account]);
    return <Context.Provider value={value}>{children}</Context.Provider>;
  }
  function Guard() {
    const { account } = useAuth();
    const location = useLocation();
    if (account === undefined) return <PageLoader />;
    if (!account) return <Navigate to={loginPath} replace state={{ from: location.pathname + location.search }} />;
    return <Outlet />;
  }
  function GuestOnly() {
    const { account } = useAuth();
    const from = useLocation().state?.from;
    if (account === undefined) return <PageLoader />;
    return account ? <Navigate to={from ?? homePath} replace /> : <Outlet />;
  }
  return { useAuth, Provider, Guard, GuestOnly };
}

export const userAuth = createAuth({ kind: 'user', base: '/auth', loginPath: '/login', homePath: '/app' });
export const adminAuth = createAuth({ kind: 'admin', base: '/admin/auth', loginPath: '/admin/login', homePath: '/admin' });
