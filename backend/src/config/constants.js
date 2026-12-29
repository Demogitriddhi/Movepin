export const VEHICLE_TYPES = ['bike', 'scooter', 'car', 'suv', 'truck', 'other'];
export const REQUEST_STATUSES = ['pending', 'notified', 'acknowledged', 'resolved', 'cancelled'];
export const SUBSCRIPTION_STATUSES = ['pending', 'active', 'expired', 'cancelled', 'suspended'];
export const QR_STATUSES = ['active', 'inactive', 'suspended', 'expired', 'replaced'];
export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'cancelled', 'refund_pending', 'partially_refunded', 'refunded'];
export const COURIER_STATUSES = ['pending', 'processing', 'printed', 'dispatched', 'in_transit', 'delivered', 'failed', 'returned'];

/** Allowed delivery moves. Keeps the timeline truthful and stops accidental jumps backwards. */
export const COURIER_TRANSITIONS = {
  pending: ['processing', 'printed', 'failed'],
  processing: ['printed', 'dispatched', 'failed'],
  printed: ['dispatched', 'processing', 'failed'],
  dispatched: ['in_transit', 'delivered', 'failed', 'returned'],
  in_transit: ['delivered', 'failed', 'returned'],
  delivered: ['returned'],
  failed: ['processing', 'returned'],
  returned: ['processing'],
};

export const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const READ = ['overview.read', 'users.read', 'vehicles.read', 'qr.read', 'subscriptions.read', 'courier.read', 'requests.read'];

export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  operations: [...READ, 'users.write', 'vehicles.write', 'qr.write', 'courier.write', 'requests.write', 'reports.read'],
  finance: ['overview.read', 'users.read', 'subscriptions.read', 'subscriptions.write', 'plans.write', 'payments.read', 'payments.refund', 'reports.read'],
  support: READ,
};
