export function translateMovementType(type: string) {
  const labels: Record<string, string> = {
    creacion: 'Creación',
    restock: 'Restock',
    venta: 'Venta',
    cancelacion: 'Cancelación',
    ajuste: 'Ajuste',
  };

  return labels[type] ?? type;
}

export { getStockLevel } from '@/lib/products/listing';
