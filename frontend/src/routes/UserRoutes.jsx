import { Bell, Bike, CreditCard, LayoutDashboard, MessageSquare, Package, QrCode, ReceiptIndianRupee, Settings as Cog, User } from 'lucide-react';
import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { userAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { DashboardLayout } from '../layouts/DashboardLayout.jsx';
import { Profile, Settings } from '../pages/app/Account.jsx';
import { Deliveries, Requests, Scans } from '../pages/app/Activity.jsx';
import { Payments, Subscriptions } from '../pages/app/Billing.jsx';
import { Overview } from '../pages/app/Overview.jsx';
import { QrCodes } from '../pages/app/QrCodes.jsx';
import { VehicleDetail, Vehicles } from '../pages/app/Vehicles.jsx';
import { NotFound } from '../pages/public/AuthPages.jsx';

export default function UserRoutes() {
  const feed = useApi('/notifications?limit=1', { every: 30_000 });
  const { pathname } = useLocation();
  const { reload } = feed;
  useEffect(() => { reload(); }, [pathname, reload]);
  const items = [
    ['/app', 'Overview', LayoutDashboard], ['/app/profile', 'My profile', User], ['/app/vehicles', 'My vehicles', Bike], ['/app/qr-codes', 'My QR codes', QrCode], ['/app/subscriptions', 'Subscriptions', CreditCard],
    ['/app/payments', 'Payment history', ReceiptIndianRupee], ['/app/deliveries', 'Deliveries', Package], ['/app/scans', 'Scan notifications', Bell, feed.data?.unread], ['/app/requests', 'Contact requests', MessageSquare], ['/app/settings', 'Account settings', Cog],
  ];
  return (
    <Routes><Route element={<DashboardLayout auth={userAuth} home="/app" items={items} />}>
      <Route index element={<Overview />} /><Route path="profile" element={<Profile />} /><Route path="vehicles" element={<Vehicles />} /><Route path="vehicles/:id" element={<VehicleDetail />} />
      <Route path="qr-codes" element={<QrCodes />} /><Route path="subscriptions" element={<Subscriptions />} /><Route path="payments" element={<Payments />} /><Route path="deliveries" element={<Deliveries />} />
      <Route path="scans" element={<Scans onRead={reload} />} /><Route path="requests" element={<Requests />} /><Route path="settings" element={<Settings />} /><Route path="*" element={<NotFound />} />
    </Route></Routes>
  );
}
