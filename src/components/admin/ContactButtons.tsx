import { getMailLink, getWhatsAppLink } from '@/lib/contact-links';
import NavIcon from './NavIcon';

/** Email and WhatsApp shortcuts for the merchant. They are not store visits, so they are not tracked. */
export default function ContactButtons({ name, firstName, email, phone, storeName }: {
  name: string;
  firstName: string;
  email: string | null;
  phone: string | null;
  storeName: string;
}) {
  const whatsApp = getWhatsAppLink(phone, `Hola ${firstName}, te escribimos de ${storeName}.`);
  return (
    <div className="admin-contact-buttons">
      {email && (
        <a href={getMailLink(email, storeName, `Hola ${firstName}:\n\n`)} className="admin-btn admin-btn-secondary admin-btn-sm" aria-label={`Escribir un email a ${name}`} title={email}>
          <NavIcon name="mail" size={14} /> Email
        </a>
      )}
      {whatsApp && (
        <a href={whatsApp} target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-secondary admin-btn-sm" aria-label={`Escribir por WhatsApp a ${name}`} title={phone ?? undefined}>
          <NavIcon name="message" size={14} /> WhatsApp
        </a>
      )}
    </div>
  );
}
