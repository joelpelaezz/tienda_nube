import { describe, expect, it } from 'vitest';
import { countQueues, getStatusesForFilter, ORDER_QUEUES, ORDER_STATUSES, PAID_STATUSES } from './status';

describe('order queues', () => {
  it('puts paid orders in the packing queue, not in the collection queue', () => {
    expect(getStatusesForFilter('por-cobrar')).toEqual(['pending']);
    expect(getStatusesForFilter('por-empaquetar')).toEqual(['confirmed']);
    expect(getStatusesForFilter('por-enviar')).toEqual(['packed']);
  });

  it('assigns every status to exactly one queue', () => {
    expect(ORDER_QUEUES.flatMap((queue) => queue.statuses).sort()).toEqual([...ORDER_STATUSES].sort());
  });

  it('accepts a plain status and ignores unknown filters', () => {
    expect(getStatusesForFilter('cancelled')).toEqual(['cancelled']);
    expect(getStatusesForFilter('all')).toBeNull();
    expect(getStatusesForFilter('nope')).toBeNull();
  });

  it('counts orders per queue and in total', () => {
    const counts = countQueues([{ status: 'pending', count: 3 }, { status: 'confirmed', count: 2 }]);
    expect(counts['por-cobrar']).toBe(3);
    expect(counts['por-empaquetar']).toBe(2);
    expect(counts['por-enviar']).toBe(0);
    expect(counts.all).toBe(5);
  });

  it('never treats unpaid or cancelled orders as income', () => {
    expect(PAID_STATUSES).not.toContain('pending');
    expect(PAID_STATUSES).not.toContain('cancelled');
  });
});
