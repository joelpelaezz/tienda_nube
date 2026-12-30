import type { DayResult } from '@/lib/admin/dashboard';
import { formatPrice } from '@/lib/utils/format';

// The day has no time, so it is read and written in UTC to keep it as it is.
const longDay = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'numeric' });
const shortDay = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'numeric' });

/** Paid income per day. The table holds the same numbers for whoever cannot use the columns. */
export default function SalesChart({ days }: { days: DayResult[] }) {
  const highest = Math.max(...days.map(({ total }) => total));
  // One label per day in a week; in a month, one every seven days counting back from today.
  const isLabeled = (index: number) => days.length <= 7 || (days.length - 1 - index) % 7 === 0;

  return (
    <figure className="admin-chart">
      <figcaption>Cobrado por día</figcaption>
      <div className="admin-chart-top" aria-hidden="true">{formatPrice(highest)}</div>
      <div className="admin-chart-plot" aria-hidden="true">
        {days.map(({ day, total, orders }, index) => (
          <div key={day} className={`admin-chart-day ${index < days.length / 3 ? 'at-start' : index >= (days.length * 2) / 3 ? 'at-end' : ''}`}>
            <span className="admin-chart-bar" style={{ height: `${(total / highest) * 100}%` }} />
            {isLabeled(index) && <span className="admin-chart-date">{shortDay.format(new Date(day))}</span>}
            <span className="admin-chart-tip">
              <strong>{formatPrice(total)}</strong>
              {longDay.format(new Date(day))} · {orders} {orders === 1 ? 'pedido' : 'pedidos'}
            </span>
          </div>
        ))}
      </div>
      <details className="admin-chart-table">
        <summary>Ver los números</summary>
        <table>
          <thead><tr><th scope="col">Día</th><th scope="col">Pedidos</th><th scope="col">Cobrado</th></tr></thead>
          <tbody>
            {days.map(({ day, total, orders }) => (
              <tr key={day}><th scope="row">{longDay.format(new Date(day))}</th><td>{orders}</td><td>{formatPrice(total)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
