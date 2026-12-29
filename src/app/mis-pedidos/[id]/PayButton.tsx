'use client';

import { useState } from 'react';

export default function PayButton({ orderId }: { orderId: number }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const pay = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/mercadopago/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });
      const data = await response.json();
      if (!response.ok || !data.initPoint) throw new Error('No payment address');
      window.location.assign(data.initPoint);
    } catch {
      setError('No pudimos abrir Mercado Pago. Actualizá la página y probá de nuevo.');
      setLoading(false);
    }
  };

  return (
    <>
      <button type="button" className="my-orders-btn" onClick={pay} disabled={loading}>
        {loading ? 'Abriendo Mercado Pago...' : 'Pagar con Mercado Pago'}
      </button>
      {error && <p role="alert" className="my-orders-error">{error}</p>}
    </>
  );
}
