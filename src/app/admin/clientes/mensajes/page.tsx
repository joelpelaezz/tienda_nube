import Link from 'next/link';
import { getSettings } from '@/app/admin/configuracion/actions';
import ListPagination from '@/components/admin/ListPagination';
import { getMailLink, getWhatsAppLink } from '@/lib/contact-links';
import {
  getMessageReply, isMessageStatus, MESSAGE_FILTERS, MESSAGE_STATUS_BADGES, MESSAGE_STATUS_LABELS, parseMessageFilter, type MessageStatus,
} from '@/lib/messages';
import { getWithdrawalCode } from '@/lib/withdrawal';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/format';
import { getMessage, getMessages } from './actions';
import MessageActions from './MessageActions';
import './mensajes.css';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const toStatus = (status: string): MessageStatus => (isMessageStatus(status) ? status : 'read');

export default async function MessagesPage({ searchParams }: {
  searchParams: Promise<{ estado?: string; search?: string; page?: string; mensaje?: string }>;
}) {
  await requirePagePermission('customers');
  const params = await searchParams;
  const filter = parseMessageFilter(params.estado);
  const search = params.search?.trim() ?? '';
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const openId = Number(params.mensaje);

  const [{ messages, pages, byStatus }, open, settings] = await Promise.all([
    getMessages({ filter, search, page }),
    Number.isInteger(openId) && openId > 0 ? getMessage(openId) : null,
    getSettings(),
  ]);

  const buildUrl = (changes: { estado?: string; search?: string; page?: number; mensaje?: number }) => {
    const query = new URLSearchParams();
    const next = { estado: filter, search, page, ...changes };
    if (next.estado !== 'sin-responder') query.set('estado', next.estado);
    if (next.search) query.set('search', next.search);
    if (next.page > 1) query.set('page', String(next.page));
    if (next.mensaje) query.set('mensaje', String(next.mensaje));
    return `/admin/clientes/mensajes${query.size ? `?${query}` : ''}`;
  };
  const countFor = (statuses: readonly string[] | null) =>
    byStatus.filter((row) => !statuses || statuses.includes(row.status)).reduce((sum, row) => sum + row.value, 0);

  const storeName = settings.storeName || 'Tendencia Shop';
  const reply = open && getMessageReply(open, storeName);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Mensajes</h1>
          <p className="admin-page-subtitle">Consultas del formulario de contacto y pedidos de arrepentimiento.</p>
        </div>
      </div>

      <nav className="admin-status-tabs" aria-label="Filtrar mensajes">
        {MESSAGE_FILTERS.map((tab) => (
          <Link
            key={tab.value}
            href={buildUrl({ estado: tab.value, page: 1 })}
            className={`admin-status-tab ${tab.value === filter ? 'admin-status-tab-active' : ''}`}
            aria-current={tab.value === filter ? 'true' : undefined}
          >
            <span>{tab.label}</span>
            <span className="admin-status-badge">{countFor(tab.statuses)}</span>
          </Link>
        ))}
      </nav>

      <form method="GET" action="/admin/clientes/mensajes" className="admin-list-search">
        {filter !== 'sin-responder' && <input type="hidden" name="estado" value={filter} />}
        <input type="search" name="search" defaultValue={search} placeholder="Nombre, email o texto del mensaje" aria-label="Buscar mensajes" className="admin-input" />
        <button type="submit" className="admin-btn admin-btn-secondary">Buscar</button>
        {search && <Link href={buildUrl({ search: '', page: 1 })} className="admin-btn admin-btn-ghost">Limpiar</Link>}
      </form>

      <div className={`admin-inbox ${open ? 'has-open' : ''}`}>
        <section className="admin-inbox-list" aria-label="Lista de mensajes">
          {messages.length === 0 ? (
            <div className="admin-empty-state">
              <h2 className="admin-empty-state-title">
                {search ? `No encontramos mensajes para “${search}”` : filter === 'sin-responder' ? 'No te queda nada por responder' : 'No hay mensajes acá'}
              </h2>
              <p className="admin-empty-state-text">
                {search ? 'Probá con otra palabra o buscá en “Todos”.' : 'Cuando alguien escriba desde la página de contacto, lo vas a ver en “Sin responder”.'}
              </p>
            </div>
          ) : (
            <ul>
              {messages.map((message) => (
                <li key={message.id}>
                  <Link
                    href={buildUrl({ mensaje: message.id })}
                    scroll={false}
                    className={`admin-inbox-item ${message.status === 'new' ? 'is-new' : ''}`}
                    aria-current={message.id === open?.id ? 'true' : undefined}
                  >
                    <span className="admin-inbox-item-name">{message.name}</span>
                    <time dateTime={message.createdAt?.toISOString()} title={formatDateTime(message.createdAt)}>{formatRelativeTime(message.createdAt)}</time>
                    <span className="admin-inbox-item-text">{message.message}</span>
                    {message.status !== 'read' && (
                      <span className={MESSAGE_STATUS_BADGES[toStatus(message.status)]}>{MESSAGE_STATUS_LABELS[toStatus(message.status)]}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ListPagination page={page} pages={pages} hrefFor={(next) => buildUrl({ page: next })} />
        </section>

        {open && reply ? (
          <article className="admin-inbox-message" aria-labelledby="message-title">
            <Link href={buildUrl({})} scroll={false} className="admin-inbox-back">← Volver a los mensajes</Link>
            <header>
              <div>
                <h2 id="message-title">{open.name}</h2>
                <p className="admin-td-muted">{formatDateTime(open.createdAt)}</p>
              </div>
              <span className={MESSAGE_STATUS_BADGES[toStatus(open.status)]}>{MESSAGE_STATUS_LABELS[toStatus(open.status)]}</span>
            </header>
            <dl className="admin-inbox-contact">
              <div><dt>Email</dt><dd>{open.email}</dd></div>
              {open.phone && <div><dt>Teléfono</dt><dd>{open.phone}</dd></div>}
              <div>
                <dt>Cliente</dt>
                <dd>
                  {open.customer
                    ? <><Link href={`/admin/clientes/${open.customer.id}`} className="admin-link">{open.customer.firstName} {open.customer.lastName}</Link> · {open.customer.orders} {open.customer.orders === 1 ? 'pedido' : 'pedidos'}</>
                    : 'Todavía no hizo pedidos con este email'}
                </dd>
              </div>
              {open.fromSameSender > 1 && (
                <div><dt>Historial</dt><dd><Link href={`/admin/clientes/mensajes?estado=todos&search=${encodeURIComponent(open.email)}&mensaje=${open.id}`} className="admin-link">Ver sus {open.fromSameSender} mensajes</Link></dd></div>
              )}
              {open.repliedAt && <div><dt>Respondido</dt><dd>{formatDateTime(open.repliedAt)}</dd></div>}
            </dl>
            {getWithdrawalCode(open.message) && (
              <p className="admin-inbox-withdrawal">
                Es un pedido de arrepentimiento. Respondele dentro de las 24 horas con el código <strong>{getWithdrawalCode(open.message)}</strong> y coordiná la devolución sin costo para el cliente.
              </p>
            )}
            <p className="admin-inbox-body">{open.message}</p>
            <MessageActions
              key={open.id}
              id={open.id}
              status={toStatus(open.status)}
              wasReplied={open.repliedAt !== null}
              mailLink={getMailLink(open.email, reply.subject, reply.body)}
              whatsAppLink={getWhatsAppLink(open.phone, `Hola ${open.name.trim().split(/\s+/)[0]}, te escribimos de ${storeName} por ${getWithdrawalCode(open.message) ? `tu solicitud de arrepentimiento ${getWithdrawalCode(open.message)}` : 'tu consulta'}.`)}
            />
          </article>
        ) : (
          <div className="admin-inbox-placeholder">
            {Number.isInteger(openId) && openId > 0 ? 'Ese mensaje ya no existe.' : 'Elegí un mensaje para leerlo y responderlo.'}
          </div>
        )}
      </div>
    </div>
  );
}
