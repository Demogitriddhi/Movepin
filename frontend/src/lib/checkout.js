import { api } from './api.js';

let loading;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: 'https://checkout.razorpay.com/v1/checkout.js', onload: resolve });
    script.onerror = () => { loading = undefined; script.remove(); reject(new Error('The payment window could not be loaded. Check your connection or ad blocker and try again.')); };
    document.head.append(script);
  });
  return loading;
}

/**
 * Creates the order, opens Razorpay and asks our server to verify the result.
 * Resolves with the payment as our server sees it, whatever the browser claims.
 * `onOpen` runs just before Razorpay's window opens and `onClose` once it is gone.
 */
export async function pay({ vehicleId, planId, brand, onOpen, onClose }) {
  await loadRazorpay();
  const order = await api.post('/payments/orders', { vehicle_id: vehicleId, plan_id: planId });
  return new Promise((resolve, reject) => {
    const check = async (action = 'refresh') => (await api.post(`/payments/${order.payment_id}/${action}`)).payment;
    const checkout = new window.Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency,
      name: brand,
      description: order.description,
      prefill: order.prefill,
      theme: { color: '#0B1626' },
      handler: (proof) => { onClose(); api.post('/payments/verify', { razorpay_order_id: proof.razorpay_order_id, razorpay_payment_id: proof.razorpay_payment_id, razorpay_signature: proof.razorpay_signature }).then((r) => resolve(r.payment)).catch((error) => check().then((payment) => (error.code === 'INVALID_SIGNATURE' && payment.status !== 'paid' ? reject(error) : resolve(payment)), reject)); },
      modal: { ondismiss: () => { onClose(); check('cancel').then((payment) => resolve({ ...payment, dismissed: true }), reject); } },
    });
    onOpen();
    checkout.open();
  });
}
