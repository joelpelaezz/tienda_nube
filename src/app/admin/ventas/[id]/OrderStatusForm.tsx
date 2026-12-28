'use client';

import { useState } from 'react';
import { getStatusLabel, ORDER_STATUSES } from '@/lib/orders/status';
import { updateOrderStatus } from '../actions';

interface OrderStatusFormProps {
  orderId: number;
  currentStatus: string;
}

export default function OrderStatusForm({ orderId, currentStatus }: OrderStatusFormProps) {
  const [status, setStatus] = useState(currentStatus);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // The server rejects reopening an order as pending, so do not offer it.
  const options = ORDER_STATUSES.filter((option) => option !== 'pending' || currentStatus === 'pending');

  const handleSave = async () => {
    if (status === currentStatus) return;
    if (status === 'cancelled') {
      const stockNote = currentStatus === 'pending'
        ? 'El stock reservado vuelve a estar disponible.'
        : 'El stock ya descontado no se repone solo: ajustalo desde Inventario.';
      if (!window.confirm(`¿Cancelar este pedido? ${stockNote}`)) return;
    }
    setLoading(true);
    setSaved(false);
    setError('');
    try {
      await updateOrderStatus(orderId, status);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (cause) {
      console.error('Error updating status:', cause);
      setError('No se pudo cambiar el estado. Recargá la página y revisá el stock de los productos del pedido.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-order-status-form">
      <label className="admin-form-label" htmlFor="order-status">Cambiar estado</label>
      <div className="admin-order-status-row">
        <select id="order-status" value={status} onChange={(event) => setStatus(event.target.value)} className="admin-input admin-order-status-select">
          {options.map((option) => <option key={option} value={option}>{getStatusLabel(option)}</option>)}
        </select>
        <button type="button" onClick={handleSave} disabled={loading || status === currentStatus} className="admin-btn admin-btn-primary">
          {loading ? 'Guardando...' : 'Guardar estado'}
        </button>
      </div>
      <div role="status">{saved && <span className="admin-save-confirm">✓ Estado guardado</span>}</div>
      {error && <p className="admin-field-error" role="alert">{error}</p>}
    </div>
  );
}
