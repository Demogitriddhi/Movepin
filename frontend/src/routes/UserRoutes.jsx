import { Bell, Bike, CreditCard, LayoutDashboard, MessageSquare, Package, QrCode, ReceiptIndianRupee, Settings as Cog, User } from 'lucide-react';
import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { useApi } from '../hooks/useApi.js';
import { OwnerLayout } from '../layouts/OwnerLayout.jsx';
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
  const unread = feed.data?.unread;
  const groups = [
    [null, [['/dashboard', 'Overview', LayoutDashboard]]],
    ['Vehicles', [['/dashboard/vehicles', 'My vehicles', Bike], ['/dashboard/qr-codes', 'My QR codes', QrCode], ['/dashboard/deliveries', 'Deliveries', Package]]],
    ['Activity', [['/dashboard/scans', 'Scan notifications', Bell, unread], ['/dashboard/requests', 'Contact requests', MessageSquare]]],
    ['Billing', [['/dashboard/subscriptions', 'Subscriptions', CreditCard], ['/dashboard/payments', 'Payment history', ReceiptIndianRupee]]],
    ['Account', [['/dashboard/profile', 'My profile', User], ['/dashboard/settings', 'Account settings', Cog]]],
  ];
  const tabs = [['/dashboard', 'Home', LayoutDashboard], ['/dashboard/vehicles', 'Vehicles', Bike], ['/dashboard/requests', 'Requests', MessageSquare], ['/dashboard/scans', 'Alerts', Bell, unread]];
  return (
    <Routes><Route element={<OwnerLayout groups={groups} tabs={tabs} />}>
      <Route index element={<Overview />} /><Route path="profile" element={<Profile />} /><Route path="vehicles" element={<Vehicles />} /><Route path="vehicles/:id" element={<VehicleDetail />} />
      <Route path="qr-codes" element={<QrCodes />} /><Route path="subscriptions" element={<Subscriptions />} /><Route path="payments" element={<Payments />} /><Route path="deliveries" element={<Deliveries />} />
      <Route path="scans" element={<Scans onRead={reload} />} /><Route path="requests" element={<Requests />} /><Route path="settings" element={<Settings />} /><Route path="*" element={<NotFound />} />
    </Route></Routes>
  );
}
