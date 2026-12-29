'use client';

import { useState } from 'react';
import { openMercadoPago } from '@/lib/open-mercadopago';

export default function PayButton({ orderId }: { orderId: number }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const pay = async () => {
    setLoading(true);
    setError('');
    try {
      await openMercadoPago(orderId);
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
