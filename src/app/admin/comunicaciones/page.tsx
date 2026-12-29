import Link from 'next/link';
import { and, count, desc, eq, like, not } from 'drizzle-orm';
import { db } from '@/lib/db';
import { communicationEvents, contactMessages, newsletterSubscribers } from '@/drizzle/schema';
import { isMessageStatus, MESSAGE_STATUS_LABELS } from '@/lib/messages';
import { formatDateTime } from '@/lib/utils/format';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const LIMIT = 100;
const CHANNELS = [
  { value: 'contacto', label: 'Contacto' },
  { value: 'newsletter', label: 'Newsletter' },
  { value: 'whatsapp', label: 'WhatsApp' },
] as const;

const WHATSAPP_SOURCES: Record<string, string> = {
  'floating-button': 'Botón flotante',
  'contact-page': 'Página de contacto',
  'checkout-formal': 'Checkout',
  'checkout-quick': 'Pedido rápido por WhatsApp',
  'price-consultation-product-card': 'Consulta de precio (listado)',
  'price-consultation-product-detail': 'Consulta de precio (producto)',
  'price-consultation-quick-shop': 'Consulta de precio (compra rápida)',
  'out-of-stock-product-request': 'Producto sin stock',
};

export default async function CommunicationsPage({ searchParams }: { searchParams: Promise<{ canal?: string }> }) {
  await requirePagePermission('marketing');
  const { canal } = await searchParams;
  const channel = CHANNELS.find((candidate) => candidate.value === canal)?.value;
  // Older versions also recorded the merchant's own clicks from the admin.
  const fromStore = and(eq(communicationEvents.channel, 'whatsapp'), not(like(communicationEvents.source, 'admin-%')));

  const [messages, subscribers, clicks, [messageCount], [subscriberCount], [clickCount]] = await Promise.all([
    db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(LIMIT),
    db.select().from(newsletterSubscribers).orderBy(desc(newsletterSubscribers.createdAt)).limit(LIMIT),
    db.select().from(communicationEvents).where(fromStore).orderBy(desc(communicationEvents.createdAt)).limit(LIMIT),
    db.select({ value: count() }).from(contactMessages),
    db.select({ value: count() }).from(newsletterSubscribers),
    db.select({ value: count() }).from(communicationEvents).where(fromStore),
  ]);
  const counts = { contacto: messageCount.value, newsletter: subscriberCount.value, whatsapp: clickCount.value };

  const entries = [
    ...messages.map((entry) => ({
      id: `contacto-${entry.id}`, channel: 'contacto' as const, person: entry.name, address: entry.email, detail: entry.message,
      note: isMessageStatus(entry.status) ? MESSAGE_STATUS_LABELS[entry.status] : entry.status,
      href: `/admin/clientes/mensajes?estado=todos&mensaje=${entry.id}`, createdAt: entry.createdAt,
    })),
    ...subscribers.map((entry) => ({
      id: `newsletter-${entry.id}`, channel: 'newsletter' as const, person: entry.name || 'Sin nombre', address: entry.email, detail: 'Se suscribió al newsletter',
      note: entry.status === 'subscribed' ? 'Suscripto' : 'Dado de baja', href: '/admin/suscripciones', createdAt: entry.createdAt,
    })),
    ...clicks.map((entry) => ({
      id: `whatsapp-${entry.id}`, channel: 'whatsapp' as const, person: entry.name || 'Visitante', address: entry.phone || '', detail: 'Abrió WhatsApp desde la tienda',
      note: WHATSAPP_SOURCES[entry.source] ?? entry.source, href: entry.productId ? `/admin/productos/${entry.productId}` : null, createdAt: entry.createdAt,
    })),
  ]
    .filter((entry) => !channel || entry.channel === channel)
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
    .slice(0, LIMIT);
  const total = channel ? counts[channel] : counts.contacto + counts.newsletter + counts.whatsapp;
  const tabs = [
    { label: 'Todo', value: undefined, count: counts.contacto + counts.newsletter + counts.whatsapp },
    ...CHANNELS.map(({ label, value }) => ({ label, value, count: counts[value] })),
  ];

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Comunicaciones</h1>
          <p className="admin-page-subtitle">Cómo te contactan desde la tienda. Un clic en WhatsApp no asegura que hayan enviado el mensaje.</p>
        </div>
      </div>

      <nav className="admin-status-tabs" aria-label="Filtrar por canal">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.value ? `/admin/comunicaciones?canal=${tab.value}` : '/admin/comunicaciones'}
            className={`admin-status-tab ${tab.value === channel ? 'admin-status-tab-active' : ''}`}
            aria-current={tab.value === channel ? 'true' : undefined}
          >
            <span>{tab.label}</span>
            <span className="admin-status-badge">{tab.count}</span>
          </Link>
        ))}
      </nav>

      {entries.length === 0 ? (
        <div className="admin-empty-state">
          <h2 className="admin-empty-state-title">Todavía no hay actividad</h2>
          <p className="admin-empty-state-text">Las consultas, suscripciones y clics en WhatsApp van a aparecer acá.</p>
        </div>
      ) : (
        <div className="admin-table-container admin-communication-table">
          <table className="admin-table">
            <thead><tr><th>Canal</th><th>Contacto</th><th>Detalle</th><th>Estado u origen</th><th>Fecha</th></tr></thead>
            <tbody>{entries.map((entry) => (
              <tr key={entry.id}>
                <td><span className={`admin-communication-channel admin-communication-channel--${entry.channel}`}>{CHANNELS.find(({ value }) => value === entry.channel)?.label}</span></td>
                <td><strong>{entry.person}</strong>{entry.address && <div className="admin-td-muted">{entry.address}</div>}</td>
                <td className="admin-communication-detail">{entry.href ? <Link href={entry.href} className="admin-link">{entry.detail}</Link> : entry.detail}</td>
                <td>{entry.note}</td>
                <td className="admin-td-muted">{formatDateTime(entry.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {total > entries.length && <p className="admin-hint">Mostramos las {entries.length} entradas más nuevas de {total}.</p>}
    </div>
  );
}
