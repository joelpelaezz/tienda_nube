'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { getSocialLinks, type SocialLink } from '@/lib/social';
import { SolidIcon } from './StoreIcon';
import SocialLinks from './social/SocialLinks';

type FooterSettings = {
  storePhone: string;
  storeEmail: string;
  storeAddress: string;
  whatsappNumber: string;
  socialLinks: SocialLink[];
  footerCopyrightText: string;
  footerConsumerEnabled: boolean;
  footerConsumerText: string;
  footerConsumerUrl: string;
  footerMadeInEnabled: boolean;
  footerMadeWithText: string;
  footerMadeInText: string;
  paymentMethods: Array<{ id: string; name: string; logoUrl: string | null; position: number }>;
  shippingMethods: Array<{ id: number; code: string; name: string; carrier: string; estimatedDays: string | null; position: number }>;
};

const DEFAULT_SETTINGS: FooterSettings = {
  storePhone: '',
  storeEmail: '',
  storeAddress: '',
  whatsappNumber: '',
  socialLinks: [],
  footerCopyrightText: 'Copyright Tendencia Shop - 20323692352 - 2026.',
  footerConsumerEnabled: true,
  footerConsumerText: 'Defensa del consumidor',
  footerConsumerUrl: 'https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario',
  footerMadeInEnabled: true,
  footerMadeWithText: 'Hecho con',
  footerMadeInText: 'en Tucumán',
  paymentMethods: [],
  shippingMethods: [],
};

export default function Footer() {
  const [settings, setSettings] = useState<FooterSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    fetch('/api/store-settings')
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('No se pudo cargar el footer')))
      .then((data) => setSettings({
        storePhone: typeof data.storePhone === 'string' ? data.storePhone : DEFAULT_SETTINGS.storePhone,
        storeEmail: typeof data.storeEmail === 'string' ? data.storeEmail : DEFAULT_SETTINGS.storeEmail,
        storeAddress: typeof data.storeAddress === 'string' ? data.storeAddress : DEFAULT_SETTINGS.storeAddress,
        whatsappNumber: typeof data.whatsappNumber === 'string' ? data.whatsappNumber : DEFAULT_SETTINGS.whatsappNumber,
        socialLinks: data.showSocialInFooter ? getSocialLinks(data) : [],
        footerCopyrightText: typeof data.footerCopyrightText === 'string' ? data.footerCopyrightText : DEFAULT_SETTINGS.footerCopyrightText,
        footerConsumerEnabled: data.footerConsumerEnabled !== false,
        footerConsumerText: typeof data.footerConsumerText === 'string' ? data.footerConsumerText : DEFAULT_SETTINGS.footerConsumerText,
        footerConsumerUrl: typeof data.footerConsumerUrl === 'string' ? data.footerConsumerUrl : DEFAULT_SETTINGS.footerConsumerUrl,
        footerMadeInEnabled: data.footerMadeInEnabled !== false,
        footerMadeWithText: typeof data.footerMadeWithText === 'string' ? data.footerMadeWithText : DEFAULT_SETTINGS.footerMadeWithText,
        footerMadeInText: typeof data.footerMadeInText === 'string' ? data.footerMadeInText : DEFAULT_SETTINGS.footerMadeInText,
        paymentMethods: Array.isArray(data.paymentMethods) ? data.paymentMethods : [],
        shippingMethods: Array.isArray(data.shippingMethods) ? data.shippingMethods : [],
      }))
      .catch(() => undefined);
  }, []);

  // C4-TRACE: footer contact details come only from store settings, never personal hardcoded values.
  const footerPhone = settings.storePhone || settings.whatsappNumber;
  const footerPhoneHref = settings.storePhone
    ? `tel:${settings.storePhone.replace(/[^\d+]/g, '')}`
    : settings.whatsappNumber
      ? `https://wa.me/${settings.whatsappNumber.replace(/\D/g, '')}`
      : '';

  const hasContact = Boolean(footerPhone || settings.storeEmail || settings.storeAddress);

  return (
    <>
      {/* Footer principal */}
      <footer className="footer">
        <div className="container">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {/* Navegación */}
            <div>
              <h4 className="footer-title">Navegación</h4>
              <ul className="footer-list">
                <li>
                  <Link href="/" className="hover:text-primary">
                    Inicio
                  </Link>
                </li>
                <li>
                  <Link href="/productos/" className="hover:text-primary">
                    Productos
                  </Link>
                </li>
                <li>
                  <Link href="/contacto/" className="hover:text-primary">
                    Contacto
                  </Link>
                </li>
              </ul>
            </div>

            {/* Medios de pago y envío */}
            <div>
              {settings.paymentMethods.length > 0 && <>
                <h4 className="footer-title">Medios de pago</h4>
                <div className="footer-payment-icons">
                  {settings.paymentMethods.map((method) => method.logoUrl ? (
                    <Image
                      key={method.id}
                      src={method.logoUrl}
                      alt={method.name}
                      width={48}
                      height={30}
                      className="footer-payment-icon"
                    />
                  ) : (
                    <span key={method.id} className="footer-payment-icon">{method.name}</span>
                  ))}
                </div>
              </>}

              {settings.shippingMethods.length > 0 && (
                <>
                  <h4 className="footer-title">Formas de envío</h4>
                  <div className="footer-shipping-methods">
                    {settings.shippingMethods.map((method) => (
                      <span key={method.id} className="footer-shipping-method">
                        {method.name}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Contacto */}
            {(hasContact || settings.socialLinks.length > 0) && <div>
              {hasContact && <><h4 className="footer-title">Contactanos</h4>
              <ul className="footer-list">
                {footerPhone && (
                  <li className="flex items-center gap-2">
                  <SolidIcon name="phone" size={18} />
                    <a href={footerPhoneHref} className="hover:text-primary">{footerPhone}</a>
                  </li>
                )}
                {settings.storeEmail && <li className="flex items-center gap-2">
                  <SolidIcon name="mail" size={18} />
                  <a href={`mailto:${settings.storeEmail}`} className="hover:text-primary">
                    {settings.storeEmail}
                  </a>
                </li>}
                {settings.storeAddress && <li className="flex items-center gap-2">
                  <SolidIcon name="pin" size={18} />
                  {settings.storeAddress}
                </li>}
              </ul></>}
              {settings.socialLinks.length > 0 && (
                <div className={hasContact ? 'footer-social' : undefined}>
                  <h4 className="footer-title">Seguinos</h4>
                  <SocialLinks links={settings.socialLinks} className="social-icons--footer" />
                </div>
              )}
            </div>}
          </div>
        </div>
      </footer>

      {/* Footer legal */}
      <div className="footer-legal">
        <div className="container">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="text-center md:text-left">
              <p>{settings.footerCopyrightText}</p>
              <nav className="footer-legal-links" aria-label="Información legal">
                {settings.footerConsumerEnabled && (
                  <a href={settings.footerConsumerUrl} target="_blank" rel="noopener noreferrer">{settings.footerConsumerText}</a>
                )}
                <Link href="/arrepentimiento">Botón de arrepentimiento</Link>
                <Link href="/terminos">Términos y condiciones</Link>
                <Link href="/privacidad">Política de privacidad</Link>
              </nav>
            </div>
            {settings.footerMadeInEnabled && <div className="flex items-center gap-2 text-xs text-gray-400">
              <span>{settings.footerMadeWithText}</span>
              <span>{settings.footerMadeInText}</span>
            </div>}
          </div>
        </div>
      </div>
    </>
  );
}
