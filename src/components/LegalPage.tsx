import type { ReactNode } from 'react';
import Link from 'next/link';
import CartDrawer from '@/components/CartDrawer';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import type { LegalBlock } from '@/lib/legal';

export default function LegalPage({ title, blocks = [], children }: { title: string; blocks?: LegalBlock[]; children?: ReactNode }) {
  return (
    <>
      <Header />
      <CartDrawer />
      <main className="container py-8">
        <div className="legal-page">
          <nav className="text-sm text-gray-500 mb-6" aria-label="Ubicación">
            <Link href="/" className="hover:text-primary">Inicio</Link>
            <span className="mx-2">&gt;</span>
            <span className="text-primary">{title}</span>
          </nav>
          <h1 className="contacto-title mb-8">{title}</h1>
          <div className="legal-text">
            {blocks.map((block, index) => {
              if (block.type === 'heading') return <h2 key={index}>{block.text}</h2>;
              if (block.type === 'list') return <ul key={index}>{block.items.map((item, position) => <li key={position}>{item}</li>)}</ul>;
              return <p key={index}>{block.text}</p>;
            })}
          </div>
          {children}
        </div>
      </main>
      <Footer />
    </>
  );
}
