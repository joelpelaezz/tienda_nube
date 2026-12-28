'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bulkUpdateProducts } from './actions';

export default function DeleteProductButton({ productId, onDeleting, onError }: {
  productId: number;
  onDeleting?: () => void;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (!window.confirm('¿Eliminar este producto? Esta acción no se puede deshacer.')) return;
    setLoading(true);
    try {
      // Products with orders are kept, so past sales do not lose their items.
      const result = await bulkUpdateProducts([productId], { type: 'delete' });
      if (!result.ok || result.blockedIds.includes(productId)) {
        onError(result.ok ? 'Este producto tiene pedidos y no se puede eliminar. Para dejar de venderlo, ponelo como Oculto.' : result.error);
        setLoading(false);
        return;
      }
      onDeleting?.();
      router.push('/admin/productos');
    } catch {
      onError('No pudimos eliminar el producto. Probá de nuevo.');
      setLoading(false);
    }
  };

  return (
    <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm admin-btn-danger-text" onClick={handleDelete} disabled={loading}>
      {loading ? 'Eliminando…' : 'Eliminar'}
    </button>
  );
}
