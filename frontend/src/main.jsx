import { Component, lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { PageLoader } from './components/feedback.jsx';
import { Button } from './components/ui.jsx';
import { userAuth } from './context/AuthContext.jsx';
import { SiteProvider } from './context/SiteContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import './index.css';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { ForgotPassword, Login, NotFound, Register, VerifyEmail } from './pages/public/AuthPages.jsx';
import { Landing } from './pages/public/Landing.jsx';
import { Pricing } from './pages/public/Pricing.jsx';
import { RequestStatus } from './pages/public/RequestStatus.jsx';
import { ScanPage } from './pages/public/ScanPage.jsx';

// Dashboards load on demand, so someone scanning a card on mobile data never downloads them.
const UserRoutes = lazy(() => import('./routes/UserRoutes.jsx'));
const AdminRoutes = lazy(() => import('./routes/AdminRoutes.jsx'));

class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="mx-auto max-w-md px-6 py-24 text-center"><h1 className="text-3xl">This page stopped working</h1><p className="mt-2 mb-5 text-muted">Reload to continue. Your saved data is safe.</p><Button onClick={() => window.location.reload()}>Reload</Button></div>;
  }
}

/** The dashboard used to live at /app. Links in saved notifications and sent emails still point there. */
const OldDashboard = () => {
  const { pathname, search } = useLocation();
  return <Navigate to={pathname.replace(/^\/app/, '/dashboard') + search} replace />;
};

/** Everything that may use the owner session. Scan pages stay outside: visitors have no account. */
const Site = () => (
  <userAuth.Provider><Routes>
    <Route element={<PublicLayout />}>
      <Route index element={<Landing />} /><Route path="pricing" element={<Pricing />} />
      <Route element={<userAuth.GuestOnly />}><Route path="login" element={<Login />} /><Route path="register" element={<Register />} /></Route>
      <Route path="forgot-password" element={<ForgotPassword />} /><Route path="reset-password" element={<Navigate to="/forgot-password" replace />} /><Route path="verify-email" element={<VerifyEmail />} />
      <Route path="*" element={<NotFound />} />
    </Route>
    <Route element={<userAuth.Guard />}><Route path="dashboard/*" element={<UserRoutes />} /></Route>
    <Route path="app/*" element={<OldDashboard />} />
  </Routes></userAuth.Provider>
);

createRoot(document.getElementById('root')).render(
  <StrictMode><ErrorBoundary><BrowserRouter><SiteProvider><ToastProvider><Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/s/:token" element={<ScanPage />} /><Route path="/r/:token" element={<RequestStatus />} />
      <Route path="/admin/*" element={<AdminRoutes />} /><Route path="/*" element={<Site />} />
    </Routes>
  </Suspense></ToastProvider></SiteProvider></BrowserRouter></ErrorBoundary></StrictMode>,
);
