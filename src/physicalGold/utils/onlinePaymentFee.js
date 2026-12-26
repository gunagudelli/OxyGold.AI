// Online payment fee shown at checkout, same as the website: online payments
// (Cashfree) carry a 2% fee on the amount due; OxyGold Wallet and Cash on
// Delivery carry none. Display only: the amount charged is the one the server
// returns for the order.
export const ONLINE_FEE_PERCENT = 2;

export function onlinePaymentFee(amount, paymentMode) {
  if (paymentMode !== "CASHFREE") return 0;
  const a = Number(amount) || 0;
  return a > 0 ? Math.round(a * (ONLINE_FEE_PERCENT / 100) * 100) / 100 : 0;
}
