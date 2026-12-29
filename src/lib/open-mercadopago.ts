/** Sends the browser to Mercado Pago to pay a saved order. Throws when the payment cannot start. */
export async function openMercadoPago(orderId: number): Promise<void> {
  const response = await fetch('/api/mercadopago/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId }),
  });
  const data = await response.json();
  if (!response.ok || !data.checkoutUrl) throw new Error('No payment address');
  window.location.assign(data.checkoutUrl);
}
