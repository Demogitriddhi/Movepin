import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { api } from '../lib/api.js';
import { PageLoader } from '../components/feedback.jsx';

/** Owners and admins are separate accounts, so each gets its own provider and guard. */
function createAuth({ kind, base, loginPath, homePath }) {
  const Context = createContext(null);
  const useAuth = () => useContext(Context);
  // StrictMode runs effects twice in development. Checks that overlap share one request; a later one asks the server again.
  let checking = null;
  const checkSession = () => {
    checking ??= api.get(`${base}/me`).then((r) => r[kind]).finally(() => { checking = null; });
    return checking;
  };

  function Provider({ children }) {
    const [account, setAccount] = useState(undefined); // undefined = still checking
    useEffect(() => {
      let active = true;
      // Being logged out is a normal answer here (401), so it only means "no account".
      checkSession().then((found) => { if (active) setAccount(found); }).catch(() => { if (active) setAccount(null); });
      const ended = (e) => { if (e.detail === kind) setAccount(null); };
      window.addEventListener('session-ended', ended);
      return () => { active = false; window.removeEventListener('session-ended', ended); };
    }, []);
    const value = useMemo(() => ({
      account,
      setAccount,
      // Staff are signed in at once. Owners get no account here, only word that an OTP was sent; the login page handles it.
      login: async (body) => {
        const reply = await api.post(`${base}/login`, body);
        if (reply[kind]) setAccount(reply[kind]);
        return reply;
      },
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

export const userAuth = createAuth({ kind: 'user', base: '/auth', loginPath: '/login', homePath: '/dashboard' });
export const adminAuth = createAuth({ kind: 'admin', base: '/admin/auth', loginPath: '/admin/login', homePath: '/admin' });
