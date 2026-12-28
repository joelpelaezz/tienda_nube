'use client';

export default function PrintButton() {
  return (
    <button type="button" className="admin-btn admin-btn-secondary" onClick={() => window.print()}>
      Imprimir pedido
    </button>
  );
}
