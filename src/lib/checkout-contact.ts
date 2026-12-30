/** Who receives an order and where. Shared by the checkout form, createOrder and the admin. */

export type Contact = { firstName: string; lastName: string; email: string; phone: string | null; address: string | null };

const clean = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

export function validateContact(
  input: { firstName?: unknown; lastName?: unknown; email?: unknown; phone?: unknown; address?: unknown },
  { requirePhone }: { requirePhone: boolean },
): { ok: true; values: Contact } | { ok: false; error: string } {
  const firstName = clean(input.firstName);
  const lastName = clean(input.lastName);
  const email = clean(input.email).toLowerCase();
  const phone = clean(input.phone);
  const address = clean(input.address);

  if (!firstName || firstName.length > 120) return { ok: false, error: 'Ingresá tu nombre' };
  if (!lastName || lastName.length > 120) return { ok: false, error: 'Ingresá tu apellido' };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 180) return { ok: false, error: 'Ingresá un email válido' };
  if ((requirePhone && !phone) || phone.length > 40) return { ok: false, error: 'Ingresá tu teléfono de contacto' };
  if (address.length > 300) return { ok: false, error: 'La dirección es demasiado larga' };
  return { ok: true, values: { firstName, lastName, email, phone: phone || null, address: address || null } };
}

/** Shipping methods have no "pickup" type, so the name chosen by the merchant tells them apart. */
export const isPickup = (shippingName: string): boolean => /\bretir/i.test(shippingName);

export const needsAddress = (shippingName: string | null | undefined): boolean => Boolean(shippingName) && !isPickup(shippingName!);

export function getAddressError(address: string | null | undefined, shippingName: string | null | undefined): string | null {
  if (!needsAddress(shippingName)) return null;
  const value = clean(address);
  if (!value) return 'Ingresá la dirección de entrega';
  return /\d|\bs\/n\b/i.test(value) ? null : 'Agregá el número a la dirección de entrega (o "s/n" si no tiene)';
}

/** Accounts keep the whole name in one field. It is only a suggestion that the buyer can change. */
export function splitName(name: string | null | undefined) {
  const words = clean(name).split(' ').filter(Boolean);
  return words.length < 2
    ? { firstName: words[0] ?? '', lastName: '' }
    : { firstName: words.slice(0, -1).join(' '), lastName: words[words.length - 1] };
}

type SavedContact = { contactFirstName: string | null; contactLastName: string | null; contactEmail: string | null; contactPhone: string | null };
type CustomerRecord = { firstName: string; lastName: string; email: string | null; phone: string | null };

/** What the buyer typed in that order. Older orders only have the customer record. */
export function getOrderContact(order: SavedContact, customer: CustomerRecord | null | undefined): CustomerRecord | null {
  if (order.contactEmail) {
    return { firstName: order.contactFirstName ?? '', lastName: order.contactLastName ?? '', email: order.contactEmail, phone: order.contactPhone };
  }
  return customer ? { firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone } : null;
}
