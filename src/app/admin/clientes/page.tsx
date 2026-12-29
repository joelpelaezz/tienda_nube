import Link from 'next/link';
import { getSettings } from '@/app/admin/configuracion/actions';
import AutoSubmitSelect from '@/components/admin/AutoSubmitSelect';
import ContactButtons from '@/components/admin/ContactButtons';
import ListPagination from '@/components/admin/ListPagination';
import { CUSTOMER_SEGMENTS, CUSTOMER_SORTS, getInitials, parseCustomerFilters, type CustomerFilters } from '@/lib/customers';
import { formatDate, formatPrice } from '@/lib/utils/format';
import { CUSTOMERS_PER_PAGE, getCustomers } from './customers-data';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function buildUrl({ page, search, segment, sort }: CustomerFilters) {
  const query = new URLSearchParams();
  if (search) query.set('search', search);
  if (segment !== 'todos') query.set('segment', segment);
  if (sort !== 'recientes') query.set('sort', sort);
  if (page > 1) query.set('page', String(page));
  return `/admin/clientes${query.size ? `?${query}` : ''}`;
}

export default async function CustomersPage({ searchParams }: {
  searchParams: Promise<{ page?: string; search?: string; segment?: string; sort?: string }>;
}) {
  await requirePagePermission('customers');
  const filters = parseCustomerFilters(await searchParams);
  const [{ rows, counts, total }, settings] = await Promise.all([getCustomers(filters), getSettings()]);
  const storeName = settings.storeName || 'Tendencia Shop';
  const filtered = Boolean(filters.search) || filters.segment !== 'todos';

  return (
    <div>
      <div className="admin-page-header">
        <h1 className="admin-page-title">Clientes</h1>
      </div>

      <nav className="admin-status-tabs" aria-label="Filtrar clientes">
        {CUSTOMER_SEGMENTS.map((tab) => (
          <Link
            key={tab.value}
            href={buildUrl({ ...filters, segment: tab.value, page: 1 })}
            className={`admin-status-tab ${tab.value === filters.segment ? 'admin-status-tab-active' : ''}`}
            aria-current={tab.value === filters.segment ? 'true' : undefined}
          >
            <span>{tab.label}</span>
            <span className="admin-status-badge">{counts[tab.value]}</span>
          </Link>
        ))}
      </nav>

      <form method="GET" action="/admin/clientes" className="admin-list-search admin-customers-search">
        {filters.segment !== 'todos' && <input type="hidden" name="segment" value={filters.segment} />}
        <input type="search" name="search" defaultValue={filters.search} placeholder="Nombre, email, teléfono o DNI" aria-label="Buscar clientes por nombre, email, teléfono o DNI" className="admin-input" />
        <button type="submit" className="admin-btn admin-btn-secondary">Buscar</button>
        {filters.search && <Link href={buildUrl({ ...filters, search: '', page: 1 })} className="admin-btn admin-btn-ghost">Limpiar</Link>}
        <AutoSubmitSelect key={filters.sort} name="sort" defaultValue={filters.sort} aria-label="Ordenar clientes" className="admin-select">
          {CUSTOMER_SORTS.map((sort) => <option key={sort.value} value={sort.value}>{sort.label}</option>)}
        </AutoSubmitSelect>
      </form>

      {rows.length === 0 ? (
        <div className="admin-empty-state">
          <h2 className="admin-empty-state-title">{filtered ? 'No encontramos clientes con esos filtros' : 'Todavía no hay clientes'}</h2>
          <p className="admin-empty-state-text">
            {filtered ? <Link href="/admin/clientes" className="admin-link">Ver todos los clientes</Link> : 'Cada persona que haga un pedido va a aparecer acá.'}
          </p>
        </div>
      ) : (
        <>
          <div className="admin-table-container admin-mobile-cards admin-mobile-cards--clients">
            <table className="admin-table">
              <thead><tr><th>Cliente</th><th>Último pedido</th><th>Compras pagadas</th><th>Total pagado</th><th>Contactar</th></tr></thead>
              <tbody>
                {rows.map((customer) => {
                  const name = `${customer.firstName} ${customer.lastName}`.trim();
                  return (
                    <tr key={customer.id}>
                      <td>
                        <div className="admin-customer-cell">
                          <span className="admin-contact-avatar" aria-hidden="true">{getInitials(customer.firstName, customer.lastName)}</span>
                          <div>
                            <Link href={`/admin/clientes/${customer.id}`} className="admin-link">{name}</Link>
                            <div className="admin-td-muted">{customer.email || customer.phone || 'Sin datos de contacto'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {customer.lastOrderId ? (
                          <><Link href={`/admin/ventas/${customer.lastOrderId}`} className="admin-link">{customer.lastOrderNumber}</Link><div className="admin-td-muted">{formatDate(customer.lastOrderAt)}</div></>
                        ) : <span className="admin-td-muted">—</span>}
                      </td>
                      <td>{customer.paidOrders}</td>
                      <td className="admin-td-bold">{formatPrice(customer.totalSpent)}</td>
                      <td><ContactButtons name={name} firstName={customer.firstName} email={customer.email} phone={customer.phone} storeName={storeName} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ListPagination page={filters.page} pages={Math.ceil(total / CUSTOMERS_PER_PAGE)} hrefFor={(page) => buildUrl({ ...filters, page })} />
        </>
      )}
    </div>
  );
}
