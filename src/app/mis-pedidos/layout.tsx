import './mis-pedidos.css';

import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import CartDrawer from '@/components/CartDrawer';
import Footer from '@/components/Footer';
import Header from '@/components/Header';

export const metadata: Metadata = {
  title: 'Mis pedidos - Tendencia Shop',
  robots: { index: false },
};

export default function MyOrdersLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <CartDrawer />
      <main className="container py-8">
        <div className="my-orders">{children}</div>
      </main>
      <Footer />
    </>
  );
}
