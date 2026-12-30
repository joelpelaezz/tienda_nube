'use client';

import { useState } from 'react';
import ProductModal from './ProductModal';

export default function PostalCodeHelpButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="detalle-shipping-help"
        onClick={() => setOpen(true)}
      >
        No sé mi código postal
      </button>

      <ProductModal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="¿No sabés tu código postal?"
      >
        <div className="postal-code-help">
          <p>Son los 4 números de tu localidad. Por ejemplo:</p>
          <p className="postal-format"><strong>1425</strong></p>
          <p>También podés escribir el código completo, como C1425ABC.</p>
          <ul>
            <li>Fijate en una factura de luz, gas o internet</li>
            <li>Buscalo por tu dirección en la web de <strong>Correo Argentino</strong></li>
          </ul>
        </div>
      </ProductModal>
    </>
  );
}
