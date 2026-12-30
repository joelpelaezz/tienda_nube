'use server';

import { db } from '@/lib/db';
import { orders, orderItems, customers, products, coupons, productVariants } from '@/drizzle/schema';
import { eq, inArray, and, desc, isNotNull, sql } from 'drizzle-orm';
import { getDelivery, isValidPostalCode } from '@/lib/shipping';
import { hasVisibleVariants } from '@/lib/products/has-variants';
import { getEffectivePriceCents } from '@/lib/products/pricing';
import { getCurrentSession } from '@/lib/auth';
import { getSettings } from '@/app/admin/configuracion/actions';
import { requireSellableUnitPrice, validateCouponRecord, type CouponValidationResult } from '@/lib/coupon-validation';
import { parsePositiveId } from '@/lib/payment-security';
import { getCheckoutMethods, getCheckoutTotals, type CheckoutPaymentMethod } from '@/lib/checkout-totals';
import { getStorePaymentMethods } from '@/lib/store-payments';
import { getAddressError, validateContact } from '@/lib/checkout-contact';
import { queueOrderEmails } from '@/lib/orders/send-order-emails';

// C4-TRACE: order totals use sellable DB prices and coupons are revalidated under a transaction row lock.

export type CouponValidation = CouponValidationResult;

/** A problem the customer can fix. createOrder returns it, because Next.js hides thrown messages in production. */
class CheckoutError extends Error {}

export async function validateCoupon(
  code: string,
  cartTotal: number  // total in cents
): Promise<CouponValidation> {
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) return validateCouponRecord(undefined, code, cartTotal);

  const [coupon] = await db
    .select()
    .from(coupons)
    .where(eq(coupons.code, normalizedCode))
    .limit(1);

  return validateCouponRecord(coupon, normalizedCode, cartTotal);
}

interface CartItemData {
  id: number;
  name: string;
  price: number;
  quantity: number;
  variant?: string;
  variantId?: number | null;  // NEW
}

/** Products and variants of a cart that can be bought now, with their prices. */
async function loadCartCatalog(items: Array<{ id: number; variantId?: number | null }>) {
  const productIds = items.map((item) => item.id).filter(Boolean);
  const dbProducts = productIds.length > 0
      ? await db
        .select({
          id: products.id,
          name: products.name,
          price: products.price,
          priceOffer: products.priceOffer,
          priceTransfer: products.priceTransfer,
          isVisible: products.isVisible,
          stock: products.stock,
          reservedStock: products.reservedStock,
          productType: products.productType,
          hasFreeShipping: products.hasFreeShipping,
          hasVariants: hasVisibleVariants,
        })
        .from(products)
        .where(and(inArray(products.id, productIds), eq(products.isVisible, true)))
      : [];

  const variantIds = items.flatMap((item) => item.variantId ? [item.variantId] : []);
  const dbVariants = variantIds.length
      ? await db.select({
        id: productVariants.id,
        productId: productVariants.productId,
        name: productVariants.name,
        price: productVariants.price,
        priceOffer: productVariants.priceOffer,
        stock: productVariants.stock,
        reservedStock: productVariants.reservedStock,
        isVisible: productVariants.isVisible,
      }).from(productVariants).where(and(inArray(productVariants.id, variantIds), eq(productVariants.isVisible, true)))
    : [];
  const variantMap = new Map(dbVariants.map((variant) => [variant.id, variant]));
  return { dbProducts, variantMap };
}

type CartCatalog = Awaited<ReturnType<typeof loadCartCatalog>>;

function getItemPrices(product: CartCatalog['dbProducts'][number], variant?: { price: number | null; priceOffer: number | null }) {
  return {
    price: getEffectivePriceCents({
      regularPrice: product.price,
      offerPrice: product.priceOffer,
      variantRegularPrice: variant?.price,
      variantOfferPrice: variant?.priceOffer,
    }),
    // Variants have no transfer price of their own; they use the general discount.
    transferPrice: variant ? null : product.priceTransfer,
  };
}

/** Current prices for a cart that may have been saved in the browser days ago. */
export async function getCartPrices(items: Array<{ id: number; variantId?: number | null }>) {
  const valid = items.slice(0, 200).filter((item) => parsePositiveId(item.id) && (item.variantId == null || parsePositiveId(item.variantId)));
  const { dbProducts, variantMap } = await loadCartCatalog(valid);
  const prices: Record<string, { price: number; transferPrice: number | null }> = {};
  for (const item of valid) {
    const product = dbProducts.find((candidate) => candidate.id === item.id);
    const variant = item.variantId ? variantMap.get(item.variantId) : undefined;
    if (!product || (item.variantId && variant?.productId !== item.id)) continue;
    const { price, transferPrice } = getItemPrices(product, variant);
    if (price != null && price > 0) prices[`${item.id}:${item.variantId ?? 'base'}`] = { price, transferPrice };
  }
  return prices;
}

/** Fills in the form of somebody who already bought. It only reads the orders of the logged-in account. */
export async function getLastDelivery() {
  const session = await getCurrentSession();
  const userId = parsePositiveId(session?.userId);
  if (!userId) return null;
  const newest = [desc(orders.createdAt), desc(orders.id)];
  const [[last], [delivered]] = await Promise.all([
    db.select({ phone: orders.contactPhone }).from(orders)
      .where(and(eq(orders.userId, userId), isNotNull(orders.contactPhone))).orderBy(...newest).limit(1),
    db.select({ address: orders.shippingAddress, postalCode: orders.postalCode }).from(orders)
      .where(and(eq(orders.userId, userId), isNotNull(orders.shippingAddress))).orderBy(...newest).limit(1),
  ]);
  return { phone: last?.phone ?? '', address: delivered?.address ?? '', postalCode: delivered?.postalCode ?? '' };
}

export async function createOrder(...args: Parameters<typeof placeOrder>) {
  try {
    const order = await placeOrder(...args);
    // A Mercado Pago buyer goes straight to pay; the webhook sends the emails when the payment arrives.
    if (args[3] !== 'mercadopago') queueOrderEmails([{ orderId: order.orderId, customer: 'received', merchant: 'received' }]);
    return { ok: true as const, ...order };
  } catch (error) {
    if (error instanceof CheckoutError) return { ok: false as const, error: error.message };
    throw error;
  }
}

async function placeOrder(
  formData: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address?: string;
    postalCode?: string;
    shippingMethod?: string;
    notes?: string;
  },
  cartItems: CartItemData[],
  // Only the code travels from the browser. Discount type/value are always
  // re-read from the database so the client cannot inflate a discount.
  couponCodeInput: string | null,
  paymentMethod: CheckoutPaymentMethod,
  /** What the customer saw. Only used to refuse the order when it no longer matches. */
  expectedTotal: number,
) {
  const session = await getCurrentSession();
  const userId = parsePositiveId(session?.userId);
  if (!userId) {
    throw new CheckoutError('Iniciá sesión para completar tu compra');
  }

  if (!cartItems || cartItems.length === 0) {
    throw new CheckoutError('El carrito está vacío');
  }
  if (cartItems.some((item) => !Number.isInteger(item.quantity) || item.quantity <= 0)) {
    throw new CheckoutError('La cantidad de productos no es válida');
  }

  // C4-TRACE: checkout requirements configured by the admin are enforced server-side.
  const checkoutOptions = await getSettings();
  const checkedContact = validateContact(formData, { requirePhone: checkoutOptions.checkoutRequirePhone });
  if (!checkedContact.ok) throw new CheckoutError(checkedContact.error);
  const contact = checkedContact.values;
  if (checkoutOptions.checkoutNoteEnabled && checkoutOptions.checkoutNoteRequired && !formData.notes?.trim()) {
    throw new CheckoutError('Completá las notas del pedido');
  }

  // C4-TRACE: the method decides the price, so it must be one the store really offers.
  const activeMethods = await getStorePaymentMethods(checkoutOptions);
  if (!getCheckoutMethods(activeMethods.map((method) => method.id), checkoutOptions).includes(paymentMethod)) {
    throw new CheckoutError('Ese medio de pago ya no está disponible. Elegí otro.');
  }

  const normalizedCartItems = Array.from(
    cartItems.reduce((items, item) => {
      const key = `${item.id}:${item.variantId ?? 'base'}`;
      const existing = items.get(key);
      if (existing) existing.quantity += item.quantity;
      else items.set(key, { ...item });
      return items;
    }, new Map<string, CartItemData>()).values()
  );

  // ── Security: recalculate total from DB prices (prevents client tampering) ──
  const { dbProducts, variantMap } = await loadCartCatalog(normalizedCartItems);

  const pricedItems = normalizedCartItems.map((item) => {
    const product = item.id ? dbProducts.find((candidate) => candidate.id === item.id) : undefined;
    if (!product) throw new CheckoutError(`Producto no disponible: ${item.name}`);
    const variant = item.variantId ? variantMap.get(item.variantId) : undefined;
    if (item.variantId && (!variant || variant.productId !== item.id)) {
      throw new CheckoutError(`Variante no disponible para "${item.name}"`);
    }
    const { price, transferPrice } = getItemPrices(product, variant);
    return { price: requireSellableUnitPrice(price, product.name), transferPrice, quantity: item.quantity };
  });
  const pricing = {
    method: paymentMethod,
    transferDiscountPercent: activeMethods.find((method) => method.id === 'transferencia')?.discountPercent ?? null,
  };
  const { unitPrices, subtotal } = getCheckoutTotals(pricedItems, pricing);

  // ── Order number ──
  const orderNumber = `TS-${Date.now()}`;

  // ── Find or create customer ──
  // C4-TRACE: nobody proves they own the typed email, so an existing record is linked but never
  // changed. What was typed for this purchase is saved in the order itself.
  let customerId: number | undefined;
  const existing = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(sql`lower(${customers.email})`, contact.email))
    .orderBy(customers.id)
    .limit(1);

  if (existing[0]) {
    customerId = existing[0].id;
  } else {
    const [newCustomer] = await db
      .insert(customers)
      .values({ firstName: contact.firstName, lastName: contact.lastName, email: contact.email, phone: contact.phone })
      .returning({ id: customers.id });
    customerId = newCustomer?.id;
  }

  return await db.transaction(async (tx) => {
    // Lock and re-read the coupon inside the order transaction. This makes the
    // active/date/limit/value checks and usage consumption one consistent decision.
    let discount = 0;
    let couponCode: string | null = null;
    if (couponCodeInput?.trim()) {
      const normalizedCode = couponCodeInput.trim().toUpperCase();
      const [lockedCoupon] = await tx
        .select()
        .from(coupons)
        .where(eq(coupons.code, normalizedCode))
        .for('update')
        .limit(1);
      const validation = validateCouponRecord(lockedCoupon, normalizedCode, subtotal);
      if (!validation.valid) throw new CheckoutError(validation.message || 'El código de descuento no es válido');

      couponCode = validation.code;
      discount = getCheckoutTotals(pricedItems, { ...pricing, coupon: validation }).discount;
    }

    const postalCode = formData.postalCode?.trim() ?? '';
    const delivery = await getDelivery({
      products: normalizedCartItems.map((item) => dbProducts.find((candidate) => candidate.id === item.id)!),
      postalCode,
      subtotal: subtotal - discount,
    });
    const shipping = delivery.quotes.find((quote) => quote.methodCode === formData.shippingMethod);
    if (delivery.required && !formData.shippingMethod) throw new CheckoutError('Elegí cómo querés recibir tu compra');
    if (formData.shippingMethod && !shipping) {
      throw new CheckoutError(delivery.required && !isValidPostalCode(postalCode)
        ? 'Ingresá un código postal válido'
        : 'Esa forma de entrega ya no está disponible. Elegí otra.');
    }
    const addressError = getAddressError(contact.address, shipping?.methodName);
    if (addressError) throw new CheckoutError(addressError);
    const shippingCost = shipping?.cost ?? 0;
    const isDelivered = delivery.needsDelivery && !shipping?.isPickup;

    const total = subtotal - discount + shippingCost;

    // C4-TRACE: free checkouts are unsupported; reject before reservations or coupon consumption.
    if (!Number.isSafeInteger(total) || total <= 0) {
      throw new CheckoutError('El total del pedido debe ser mayor a cero. Modificá el descuento o el carrito.');
    }

    if (total !== expectedTotal) {
      throw new CheckoutError('Algunos precios cambiaron. Revisá el nuevo total y volvé a confirmar.');
    }

    for (const item of normalizedCartItems) {
      const product = dbProducts.find((candidate) => candidate.id === item.id);
      if (!product || product.productType === 'digital') continue;

      if (item.variantId) {
        const variantId = item.variantId;
        const variant = variantMap.get(variantId);
        if (!variant || variant.productId !== item.id) {
          throw new CheckoutError(`Variante no disponible para "${item.name}"`);
        }

        const [updated] = await tx
          .update(productVariants)
          .set({ reservedStock: sql`${productVariants.reservedStock} + ${item.quantity}` })
          .where(and(
            eq(productVariants.id, variantId),
            eq(productVariants.productId, item.id),
            eq(productVariants.isVisible, true),
            sql`${productVariants.stock} - ${productVariants.reservedStock} >= ${item.quantity}`,
          ))
          .returning({ name: productVariants.name, stock: productVariants.stock, reservedStock: productVariants.reservedStock });

        if (!updated) {
          const available = Math.max(0, (variant.stock ?? 0) - (variant.reservedStock ?? 0));
          throw new CheckoutError(`Stock insuficiente para "${variant.name}": solicitadas ${item.quantity}, disponibles ${available}`);
        }
        continue;
      }

      if (product.hasVariants) {
        throw new CheckoutError(`Elegí una variante disponible para "${item.name}"`);
      }

      const [updatedProduct] = await tx
        .update(products)
        .set({ reservedStock: sql`${products.reservedStock} + ${item.quantity}` })
        .where(and(
          eq(products.id, item.id),
          eq(products.isVisible, true),
          sql`${products.stock} - ${products.reservedStock} >= ${item.quantity}`,
        ))
        .returning({ stock: products.stock, reservedStock: products.reservedStock });

      if (!updatedProduct) {
        const available = Math.max(0, (product.stock ?? 0) - (product.reservedStock ?? 0));
        throw new CheckoutError(`Stock insuficiente para "${product.name}" : solicitadas ${item.quantity}, disponibles ${available}`);
      }
    }
    const [order] = await tx
      .insert(orders)
      .values({
        orderNumber,
        customerId: customerId || null,
        // C4-TRACE: ownership comes exclusively from the validated session.
        userId,
        status: 'pending',
        total,
        discount,
        couponCode,
        contactFirstName: contact.firstName,
        contactLastName: contact.lastName,
        contactEmail: contact.email,
        contactPhone: contact.phone,
        shippingAddress: isDelivered ? contact.address : null,
         notes: formData.notes || null,
         postalCode: isDelivered && isValidPostalCode(postalCode) ? postalCode : null,
         shippingMethod: shipping?.methodCode ?? null,
         shippingCost,
        paymentMethod,
      })
      .returning();

    if (couponCode) {
      // Increment only while the usage limit still allows it, so two
      // concurrent checkouts cannot consume one remaining use twice.
      const consumed = await tx
        .update(coupons)
        .set({ usedCount: sql`${coupons.usedCount} + 1` })
        .where(and(
          eq(coupons.code, couponCode),
          sql`${coupons.maxUses} is null or coalesce(${coupons.usedCount}, 0) < ${coupons.maxUses}`
        ))
        .returning({ id: coupons.id });

      if (consumed.length === 0) {
        throw new CheckoutError('Este código ya no está disponible');
      }
    }

    await tx.insert(orderItems).values(normalizedCartItems.map((item, index) => {
      const product = dbProducts.find((candidate) => candidate.id === item.id)!;
      return {
        orderId: order.id,
        productId: item.id || null,
        variantId: item.variantId ?? null,
        stockReserved: product.productType !== 'digital',
        // C4-TRACE: the name also comes from the database; the browser could send any text.
        productName: product.name,
        quantity: item.quantity,
        unitPrice: unitPrices[index],
      };
    }));

    return { orderId: order.id, orderNumber, total, subtotal, discount, shippingCost };
  });
}
