'use client';

export default function ProductEditError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="container py-8">
      <div className="admin-error-box" role="alert">
        <h1>No pudimos abrir el producto</h1>
        <p>Puede ser un problema momentáneo. Probá de nuevo en unos segundos.</p>
        <button type="button" className="admin-btn admin-btn-primary" onClick={() => reset()}>
          Intentar nuevamente
        </button>
      </div>
    </main>
  );
}
