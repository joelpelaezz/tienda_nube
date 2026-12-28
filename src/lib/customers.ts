export const CUSTOMER_SEGMENTS = [
  { value: 'todos', label: 'Todos' },
  { value: 'compradores', label: 'Con compras' },
  { value: 'recurrentes', label: 'Compraron 2 o más veces' },
  { value: 'sin-compras', label: 'Sin compras pagadas' },
] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number]['value'];

export const CUSTOMER_SORTS = [
  { value: 'recientes', label: 'Registrados hace menos' },
  { value: 'ultimo-pedido', label: 'Último pedido' },
  { value: 'mas-gastaron', label: 'Más gastaron' },
  { value: 'nombre', label: 'Nombre (A-Z)' },
] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number]['value'];

export type CustomerFilters = { page: number; search: string; segment: CustomerSegment; sort: CustomerSort };

export function parseCustomerFilters(params: { page?: string; search?: string; segment?: string; sort?: string }): CustomerFilters {
  const page = Number(params.page);
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    search: params.search?.trim() ?? '',
    segment: CUSTOMER_SEGMENTS.find((segment) => segment.value === params.segment)?.value ?? 'todos',
    sort: CUSTOMER_SORTS.find((sort) => sort.value === params.sort)?.value ?? 'recientes',
  };
}

export type CustomerInput = { firstName: string; lastName: string; email: string; phone: string; dni: string };
export type CustomerErrors = Partial<Record<keyof CustomerInput, string>>;
type CustomerValues = { firstName: string; lastName: string; email: string | null; phone: string | null; dni: string | null };

export function validateCustomer(input: CustomerInput): { ok: true; values: CustomerValues } | { ok: false; errors: CustomerErrors } {
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const firstName = text(input.firstName);
  const lastName = text(input.lastName);
  const email = text(input.email).toLowerCase();
  const phone = text(input.phone);
  const dni = text(input.dni).replace(/[.\s]/g, '');

  const errors: CustomerErrors = {};
  if (!firstName || firstName.length > 120) errors.firstName = 'Escribí un nombre de hasta 120 caracteres.';
  if (lastName.length > 120) errors.lastName = 'El apellido puede tener hasta 120 caracteres.';
  if (email && (!/^\S+@\S+\.\S+$/.test(email) || email.length > 180)) errors.email = 'Escribí un email válido, como ana@mail.com.';
  if (phone && (phone.length > 40 || phone.replace(/\D/g, '').length < 6)) errors.phone = 'Escribí el teléfono con código de área.';
  if (dni && !/^\d{7,11}$/.test(dni)) errors.dni = 'El DNI lleva solo números, entre 7 y 11.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return { ok: true, values: { firstName, lastName, email: email || null, phone: phone || null, dni: dni || null } };
}

export function getInitials(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase() || '?';
}
