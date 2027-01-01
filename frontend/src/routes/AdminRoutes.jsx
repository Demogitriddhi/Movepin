import { Bike, CreditCard, FileSpreadsheet, IndianRupee, LayoutDashboard, MessageSquare, Package, QrCode, Settings, Users } from 'lucide-react';
import { Route, Routes } from 'react-router';
import { adminAuth } from '../context/AuthContext.jsx';
import { DashboardLayout } from '../layouts/DashboardLayout.jsx';
import { label } from '../lib/format.js';
import { AdminPayments, AdminSubscriptions } from '../pages/admin/Billing.jsx';
import { AdminCourier } from '../pages/admin/Courier.jsx';
import { AdminForgotPassword } from '../pages/admin/ForgotPassword.jsx';
import { AdminLogin } from '../pages/admin/Login.jsx';
import { AdminOverview } from '../pages/admin/Overview.jsx';
import { AdminUser, AdminUsers, AdminVehicles } from '../pages/admin/People.jsx';
import { AdminQrCodes } from '../pages/admin/QrCodes.jsx';
import { AdminReports } from '../pages/admin/Reports.jsx';
import { AdminRequests } from '../pages/admin/Requests.jsx';
import { AdminSettings } from '../pages/admin/Settings.jsx';
import { NotFound } from '../pages/public/AuthPages.jsx';

const MODULES = [
  ['', 'Overview', LayoutDashboard, 'overview.read', AdminOverview],
  ['users', 'Users', Users, 'users.read', AdminUsers],
  ['vehicles', 'Vehicles', Bike, 'vehicles.read', AdminVehicles],
  ['qr-codes', 'QR codes', QrCode, 'qr.read', AdminQrCodes],
  ['subscriptions', 'Subscriptions', CreditCard, 'subscriptions.read', AdminSubscriptions],
  ['payments', 'Payments', IndianRupee, 'payments.read', AdminPayments],
  ['courier', 'Courier', Package, 'courier.read', AdminCourier],
  ['requests', 'Requests and scans', MessageSquare, 'requests.read', AdminRequests],
  ['reports', 'Reports', FileSpreadsheet, 'reports.read', AdminReports],
  ['settings', 'Settings', Settings, null, AdminSettings],
];

function Shell() {
  const { account, can } = adminAuth.useAuth();
  const items = MODULES.filter(([, , , p]) => !p || can(p)).map(([path, text, Icon]) => [path ? `/admin/${path}` : '/admin', text, Icon]);
  return <DashboardLayout auth={adminAuth} home="/admin" items={items} badge={label(account.role)} />;
}
export default function AdminRoutes() {
  return (
    <adminAuth.Provider><Routes>
      <Route element={<adminAuth.GuestOnly />}><Route path="login" element={<AdminLogin />} /><Route path="forgot-password" element={<AdminForgotPassword />} /></Route>
      <Route element={<adminAuth.Guard />}><Route element={<Shell />}>
        {MODULES.map(([path, , , , Page]) => (path ? <Route key={path} path={path} element={<Page />} /> : <Route key="index" index element={<Page />} />))}
        <Route path="users/:id" element={<AdminUser />} /><Route path="*" element={<NotFound />} />
      </Route></Route>
    </Routes></adminAuth.Provider>
  );
}
